const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kindleApi', {
  // Device & Transport
  detectDevice: () => ipcRenderer.invoke('device:detect'),
  inspectMtp: () => ipcRenderer.invoke('device:inspectMtp'),
  ejectDrive: (driveLetter) => ipcRenderer.invoke('device:eject', driveLetter),
  pickDirectory: () => ipcRenderer.invoke('dialog:pickDirectory'),
  pickFiles: (opts) => ipcRenderer.invoke('dialog:pickFiles', opts),
  pickBinFile: () => ipcRenderer.invoke('dialog:pickBinFile'),
  exportDiagnostics: (payload) => ipcRenderer.invoke('vault:exportDiagnostics', payload),

  // Window UI modes
  setMiniMode: (enabled) => ipcRenderer.invoke('window:setMiniMode', enabled),

  // Catalog & Official Sync
  identifySerial: (serial) => ipcRenderer.invoke('catalog:identifySerial', serial),
  matchJailbreaks: (profile) => ipcRenderer.invoke('catalog:matchJailbreaks', profile),
  getCatalog: () => ipcRenderer.invoke('catalog:getAll'),
  syncOfficialRepo: () => ipcRenderer.invoke('catalog:syncOfficial'),
  fetchMethodGuide: (methodId) => ipcRenderer.invoke('catalog:fetchGuide', methodId),

  // Express One-Click Auto-Pilot
  runExpressPre: (payload) => ipcRenderer.invoke('autopilot:pre', payload),
  runExpressPost: (payload) => ipcRenderer.invoke('autopilot:post', payload),

  // Individual USB/MTP Steps
  cleanStrayUpdates: (target) => ipcRenderer.invoke('usb:cleanStrayUpdates', target),
  fillStorage: (target, reserveMb) => ipcRenderer.invoke('usb:fillStorage', { target, reserveMb }),
  cancelFillStorage: () => ipcRenderer.invoke('usb:cancelFill'),
  cleanFillers: (target) => ipcRenderer.invoke('usb:cleanFillers', target),
  runJailbreakUsb: (methodId, target) => ipcRenderer.invoke('jb:runUsb', { methodId, target }),
  installHotfix: (target, serial) => ipcRenderer.invoke('post:hotfix', { target, serial }),
  installKualMrpi: (target, firmware) => ipcRenderer.invoke('post:kualMrpi', { target, firmware }),
  installOtaBlocker: (target, firmware) => ipcRenderer.invoke('post:otaBlocker', { target, firmware }),
  installKoreader: (target, firmware) => ipcRenderer.invoke('post:koreader', { target, firmware }),

  // SSH Bridge & Local QR/HTTP Helper
  testSsh: (config) => ipcRenderer.invoke('ssh:test', config),
  execSsh: (config, command) => ipcRenderer.invoke('ssh:exec', { config, command }),
  fetchSshLogs: (config, lines) => ipcRenderer.invoke('ssh:logs', { config, lines }),
  triggerSshAction: (config, action) => ipcRenderer.invoke('ssh:trigger', { config, action }),
  generateQr: (text) => ipcRenderer.invoke('helper:qr', text),
  startHelperServer: () => ipcRenderer.invoke('helper:start'),
  stopHelperServer: () => ipcRenderer.invoke('helper:stop'),

  // Media, Fonts, Books & Covers
  getResolution: (modelId) => ipcRenderer.invoke('media:getResolution', modelId),
  installScreensaver: (payload) => ipcRenderer.invoke('media:installScreensaver', payload),
  installFonts: (target, fontPaths) => ipcRenderer.invoke('media:installFonts', { target, fontPaths }),
  detectCalibre: () => ipcRenderer.invoke('media:detectCalibre'),
  sideloadBooks: (payload) => ipcRenderer.invoke('media:sideloadBooks', payload),
  repairCovers: (rootPath) => ipcRenderer.invoke('media:repairCovers', rootPath),

  // Homebrew Store & KOReader Configurator
  getExtrasCatalog: () => ipcRenderer.invoke('extras:catalog'),
  installHomebrew: (target, itemId) => ipcRenderer.invoke('extras:installHomebrew', { target, itemId }),
  applyKoreaderPreset: (payload) => ipcRenderer.invoke('extras:koreaderPreset', payload),
  installKoreaderDict: (target, dictPath) => ipcRenderer.invoke('extras:koreaderDict', { target, dictPath }),
  installShadowCleanup: (target) => ipcRenderer.invoke('extras:shadowCleanup', target),
  createScriptlet: (target, opts) => ipcRenderer.invoke('extras:createScriptlet', { target, ...opts }),
  installKoPlugin: (target, pluginId) => ipcRenderer.invoke('extras:koplugin', { target, pluginId }),

  // Vault, Profiles, .bin Inspector, Firmware & Recovery
  getDeviceState: (serial) => ipcRenderer.invoke('vault:getState', serial),
  updateDeviceState: (serial, patch) => ipcRenderer.invoke('vault:updateState', { serial, patch }),
  createBackup: (rootPath, serial) => ipcRenderer.invoke('vault:backup', { rootPath, serial }),
  listBackups: () => ipcRenderer.invoke('vault:listBackups'),
  listAutoSnapshots: () => ipcRenderer.invoke('vault:listAutoSnapshots'),
  restoreBackup: (backupDir, rootPath) => ipcRenderer.invoke('vault:restore', { backupDir, rootPath }),
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  saveProfile: (profile) => ipcRenderer.invoke('profiles:save', profile),
  deleteProfile: (serial) => ipcRenderer.invoke('profiles:delete', serial),
  verifyBinFile: (binPath, model) => ipcRenderer.invoke('vault:verifyBin', { binPath, model }),
  inspectBinFull: (binPath) => ipcRenderer.invoke('bin:inspectFull', binPath),
  unpackBin: (binPath) => ipcRenderer.invoke('bin:unpack', binPath),
  evaluateFirmware: (payload) => ipcRenderer.invoke('firmware:evaluate', payload),
  getRecoveryGuides: () => ipcRenderer.invoke('recovery:guides'),
  createFactoryRestore: (rootPath) => ipcRenderer.invoke('recovery:factoryTrigger', rootPath),

  // App Updates & External
  checkAppUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),

  onLog: (cb) => {
    const handler = (_e, msg) => cb(msg);
    ipcRenderer.on('app:log', handler);
    return () => ipcRenderer.removeListener('app:log', handler);
  },
  onProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('app:progress', handler);
    return () => ipcRenderer.removeListener('app:progress', handler);
  },
});
