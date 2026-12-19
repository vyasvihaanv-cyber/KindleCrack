const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');

const { detectConnectedKindles, ejectKindleDrive } = require('../core/deviceDetector');
const { KINDLE_MODELS, identifyModelBySerial } = require('../core/modelsCatalog');
const { JAILBREAK_METHODS, findMatchingJailbreaks } = require('../core/jailbreakCatalog');
const {
  cleanFillerFiles,
  cleanStrayUpdateFiles,
  fillKindleStorage,
} = require('../core/usbOperations');
const { runAutomatedAdBreak } = require('../core/adbreakHelper');
const {
  installKoreaderUsb,
  installKualAndMrpi,
  installOtaBlocker,
  installUniversalHotfix,
  installUsbJailbreakPayload,
} = require('../core/postJailbreak');

let mainWindow = null;
let fillAbortController = null;

function getWorkPaths() {
  const base = path.join(app.getPath('userData'), 'workspace');
  return {
    workDir: base,
    backupDir: path.join(base, 'backups'),
  };
}

function sendLog(level, message) {
  const entry = {
    ts: new Date().toLocaleTimeString(),
    level,
    message: String(message),
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:log', entry);
  }
}

function sendProgress(kind, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:progress', { kind, ...payload });
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#0e1116',
    title: 'KindleModder — Automated kindlemodding.org Assistant',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// --- IPC Handlers ---

ipcMain.handle('device:detect', async () => {
  return detectConnectedKindles();
});

ipcMain.handle('device:eject', async (_e, driveLetter) => {
  sendLog('info', `Ejecting Kindle drive ${driveLetter}...`);
  const res = await ejectKindleDrive(driveLetter);
  sendLog('success', `Safely ejected ${driveLetter}. You can unplug the USB cable.`);
  return res;
});

ipcMain.handle('dialog:pickDirectory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Mounted Kindle Root Folder',
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('catalog:identifySerial', (_e, serial) => {
  return identifyModelBySerial(serial);
});

ipcMain.handle('catalog:matchJailbreaks', (_e, profile) => {
  const res = findMatchingJailbreaks(profile);
  const stripFn = (m) => (m ? { ...m, isCompatible: undefined } : null);
  return {
    recommended: stripFn(res.recommended),
    alternatives: res.alternatives.map(stripFn),
    warnings: res.warnings,
  };
});

ipcMain.handle('catalog:getAll', () => {
  return {
    models: KINDLE_MODELS,
    methods: JAILBREAK_METHODS.map((m) => ({ ...m, isCompatible: undefined })),
  };
});

ipcMain.handle('usb:cleanStrayUpdates', async (_e, rootPath) => {
  sendLog('info', `Scanning ${rootPath} for stray update*.bin files...`);
  const res = cleanStrayUpdateFiles(rootPath);
  if (res.removed.length > 0) {
    sendLog('success', `Removed stray update file(s): ${res.removed.join(', ')}`);
  } else {
    sendLog('info', 'No stray update files found on Kindle root.');
  }
  return res;
});

ipcMain.handle('usb:fillStorage', async (_e, { rootPath, reserveMb }) => {
  fillAbortController = new AbortController();
  sendLog('info', `Starting OTA-blocker storage fill (leaving ${reserveMb} MB free)...`);
  try {
    const res = await fillKindleStorage(rootPath, {
      reserveMb,
      signal: fillAbortController.signal,
      onProgress: (p) => sendProgress('fill', p),
    });
    sendProgress('fill', { percent: 100, done: true });
    sendLog('success', res.message);
    return res;
  } catch (err) {
    sendLog('error', err.message);
    throw err;
  } finally {
    fillAbortController = null;
  }
});

ipcMain.handle('usb:cancelFill', () => {
  if (fillAbortController) {
    fillAbortController.abort();
    sendLog('warn', 'Cancelling storage fill...');
  }
  return { cancelled: true };
});

ipcMain.handle('usb:cleanFillers', async (_e, rootPath) => {
  sendLog('info', `Cleaning KindleModder filler files from ${rootPath}...`);
  const res = cleanFillerFiles(rootPath);
  const mb = Math.round(res.freedBytes / (1024 * 1024));
  sendLog('success', `Removed ${res.removed.length} filler file(s), freed ${mb} MB.`);
  return res;
});

ipcMain.handle('jb:runUsb', async (_e, { methodId, rootPath }) => {
  const method = JAILBREAK_METHODS.find((m) => m.id === methodId);
  if (!method) throw new Error(`Unknown jailbreak method: ${methodId}`);

  const ctx = {
    ...getWorkPaths(),
    onLog: (msg) => sendLog('info', msg),
  };

  if (method.id === 'adbreak') {
    const res = await runAutomatedAdBreak(rootPath, ctx);
    sendLog('success', `AdBreak ${res.tag} ready on Kindle!`);
    return res;
  }

  const res = await installUsbJailbreakPayload(method, rootPath, ctx);
  sendLog('success', `${method.name} (${res.tag}) copied to Kindle!`);
  return res;
});

ipcMain.handle('post:hotfix', async (_e, rootPath) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installUniversalHotfix(rootPath, ctx);
  sendLog('success', `Hotfix ${res.tag} ready on Kindle.`);
  return res;
});

ipcMain.handle('post:kualMrpi', async (_e, { rootPath, firmware }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installKualAndMrpi(rootPath, { firmware, ...ctx });
  sendLog('success', 'KUAL + MRPI files installed to Kindle.');
  return res;
});

ipcMain.handle('post:otaBlocker', async (_e, { rootPath, firmware }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installOtaBlocker(rootPath, { firmware, ...ctx });
  sendLog('success', `OTA blocker (${res.method}) applied.`);
  return res;
});

ipcMain.handle('post:koreader', async (_e, { rootPath, firmware }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installKoreaderUsb(rootPath, { firmware, ...ctx });
  sendLog('success', `KOReader ${res.tag} (${res.variant}) installed.`);
  return res;
});

ipcMain.handle('shell:openExternal', (_e, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    return shell.openExternal(url);
  }
  return false;
});
