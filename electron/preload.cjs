// Preload-Skript (Spezifikation 11.2, 11.5 Nr. 3).
// Läuft in der Sandbox und bleibt deshalb CommonJS. Einzige Brücke zwischen
// Oberfläche und Hauptprozess: `window.tmBridge`. Es werden nur einzelne,
// klar benannte Funktionen freigegeben – nie `ipcRenderer` selbst.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tmBridge', {
  system: {
    getInfo: () => ipcRenderer.invoke('system:getInfo'),
    logError: (entry) => ipcRenderer.invoke('system:logError', entry),
    setKeepAwake: (on) => ipcRenderer.invoke('system:setKeepAwake', Boolean(on)),
    onLifecycle(callback) {
      const listener = (_event, lifecycleEvent) => callback(lifecycleEvent);
      ipcRenderer.on('system:lifecycle', listener);
      return () => ipcRenderer.removeListener('system:lifecycle', listener);
    },
  },
});
