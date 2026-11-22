const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('woDesktop', {
  saveMarkdown: (defaultName, content, options) => ipcRenderer.invoke('wo:save-markdown', { defaultName, content, options }),
  pickDirectory: () => ipcRenderer.invoke('wo:pick-directory'),
})
