// 预加载脚本：只暴露白名单方法给界面，渲染进程拿不到 Node
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('dsh', {
  status: () => ipcRenderer.invoke('status'),
  start: () => ipcRenderer.invoke('start'),
  stop: () => ipcRenderer.invoke('stop'),
  restart: () => ipcRenderer.invoke('restart'),
  logs: (lines) => ipcRenderer.invoke('logs', lines),
  diagnostics: () => ipcRenderer.invoke('diagnostics'),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'),
  openPanel: () => ipcRenderer.invoke('openPanel'),
  copyLink: () => ipcRenderer.invoke('copyLink'),
  openPath: (which) => ipcRenderer.invoke('openPath', which),
  askStop: () => ipcRenderer.invoke('askStop')
})
