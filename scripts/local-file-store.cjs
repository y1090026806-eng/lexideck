'use strict';

// LexiDeck 本地文件库服务（零第三方依赖，仅使用 Node 内置模块）。
// 数据目录结构：
//   data/
//     store.json
//     media/<sha256(id)>.bin
//     snapshots/store-YYYYMMDD-HHmmss-<reason>.json

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const API_PREFIX = '/api/local-store';
const STORE_FORMAT_VERSION = 1;
const MAX_SNAPSHOTS = 10;
const DEFAULT_MAX_JSON_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_MEDIA_BYTES = 120 * 1024 * 1024;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatStamp(date) {
  return (
    date.getFullYear() +
    pad2(date.getMonth() + 1) +
    pad2(date.getDate()) +
    '-' +
    pad2(date.getHours()) +
    pad2(date.getMinutes()) +
    pad2(date.getSeconds())
  );
}

function formatDay(date) {
  return date.getFullYear() + pad2(date.getMonth() + 1) + pad2(date.getDate());
}

function emptyStore() {
  return {
    formatVersion: STORE_FORMAT_VERSION,
    updatedAt: null,
    materials: {},
    classes: {},
    memoryEvents: {},
    mediaMeta: {},
    meta: {},
  };
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeStore(raw) {
  if (!isPlainObject(raw)) return null;
  const base = emptyStore();
  return {
    formatVersion: STORE_FORMAT_VERSION,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : null,
    materials: isPlainObject(raw.materials) ? raw.materials : base.materials,
    classes: isPlainObject(raw.classes) ? raw.classes : base.classes,
    memoryEvents: isPlainObject(raw.memoryEvents) ? raw.memoryEvents : base.memoryEvents,
    mediaMeta: isPlainObject(raw.mediaMeta) ? raw.mediaMeta : base.mediaMeta,
    meta: isPlainObject(raw.meta) ? raw.meta : base.meta,
  };
}

function isAllowedHost(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return false;
  const value = hostHeader.trim().toLowerCase();
  if (value.startsWith('[')) {
    return value === '[::1]' || value.startsWith('[::1]:');
  }
  const hostname = value.split(':')[0];
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function isAllowedOrigin(originHeader) {
  if (!originHeader || typeof originHeader !== 'string') return true;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

function mediaFileName(id) {
  return crypto.createHash('sha256').update(String(id)).digest('hex') + '.bin';
}

function atomicWriteFile(filePath, contentBuffer) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    '.tmp.' + process.pid + '.' + Date.now() + '.' + Math.random().toString(16).slice(2),
  );
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, contentBuffer);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      fs.renameSync(tmpPath, filePath);
      return;
    } catch (err) {
      lastError = err;
      const code = err && err.code;
      if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') break;
      const waitUntil = Date.now() + 25 * (attempt + 1);
      while (Date.now() < waitUntil) {
        // Short spin retry for transient Windows file locks.
      }
    }
  }
  try {
    fs.unlinkSync(tmpPath);
  } catch {
    // Ignore cleanup error on failed rename.
  }
  throw lastError;
}

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendEmpty(res, statusCode) {
  res.writeHead(statusCode, { 'Cache-Control': 'no-store' });
  res.end();
}

function readBodyBuffer(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      total += chunk.length;
      if (total > maxBytes) {
        failed = true;
        const err = new Error('Payload Too Large');
        err.statusCode = 413;
        reject(err);
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!failed) resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (!failed) reject(err);
    });
  });
}

async function readJsonBody(req, maxBytes) {
  const buffer = await readBodyBuffer(req, maxBytes);
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

function decodeSegment(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function sanitizeReason(reason) {
  if (!reason || typeof reason !== 'string') return 'auto';
  const cleaned = reason.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return cleaned || 'auto';
}

function createLocalFileStoreHandler(options) {
  const dataDir = path.resolve(options.dataDir);
  const storePath = path.join(dataDir, 'store.json');
  const mediaDir = path.join(dataDir, 'media');
  const snapshotsDir = path.join(dataDir, 'snapshots');
  const maxMediaBytes = options.maxMediaBytes || DEFAULT_MAX_MEDIA_BYTES;
  const maxJsonBytes = options.maxJsonBytes || DEFAULT_MAX_JSON_BYTES;

  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(snapshotsDir, { recursive: true });

  let lastDailySnapshotDay = null;
  let writeQueue = Promise.resolve();

  function listSnapshotFiles() {
    try {
      return fs
        .readdirSync(snapshotsDir)
        .filter((name) => name.startsWith('store-') && name.endsWith('.json'))
        .sort();
    } catch {
      return [];
    }
  }

  function pruneSnapshots() {
    const files = listSnapshotFiles();
    while (files.length > MAX_SNAPSHOTS) {
      const oldest = files.shift();
      if (oldest) {
        try {
          fs.unlinkSync(path.join(snapshotsDir, oldest));
        } catch {
          // Ignore snapshot cleanup failure.
        }
      }
    }
  }

  function writeSnapshotBuffer(buffer, reason) {
    const fileName = 'store-' + formatStamp(new Date()) + '-' + sanitizeReason(reason) + '.json';
    const targetPath = path.join(snapshotsDir, fileName);
    atomicWriteFile(targetPath, buffer);
    pruneSnapshots();
  }

  function loadStore() {
    if (!fs.existsSync(storePath)) return emptyStore();
    try {
      const raw = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      const parsed = normalizeStore(raw);
      if (parsed !== null) return parsed;
      throw new Error('Malformed store.json root');
    } catch {
      const corruptPath = path.join(dataDir, 'store.corrupt.' + Date.now() + '.json');
      try {
        fs.copyFileSync(storePath, corruptPath);
      } catch {
        // Ignore copy failure.
      }
      const snapshots = listSnapshotFiles().reverse();
      for (const name of snapshots) {
        try {
          const snap = normalizeStore(
            JSON.parse(fs.readFileSync(path.join(snapshotsDir, name), 'utf8')),
          );
          if (snap !== null) return snap;
        } catch {
          // Try older snapshot.
        }
      }
      return emptyStore();
    }
  }

  let state = loadStore();

  function hasAnyData(store) {
    return (
      Object.keys(store.materials).length > 0 ||
      Object.keys(store.classes).length > 0 ||
      Object.keys(store.memoryEvents).length > 0
    );
  }

  function persistStore() {
    const today = formatDay(new Date());
    if (lastDailySnapshotDay !== today && fs.existsSync(storePath) && hasAnyData(state)) {
      try {
        writeSnapshotBuffer(fs.readFileSync(storePath), 'daily');
        lastDailySnapshotDay = today;
      } catch {
        // Snapshot failure must not prevent primary save.
      }
    }
    state.updatedAt = Date.now();
    const payload = Buffer.from(JSON.stringify(state), 'utf8');
    atomicWriteFile(storePath, payload);
  }

  function enqueueWrite(task) {
    const next = writeQueue.then(task, task);
    writeQueue = next.catch(() => {});
    return next;
  }

  function deleteMediaBinary(id) {
    const target = path.join(mediaDir, mediaFileName(id));
    if (fs.existsSync(target)) {
      try {
        fs.unlinkSync(target);
      } catch {
        // Ignore unlink error for missing/locked media file.
      }
    }
  }

  function healthPayload() {
    return {
      ok: true,
      mode: 'file-server',
      dataDir,
      snapshotCount: listSnapshotFiles().length,
      updatedAt: state.updatedAt,
      counts: {
        materials: Object.keys(state.materials).length,
        classes: Object.keys(state.classes).length,
        memoryEvents: Object.keys(state.memoryEvents).length,
        mediaAssets: Object.keys(state.mediaMeta).length,
      },
    };
  }

  async function handle(req, res) {
    const rawUrl = req.url || '/';
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl, 'http://localhost');
    } catch {
      sendJson(res, 400, { error: 'Invalid URL' });
      return true;
    }
    if (!parsedUrl.pathname.startsWith(API_PREFIX)) {
      return false;
    }
    if (!isAllowedHost(req.headers.host) || !isAllowedOrigin(req.headers.origin)) {
      sendJson(res, 403, { error: 'Forbidden host or origin' });
      return true;
    }

    const subPath = parsedUrl.pathname.slice(API_PREFIX.length) || '/';
    const segments = subPath.split('/').filter(Boolean);
    const method = (req.method || 'GET').toUpperCase();

    try {
      // GET /health
      if (method === 'GET' && segments.length === 1 && segments[0] === 'health') {
        sendJson(res, 200, healthPayload());
        return true;
      }

      // POST /snapshot
      if (method === 'POST' && segments.length === 1 && segments[0] === 'snapshot') {
        const body = await readJsonBody(req, 64 * 1024).catch(() => ({}));
        const reason = isPlainObject(body) && typeof body.reason === 'string' ? body.reason : 'manual';
        await enqueueWrite(async () => {
          const payload = Buffer.from(JSON.stringify(state), 'utf8');
          writeSnapshotBuffer(payload, reason);
        });
        sendJson(res, 200, { ok: true, snapshotCount: listSnapshotFiles().length });
        return true;
      }

      // /materials
      if (segments[0] === 'materials') {
        if (method === 'GET' && segments.length === 1) {
          sendJson(res, 200, Object.values(state.materials));
          return true;
        }
        if (segments.length === 2) {
          const id = decodeSegment(segments[1]);
          if (id === null) return sendJson(res, 400, { error: 'Invalid id' }), true;
          if (method === 'GET') {
            const item = state.materials[id];
            if (item === undefined) sendJson(res, 404, { error: 'Not found' });
            else sendJson(res, 200, item);
            return true;
          }
          if (method === 'PUT') {
            const body = await readJsonBody(req, maxJsonBytes);
            if (!isPlainObject(body)) return sendJson(res, 400, { error: 'Expected object' }), true;
            await enqueueWrite(async () => {
              state.materials[id] = { ...body, id };
              persistStore();
            });
            sendJson(res, 200, { ok: true });
            return true;
          }
          if (method === 'DELETE') {
            await enqueueWrite(async () => {
              delete state.materials[id];
              for (const [mediaId, meta] of Object.entries(state.mediaMeta)) {
                if (isPlainObject(meta) && meta.materialId === id) {
                  delete state.mediaMeta[mediaId];
                  deleteMediaBinary(mediaId);
                }
              }
              for (const [eventId, event] of Object.entries(state.memoryEvents)) {
                if (
                  isPlainObject(event) &&
                  event.materialId === id &&
                  event.type === 'ANNOTATION'
                ) {
                  delete state.memoryEvents[eventId];
                }
              }
              persistStore();
            });
            sendEmpty(res, 204);
            return true;
          }
        }
      }

      // /classes
      if (segments[0] === 'classes') {
        if (method === 'GET' && segments.length === 1) {
          sendJson(res, 200, Object.values(state.classes));
          return true;
        }
        if (segments.length === 2) {
          const id = decodeSegment(segments[1]);
          if (id === null) return sendJson(res, 400, { error: 'Invalid id' }), true;
          if (method === 'PUT') {
            const body = await readJsonBody(req, maxJsonBytes);
            if (!isPlainObject(body)) return sendJson(res, 400, { error: 'Expected object' }), true;
            await enqueueWrite(async () => {
              state.classes[id] = { ...body, id };
              persistStore();
            });
            sendJson(res, 200, { ok: true });
            return true;
          }
          if (method === 'DELETE') {
            await enqueueWrite(async () => {
              delete state.classes[id];
              persistStore();
            });
            sendEmpty(res, 204);
            return true;
          }
        }
      }

      // /memory-events
      if (segments[0] === 'memory-events') {
        if (method === 'GET' && segments.length === 1) {
          sendJson(res, 200, Object.values(state.memoryEvents));
          return true;
        }
        if (
          method === 'POST' &&
          segments.length === 2 &&
          segments[1] === 'upsert-question-result'
        ) {
          const body = await readJsonBody(req, maxJsonBytes);
          if (!isPlainObject(body) || body.type !== 'QUESTION_RESULT') {
            sendJson(res, 400, { error: 'Expected QUESTION_RESULT event' });
            return true;
          }
          await enqueueWrite(async () => {
            let preservedId = body.id;
            for (const [existingId, existing] of Object.entries(state.memoryEvents)) {
              if (
                isPlainObject(existing) &&
                existing.type === 'QUESTION_RESULT' &&
                existing.classId === body.classId &&
                existing.materialId === body.materialId &&
                existing.blockId === body.blockId &&
                existing.questionId === body.questionId
              ) {
                preservedId = existingId;
                break;
              }
            }
            if (typeof preservedId === 'string' && preservedId !== '') {
              state.memoryEvents[preservedId] = { ...body, id: preservedId };
              persistStore();
            }
          });
          sendJson(res, 200, { ok: true });
          return true;
        }
        if (segments.length === 2) {
          const id = decodeSegment(segments[1]);
          if (id === null) return sendJson(res, 400, { error: 'Invalid id' }), true;
          if (method === 'PUT') {
            const body = await readJsonBody(req, maxJsonBytes);
            if (!isPlainObject(body)) return sendJson(res, 400, { error: 'Expected object' }), true;
            await enqueueWrite(async () => {
              state.memoryEvents[id] = { ...body, id };
              persistStore();
            });
            sendJson(res, 200, { ok: true });
            return true;
          }
          if (method === 'DELETE') {
            await enqueueWrite(async () => {
              delete state.memoryEvents[id];
              persistStore();
            });
            sendEmpty(res, 204);
            return true;
          }
        }
      }

      // /media
      if (segments[0] === 'media') {
        if (method === 'GET' && segments.length === 1) {
          const materialId = parsedUrl.searchParams.get('materialId');
          const list = Object.values(state.mediaMeta).filter((meta) =>
            materialId === null ? true : isPlainObject(meta) && meta.materialId === materialId,
          );
          sendJson(res, 200, list);
          return true;
        }
        if (segments.length >= 2) {
          const id = decodeSegment(segments[1]);
          if (id === null) return sendJson(res, 400, { error: 'Invalid id' }), true;
          if (method === 'GET' && segments.length === 3 && segments[2] === 'meta') {
            const meta = state.mediaMeta[id];
            if (meta === undefined) sendJson(res, 404, { error: 'Not found' });
            else sendJson(res, 200, meta);
            return true;
          }
          if (method === 'GET' && segments.length === 3 && segments[2] === 'blob') {
            const meta = state.mediaMeta[id];
            const filePath = path.join(mediaDir, mediaFileName(id));
            if (meta === undefined || !fs.existsSync(filePath)) {
              sendJson(res, 404, { error: 'Not found' });
              return true;
            }
            const stat = fs.statSync(filePath);
            res.writeHead(200, {
              'Content-Type': (isPlainObject(meta) && meta.mimeType) || 'application/octet-stream',
              'Content-Length': stat.size,
              'Cache-Control': 'no-store',
            });
            fs.createReadStream(filePath).pipe(res);
            return true;
          }
          if (method === 'PUT' && segments.length === 2) {
            const metaHeader = req.headers['x-lexideck-media-meta'];
            if (!metaHeader || typeof metaHeader !== 'string') {
              sendJson(res, 400, { error: 'Missing X-LexiDeck-Media-Meta header' });
              return true;
            }
            let meta;
            try {
              meta = JSON.parse(Buffer.from(metaHeader, 'base64').toString('utf8'));
            } catch {
              sendJson(res, 400, { error: 'Invalid media metadata header' });
              return true;
            }
            if (!isPlainObject(meta)) {
              sendJson(res, 400, { error: 'Invalid media metadata' });
              return true;
            }
            const bytes = await readBodyBuffer(req, maxMediaBytes);
            await enqueueWrite(async () => {
              atomicWriteFile(path.join(mediaDir, mediaFileName(id)), bytes);
              state.mediaMeta[id] = { ...meta, id, size: bytes.length };
              persistStore();
            });
            sendJson(res, 200, { ok: true, size: bytes.length });
            return true;
          }
          if (method === 'DELETE' && segments.length === 2) {
            await enqueueWrite(async () => {
              delete state.mediaMeta[id];
              deleteMediaBinary(id);
              persistStore();
            });
            sendEmpty(res, 204);
            return true;
          }
        }
      }

      // /meta/:key
      if (segments[0] === 'meta' && segments.length === 2) {
        const key = decodeSegment(segments[1]);
        if (key === null) return sendJson(res, 400, { error: 'Invalid key' }), true;
        if (method === 'GET') {
          if (!Object.prototype.hasOwnProperty.call(state.meta, key)) {
            sendJson(res, 404, { error: 'Not found' });
          } else {
            sendJson(res, 200, { value: state.meta[key] });
          }
          return true;
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req, 1024 * 1024);
          const value = isPlainObject(body) ? body.value : undefined;
          await enqueueWrite(async () => {
            state.meta[key] = value;
            persistStore();
          });
          sendJson(res, 200, { ok: true });
          return true;
        }
        if (method === 'DELETE') {
          await enqueueWrite(async () => {
            delete state.meta[key];
            persistStore();
          });
          sendEmpty(res, 204);
          return true;
        }
      }

      sendJson(res, 404, { error: 'Unknown local-store endpoint' });
      return true;
    } catch (err) {
      const code = err && typeof err.statusCode === 'number' ? err.statusCode : 500;
      sendJson(res, code, { error: err instanceof Error ? err.message : String(err) });
      return true;
    }
  }

  return {
    dataDir,
    handle,
    getHealth: healthPayload,
  };
}

module.exports = {
  API_PREFIX,
  createLocalFileStoreHandler,
};
