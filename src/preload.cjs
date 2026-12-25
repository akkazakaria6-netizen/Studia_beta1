const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('studia', {
  call: async (name, ...args) => {
    const r = await ipcRenderer.invoke('studia', name, ...args);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  on: (listener) => { ipcRenderer.on('studia', (_, name, value) => listener(name, value)); },
  windows: process.platform === 'win32',
});
