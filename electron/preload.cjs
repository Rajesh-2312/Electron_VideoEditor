const { contextBridge, ipcRenderer, webUtils } = require('electron')
const { pathToFileURL } = require('node:url')

contextBridge.exposeInMainWorld('videoEditor', {
  openDialog: () => ipcRenderer.invoke('media:open-dialog'),
  saveDialog: (name) => ipcRenderer.invoke('media:save-dialog', name),
  probe: (filePath) => ipcRenderer.invoke('media:probe', filePath),
  toMediaUrl: (filePath) => pathToFileURL(filePath).href,
  getDroppedPath: (file) => webUtils.getPathForFile(file),
  exportVideo: (payload) => ipcRenderer.invoke('export:start', payload),
  onExportProgress: (callback) => {
    const listener = (_event, value) => callback(value)
    ipcRenderer.on('export:progress', listener)
    return () => ipcRenderer.removeListener('export:progress', listener)
  },
})
