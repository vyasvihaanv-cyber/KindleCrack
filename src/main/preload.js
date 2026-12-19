const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kindleApi', {
  detectDevice: () => ipcRenderer.invoke('device:detect'),
  ejectDrive: (driveLetter) => ipcRenderer.invoke('device:eject', driveLetter),
  pickDirectory: () => ipcRenderer.invoke('dialog:pickDirectory'),
  identifySerial: (serial) => ipcRenderer.invoke('catalog:identifySerial', serial),
  matchJailbreaks: (profile) => ipcRenderer.invoke('catalog:matchJailbreaks', profile),
  getCatalog: () => ipcRenderer.invoke('catalog:getAll'),
  syncOfficialRepo: () => ipcRenderer.invoke('catalog:syncOfficial'),
  fetchMethodGuide: (methodId) => ipcRenderer.invoke('catalog:fetchGuide', methodId),
  cleanStrayUpdates: (rootPath) => ipcRenderer.invoke('usb:cleanStrayUpdates', rootPath),
  fillStorage: (rootPath, reserveMb) => ipcRenderer.invoke('usb:fillStorage', { rootPath, reserveMb }),
  cancelFillStorage: () => ipcRenderer.invoke('usb:cancelFill'),
  cleanFillers: (rootPath) => ipcRenderer.invoke('usb:cleanFillers', rootPath),
  runJailbreakUsb: (methodId, rootPath) => ipcRenderer.invoke('jb:runUsb', { methodId, rootPath }),
  installHotfix: (rootPath) => ipcRenderer.invoke('post:hotfix', rootPath),
  installKualMrpi: (rootPath, firmware) => ipcRenderer.invoke('post:kualMrpi', { rootPath, firmware }),
  installOtaBlocker: (rootPath, firmware) => ipcRenderer.invoke('post:otaBlocker', { rootPath, firmware }),
  installKoreader: (rootPath, firmware) => ipcRenderer.invoke('post:koreader', { rootPath, firmware }),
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
