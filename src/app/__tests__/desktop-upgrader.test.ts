// @vitest-environment node
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

interface UpgradeResult {
  targetDir: string;
  snapshotPath: string | null;
  updatedEntries: string[];
}

interface DesktopUpgraderModule {
  APP_EXE_NAME: string;
  upgradeDesktopDirectory: (options: {
    sourceAppDir: string;
    targetDir: string;
    now?: Date;
  }) => UpgradeResult;
}

interface IconGenModule {
  generateAppPng: (size: number) => Buffer;
  generateAppIco: () => Buffer;
}

const { APP_EXE_NAME, upgradeDesktopDirectory } = require('../../../scripts/desktop-upgrader.cjs') as DesktopUpgraderModule;
const { generateAppPng, generateAppIco } = require('../../../electron/icon-gen.cjs') as IconGenModule;

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `shiti-upgrader-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function createFakeSourceRelease(dir: string, versionTag: string): void {
  fs.mkdirSync(path.join(dir, 'resources', 'app', 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, APP_EXE_NAME), `exe-${versionTag}`, 'utf8');
  fs.writeFileSync(path.join(dir, 'portable.mode'), 'portable\r\n', 'utf8');
  fs.writeFileSync(
    path.join(dir, 'resources', 'app', 'dist', `bundle-${versionTag}.js`),
    `console.log("${versionTag}")`,
    'utf8',
  );
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Lossless Windows desktop directory upgrader & icon generator', () => {
  it('installs program shell into a fresh directory and initializes data/ and 备份放这里/', () => {
    const root = makeTempDir('fresh');
    const sourceDir = path.join(root, 'staging');
    const targetDir = path.join(root, 'target');
    createFakeSourceRelease(sourceDir, 'v2.0.0');

    const res = upgradeDesktopDirectory({ sourceAppDir: sourceDir, targetDir });
    expect(res.snapshotPath).toBeNull();
    expect(fs.readFileSync(path.join(targetDir, '试题工坊.exe'), 'utf8')).toBe('exe-v2.0.0');
    expect(fs.existsSync(path.join(targetDir, 'data'))).toBe(true);
    expect(fs.existsSync(path.join(targetDir, '备份放这里'))).toBe(true);
  });

  it('updates 试题工坊.exe, removes legacy LexiDeck.exe & stale bundles while preserving data/ and creating snapshot', () => {
    const root = makeTempDir('upgrade');
    const sourceV1 = path.join(root, 'src-v1');
    const sourceV2 = path.join(root, 'src-v2');
    const targetDir = path.join(root, 'teacher-usb');

    createFakeSourceRelease(sourceV1, 'v2.0.0');
    upgradeDesktopDirectory({ sourceAppDir: sourceV1, targetDir });
    fs.writeFileSync(path.join(targetDir, 'LexiDeck.exe'), 'legacy-exe', 'utf8');

    const storeJson = JSON.stringify({ formatVersion: 1, classes: { c1: { name: '高二(5)班' } } });
    const audioBytes = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0xff]);
    fs.mkdirSync(path.join(targetDir, 'data', 'media'), { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'data', 'store.json'), storeJson, 'utf8');
    fs.writeFileSync(path.join(targetDir, 'data', 'media', 'listening.bin'), audioBytes);
    fs.writeFileSync(path.join(targetDir, '备份放这里', 'weekly-backup.zip'), 'zipdata', 'utf8');

    createFakeSourceRelease(sourceV2, 'v2.1.0');
    fs.mkdirSync(path.join(sourceV2, 'data'), { recursive: true });
    fs.writeFileSync(path.join(sourceV2, 'data', 'store.json'), '{"shouldNotOverwrite":true}');

    const fixedDate = new Date(2026, 11, 29, 23, 5, 10);
    const res = upgradeDesktopDirectory({
      sourceAppDir: sourceV2,
      targetDir,
      now: fixedDate,
    });

    expect(fs.readFileSync(path.join(targetDir, '试题工坊.exe'), 'utf8')).toBe('exe-v2.1.0');
    expect(fs.existsSync(path.join(targetDir, 'LexiDeck.exe'))).toBe(false);
    expect(
      fs.existsSync(path.join(targetDir, 'resources', 'app', 'dist', 'bundle-v2.0.0.js')),
    ).toBe(false);
    expect(
      fs.existsSync(path.join(targetDir, 'resources', 'app', 'dist', 'bundle-v2.1.0.js')),
    ).toBe(true);

    expect(fs.readFileSync(path.join(targetDir, 'data', 'store.json'), 'utf8')).toBe(storeJson);
    expect(
      fs.readFileSync(path.join(targetDir, 'data', 'media', 'listening.bin')).equals(audioBytes),
    ).toBe(true);
    expect(fs.readFileSync(path.join(targetDir, '备份放这里', 'weekly-backup.zip'), 'utf8')).toBe(
      'zipdata',
    );

    expect(res.snapshotPath).not.toBeNull();
    expect(res.snapshotPath).toContain('store-20261229-230510-before-upgrade.json');
    expect(fs.readFileSync(res.snapshotPath!, 'utf8')).toBe(storeJson);
  });

  it('rejects dangerous filesystem root or identical source/target paths', () => {
    const root = makeTempDir('guard');
    createFakeSourceRelease(root, 'v2.0.0');
    expect(() =>
      upgradeDesktopDirectory({ sourceAppDir: root, targetDir: root }),
    ).toThrow(/不能相同/);
    const driveRoot = path.parse(root).root;
    expect(() =>
      upgradeDesktopDirectory({ sourceAppDir: root, targetDir: driveRoot }),
    ).toThrow(/根目录/);
  });

  it('rejects upgrading when sourceAppDir lacks 试题工坊.exe', () => {
    const root = makeTempDir('noexe');
    const emptySource = path.join(root, 'empty');
    const targetDir = path.join(root, 'target');
    fs.mkdirSync(emptySource, { recursive: true });
    expect(() =>
      upgradeDesktopDirectory({ sourceAppDir: emptySource, targetDir }),
    ).toThrow(/试题工坊\.exe/);
  });

  it('generates valid PNG and multi-size Windows ICO buffers without external tools', () => {
    const png = generateAppPng(64);
    expect(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);

    const ico = generateAppIco();
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(3);
  });
});
