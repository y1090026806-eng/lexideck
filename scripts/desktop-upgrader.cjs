'use strict';

// 试题工坊桌面版无损升级同步器（只替换程序壳，严格保护 data/ 与 备份放这里/ 目录）。

const fs = require('fs');
const path = require('path');

const APP_EXE_NAME = '试题工坊.exe';
const LEGACY_EXE_NAME = 'LexiDeck.exe';
const PROTECTED_ENTRIES = new Set(['data', '备份放这里']);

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

function isDangerousRootPath(targetPath) {
  const resolved = path.resolve(targetPath);
  const parsed = path.parse(resolved);
  return resolved === parsed.root;
}

/**
 * 若目标目录已有 data/store.json，升级前自动留存一份 before-upgrade 快照。
 */
function snapshotTargetBeforeUpgrade(targetDir, now = new Date()) {
  const dataDir = path.join(targetDir, 'data');
  const storePath = path.join(dataDir, 'store.json');
  if (!fs.existsSync(storePath)) {
    return null;
  }
  const snapshotsDir = path.join(dataDir, 'snapshots');
  fs.mkdirSync(snapshotsDir, { recursive: true });
  const snapName = 'store-' + formatStamp(now) + '-before-upgrade.json';
  const snapPath = path.join(snapshotsDir, snapName);
  fs.copyFileSync(storePath, snapPath);
  return snapPath;
}

/**
 * 将构建好的绿色桌面版源目录（sourceAppDir）无损同步到目标安装目录（targetDir）：
 * 1. 自动为目标目录现有 data/store.json 生成升级前快照；
 * 2. 仅复制/更新 sourceAppDir 中的程序文件（跳过 data 与 备份放这里）；
 * 3. 清理目标目录中旧的 resources/app 代码及旧版残留主程序名，绝不触碰 data/ 与 备份放这里/。
 */
function upgradeDesktopDirectory(options) {
  const sourceAppDir = path.resolve(options.sourceAppDir);
  const targetDir = path.resolve(options.targetDir);

  if (isDangerousRootPath(targetDir)) {
    throw new Error('拒绝写入磁盘根目录：' + targetDir);
  }
  if (sourceAppDir.toLowerCase() === targetDir.toLowerCase()) {
    throw new Error('源目录与目标目录不能相同：' + targetDir);
  }
  if (!fs.existsSync(path.join(sourceAppDir, APP_EXE_NAME))) {
    throw new Error('源目录中未找到 ' + APP_EXE_NAME + '，请先执行 npm run build:desktop');
  }

  fs.mkdirSync(targetDir, { recursive: true });
  const snapshotPath = snapshotTargetBeforeUpgrade(targetDir, options.now);

  // 先清理旧版 resources/app 及更名前残留的旧 exe（不触碰 data）
  const targetResourcesApp = path.join(targetDir, 'resources', 'app');
  if (fs.existsSync(targetResourcesApp)) {
    fs.rmSync(targetResourcesApp, { recursive: true, force: true });
  }
  const legacyExe = path.join(targetDir, LEGACY_EXE_NAME);
  if (fs.existsSync(legacyExe)) {
    fs.rmSync(legacyExe, { force: true });
  }

  const entries = fs.readdirSync(sourceAppDir, { withFileTypes: true });
  const updatedEntries = [];

  for (const entry of entries) {
    if (PROTECTED_ENTRIES.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(sourceAppDir, entry.name);
    const dstPath = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      fs.cpSync(srcPath, dstPath, { recursive: true, force: true });
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
    updatedEntries.push(entry.name);
  }

  fs.mkdirSync(path.join(targetDir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(targetDir, '备份放这里'), { recursive: true });

  return {
    targetDir,
    snapshotPath,
    updatedEntries,
  };
}

module.exports = {
  APP_EXE_NAME,
  PROTECTED_ENTRIES,
  snapshotTargetBeforeUpgrade,
  upgradeDesktopDirectory,
};
