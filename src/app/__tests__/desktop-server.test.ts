// @vitest-environment node
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FileServerStorageAdapter, probeLocalFileStore } from '../../core/storage/http-file-adapter';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema/common';
import type { ClassProfile } from '../../core/schema';

const require = createRequire(import.meta.url);

interface WindowBounds {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized?: boolean;
}

interface DesktopConfig {
  customDataDir: string | null;
  windowBounds: WindowBounds | null;
}

interface ResolveDataDirOptions {
  envDataDir?: string;
  customDataDir?: string | null;
  isPackaged: boolean;
  exeDir: string;
  workspaceDir: string;
  userDataDir: string;
}

interface ResolveDataDirResult {
  dataDir: string;
  mode: 'env' | 'custom' | 'workspace' | 'portable' | 'user-data';
  fallbackWarning: string | null;
}

interface CopyDataResult {
  copied: boolean;
  reason: 'same-dir' | 'target-has-store' | 'source-empty' | 'migrated';
}

interface DesktopServerHandle {
  url: string;
  port: number;
  getDataDir: () => string;
  switchDataDir: (nextDataDir: string) => string;
  triggerManualSnapshot: (reason?: string) => Promise<{ ok?: boolean }>;
  close: () => Promise<void>;
}

interface DesktopServerModule {
  PORTABLE_MARKER_FILE: string;
  loadDesktopConfig: (userDataDir: string) => DesktopConfig;
  saveDesktopConfig: (userDataDir: string, patch: Partial<DesktopConfig>) => DesktopConfig;
  resolveDataDir: (options: ResolveDataDirOptions) => ResolveDataDirResult;
  copyDataDirToEmptyTarget: (sourceDir: string, targetDir: string) => CopyDataResult;
  startDesktopServer: (options: {
    appRoot: string;
    dataDir: string;
    preferredPort?: number;
  }) => Promise<DesktopServerHandle>;
}

const desktopServer = require('../../../electron/desktop-server.cjs') as DesktopServerModule;

const tempDirs: string[] = [];
const activeServers: DesktopServerHandle[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `lexideck-desktop-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop();
    if (srv) {
      await srv.close();
    }
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Electron desktop data directory resolution & config', () => {
  it('prioritizes LEXIDECK_DATA_DIR environment override above all other modes', () => {
    const root = makeTempDir('env');
    const envDir = path.join(root, 'env-store');
    const result = desktopServer.resolveDataDir({
      envDataDir: envDir,
      customDataDir: path.join(root, 'custom'),
      isPackaged: true,
      exeDir: path.join(root, 'exe'),
      workspaceDir: path.join(root, 'ws'),
      userDataDir: path.join(root, 'userdata'),
    });
    expect(result.mode).toBe('env');
    expect(result.dataDir).toBe(envDir);
    expect(result.fallbackWarning).toBeNull();
    expect(fs.existsSync(envDir)).toBe(true);
  });

  it('uses customDataDir when writable (e.g. teacher chose D: drive folder)', () => {
    const root = makeTempDir('custom');
    const customDir = path.join(root, 'd-drive-lexideck');
    const result = desktopServer.resolveDataDir({
      customDataDir: customDir,
      isPackaged: true,
      exeDir: path.join(root, 'exe'),
      workspaceDir: path.join(root, 'ws'),
      userDataDir: path.join(root, 'userdata'),
    });
    expect(result.mode).toBe('custom');
    expect(result.dataDir).toBe(customDir);
    expect(result.fallbackWarning).toBeNull();
  });

  it('falls back safely with warning if customDataDir is inaccessible', () => {
    const root = makeTempDir('fallback');
    const blockerFile = path.join(root, 'not-a-directory.txt');
    fs.writeFileSync(blockerFile, 'file', 'utf8');
    const exeDir = path.join(root, 'exe');
    fs.mkdirSync(exeDir, { recursive: true });
    fs.writeFileSync(path.join(exeDir, desktopServer.PORTABLE_MARKER_FILE), 'portable', 'utf8');

    const result = desktopServer.resolveDataDir({
      customDataDir: path.join(blockerFile, 'nested-data'),
      isPackaged: true,
      exeDir,
      workspaceDir: path.join(root, 'ws'),
      userDataDir: path.join(root, 'userdata'),
    });
    expect(result.mode).toBe('portable');
    expect(result.dataDir).toBe(path.join(exeDir, 'data'));
    expect(result.fallbackWarning).toContain('不可访问');
  });

  it('uses workspace lexideck-data when running unpacked in development', () => {
    const root = makeTempDir('ws');
    const wsDir = path.join(root, 'workspace');
    const result = desktopServer.resolveDataDir({
      isPackaged: false,
      exeDir: path.join(root, 'electron-bin'),
      workspaceDir: wsDir,
      userDataDir: path.join(root, 'userdata'),
    });
    expect(result.mode).toBe('workspace');
    expect(result.dataDir).toBe(path.join(wsDir, 'lexideck-data'));
  });

  it('uses sibling data/ folder in packaged portable/USB mode when portable.mode exists', () => {
    const root = makeTempDir('portable');
    const exeDir = path.join(root, '试题工坊-Windows');
    fs.mkdirSync(exeDir, { recursive: true });
    fs.writeFileSync(path.join(exeDir, desktopServer.PORTABLE_MARKER_FILE), '1', 'utf8');

    const result = desktopServer.resolveDataDir({
      isPackaged: true,
      exeDir,
      workspaceDir: exeDir,
      userDataDir: path.join(root, 'userdata'),
    });
    expect(result.mode).toBe('portable');
    expect(result.dataDir).toBe(path.join(exeDir, 'data'));
    expect(fs.existsSync(path.join(exeDir, 'data'))).toBe(true);
  });

  it('falls back to userData/data when packaged without portable marker or sibling data/', () => {
    const root = makeTempDir('installed');
    const exeDir = path.join(root, 'program-files');
    const userDataDir = path.join(root, 'appdata');
    fs.mkdirSync(exeDir, { recursive: true });

    const result = desktopServer.resolveDataDir({
      isPackaged: true,
      exeDir,
      workspaceDir: exeDir,
      userDataDir,
    });
    expect(result.mode).toBe('user-data');
    expect(result.dataDir).toBe(path.join(userDataDir, 'data'));
  });

  it('persists desktop-config.json atomically and recovers cleanly from corrupt JSON', () => {
    const userDataDir = makeTempDir('cfg');
    expect(desktopServer.loadDesktopConfig(userDataDir)).toEqual({
      customDataDir: null,
      windowBounds: null,
    });

    desktopServer.saveDesktopConfig(userDataDir, {
      customDataDir: 'D:\\LexiDeckData',
      windowBounds: { width: 1440, height: 900, x: 40, y: 30, maximized: true },
    });
    expect(desktopServer.loadDesktopConfig(userDataDir)).toEqual({
      customDataDir: 'D:\\LexiDeckData',
      windowBounds: { width: 1440, height: 900, x: 40, y: 30, maximized: true },
    });

    fs.writeFileSync(path.join(userDataDir, 'desktop-config.json'), '{broken-json', 'utf8');
    expect(desktopServer.loadDesktopConfig(userDataDir)).toEqual({
      customDataDir: null,
      windowBounds: null,
    });
  });

  it('migrates store.json, media/, and snapshots/ to empty target without overwriting existing stores', () => {
    const root = makeTempDir('migrate');
    const srcDir = path.join(root, 'src-data');
    const emptyTarget = path.join(root, 'dst-empty');
    const occupiedTarget = path.join(root, 'dst-occupied');

    fs.mkdirSync(path.join(srcDir, 'media'), { recursive: true });
    fs.mkdirSync(path.join(srcDir, 'snapshots'), { recursive: true });
    fs.writeFileSync(path.join(srcDir, 'store.json'), '{"materials":{"m1":{}}}', 'utf8');
    fs.writeFileSync(path.join(srcDir, 'media', 'audio1.bin'), Buffer.from([1, 2, 3, 4]));
    fs.writeFileSync(path.join(srcDir, 'snapshots', 'store-prev.json'), '{}', 'utf8');

    const migrated = desktopServer.copyDataDirToEmptyTarget(srcDir, emptyTarget);
    expect(migrated).toEqual({ copied: true, reason: 'migrated' });
    expect(fs.readFileSync(path.join(emptyTarget, 'store.json'), 'utf8')).toBe(
      '{"materials":{"m1":{}}}',
    );
    expect(fs.existsSync(path.join(emptyTarget, 'media', 'audio1.bin'))).toBe(true);
    expect(fs.existsSync(path.join(emptyTarget, 'snapshots', 'store-prev.json'))).toBe(true);

    fs.mkdirSync(occupiedTarget, { recursive: true });
    fs.writeFileSync(path.join(occupiedTarget, 'store.json'), '{"existing":true}', 'utf8');
    const refused = desktopServer.copyDataDirToEmptyTarget(srcDir, occupiedTarget);
    expect(refused).toEqual({ copied: false, reason: 'target-has-store' });
    expect(fs.readFileSync(path.join(occupiedTarget, 'store.json'), 'utf8')).toBe(
      '{"existing":true}',
    );
  });

  it('serves static app, binds FileServerStorageAdapter, creates snapshots, and hot-switches dataDir', async () => {
    const root = makeTempDir('server');
    const appRoot = path.join(root, 'dist');
    const dataDirA = path.join(root, 'data-a');
    const dataDirB = path.join(root, 'data-b');
    fs.mkdirSync(appRoot, { recursive: true });
    fs.writeFileSync(path.join(appRoot, 'index.html'), '<!doctype html><title>试题工坊</title>');

    const srv = await desktopServer.startDesktopServer({
      appRoot,
      dataDir: dataDirA,
      preferredPort: 0,
    });
    activeServers.push(srv);

    const htmlRes = await fetch(srv.url);
    expect(htmlRes.status).toBe(200);
    expect(await htmlRes.text()).toContain('<title>试题工坊</title>');

    const baseUrl = `${srv.url.replace(/\/$/, '')}/api/local-store`;
    expect(await probeLocalFileStore(baseUrl)).toBe(true);

    const adapter = new FileServerStorageAdapter({ baseUrl });
    const clsA: ClassProfile = {
      id: 'class-a',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      name: '高一(1)班',
      grade: '高一',
      createdAt: 1700000000000,
    };
    await adapter.saveClass(clsA);
    expect((await adapter.listClasses()).map((c) => c.name)).toEqual(['高一(1)班']);

    await srv.triggerManualSnapshot('manual-test');
    const snaps = fs.readdirSync(path.join(dataDirA, 'snapshots'));
    expect(snaps.some((f) => f.includes('manual-test'))).toBe(true);

    // Hot-switch to dataDirB and confirm isolation while dataDirA stays intact on disk
    srv.switchDataDir(dataDirB);
    expect(srv.getDataDir()).toBe(dataDirB);
    expect(await adapter.listClasses()).toEqual([]);
    expect(fs.existsSync(path.join(dataDirA, 'store.json'))).toBe(true);
  });
});
