#!/usr/bin/env node
// 将最新构建好的 release/试题工坊-Windows 程序壳无损升级到任意目标目录（如 D 盘固定目录或 U 盘目录）。
// 用法：node scripts/upgrade-desktop-cli.mjs "<目标文件夹路径>"

import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, '..');
const sourceAppDir = path.join(projectRoot, 'release', '试题工坊-Windows');
const { APP_EXE_NAME, upgradeDesktopDirectory } = require('./desktop-upgrader.cjs');

function pickFolderDialogOnWindows() {
  if (process.platform !== 'win32') return '';
  const psScript = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog',
    '$dlg.Description = "请选择要升级的 试题工坊-Windows 文件夹（如 D 盘或 U 盘目录，data 数据将完整保留）"',
    '$dlg.ShowNewFolderButton = $false',
    'if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Write-Output $dlg.SelectedPath }',
  ].join('; ');
  const stdout = execFileSync(
    'powershell',
    ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
    { encoding: 'utf8' },
  );
  return stdout.trim();
}

if (!fs.existsSync(path.join(sourceAppDir, APP_EXE_NAME))) {
  console.error(`未找到已构建的桌面程序（release/试题工坊-Windows/${APP_EXE_NAME}）。`);
  console.error('请先双击「一键打包桌面版.bat」或运行 npm run build:desktop。');
  process.exit(1);
}

let targetArg = (process.argv[2] || '').trim();
if (!targetArg) {
  console.log('请在弹出的窗口中选择你要升级的「试题工坊-Windows」文件夹（例如 D 盘或 U 盘中的目录）…');
  targetArg = pickFolderDialogOnWindows();
}

if (!targetArg) {
  console.log('已取消选择，未执行任何操作。');
  process.exit(0);
}

const result = upgradeDesktopDirectory({
  sourceAppDir,
  targetDir: targetArg,
});

console.log('');
console.log('============================================================');
console.log('无损升级完成！');
console.log('目标目录：' + result.targetDir);
if (result.snapshotPath) {
  console.log('升级前自动备份快照：' + result.snapshotPath);
}
console.log('原有 data/ 中的班级、试卷、学情与听力音频均完整保留。');
console.log('============================================================');
