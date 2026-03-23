import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  onDocumentInfo: (callback: (data: any) => void) => {
    ipcRenderer.on('hwp:documentInfo', (_event, data) => callback(data));
  },
  showOpenDialog: () => ipcRenderer.invoke('dialog:openFile'),
  spawnDocument: (filePath?: string) => ipcRenderer.invoke('dialog:spawnDocument', filePath),
  sendWorkerJob: (action: string, type: string, data: any) => ipcRenderer.invoke('worker:job', action, type, data),
  sendWidgetSnap: () => ipcRenderer.send('widget:click-snap'),
  onSnapActivated: (callback: () => void) => ipcRenderer.on('hwp:snap-activated', () => callback()),
  onDisconnected: (callback: () => void) => ipcRenderer.on('hwp:disconnected', () => callback()),
  loadConfig: () => ipcRenderer.invoke('config:load'),
  saveConfig: (cfg: any) => ipcRenderer.invoke('config:save', cfg)
});
