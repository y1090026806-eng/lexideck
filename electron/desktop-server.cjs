'use strict';

// LexiDeck Windows 桌面版内置服务与双模式数据目录管理（纯 Node 内置模块，零第三方依赖）。

const http = require('http');
const fs = require('fs');
const path = require('path');
const { createLocalFileStoreHandler } = require('../scripts/local-file-store.cjs');

const HOST = '127.0.0.1';
const DEFAULT_PREFERRED_PORT = 15173;
const PORT_PROBE_SPAN = 10;
const CONFIG_FILE_NAME = 'desktop-config.json';
const PORTABLE_MARKER_FILE = 'portable.mode';

const MIME_TYPES = {
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.map': 'application/json; charset=utf-8',
};

function atomicWriteJson(filePath, value) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    '.tmp.' + process.pid + '.' + Date.now() + '.' + Math.random().toString(16).slice(2),
  );
  const buf = Buffer.from(JSON.stringify(value, null, 2), 'utf8');
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, buf);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

function loadDesktopConfig(userDataDir) {
  const defaults = { customDataDir: null, windowBounds: null };
  if (!userDataDir || typeof userDataDir !== 'string') return defaults;
  const configPath = path.join(userDataDir, CONFIG_FILE_NAME);
  if (!fs.existsSync(configPath)) return defaults;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (!raw || typeof raw !== 'object') return defaults;
    const customDataDir =
      typeof raw.customDataDir === 'string' && raw.customDataDir.trim() !== ''
        ? raw.customDataDir.trim()
        : null;
    const wb = raw.windowBounds;
    const windowBounds =
      wb &&
      typeof wb === 'object' &&
      typeof wb.width === 'number' &&
      typeof wb.height === 'number'
        ? {
            width: wb.width,
            height: wb.height,
            x: typeof wb.x === 'number' ? wb.x : undefined,
            y: typeof wb.y === 'number' ? wb.y : undefined,
            maximized: wb.maximized === true,
          }
        : null;
    return { customDataDir, windowBounds };
  } catch {
    return defaults;
  }
}

function saveDesktopConfig(userDataDir, patch) {
  const current = loadDesktopConfig(userDataDir);
  const next = {
    customDataDir:
      Object.prototype.hasOwnProperty.call(patch, 'customDataDir')
        ? patch.customDataDir
        : current.customDataDir,
    windowBounds:
      Object.prototype.hasOwnProperty.call(patch, 'windowBounds')
        ? patch.windowBounds
        : current.windowBounds,
  };
  atomicWriteJson(path.join(userDataDir, CONFIG_FILE_NAME), next);
  return next;
}

function tryEnsureWritableDir(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probeFile = path.join(
      dirPath,
      '.write-probe-' + process.pid + '-' + Math.random().toString(16).slice(2),
    );
    fs.writeFileSync(probeFile, 'ok', 'utf8');
    fs.unlinkSync(probeFile);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

/**
 * 解析桌面版数据目录，兼顾“本机固定目录 / 自定义 D 盘目录 / U 盘便携同级目录 / 工作区开发”：
 * 1. 环境变量 LEXIDECK_DATA_DIR（显式指定时最高优先）
 * 2. 用户在「数据与备份」菜单中自定义的目录（若外接盘未插入不可写，记录告警并安全回退）
 * 3. 开发工作区模式（!isPackaged）→ <workspaceDir>/lexideck-data
 * 4. 便携绿色模式（exe 同级存在 portable.mode 或已有 data 文件夹，且可写）→ <exeDir>/data
 * 5. 系统用户数据目录回退（如安装在只读 Program Files 下）→ <userDataDir>/data
 */
function resolveDataDir(options) {
  const envDataDir = typeof options.envDataDir === 'string' ? options.envDataDir.trim() : '';
  const customDataDir =
    typeof options.customDataDir === 'string' ? options.customDataDir.trim() : '';
  const isPackaged = Boolean(options.isPackaged);
  const exeDir = options.exeDir;
  const workspaceDir = options.workspaceDir;
  const userDataDir = options.userDataDir;

  if (envDataDir !== '') {
    const resolved = path.resolve(envDataDir);
    tryEnsureWritableDir(resolved);
    return { dataDir: resolved, mode: 'env', fallbackWarning: null };
  }

  let fallbackWarning = null;
  if (customDataDir !== '') {
    const resolvedCustom = path.resolve(customDataDir);
    const check = tryEnsureWritableDir(resolvedCustom);
    if (check.ok) {
      return { dataDir: resolvedCustom, mode: 'custom', fallbackWarning: null };
    }
    fallbackWarning =
      '自定义数据目录当前不可访问（' +
      resolvedCustom +
      '）：' +
      check.error +
      '。已临时回退到默认数据目录。';
  }

  if (!isPackaged && workspaceDir) {
    const wsData = path.join(workspaceDir, 'lexideck-data');
    tryEnsureWritableDir(wsData);
    return { dataDir: wsData, mode: 'workspace', fallbackWarning };
  }

  if (exeDir) {
    const portableFlag = path.join(exeDir, PORTABLE_MARKER_FILE);
    const siblingData = path.join(exeDir, 'data');
    if (fs.existsSync(portableFlag) || fs.existsSync(siblingData)) {
      const check = tryEnsureWritableDir(siblingData);
      if (check.ok) {
        return { dataDir: siblingData, mode: 'portable', fallbackWarning };
      }
    }
  }

  const userDefault = path.join(userDataDir, 'data');
  tryEnsureWritableDir(userDefault);
  return { dataDir: userDefault, mode: 'user-data', fallbackWarning };
}

/**
 * 将现有数据目录安全拷贝到新的空目录（切换数据目录时可选迁移）。
 * 若目标目录已存在 store.json，则拒绝覆盖，防止误抹掉已有资料。
 */
function copyDataDirToEmptyTarget(sourceDir, targetDir) {
  const srcResolved = path.resolve(sourceDir);
  const dstResolved = path.resolve(targetDir);
  if (srcResolved.toLowerCase() === dstResolved.toLowerCase()) {
    return { copied: false, reason: 'same-dir' };
  }
  const dstStore = path.join(dstResolved, 'store.json');
  if (fs.existsSync(dstStore)) {
    return { copied: false, reason: 'target-has-store' };
  }
  const srcStore = path.join(srcResolved, 'store.json');
  if (!fs.existsSync(srcStore)) {
    fs.mkdirSync(dstResolved, { recursive: true });
    return { copied: false, reason: 'source-empty' };
  }
  fs.mkdirSync(dstResolved, { recursive: true });
  fs.copyFileSync(srcStore, dstStore);
  for (const subName of ['media', 'snapshots']) {
    const srcSub = path.join(srcResolved, subName);
    if (fs.existsSync(srcSub) && fs.statSync(srcSub).isDirectory()) {
      fs.cpSync(srcSub, path.join(dstResolved, subName), { recursive: true, force: false });
    }
  }
  return { copied: true, reason: 'migrated' };
}

function resolveRequestPath(appRoot, requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.indexOf('\0') !== -1) return null;
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const resolved = path.resolve(appRoot, '.' + pathname);
  const rootWithSep = appRoot.endsWith(path.sep) ? appRoot : appRoot + path.sep;
  if (resolved !== appRoot && resolved.indexOf(rootWithSep) !== 0) return null;
  return resolved;
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function sendFile(filePath, res, headOnly) {
  fs.stat(filePath, (statErr, stat) => {
    if (statErr || !stat.isFile()) {
      sendText(res, 404, 'Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    if (headOnly) {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      res.destroy();
    });
    stream.pipe(res);
  });
}

function listenOnPort(server, host, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

/**
 * 启动内置本地 HTTP + 文件库服务。
 * 支持运行时热切换 dataDir（无需重启整个桌面进程，切换后刷新页面即可生效）。
 */
async function startDesktopServer(options) {
  const appRoot = path.resolve(options.appRoot);
  const host = options.host || HOST;
  const preferredPort =
    typeof options.preferredPort === 'number' ? options.preferredPort : DEFAULT_PREFERRED_PORT;

  let activeDataDir = path.resolve(options.dataDir);
  let fileStore = createLocalFileStoreHandler({ dataDir: activeDataDir });

  const server = http.createServer((req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.indexOf('/api/local-store') === 0) {
      fileStore
        .handle(req, res)
        .then((handled) => {
          if (!handled) sendText(res, 404, 'Not Found');
        })
        .catch((err) => {
          sendText(res, 500, err && err.message ? err.message : 'Internal Server Error');
        });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method Not Allowed');
      return;
    }
    const filePath = resolveRequestPath(appRoot, reqUrl);
    if (filePath === null) {
      sendText(res, 400, 'Bad Request');
      return;
    }
    const headOnly = req.method === 'HEAD';
    fs.stat(filePath, (err, stat) => {
      if (!err && stat.isFile()) {
        sendFile(filePath, res, headOnly);
        return;
      }
      if (path.extname(filePath) === '') {
        sendFile(path.join(appRoot, 'index.html'), res, headOnly);
        return;
      }
      sendText(res, 404, 'Not Found');
    });
  });

  const candidates = [];
  if (preferredPort > 0) {
    for (let i = 0; i < PORT_PROBE_SPAN; i += 1) {
      candidates.push(preferredPort + i);
    }
  }
  candidates.push(0);

  let boundPort = null;
  let lastErr = null;
  for (const candidate of candidates) {
    try {
      boundPort = await listenOnPort(server, host, candidate);
      break;
    } catch (err) {
      lastErr = err;
      if (!err || err.code !== 'EADDRINUSE') {
        throw err;
      }
    }
  }
  if (boundPort === null) {
    throw lastErr || new Error('无法绑定本地桌面服务端口');
  }

  const url = 'http://' + host + ':' + boundPort + '/';

  return {
    url,
    port: boundPort,
    getDataDir() {
      return activeDataDir;
    },
    switchDataDir(nextDataDir) {
      const resolved = path.resolve(nextDataDir);
      fs.mkdirSync(resolved, { recursive: true });
      activeDataDir = resolved;
      fileStore = createLocalFileStoreHandler({ dataDir: activeDataDir });
      return activeDataDir;
    },
    triggerManualSnapshot(reason) {
      return new Promise((resolve, reject) => {
        const body = Buffer.from(JSON.stringify({ reason: reason || 'manual' }), 'utf8');
        const req = http.request(
          {
            hostname: host,
            port: boundPort,
            path: '/api/local-store/snapshot',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': body.length,
            },
          },
          (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
              const text = Buffer.concat(chunks).toString('utf8');
              if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                try {
                  resolve(JSON.parse(text));
                } catch {
                  resolve({ ok: true });
                }
              } else {
                reject(new Error('创建快照失败（HTTP ' + res.statusCode + '）：' + text));
              }
            });
          },
        );
        req.on('error', reject);
        req.write(body);
        req.end();
      });
    },
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}

module.exports = {
  PORTABLE_MARKER_FILE,
  CONFIG_FILE_NAME,
  loadDesktopConfig,
  saveDesktopConfig,
  resolveDataDir,
  copyDataDirToEmptyTarget,
  startDesktopServer,
};
