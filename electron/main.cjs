'use strict';

// 试题工坊 Windows 桌面版 Electron 主进程。
// 核心职责：单实例锁、内置本地文件库服务、双模式数据目录管理、原生窗口与安全无损切换菜单。

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const {
  loadDesktopConfig,
  saveDesktopConfig,
  resolveDataDir,
  copyDataDirToEmptyTarget,
  startDesktopServer,
} = require('./desktop-server.cjs');

app.setName('试题工坊');
// 使用纯 ASCII 目录存放 Chromium 渲染缓存与本机配置，避免部分老旧 Windows 显卡驱动对中文缓存路径的兼容问题。
app.setPath('userData', path.join(app.getPath('appData'), 'ShitiGongfang'));
if (process.platform === 'win32') {
  app.setAppUserModelId('com.shitigongfang.desktop');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;
let serverHandle = null;
let currentDataMode = 'portable';

function describeDataMode(mode) {
  switch (mode) {
    case 'custom':
      return '自定义固定目录（升级或覆盖程序均不受影响）';
    case 'portable':
      return '绿色便携模式（读写程序同级 data 文件夹，适合本机免安装或 U 盘随身带）';
    case 'workspace':
      return '开发工作区模式（读写项目根目录 lexideck-data）';
    case 'env':
      return '环境变量指定目录（LEXIDECK_DATA_DIR）';
    default:
      return '系统用户数据目录（AppData\\Roaming\\ShitiGongfang\\data）';
  }
}

function resolveIconPath() {
  const icoPath = path.join(__dirname, 'icon.ico');
  if (fs.existsSync(icoPath)) return icoPath;
  const pngPath = path.join(__dirname, 'icon.png');
  if (fs.existsSync(pngPath)) return pngPath;
  const genPath = path.join(__dirname, 'icon-gen.cjs');
  if (fs.existsSync(genPath)) {
    try {
      const { generateAppIco } = require(genPath);
      fs.writeFileSync(icoPath, generateAppIco());
      return icoPath;
    } catch {
      // Ignore icon generation failure in restricted dirs.
    }
  }
  return undefined;
}

async function handleSwitchDataDir() {
  if (!mainWindow || !serverHandle) return;
  const userDataDir = app.getPath('userData');
  const currentDir = serverHandle.getDataDir();

  const picked = await dialog.showOpenDialog(mainWindow, {
    title: '选择「试题工坊」数据存放文件夹（建议放在 D 盘独立目录）',
    defaultPath: currentDir,
    buttonLabel: '使用此文件夹',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) {
    return;
  }

  const targetDir = path.resolve(picked.filePaths[0]);
  if (targetDir.toLowerCase() === currentDir.toLowerCase()) {
    await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '无需切换',
      message: '所选文件夹已经是当前正在使用的数据目录。',
      detail: targetDir,
    });
    return;
  }

  const targetHasStore = fs.existsSync(path.join(targetDir, 'store.json'));
  const currentHasStore = fs.existsSync(path.join(currentDir, 'store.json'));

  if (targetHasStore) {
    const confirmExisting = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: '检测到已有数据',
      message: '所选文件夹中已存在试题工坊数据（store.json）。',
      detail:
        '目标路径：' +
        targetDir +
        '\n\n切换后将直接加载该文件夹内的班级、试卷与音频（原目录的数据仍安全保留在原处，不会被删除）。是否立即切换？',
      buttons: ['立即切换并加载', '取消'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (confirmExisting.response !== 0) return;
  } else if (currentHasStore) {
    const migrateChoice = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: '迁移现有数据到新位置',
      message: '是否将当前全部资料、班级学情和听力音频一并复制到新文件夹？',
      detail: '原目录：' + currentDir + '\n新目录：' + targetDir,
      buttons: ['复制当前数据并切换（推荐）', '仅切换为空白库', '取消'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (migrateChoice.response === 2) return;
    if (migrateChoice.response === 0) {
      try {
        copyDataDirToEmptyTarget(currentDir, targetDir);
      } catch (err) {
        await dialog.showMessageBox(mainWindow, {
          type: 'error',
          title: '复制数据失败',
          message: '无法将数据复制到目标文件夹，未执行目录切换。',
          detail: err && err.message ? err.message : String(err),
        });
        return;
      }
    }
  }

  try {
    saveDesktopConfig(userDataDir, { customDataDir: targetDir });
    serverHandle.switchDataDir(targetDir);
    currentDataMode = 'custom';
    buildAppMenu();
    mainWindow.webContents.reload();
    await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '数据目录已切换',
      message: '已成功切换数据存放位置！以后软件升级不会影响此文件夹。',
      detail: '当前数据目录：' + targetDir,
    });
  } catch (err) {
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: '切换失败',
      message: '无法切换到所选数据目录。',
      detail: err && err.message ? err.message : String(err),
    });
  }
}

async function handleResetDefaultDataDir() {
  if (!mainWindow || !serverHandle) return;
  const userDataDir = app.getPath('userData');
  saveDesktopConfig(userDataDir, { customDataDir: null });
  const resolved = resolveDataDir({
    envDataDir: process.env.LEXIDECK_DATA_DIR,
    customDataDir: null,
    isPackaged: app.isPackaged,
    exeDir: path.dirname(process.execPath),
    workspaceDir: path.resolve(__dirname, '..'),
    userDataDir,
  });
  serverHandle.switchDataDir(resolved.dataDir);
  currentDataMode = resolved.mode;
  buildAppMenu();
  mainWindow.webContents.reload();
  await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: '已恢复默认数据目录',
    message: '已切回默认数据位置（之前自定义目录中的文件仍原样保留）。',
    detail: '当前数据目录：' + resolved.dataDir,
  });
}

async function handleManualSnapshot() {
  if (!mainWindow || !serverHandle) return;
  try {
    await serverHandle.triggerManualSnapshot('manual');
    const snapDir = path.join(serverHandle.getDataDir(), 'snapshots');
    await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '快照已创建',
      message: '已生成最新本地安全快照！',
      detail: '快照目录：' + snapDir,
    });
  } catch (err) {
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: '快照创建失败',
      message: err && err.message ? err.message : String(err),
    });
  }
}

async function handleAboutDialog() {
  if (!mainWindow || !serverHandle) return;
  const dataDir = serverHandle.getDataDir();
  await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: '关于「试题工坊」桌面版与升级说明',
    message: '试题工坊 v' + app.getVersion() + '（Windows 本地桌面版）',
    detail: [
      '【当前数据模式】' + describeDataMode(currentDataMode),
      '【当前数据目录】' + dataDir,
      '',
      '【如何无损更新软件】',
      '1. 程序与数据已完全分离，你的试卷、听力音频和学情全部在上面的数据目录中。',
      '2. 开发电脑更新：运行「一键打包桌面版.bat」（或 npm run build:desktop），只会更新程序壳，自动保留已有 data 数据。',
      '3. 办公电脑 / 教室 / U盘更新：将新版「试题工坊-Windows-分享给同事.zip」直接解压覆盖到旧软件文件夹即可（压缩包内不含 data，不会覆盖任何用户数据）。',
    ].join('\n'),
  });
}

function buildAppMenu() {
  const template = [
    {
      label: '数据与备份(&D)',
      submenu: [
        {
          label: '打开当前数据文件夹…',
          click: () => {
            if (serverHandle) {
              void shell.openPath(serverHandle.getDataDir());
            }
          },
        },
        {
          label: '立即创建本地安全快照',
          click: () => {
            void handleManualSnapshot();
          },
        },
        { type: 'separator' },
        {
          label: '切换数据存放位置（如改到 D 盘固定目录）…',
          click: () => {
            void handleSwitchDataDir();
          },
        },
        {
          label: '恢复默认数据位置',
          enabled: currentDataMode === 'custom',
          click: () => {
            void handleResetDefaultDataDir();
          },
        },
        { type: 'separator' },
        {
          label: '退出试题工坊',
          role: 'quit',
        },
      ],
    },
    {
      label: '课堂与显示(&V)',
      submenu: [
        {
          label: '全屏上课 / 退出全屏',
          accelerator: 'F11',
          click: () => {
            if (mainWindow) {
              mainWindow.setFullScreen(!mainWindow.isFullScreen());
            }
          },
        },
        {
          label: '打印当前页 / 存为 PDF',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow) {
              void mainWindow.webContents.executeJavaScript('window.print()');
            }
          },
        },
        { type: 'separator' },
        { label: '界面整体放大', role: 'zoomIn', accelerator: 'CmdOrCtrl+=' },
        { label: '界面整体缩小', role: 'zoomOut', accelerator: 'CmdOrCtrl+-' },
        { label: '恢复 100% 缩放', role: 'resetZoom', accelerator: 'CmdOrCtrl+0' },
        { type: 'separator' },
        { label: '重新加载页面', role: 'reload', accelerator: 'CmdOrCtrl+R' },
        { label: '开发者调试工具', role: 'toggleDevTools', accelerator: 'CmdOrCtrl+Shift+I' },
      ],
    },
    {
      label: '关于与升级(&H)',
      submenu: [
        {
          label: '查看数据目录与无损升级说明…',
          click: () => {
            void handleAboutDialog();
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  const appRoot = path.resolve(__dirname, '..', 'dist');
  if (!fs.existsSync(path.join(appRoot, 'index.html'))) {
    dialog.showErrorBox(
      '试题工坊前端构建产物缺失',
      '未找到 dist/index.html，请先运行 npm run build 生成前端构建产物。',
    );
    app.quit();
    return;
  }

  const userDataDir = app.getPath('userData');
  const config = loadDesktopConfig(userDataDir);
  const resolved = resolveDataDir({
    envDataDir: process.env.LEXIDECK_DATA_DIR,
    customDataDir: config.customDataDir,
    isPackaged: app.isPackaged,
    exeDir: path.dirname(process.execPath),
    workspaceDir: path.resolve(__dirname, '..'),
    userDataDir,
  });
  currentDataMode = resolved.mode;

  serverHandle = await startDesktopServer({
    appRoot,
    dataDir: resolved.dataDir,
  });

  buildAppMenu();

  const savedBounds = config.windowBounds;
  mainWindow = new BrowserWindow({
    width: savedBounds && savedBounds.width >= 900 ? savedBounds.width : 1360,
    height: savedBounds && savedBounds.height >= 640 ? savedBounds.height : 860,
    x: savedBounds && typeof savedBounds.x === 'number' ? savedBounds.x : undefined,
    y: savedBounds && typeof savedBounds.y === 'number' ? savedBounds.y : undefined,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#f8fafc',
    title: '试题工坊 — 中学英语讲评与长期学情记忆工作台',
    icon: resolveIconPath(),
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  if (!savedBounds || savedBounds.maximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    if (resolved.fallbackWarning) {
      void dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: '自定义数据目录不可用',
        message: resolved.fallbackWarning,
        detail: '当前临时使用的数据目录：' + resolved.dataDir,
      });
    }
  });

  const serverOrigin = new URL(serverHandle.url).origin;
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.origin === serverOrigin) {
        return { action: 'allow' };
      }
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs.
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.origin !== serverOrigin) {
        event.preventDefault();
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          void shell.openExternal(url);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.on('close', () => {
    if (!mainWindow) return;
    try {
      const maximized = mainWindow.isMaximized();
      const normalBounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
      saveDesktopConfig(userDataDir, {
        windowBounds: {
          width: normalBounds.width,
          height: normalBounds.height,
          x: normalBounds.x,
          y: normalBounds.y,
          maximized,
        },
      });
    } catch {
      // Ignore config write failure on exit.
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(serverHandle.url);
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.focus();
});

if (gotSingleInstanceLock) {
  app
    .whenReady()
    .then(createMainWindow)
    .catch((err) => {
      dialog.showErrorBox(
        '试题工坊桌面版启动失败',
        err && err.stack ? err.stack : String(err),
      );
      app.quit();
    });
}

app.on('window-all-closed', () => {
  const finish = () => app.quit();
  if (serverHandle) {
    const closing = serverHandle;
    serverHandle = null;
    closing.close().then(finish, finish);
  } else {
    finish();
  }
});
