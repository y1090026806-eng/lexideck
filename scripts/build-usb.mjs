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
// U 盘独立浏览器数据目录：纯英文路径，避免部分系统下中文路径兼容问题。
fs.mkdirSync(path.join(outDir, 'browser-data'), { recursive: true });

// 2. 复制构建产物 dist/ → runtime/app/
fs.cpSync(distDir, appDir, { recursive: true, force: true });

// 3. 复制当前 Node 可执行文件 → runtime/node.exe
const nodeExePath = path.join(runtimeDir, 'node.exe');
fs.copyFileSync(process.execPath, nodeExePath);

// 4. 生成零依赖静态服务器 runtime/server.cjs
const serverSource = String.raw`'use strict';

// LexiDeck U 盘版静态服务器：仅使用 Node 内置模块。
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec, spawn } = require('child_process');

const HOST = '127.0.0.1';
const PORT = 5173;
const APP_URL = 'http://localhost:5173/';
const APP_ROOT = path.join(__dirname, 'app');
const USB_ROOT = path.resolve(__dirname, '..');
const BROWSER_DATA_DIR = path.join(USB_ROOT, 'browser-data');
const CACHE_DIR = path.join(os.tmpdir(), 'lexideck-usb-cache');
const UNPLUG_HINT = '【重要】拔出 U 盘前，请先关闭 LexiDeck 浏览器窗口，再关闭本黑框并等待 3 秒！';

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
    console.log('================================================================');
    console.log('未检测到 Edge/Chrome，已回退系统默认浏览器，本次数据不会存在 U 盘，下课请手动导出 .zip');
    console.log('================================================================');
    openDefaultBrowser();
    return;
  }
  try {
    fs.mkdirSync(BROWSER_DATA_DIR, { recursive: true });
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  } catch (err) {}
  console.log('已检测到浏览器：' + browserExe);
  console.log('浏览器数据目录：' + BROWSER_DATA_DIR);
  try {
    const child = spawn(browserExe, [
      '--user-data-dir=' + BROWSER_DATA_DIR,
      '--disk-cache-dir=' + CACHE_DIR,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-mode',
      APP_URL,
    ], { detached: true, stdio: 'ignore' });
    child.on('error', function () {
      console.log('未检测到 Edge/Chrome，已回退系统默认浏览器，本次数据不会存在 U 盘，下课请手动导出 .zip');
      openDefaultBrowser();
    });
    child.unref();
  } catch (err) {
    console.log('未检测到 Edge/Chrome，已回退系统默认浏览器，本次数据不会存在 U 盘，下课请手动导出 .zip');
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
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed');
    return;
  }
  const filePath = resolveRequestPath(req.url || '/');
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
  'LexiDeck 教室使用说明（U 盘便携版）',
  '',
  '一、插盘即用（免每日导入导出）',
  '1. 将 U 盘插入教室电脑，打开 U 盘中的 LexiDeck 文件夹。',
  '2. 双击「双击启动LexiDeck.bat」，黑色窗口会自动检测 Edge / Chrome，并用 U 盘中的独立浏览器数据启动 http://localhost:5173/ 。',
  '3. 你的课堂数据（班级、资料、学情记忆等）保存在 U 盘 LexiDeck-USB\\browser-data 文件夹中，插到其他教室电脑也能直接接着用，无需每天导入导出。',
  '4. 网页缓存放在教室电脑临时目录（lexideck-usb-cache），以加快速度并延长 U 盘寿命。',
  '5. 若电脑未安装 Edge / Chrome，黑色窗口会给出警告并回退系统默认浏览器。此时本次数据不会存在 U 盘，下课前请务必手动导出 .zip 备份。',
  '',
  '二、下课安全拔盘（必须遵守）',
  '1. 先关闭 LexiDeck 浏览器窗口（务必确认窗口已完全关闭，不能只最小化）。',
  '2. 再关闭黑色窗口，并等待至少 3 秒。',
  '3. 上述两步完成后再拔出 U 盘，避免数据损坏或 U 盘被后台进程占用。',
  '',
  '三、每周 .zip 备份（建议）',
  '1. 每周在办公室电脑上保留一份 .zip 备份：打开 LexiDeck，进入「学情与备份」→「教学库备份」，点击「导出 .zip 备份」。',
  '2. 将下载的 .zip 文件复制到本 U 盘「备份放这里」文件夹，并同步在办公室电脑保存一份，防止 U 盘丢失或损坏。',
  '3. 需要恢复时，在「学情与备份」→「教学库备份」点击「导入 .zip 恢复」，选择备份文件，导入采用合并方式，等待提示完成后再上课。',
  '4. 备份包含班级、资料、学情记忆和音频，不包含本地 API Key。',
  '',
  '四、日后升级软件时的注意事项',
  '- 升级软件时，切勿覆盖或删除 U 盘里的 browser-data 文件夹！该文件夹保存着你的课堂浏览器数据。',
  '- 升级时只替换 runtime、双击启动LexiDeck.bat 等程序文件，保留 browser-data 和「备份放这里」文件夹。',
  '',
  '五、其他注意事项',
  '- 上课期间请最小化黑色窗口，不要提前关闭！关闭黑色窗口后网页将无法访问，课堂数据也可能无法保存。',
  '- 拔出 U 盘前，请先关闭 LexiDeck 浏览器窗口，再关闭本黑框并等待 3 秒！',
  '- 若 5173 端口已被占用，程序会自动打开已在运行的 LexiDeck 页面后退出，无需重复启动。',
  '- U 盘中的备份 .zip 含学生数据，请勿上传到公开网络或 GitHub 仓库。',
  '',
].join('\r\n');
fs.writeFileSync(path.join(outDir, '教室使用说明.txt'), '\uFEFF' + guideText, 'utf8');

console.log('[build:usb] 便携版已生成：' + outDir);
console.log('[build:usb] runtime/app 为构建产物，runtime/node.exe 为当前 Node，runtime/server.cjs 为静态服务器。');
