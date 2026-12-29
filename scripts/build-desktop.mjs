#!/usr/bin/env node
// 试题工坊 Windows 桌面版（Electron）一键打包与无损更新构建脚本。
// 用法：npm run build:desktop
// 产物：
//   1. release/试题工坊-Windows/               （自用 / U 盘便携目录：保留已有 data，首次构建自动迁入既有数据）
//   2. release/试题工坊-Windows-分享给同事.zip  （纯净分享与覆盖升级包：不含个人 data，解压覆盖不丢数据）

import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, '..');
const distDir = path.join(projectRoot, 'dist');
const electronModuleDir = path.join(projectRoot, 'node_modules', 'electron');
const electronDistDir = path.join(electronModuleDir, 'dist');
const releaseDir = path.join(projectRoot, 'release');
const stagingRoot = path.join(releaseDir, '.staging-desktop');
const APP_FOLDER_NAME = '试题工坊-Windows';
const APP_EXE_NAME = '试题工坊.exe';
const stagingAppDir = path.join(stagingRoot, APP_FOLDER_NAME);
const personalOutDir = path.join(releaseDir, APP_FOLDER_NAME);
const shareZipPath = path.join(releaseDir, '试题工坊-Windows-分享给同事.zip');

const { generateAppPng, generateAppIco } = require('../electron/icon-gen.cjs');
const { copyDataDirToEmptyTarget } = require('../electron/desktop-server.cjs');
const { upgradeDesktopDirectory } = require('./desktop-upgrader.cjs');

const KEEP_LOCALES = new Set(['zh-CN.pak', 'zh-TW.pak', 'en-US.pak', 'en-GB.pak']);

async function ensureElectronBinary() {
  const exePath = path.join(electronDistDir, 'electron.exe');
  const pathTxt = path.join(electronModuleDir, 'path.txt');
  if (fs.existsSync(exePath)) {
    if (!fs.existsSync(pathTxt)) {
      fs.writeFileSync(pathTxt, 'electron.exe', 'utf8');
    }
    return;
  }
  console.log('[build:desktop] 正在准备 Electron Windows 运行时二进制文件…');
  if (!fs.existsSync(path.join(electronModuleDir, 'package.json'))) {
    throw new Error('未找到 node_modules/electron，请先执行 npm install');
  }
  if (!process.env.ELECTRON_MIRROR) {
    process.env.ELECTRON_MIRROR = 'https://cdn.npmmirror.com/binaries/electron/';
  }
  const { downloadArtifact } = require('@electron/get');
  const electronPkg = require('../node_modules/electron/package.json');
  const checksums = require('../node_modules/electron/checksums.json');
  const zipPath = await downloadArtifact({
    version: electronPkg.version,
    artifactName: 'electron',
    checksums,
    platform: 'win32',
    arch: process.arch === 'arm64' ? 'arm64' : 'x64',
  });
  fs.rmSync(electronDistDir, { recursive: true, force: true });
  fs.mkdirSync(electronDistDir, { recursive: true });
  const winTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  if (fs.existsSync(winTar)) {
    execFileSync(winTar, ['-xf', zipPath, '-C', electronDistDir], { stdio: 'inherit' });
  } else {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${electronDistDir.replace(/'/g, "''")}' -Force`,
      ],
      { stdio: 'inherit' },
    );
  }
  fs.writeFileSync(pathTxt, 'electron.exe', 'utf8');
  if (!fs.existsSync(exePath)) {
    throw new Error('Electron 运行时解压失败，未找到 electron.exe');
  }
}

function buildShortcutBatContent() {
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'cd /d "%~dp0"',
    'set "APP_DIR=%~dp0"',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$appDir = $env:APP_DIR.TrimEnd(\'\\\'); $exe = Join-Path $appDir \'试题工坊.exe\'; $ico = Join-Path $appDir \'resources\\app\\electron\\icon.ico\'; $desktop = [Environment]::GetFolderPath(\'Desktop\'); $lnkPath = Join-Path $desktop \'试题工坊.lnk\'; $ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut($lnkPath); $sc.TargetPath = $exe; $sc.WorkingDirectory = $appDir; if (Test-Path $ico) { $sc.IconLocation = $ico }; $sc.Description = \'试题工坊 — 中学英语讲评与长期学情记忆工作台\'; $sc.Save()"',
    'if errorlevel 1 (',
    '  echo 创建桌面快捷方式失败，你也可以直接右键 试题工坊.exe 选择“发送到 -> 桌面快捷方式”。',
    '  pause',
    '  exit /b 1',
    ')',
    'echo 已在桌面生成「试题工坊」快捷方式！现在可以直接双击桌面图标打开软件。',
    'timeout /t 3 >nul',
  ];
  return lines.join('\r\n') + '\r\n';
}

function buildGuideText(version) {
  const lines = [
    `试题工坊 v${version} Windows 桌面版 — 使用、数据与无损升级说明`,
    '',
    '一、如何启动（零黑框、免安装、断网可用）',
    '1. 直接双击文件夹内的「试题工坊.exe」即可打开独立桌面软件（无需浏览器，也不会弹出黑色命令行窗口）。',
    '2. 在个人固定电脑上，可双击一次「创建桌面快捷方式.bat」，以后直接在桌面双击「试题工坊」图标启动。',
    '3. 放入 U 盘带去教室时，在教室希沃/鸿合大屏上直接打开 U 盘双击「试题工坊.exe」即可上课；下课关闭软件窗口后即可安全拔出 U 盘。',
    '',
    '二、我的教学数据存在哪里？安全吗？',
    '1. 默认情况下，全部班级、试卷、学情记忆、听力音频与自动快照均实时保存在本文件夹下的「data」目录中。',
    '   - 即使教室电脑有冰点还原或清理缓存，U 盘 data 目录的数据也不会丢失。',
    '2. 在你自己的固定电脑上，也可以点击软件顶部菜单「数据与备份 -> 切换数据存放位置…」，把数据目录指定到 D 盘独立文件夹（如 D:\\教学资料\\试题工坊数据），重装系统或替换软件文件夹都不受影响。',
    '3. 点击顶部菜单「数据与备份 -> 打开当前数据文件夹…」可随时查看数据与 snapshots 自动历史快照。',
    '4. 个人配置的 AI API Key 与本机字号仅保存在当前电脑系统中，不会写入 data 文件夹或分享包，发给同事或插教室电脑绝不泄露 Key。',
    '',
    '三、以后软件有新版本时，怎么更新才不丢数据？',
    '【核心原则】程序与数据完全分离——升级时只替换程序文件，保留 data 文件夹即可！',
    '1. 收到新版「试题工坊-Windows-分享给同事.zip」时：',
    '   直接将压缩包解压到你现有的「试题工坊-Windows」文件夹中，选择“替换目标中的文件”。',
    '   （分享压缩包内不含 data 文件夹，因此覆盖解压只会升级程序壳，你原有的 data 数据 100% 原封不动！）',
    '2. 开发电脑本机升级其他位置（如 U 盘或 D 盘副本）时：',
    '   双击项目根目录的「升级其他位置的桌面版（保留数据）.bat」，选择目标文件夹即可自动备份快照并完成无损升级。',
    '',
    '四、开发电脑 / 办公电脑 ↔ 教室大屏快速带课的两种方式',
    '1. 微信传单课随身包：在资料库点试卷卡片上的「随身包」图标（或顶栏「同步 / 带课」），导出轻量 .zip 发微信；到教室直接把 .zip 拖进软件窗口即可合并开讲。',
    '2. U 盘直插：把整个 试题工坊-Windows 放进 U 盘，备课和教室大屏直接双击同一个 试题工坊.exe。',
    '',
  ];
  return '\uFEFF' + lines.join('\r\n');
}

function createZipArchive(sourceParentDir, folderName, outZipPath) {
  if (fs.existsSync(outZipPath)) {
    fs.rmSync(outZipPath, { force: true });
  }
  const winTar =
    process.platform === 'win32'
      ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
      : 'tar';
  if (process.platform !== 'win32' || fs.existsSync(winTar)) {
    try {
      execFileSync(winTar, ['-a', '-c', '-f', outZipPath, '-C', sourceParentDir, folderName], {
        stdio: 'inherit',
      });
      if (fs.existsSync(outZipPath)) return;
    } catch {
      // 回退到 PowerShell Compress-Archive
    }
  }
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Compress-Archive -Path (Join-Path '${sourceParentDir.replace(/'/g, "''")}' '${folderName}') -DestinationPath '${outZipPath.replace(/'/g, "''")}' -Force`,
    ],
    { stdio: 'inherit' },
  );
}

// --- 主流程 ---

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[build:desktop] 未找到 dist/index.html，请先运行 npm run build。');
  process.exit(1);
}

await ensureElectronBinary();

const rootPkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const appVersion = rootPkg.version || '2.0.0';

// 1. 生成图标文件
const iconPngPath = path.join(projectRoot, 'electron', 'icon.png');
const iconIcoPath = path.join(projectRoot, 'electron', 'icon.ico');
fs.writeFileSync(iconPngPath, generateAppPng(256));
fs.writeFileSync(iconIcoPath, generateAppIco());

// 2. 组装纯净程序壳 staging 目录（不含任何个人 data）
fs.rmSync(stagingRoot, { recursive: true, force: true });
fs.mkdirSync(stagingAppDir, { recursive: true });

fs.cpSync(electronDistDir, stagingAppDir, { recursive: true, force: true });

fs.rmSync(path.join(stagingAppDir, 'resources', 'default_app.asar'), { force: true });
fs.renameSync(
  path.join(stagingAppDir, 'electron.exe'),
  path.join(stagingAppDir, APP_EXE_NAME),
);

const localesDir = path.join(stagingAppDir, 'locales');
if (fs.existsSync(localesDir)) {
  for (const file of fs.readdirSync(localesDir)) {
    if (!KEEP_LOCALES.has(file)) {
      fs.rmSync(path.join(localesDir, file), { force: true });
    }
  }
}

const appPayloadDir = path.join(stagingAppDir, 'resources', 'app');
fs.mkdirSync(path.join(appPayloadDir, 'electron'), { recursive: true });
fs.mkdirSync(path.join(appPayloadDir, 'scripts'), { recursive: true });

fs.writeFileSync(
  path.join(appPayloadDir, 'package.json'),
  JSON.stringify(
    {
      name: 'shiti-gongfang',
      productName: '试题工坊',
      version: appVersion,
      description: rootPkg.description || '试题工坊 — 中学英语讲评与长期学情记忆工作台',
      main: 'electron/main.cjs',
      private: true,
    },
    null,
    2,
  ) + '\n',
  'utf8',
);

fs.cpSync(distDir, path.join(appPayloadDir, 'dist'), { recursive: true, force: true });
fs.copyFileSync(
  path.join(projectRoot, 'scripts', 'local-file-store.cjs'),
  path.join(appPayloadDir, 'scripts', 'local-file-store.cjs'),
);
for (const fileName of ['main.cjs', 'desktop-server.cjs', 'icon.ico', 'icon.png']) {
  fs.copyFileSync(
    path.join(projectRoot, 'electron', fileName),
    path.join(appPayloadDir, 'electron', fileName),
  );
}

fs.writeFileSync(
  path.join(stagingAppDir, 'portable.mode'),
  'ShitiGongfang Portable Desktop Mode (data stored in ./data)\r\n',
  'utf8',
);
fs.writeFileSync(
  path.join(stagingAppDir, '创建桌面快捷方式.bat'),
  buildShortcutBatContent(),
  'utf8',
);
fs.writeFileSync(
  path.join(stagingAppDir, '使用与升级说明.txt'),
  buildGuideText(appVersion),
  'utf8',
);

// 3. 无损同步到自用目录 release/试题工坊-Windows（保留已有 data，首次构建自动迁入既有数据）
const hadExistingPersonalStore = fs.existsSync(
  path.join(personalOutDir, 'data', 'store.json'),
);
const upgradeResult = upgradeDesktopDirectory({
  sourceAppDir: stagingAppDir,
  targetDir: personalOutDir,
});

const legacyReleaseDataDir = path.join(releaseDir, 'LexiDeck-Windows', 'data');
const workspaceDataDir = path.join(projectRoot, 'lexideck-data');
let migratedSourceLabel = null;
if (!hadExistingPersonalStore) {
  if (fs.existsSync(path.join(legacyReleaseDataDir, 'store.json'))) {
    const res = copyDataDirToEmptyTarget(legacyReleaseDataDir, path.join(personalOutDir, 'data'));
    if (res.copied) migratedSourceLabel = 'release/LexiDeck-Windows/data';
  } else if (fs.existsSync(path.join(workspaceDataDir, 'store.json'))) {
    const res = copyDataDirToEmptyTarget(workspaceDataDir, path.join(personalOutDir, 'data'));
    if (res.copied) migratedSourceLabel = 'lexideck-data';
  }
}

// 4. 生成发给同事 / 覆盖升级用的纯净压缩包（不含 data 目录）
console.log('[build:desktop] 正在打包纯净分享压缩包…');
createZipArchive(stagingRoot, APP_FOLDER_NAME, shareZipPath);

// 5. 清理临时目录
fs.rmSync(stagingRoot, { recursive: true, force: true });

console.log('');
console.log('============================================================');
console.log(`[build:desktop] 试题工坊 v${appVersion} Windows 桌面版构建完成！`);
console.log(`1. 自用/U盘桌面软件目录：${personalOutDir}`);
if (migratedSourceLabel) {
  console.log(`   -> 首次构建：已自动将 ${migratedSourceLabel} 的全部资料与音频迁入该目录 data/！`);
} else if (upgradeResult.snapshotPath) {
  console.log(`   -> 无损更新：已保留原有 data/ 数据，并自动创建升级前快照：${upgradeResult.snapshotPath}`);
} else {
  console.log('   -> 已保留原有 data/ 目录。');
}
console.log(`2. 发给同事/覆盖升级纯净包：${shareZipPath}`);
console.log('   -> 不含任何个人教学数据或 API Key，同事解压即用；日后解压覆盖即可无损升级。');
console.log('============================================================');
