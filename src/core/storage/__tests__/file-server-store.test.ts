// @vitest-environment node
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileServerStorageAdapter, probeLocalFileStore } from '../http-file-adapter';
import {
  annotationEvent,
  classProfileFixture,
  materialFixture,
  mediaFixture,
  questionResultEvent,
  wordLookupEvent,
} from './helpers';

const require = createRequire(import.meta.url);
const { createLocalFileStoreHandler } = require('../../../../scripts/local-file-store.cjs') as {
  createLocalFileStoreHandler: (opts: { dataDir: string }) => {
    handle: (req: http.IncomingMessage, res: http.ServerResponse) => Promise<boolean>;
  };
};

interface RunningServer {
  server: http.Server;
  baseUrl: string;
  close: () => Promise<void>;
}

async function startStoreServer(dataDir: string): Promise<RunningServer> {
  const store = createLocalFileStoreHandler({ dataDir });
  const server = http.createServer((req, res) => {
    void store.handle(req, res).then((handled) => {
      if (!handled) {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}/api/local-store`,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

function createStorageStub(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    key(index) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key) {
      data.delete(key);
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

describe('local file store server + FileServerStorageAdapter', () => {
  let tmpDir = '';
  let running: RunningServer | null = null;

  beforeEach(async () => {
    vi.stubGlobal('localStorage', createStorageStub());
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lexideck-store-test-'));
    running = await startStoreServer(tmpDir);
  });

  afterEach(async () => {
    if (running !== null) {
      await running.close();
      running = null;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    vi.unstubAllGlobals();
  });

  it('probes health, persists CRUD + binary audio, cascades delete, and survives restart', async () => {
    const adapter = new FileServerStorageAdapter({ baseUrl: running!.baseUrl });
    expect(await probeLocalFileStore(running!.baseUrl)).toBe(true);
    const info = await adapter.getBackendInfo();
    expect(info?.kind).toBe('file-server');
    expect(info?.dataDir).toBe(path.resolve(tmpDir));

    await adapter.saveClass(classProfileFixture('c1', { name: '高一(1)班' }));
    await adapter.saveMaterial(materialFixture('m1', { title: '文件库资料一' }));
    const audioBytes = new Uint8Array([0, 1, 2, 200, 255]);
    await adapter.saveMediaAsset(
      mediaFixture('a1', 'm1', 1000, new Blob([audioBytes], { type: 'audio/mpeg' })),
    );
    await adapter.appendMemoryEvent(
      wordLookupEvent('ev-word', 'c1', 'm1', 1000, { word: 'keep', lemma: 'keep' }),
    );
    await adapter.appendMemoryEvent(annotationEvent('ev-anno', 'c1', 'm1', 1000));
    await adapter.upsertQuestionResult(
      questionResultEvent('qr-1', 'c1', 'm1', 1000, { difficulty: 'warning' }),
    );
    await adapter.upsertQuestionResult(
      questionResultEvent('qr-2', 'c1', 'm1', 2000, { difficulty: 'critical' }),
    );
    await adapter.createSnapshot('before-restart');

    // Restart server over the same dataDir to verify true disk persistence.
    await running!.close();
    running = await startStoreServer(tmpDir);
    const reloaded = new FileServerStorageAdapter({ baseUrl: running.baseUrl });

    expect((await reloaded.getMaterial('m1'))?.title).toBe('文件库资料一');
    const audio = await reloaded.getMediaAsset('a1');
    expect(audio).toBeDefined();
    expect(Array.from(new Uint8Array(await audio!.blob.arrayBuffer()))).toEqual(Array.from(audioBytes));

    const eventsBeforeDelete = await reloaded.queryMemoryEvents({ classId: 'c1' });
    const qr = eventsBeforeDelete.find((e) => e.type === 'QUESTION_RESULT');
    expect(qr).toMatchObject({ id: 'qr-1', difficulty: 'critical' });

    const snapshots = fs
      .readdirSync(path.join(tmpDir, 'snapshots'))
      .filter((name) => name.endsWith('.json'));
    expect(snapshots.length).toBeGreaterThanOrEqual(1);

    // Deleting a material removes its media and annotations, preserving long-term memory.
    await reloaded.deleteMaterial('m1');
    expect(await reloaded.getMaterial('m1')).toBeUndefined();
    expect(await reloaded.getMediaAsset('a1')).toBeUndefined();
    const eventsAfterDelete = await reloaded.queryMemoryEvents({ classId: 'c1' });
    expect(eventsAfterDelete.map((e) => e.id).sort()).toEqual(['ev-word', 'qr-1']);
  });

  it('rejects non-loopback Host headers with 403', async () => {
    const port = (running!.server.address() as AddressInfo).port;
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/local-store/health',
          method: 'GET',
          headers: { Host: 'evil.example.com' },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });

  it('keeps ui.* preferences device-local instead of writing them into shared store.json', async () => {
    const adapter = new FileServerStorageAdapter({ baseUrl: running!.baseUrl });
    await adapter.setMeta('ui.fontSizes', { passageFontSize: 32, questionFontSize: 26 });
    expect(await adapter.getMeta('ui.fontSizes')).toEqual({
      passageFontSize: 32,
      questionFontSize: 26,
    });
    expect(localStorage.getItem('lexideck.deviceMeta.ui.fontSizes')).toContain('32');

    // Non-UI meta still persists in the shared store.json.
    await adapter.setMeta('lexideck:seed-initialized', { version: 1 });
    const rawStore = fs.readFileSync(path.join(tmpDir, 'store.json'), 'utf8');
    expect(rawStore).toContain('lexideck:seed-initialized');
    expect(rawStore).not.toContain('ui.fontSizes');
  });
});
