#!/usr/bin/env node
// LexiDeck U 盘绿色免安装便携版打包脚本（零第三方依赖）。
// 用法：npm run build:usb
// 输出：release/LexiDeck-USB/（每次清空重建）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, '..');
const distDir = path.join(projectRoot, 'dist');
const releaseDir = path.join(projectRoot, 'release');
const outDir = path.join(releaseDir, 'LexiDeck-USB');
const runtimeDir = path.join(outDir, 'runtime');
const appDir = path.join(runtimeDir, 'app');
const backupDir = path.join(outDir, '备份放这里');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[build:usb] 未找到 dist/index.html，请先运行 npm run build 生成构建产物。');
  process.exit(1);
}

// 1. 清空并重建 release/LexiDeck-USB
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(runtimeDir, { recursive: true });
// U 盘明文文件库目录（不再将脆弱的 Chromium browser-data 放进 U 盘）。
fs.mkdirSync(path.join(outDir, 'data'), { recursive: true });

// 2. 复制构建产物 dist/ → runtime/app/ 以及本地文件库模块 → runtime/local-file-store.cjs
fs.cpSync(distDir, appDir, { recursive: true, force: true });
fs.copyFileSync(
  path.join(scriptDir, 'local-file-store.cjs'),
  path.join(runtimeDir, 'local-file-store.cjs'),
);

// 3. 复制当前 Node 可执行文件 → runtime/node.exe
const nodeExePath = path.join(runtimeDir, 'node.exe');
fs.copyFileSync(process.execPath, nodeExePath);

// 4. 生成零依赖静态服务器 runtime/server.cjs
const serverSource = String.raw`'use strict';

// LexiDeck U 盘版静态服务器 + 本地文件库：仅使用 Node 内置模块。
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');
const { createLocalFileStoreHandler } = require('./local-file-store.cjs');

const HOST = '127.0.0.1';
const PORT = 5173;
const APP_URL = 'http://localhost:5173/';
const APP_ROOT = path.join(__dirname, 'app');
const USB_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.LEXIDECK_DATA_DIR || path.join(USB_ROOT, 'data');
const UNPLUG_HINT = '【重要】数据实时保存在 U 盘 data 文件夹；下课关闭本黑框并等待 2 秒后即可安全拔盘！';

const fileStore = createLocalFileStoreHandler({ dataDir: DATA_DIR });

// .mjs 必须返回 application/javascript，否则 PDF Worker（module worker）无法加载。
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
  '.map': 'application/json; charset=utf-8',
};

function findBrowser() {
  if (process.platform !== 'win32') return null;
  const localAppData = process.env.LOCALAPPDATA || '';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const candidates = [
    path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    localAppData ? path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe') : null,
  ];
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function openDefaultBrowser() {
  if (process.platform === 'win32') {
    exec('start "" "' + APP_URL + '"', { windowsHide: true }, function () {});
  } else if (process.platform === 'darwin') {
    exec('open "' + APP_URL + '"', function () {});
  } else {
    exec('xdg-open "' + APP_URL + '"', function () {});
  }
}

function openBrowser() {
  if (process.platform !== 'win32') {
    openDefaultBrowser();
    return;
  }
  const browserExe = findBrowser();
  if (!browserExe) {
    openDefaultBrowser();
    return;
  }
  console.log('已检测到浏览器：' + browserExe);
  console.log('本地文件库目录：' + DATA_DIR);
  try {
    const child = spawn(browserExe, [APP_URL], { detached: true, stdio: 'ignore' });
    child.on('error', function () {
      openDefaultBrowser();
    });
    child.unref();
  } catch (err) {
    openDefaultBrowser();
  }
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function resolveRequestPath(requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  } catch (err) {
    return null;
  }
  if (pathname.indexOf('\0') !== -1) return null;
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  // 将请求路径解析到 APP_ROOT 内，并校验结果仍位于根目录之下，防止路径穿越。
  const resolved = path.resolve(APP_ROOT, '.' + pathname);
  const rootWithSep = APP_ROOT.endsWith(path.sep) ? APP_ROOT : APP_ROOT + path.sep;
  if (resolved !== APP_ROOT && resolved.indexOf(rootWithSep) !== 0) return null;
  return resolved;
}

function sendFile(filePath, res, headOnly) {
  fs.stat(filePath, function (statErr, stat) {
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
    stream.on('error', function () {
      res.destroy();
    });
    stream.pipe(res);
  });
}

const server = http.createServer(function (req, res) {
  const reqUrl = req.url || '/';
  if (reqUrl.indexOf('/api/local-store') === 0) {
    fileStore
      .handle(req, res)
      .then(function (handled) {
        if (!handled) sendText(res, 404, 'Not Found');
      })
      .catch(function (err) {
        sendText(res, 500, err && err.message ? err.message : 'Internal Server Error');
      });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed');
    return;
  }
  const filePath = resolveRequestPath(reqUrl);
  if (filePath === null) {
    sendText(res, 400, 'Bad Request');
    return;
  }
  const headOnly = req.method === 'HEAD';
  fs.stat(filePath, function (err, stat) {
    if (!err && stat.isFile()) {
      sendFile(filePath, res, headOnly);
      return;
    }
    // 无扩展名的路径视为前端路由，回退到 index.html。
    if (path.extname(filePath) === '') {
      sendFile(path.join(APP_ROOT, 'index.html'), res, headOnly);
      return;
    }
    sendText(res, 404, 'Not Found');
  });
});

server.on('error', function (err) {
  if (err && err.code === 'EADDRINUSE') {
    console.log('检测到 5173 端口已被占用，正在直接打开 LexiDeck 页面…');
    console.log(UNPLUG_HINT);
    openBrowser();
    setTimeout(function () {
      process.exit(0);
    }, 1500);
    return;
  }
  console.error('LexiDeck 启动失败：' + (err && err.message ? err.message : String(err)));
  process.exit(1);
});

server.listen(PORT, HOST, function () {
  console.log('LexiDeck 已启动，上课期间请最小化此窗口，下课直接关闭即可');
  console.log('访问地址：' + APP_URL);
  console.log(UNPLUG_HINT);
  console.log('如浏览器没有自动打开，请手动在浏览器中访问上面的地址。');
  openBrowser();
});
`;
fs.writeFileSync(path.join(runtimeDir, 'server.cjs'), serverSource, 'utf8');

// 5. 生成双击启动脚本（UTF-8 无 BOM + CRLF）
const batLines = [
  '@echo off',
  'chcp 65001 >nul',
  'cd /d "%~dp0"',
  'title LexiDeck 课堂服务（上课期间请最小化，勿关闭）',
  '"%~dp0runtime\\node.exe" "%~dp0runtime\\server.cjs"',
  'if errorlevel 1 (',
  '  echo.',
  '  echo LexiDeck 启动失败，请将上面的报错信息截图发给管理员排查。',
  '  echo 常见原因：5173 端口被占用、安全软件拦截 node.exe、U 盘被写保护。',
  '  pause',
  ')',
];
fs.writeFileSync(path.join(outDir, '双击启动LexiDeck.bat'), batLines.join('\r\n') + '\r\n', 'utf8');

// 6. 备份目录与教室使用说明
fs.mkdirSync(backupDir, { recursive: true });
const guideText = [
  'LexiDeck 教室使用说明（U 盘便携版 · 本地文件库架构）',
  '',
  '一、插盘即用（告别浏览器缓存丢失与拔盘损毁）',
  '1. 将 U 盘插入教室电脑，打开 U 盘中的 LexiDeck-USB 文件夹。',
  '2. 双击「双击启动LexiDeck.bat」，黑色窗口会启动本地文件库服务，并打开 http://localhost:5173/ 。',
  '3. 你的全部课堂数据（班级、资料、学情记忆、听力音频与自动快照）均实时保存在 U 盘 data 文件夹中。',
  '   即使教室电脑有冰点还原或清理浏览器缓存，数据也不会丢失；插到任意教室的 Edge/Chrome 打开都是同一份数据。',
  '4. 个人电脑与教室大屏的字号偏好各自独立保存，插同一 U 盘上课互不干扰。',
  '',
  '二、下课安全拔盘',
  '1. 关闭黑色窗口并等待至少 2 秒（确认写入已落盘）。',
  '2. 使用系统“安全删除硬件”拔出 U 盘即可。',
  '',
  '三、微信传单课随身包与定期备份',
  '1. 忘带 U 盘时，可在个人电脑资料库卡片点「随身包」图标（或顶栏「同步 / 带课」），导出轻量 .zip 发微信文件传输助手。',
  '2. 在教室直接把 .zip 拖进资料库页面，预览差异后一键合并；下课导出「今日学情回传包」发回个人电脑合并即可。',
  '3. 建议每周在「同步 / 带课」或「学情与备份」导出整库完整包 .zip，放入本 U 盘「备份放这里」文件夹并留存一份在个人电脑。',
  '4. 备份与 data 文件夹均不包含本地 API Key（API Key 仅保存在对应电脑的浏览器中）。',
  '',
  '四、日后升级软件时的注意事项',
  '- 升级软件时，切勿覆盖或删除 U 盘里的 data 文件夹！该文件夹保存着你的全部课堂数据与历史快照。',
  '- 升级时只替换 runtime、双击启动LexiDeck.bat 等程序文件，保留 data 和「备份放这里」文件夹。',
  '',
  '五、其他注意事项',
  '- 上课期间请最小化黑色窗口，不要提前关闭！',
  '- 若 5173 端口已被占用，程序会自动打开已在运行的 LexiDeck 页面后退出，无需重复启动。',
  '- U 盘中的 data 文件夹和备份 .zip 含学生学情数据，请勿上传到公开网络。',
  '',
].join('\r\n');
fs.writeFileSync(path.join(outDir, '教室使用说明.txt'), '\uFEFF' + guideText, 'utf8');

console.log('[build:usb] 便携版已生成：' + outDir);
console.log('[build:usb] runtime/app 为构建产物，runtime/node.exe 为当前 Node，runtime/server.cjs 为静态服务器。');
