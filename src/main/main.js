const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const pkg = require('../../package.json');
const { detectConnectedKindles, ejectKindleDrive } = require('../core/deviceDetector');
const { inspectMtpStorage } = require('../core/mtpOperations');
const { getModelsList, identifyModelBySerial, setKindlesCatalog } = require('../core/modelsCatalog');
const {
  applySyncedMethodGuide,
  findMatchingJailbreaks,
  getAllMethods,
  setJailbreaksCatalog,
} = require('../core/jailbreakCatalog');
const {
  fetchOfficialMethodGuide,
  loadCachedOfficialCatalog,
  syncOfficialCatalog,
} = require('../core/officialSync');
const {
  cleanFillersAny,
  cleanStrayUpdatesAny,
  fillStorageAny,
} = require('../core/kindleTransport');
const { runAutomatedAdBreak } = require('../core/adbreakHelper');
const {
  installKoreaderUsb,
  installKualAndMrpi,
  installOtaBlocker,
  installUniversalHotfix,
  installUsbJailbreakPayload,
} = require('../core/postJailbreak');
const {
  autoSnapshotBeforeRiskyWrite,
  createKindleBackup,
  deleteProfile,
  exportDiagnosticsBundle,
  getDeviceState,
  listBackups,
  listProfiles,
  restoreKindleBackup,
  saveProfile,
  updateDeviceState,
  verifyUpdateBinFile,
} = require('../core/deviceVault');
const {
  HOMEBREW_CATALOG,
  KOREADER_PRESETS,
  RECOMMENDED_KOPLUGINS,
  applyKoreaderPreset,
  createCustomScriptlet,
  installHomebrewItem,
  installKoPluginFromRepo,
  installKoreaderDictionary,
  installShadowCleanupScriptlet,
} = require('../core/homebrewExtras');
const {
  detectCalibreConvert,
  getScreenResolutionForModel,
  installCustomFonts,
  installScreensaverPng,
  repairBookCoversAndCollections,
  sideloadBooks,
} = require('../core/mediaAndBooks');
const {
  evaluateFirmwareTransition,
  inspectUpdateBinFull,
  unpackUpdateBin,
} = require('../core/binInspector');
const { RECOVERY_GUIDES, createFactoryRestoreTrigger } = require('../core/recoveryCatalog');
const {
  execSshCommand,
  fetchRemoteKindleLogs,
  testSshConnection,
  triggerRemotePackageAction,
} = require('../core/sshBridge');
const {
  generateQrSvg,
  startHelperServer,
  stopHelperServer,
} = require('../core/localHelperServer');
const { runExpressPostJailbreak, runExpressPreJailbreak } = require('../core/autoPilot');
const { checkForAppUpdate } = require('../core/selfUpdater');

let mainWindow = null;
let fillAbortController = null;
let lastSyncedAt = null;

function getWorkPaths() {
  const base = path.join(app.getPath('userData'), 'workspace');
  return {
    workDir: base,
    backupDir: path.join(base, 'backups'),
    syncDir: path.join(base, 'official-sync'),
    stateFilePath: path.join(base, 'device-state.json'),
    profilesFilePath: path.join(base, 'device-profiles.json'),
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

function loadInitialSyncedCatalog() {
  const { syncDir } = getWorkPaths();
  const cached = loadCachedOfficialCatalog(syncDir);
  if (cached) {
    setJailbreaksCatalog(cached.jailbreaks);
    setKindlesCatalog(cached.kindles);
    lastSyncedAt = cached.syncedAt;
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 420,
    minHeight: 580,
    backgroundColor: '#0d1015',
    title: `KindleCrack v${pkg.version} — Automated kindlemodding.org Assistant`,
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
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
  loadInitialSyncedCatalog();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopHelperServer().catch(() => {});
  if (process.platform !== 'darwin') app.quit();
});

// --- Window Mode ---

ipcMain.handle('window:setMiniMode', (_e, enabled) => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (enabled) {
    mainWindow.setSize(460, 720);
    mainWindow.setAlwaysOnTop(true);
  } else {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setSize(1240, 860);
  }
  return Boolean(enabled);
});

// --- Device & Dialog Handlers ---

ipcMain.handle('device:detect', async () => detectConnectedKindles());

ipcMain.handle('device:inspectMtp', async () => {
  sendLog('info', 'Inspecting MTP Kindle Internal Storage...');
  const res = await inspectMtpStorage();
  sendLog('success', `MTP storage ready: ${res.deviceName} (${res.entries.length} root items).`);
  return res;
});

ipcMain.handle('device:eject', async (_e, driveLetter) => {
  sendLog('info', `Ejecting Kindle drive ${driveLetter}...`);
  const res = await ejectKindleDrive(driveLetter);
  sendLog('success', `Safely ejected ${driveLetter}. You can unplug the USB cable.`);
  return res;
});

ipcMain.handle('dialog:pickDirectory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Folder',
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('dialog:pickFiles', async (_e, opts = {}) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: opts.title || 'Select Files',
    filters: opts.filters || undefined,
    properties: opts.multi ? ['openFile', 'multiSelections'] : ['openFile'],
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('dialog:pickBinFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Kindle Firmware / Update .bin File',
    filters: [{ name: 'Kindle Update Package', extensions: ['bin'] }],
    properties: ['openFile'],
  });
  return result.canceled ? null : result.filePaths[0];
});

// --- Catalog & Official Sync ---

ipcMain.handle('catalog:identifySerial', (_e, serial) => identifyModelBySerial(serial));
ipcMain.handle('catalog:matchJailbreaks', (_e, profile) => findMatchingJailbreaks(profile));

ipcMain.handle('catalog:getAll', () => ({
  models: getModelsList(),
  methods: getAllMethods(),
  lastSyncedAt,
  appVersion: pkg.version,
}));

ipcMain.handle('catalog:syncOfficial', async () => {
  const { syncDir } = getWorkPaths();
  sendLog('info', 'Syncing latest breaks & models from KindleModding/kindlemodding.github.io...');
  const synced = await syncOfficialCatalog(syncDir);
  setJailbreaksCatalog(synced.jailbreaks);
  setKindlesCatalog(synced.kindles);
  lastSyncedAt = synced.syncedAt;
  const methods = getAllMethods();
  const models = getModelsList();
  sendLog(
    'success',
    `Synced ${methods.length} official break(s) and ${models.length} model definitions from official repo.`
  );
  return { models, methods, lastSyncedAt, appVersion: pkg.version };
});

ipcMain.handle('catalog:fetchGuide', async (_e, methodId) => {
  const method = getAllMethods().find((m) => m.id === methodId);
  if (!method) return null;
  try {
    const guide = await fetchOfficialMethodGuide(method);
    if (guide) {
      applySyncedMethodGuide(methodId, guide);
      sendLog('info', `Updated live steps & screenshots for ${method.name} from official repo.`);
    }
    return getAllMethods().find((m) => m.id === methodId);
  } catch {
    return method;
  }
});

// --- Express Auto-Pilot ---

ipcMain.handle('autopilot:pre', async (_e, { target, profile }) => {
  fillAbortController = new AbortController();
  const paths = getWorkPaths();
  try {
    return await runExpressPreJailbreak(target, profile, {
      ...paths,
      signal: fillAbortController.signal,
      onProgress: (p) => sendProgress('fill', p),
      onLog: (msg) => sendLog('info', msg),
    });
  } finally {
    fillAbortController = null;
  }
});

ipcMain.handle('autopilot:post', async (_e, { target, options }) => {
  const paths = getWorkPaths();
  return runExpressPostJailbreak(target, options, {
    ...paths,
    onLog: (msg) => sendLog('info', msg),
  });
});

// --- USB & MTP Step Handlers ---

ipcMain.handle('usb:cleanStrayUpdates', async (_e, target) => {
  sendLog('info', 'Scanning Kindle root for stray update*.bin files...');
  const res = await cleanStrayUpdatesAny(target);
  if (res.removed.length > 0) {
    sendLog('success', `Removed stray update file(s): ${res.removed.join(', ')}`);
  } else {
    sendLog('info', 'No stray update files found.');
  }
  return res;
});

ipcMain.handle('usb:fillStorage', async (_e, { target, reserveMb }) => {
  fillAbortController = new AbortController();
  const { workDir } = getWorkPaths();
  sendLog('info', `Starting OTA-blocker storage fill (leaving ${reserveMb} MB free)...`);
  try {
    const res = await fillStorageAny(target, {
      reserveMb,
      workDir,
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

ipcMain.handle('usb:cleanFillers', async (_e, target) => {
  sendLog('info', 'Cleaning KindleCrack filler files...');
  const res = await cleanFillersAny(target);
  const mb = Math.round((res.freedBytes || 0) / (1024 * 1024));
  sendLog('success', `Removed ${res.removed.length} filler file(s), freed ${mb} MB.`);
  return res;
});

ipcMain.handle('jb:runUsb', async (_e, { methodId, target }) => {
  const method = getAllMethods().find((m) => m.id === methodId);
  if (!method) throw new Error(`Unknown jailbreak method: ${methodId}`);

  const ctx = {
    ...getWorkPaths(),
    onLog: (msg) => sendLog('info', msg),
  };

  if (method.automationType === 'usb-adbreak') {
    if (!target?.rootPath) {
      throw new Error('AdBreak .assets injection requires USB Mass Storage mode.');
    }
    autoSnapshotBeforeRiskyWrite(target.rootPath, ctx.backupDir, null, 'pre_adbreak');
    const res = await runAutomatedAdBreak(target.rootPath, ctx);
    sendLog('success', `AdBreak ${res.tag} ready on Kindle!`);
    return res;
  }

  const res = await installUsbJailbreakPayload(method, target, ctx);
  if (res.mode === 'external-helper') {
    const openTarget = res.exePath || res.extractedDir;
    shell.showItemInFolder(openTarget);
    sendLog('success', `${method.name} ready! Opened ${openTarget} in Explorer.`);
    return res;
  }

  sendLog('success', `${method.name} (${res.tag}) copied to Kindle!`);
  return res;
});

ipcMain.handle('post:hotfix', async (_e, { target, serial }) => {
  const ctx = { ...getWorkPaths(), serial, onLog: (msg) => sendLog('info', msg) };
  const res = await installUniversalHotfix(target, ctx);
  sendLog('success', `Hotfix ${res.tag} ready on Kindle.`);
  return res;
});

ipcMain.handle('post:kualMrpi', async (_e, { target, firmware }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installKualAndMrpi(target, { firmware, ...ctx });
  sendLog('success', 'KUAL + MRPI files installed to Kindle.');
  return res;
});

ipcMain.handle('post:otaBlocker', async (_e, { target, firmware }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installOtaBlocker(target, { firmware, ...ctx });
  sendLog('success', `OTA blocker (${res.method}) applied.`);
  return res;
});

ipcMain.handle('post:koreader', async (_e, { target, firmware }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installKoreaderUsb(target, { firmware, ...ctx });
  sendLog('success', `KOReader ${res.tag} (${res.variant}) installed.`);
  return res;
});

// --- SSH Bridge & QR/Local HTTP Helper ---

ipcMain.handle('ssh:test', async (_e, config) => {
  sendLog('info', `Connecting via SSH to ${config.host || '192.168.15.244'}...`);
  const res = await testSshConnection(config);
  sendLog('success', `SSH connected: ${res.info.split('\n')[0]}`);
  return res;
});

ipcMain.handle('ssh:exec', async (_e, { config, command }) => {
  const res = await execSshCommand(config, command);
  sendLog('info', `SSH [$ ${command}] -> exit ${res.code}`);
  return res;
});

ipcMain.handle('ssh:logs', async (_e, { config, lines }) => {
  return fetchRemoteKindleLogs(config, lines);
});

ipcMain.handle('ssh:trigger', async (_e, { config, action }) => {
  sendLog('info', `Triggering remote SSH action: ${action}...`);
  const res = await triggerRemotePackageAction(config, action);
  sendLog('success', `SSH ${action} completed (exit ${res.code}).`);
  return res;
});

ipcMain.handle('helper:qr', async (_e, text) => generateQrSvg(text));

ipcMain.handle('helper:start', async () => {
  const { workDir } = getWorkPaths();
  const res = await startHelperServer({ cacheDir: path.join(workDir, 'cache') });
  sendLog('success', `Local Kindle helper server running at ${res.url}`);
  return res;
});

ipcMain.handle('helper:stop', async () => {
  const res = await stopHelperServer();
  sendLog('info', 'Stopped local Kindle helper server.');
  return res;
});

// --- Media, Fonts, Books & Covers ---

ipcMain.handle('media:getResolution', (_e, modelId) => getScreenResolutionForModel(modelId));

ipcMain.handle('media:installScreensaver', async (_e, payload) => {
  const { workDir } = getWorkPaths();
  const res = await installScreensaverPng(payload.target, {
    fileName: payload.fileName,
    pngBase64: payload.pngBase64,
    workDir,
  });
  sendLog('success', `Screensaver ${res.fileName} installed.`);
  return res;
});

ipcMain.handle('media:installFonts', async (_e, { target, fontPaths }) => {
  const { workDir } = getWorkPaths();
  const res = await installCustomFonts(target, fontPaths, workDir);
  sendLog('success', `Installed font(s): ${res.installed.join(', ')}`);
  return res;
});

ipcMain.handle('media:detectCalibre', () => detectCalibreConvert());

ipcMain.handle('media:sideloadBooks', async (_e, payload) => {
  const { workDir } = getWorkPaths();
  sendLog('info', `Copying ${payload.bookPaths.length} book(s) to Kindle...`);
  const res = await sideloadBooks(payload.target, payload.bookPaths, {
    convertToAzw3: payload.convertToAzw3,
    targetSubdir: payload.targetSubdir || 'documents',
    workDir,
  });
  sendLog('success', `Sideloaded book(s): ${res.copied.join(', ')}`);
  return res;
});

ipcMain.handle('media:repairCovers', (_e, rootPath) => {
  const res = repairBookCoversAndCollections(rootPath);
  sendLog(
    'success',
    `Cover repair complete: removed ${res.removedCorruptThumbs.length} corrupt thumbnail(s), pruned ${res.prunedMissingBooks} stale collection item(s).`
  );
  return res;
});

// --- Homebrew Store & KOReader Configurator ---

ipcMain.handle('extras:catalog', () => ({
  koplugins: RECOMMENDED_KOPLUGINS,
  homebrew: HOMEBREW_CATALOG,
  koreaderPresets: Object.entries(KOREADER_PRESETS).map(([id, p]) => ({ id, name: p.name })),
}));

ipcMain.handle('extras:installHomebrew', async (_e, { target, itemId }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  const res = await installHomebrewItem(target, itemId, ctx);
  sendLog('success', `Homebrew item installed (${itemId}).`);
  return res;
});

ipcMain.handle('extras:koreaderPreset', async (_e, payload) => {
  const { workDir } = getWorkPaths();
  const res = await applyKoreaderPreset(payload.target, payload.presetId, {
    customSyncServer: payload.customSyncServer,
    workDir,
  });
  sendLog('success', `Applied KOReader preset: ${res.preset}`);
  return res;
});

ipcMain.handle('extras:koreaderDict', async (_e, { target, dictPath }) => {
  const { workDir } = getWorkPaths();
  const res = await installKoreaderDictionary(target, dictPath, workDir);
  sendLog('success', `Installed StarDict dictionary: ${res.dictionary}`);
  return res;
});

ipcMain.handle('extras:shadowCleanup', async (_e, target) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  return installShadowCleanupScriptlet(target, ctx);
});

ipcMain.handle('extras:createScriptlet', async (_e, { target, ...opts }) => {
  const { workDir } = getWorkPaths();
  const res = await createCustomScriptlet(target, { ...opts, workDir });
  sendLog('success', `Scriptlet "${res.fileName}" copied to Kindle documents/.`);
  return res;
});

ipcMain.handle('extras:koplugin', async (_e, { target, pluginId }) => {
  const ctx = { ...getWorkPaths(), onLog: (msg) => sendLog('info', msg) };
  return installKoPluginFromRepo(target, pluginId, ctx);
});

// --- Vault, Backups, Profiles, .bin Inspector & Recovery ---

ipcMain.handle('vault:getState', (_e, serial) => {
  const { stateFilePath } = getWorkPaths();
  return getDeviceState(stateFilePath, serial);
});

ipcMain.handle('vault:updateState', (_e, { serial, patch }) => {
  const { stateFilePath } = getWorkPaths();
  return updateDeviceState(stateFilePath, serial, patch);
});

ipcMain.handle('vault:backup', (_e, { rootPath, serial }) => {
  const { backupDir, stateFilePath } = getWorkPaths();
  sendLog('info', 'Backing up Kindle modding files...');
  const res = createKindleBackup(rootPath, backupDir, serial);
  updateDeviceState(stateFilePath, serial, { lastBackupPath: res.backupPath });
  sendLog('success', `Backup saved (${res.backedUp.join(', ') || 'empty'}) at ${res.backupPath}`);
  return res;
});

ipcMain.handle('vault:listBackups', () => {
  const { backupDir } = getWorkPaths();
  return listBackups(backupDir);
});

ipcMain.handle('vault:listAutoSnapshots', () => {
  const { backupDir } = getWorkPaths();
  return listBackups(path.join(backupDir, 'auto-snapshots'));
});

ipcMain.handle('vault:restore', (_e, { backupDir, rootPath }) => {
  const paths = getWorkPaths();
  autoSnapshotBeforeRiskyWrite(rootPath, paths.backupDir, null, 'pre_restore');
  sendLog('info', `Restoring backup from ${backupDir}...`);
  const res = restoreKindleBackup(backupDir, rootPath);
  sendLog('success', `Restored ${res.filesCopied} file(s) to Kindle.`);
  return res;
});

ipcMain.handle('profiles:list', () => {
  const { profilesFilePath } = getWorkPaths();
  return listProfiles(profilesFilePath);
});

ipcMain.handle('profiles:save', (_e, profile) => {
  const { profilesFilePath } = getWorkPaths();
  const saved = saveProfile(profilesFilePath, profile);
  sendLog('success', `Saved device profile "${saved.nickname}" (${saved.serial}).`);
  return saved;
});

ipcMain.handle('profiles:delete', (_e, serial) => {
  const { profilesFilePath } = getWorkPaths();
  return deleteProfile(profilesFilePath, serial);
});

ipcMain.handle('vault:verifyBin', (_e, { binPath, model }) => {
  const res = verifyUpdateBinFile(binPath, model);
  if (res.warnings.length > 0) {
    sendLog('warn', `Update .bin warnings: ${res.warnings.join(' ')}`);
  } else {
    sendLog('success', `Verified ${res.fileName}: ${res.magic} (${res.magicDescription})`);
  }
  return res;
});

ipcMain.handle('bin:inspectFull', (_e, binPath) => inspectUpdateBinFull(binPath));

ipcMain.handle('bin:unpack', async (_e, binPath) => {
  const outRes = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose Output Folder to Unpack .bin',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (outRes.canceled || !outRes.filePaths[0]) return null;
  const res = await unpackUpdateBin(binPath, outRes.filePaths[0]);
  sendLog('success', `Unpacked .bin via ${res.method} to ${res.outDir}`);
  return res;
});

ipcMain.handle('firmware:evaluate', (_e, { modelId, currentFirmware, targetFirmware }) =>
  evaluateFirmwareTransition(modelId, currentFirmware, targetFirmware)
);

ipcMain.handle('recovery:guides', () => RECOVERY_GUIDES);

ipcMain.handle('recovery:factoryTrigger', (_e, rootPath) => {
  const res = createFactoryRestoreTrigger(rootPath);
  sendLog('warn', `Created DO_FACTORY_RESTORE trigger at ${res.flagPath}. Eject & hold Power 40s.`);
  return res;
});

ipcMain.handle('vault:exportDiagnostics', async (_e, payload) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export KindleCrack Diagnostics Bundle',
    defaultPath: `KindleCrack-Diagnostics-${new Date().toISOString().slice(0, 10)}.zip`,
    filters: [{ name: 'Zip Archive', extensions: ['zip'] }],
  });
  if (result.canceled || !result.filePath) return null;
  const res = exportDiagnosticsBundle(result.filePath, {
    ...payload,
    appVersion: pkg.version,
  });
  sendLog('success', `Diagnostics bundle exported to ${res.path}`);
  return res;
});

// --- Self Update & Shell ---

ipcMain.handle('app:checkUpdate', async () => checkForAppUpdate(pkg.version));

ipcMain.handle('shell:openExternal', (_e, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    return shell.openExternal(url);
  }
  return false;
});
