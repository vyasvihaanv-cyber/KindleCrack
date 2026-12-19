const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kindleApi', {
  // Device & Transport
  detectDevice: () => ipcRenderer.invoke('device:detect'),
  inspectMtp: () => ipcRenderer.invoke('device:inspectMtp'),
  ejectDrive: (driveLetter) => ipcRenderer.invoke('device:eject', driveLetter),
  pickDirectory: () => ipcRenderer.invoke('dialog:pickDirectory'),
  pickBinFile: () => ipcRenderer.invoke('dialog:pickBinFile'),
  exportDiagnostics: (payload) => ipcRenderer.invoke('vault:exportDiagnostics', payload),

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
  installHotfix: (target) => ipcRenderer.invoke('post:hotfix', target),
  installKualMrpi: (target, firmware) => ipcRenderer.invoke('post:kualMrpi', { target, firmware }),
  installOtaBlocker: (target, firmware) => ipcRenderer.invoke('post:otaBlocker', { target, firmware }),
  installKoreader: (target, firmware) => ipcRenderer.invoke('post:koreader', { target, firmware }),

  // Vault, Backups, Verifier & Extras
  getDeviceState: (serial) => ipcRenderer.invoke('vault:getState', serial),
  updateDeviceState: (serial, patch) => ipcRenderer.invoke('vault:updateState', { serial, patch }),
  createBackup: (rootPath, serial) => ipcRenderer.invoke('vault:backup', { rootPath, serial }),
  listBackups: () => ipcRenderer.invoke('vault:listBackups'),
  restoreBackup: (backupDir, rootPath) => ipcRenderer.invoke('vault:restore', { backupDir, rootPath }),
  verifyBinFile: (binPath, model) => ipcRenderer.invoke('vault:verifyBin', { binPath, model }),
  installShadowCleanup: (target) => ipcRenderer.invoke('extras:shadowCleanup', target),
  createScriptlet: (target, opts) => ipcRenderer.invoke('extras:createScriptlet', { target, ...opts }),
  installKoPlugin: (target, pluginId) => ipcRenderer.invoke('extras:koplugin', { target, pluginId }),
  getExtrasCatalog: () => ipcRenderer.invoke('extras:catalog'),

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
