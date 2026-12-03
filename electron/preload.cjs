// Preload-Skript (Spezifikation 11.2, 11.5 Nr. 3).
// Läuft in der Sandbox und bleibt deshalb CommonJS. Einzige Brücke zwischen
// Oberfläche und Hauptprozess: `window.tmBridge`. Es werden nur einzelne,
// klar benannte Funktionen freigegeben – nie `ipcRenderer` selbst.
// Antworten sind Umschläge { ok, value } | { ok: false, code, message } (ipc.js).

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('tmBridge', {
  system: {
    getInfo: invoke('system:getInfo'),
    logError: invoke('system:logError'),
    openLogFolder: invoke('system:openLogFolder'),
    setKeepAwake: (on) => ipcRenderer.invoke('system:setKeepAwake', Boolean(on)),
    onLifecycle(callback) {
      const listener = (_event, lifecycleEvent) => callback(lifecycleEvent);
      ipcRenderer.on('system:lifecycle', listener);
      return () => ipcRenderer.removeListener('system:lifecycle', listener);
    },
  },
  plans: {
    list: invoke('plans:list'),
    read: invoke('plans:read'),
    write: invoke('plans:write'),
    remove: invoke('plans:remove'),
    importFile: invoke('plans:importFile'),
    exportFile: invoke('plans:exportFile'),
  },
  runtime: {
    load: invoke('runtime:load'),
    save: invoke('runtime:save'),
    clear: invoke('runtime:clear'),
  },
  settings: {
    get: invoke('settings:get'),
    set: invoke('settings:set'),
    getAll: invoke('settings:getAll'),
  },
  media: {
    chooseMusicFolder: invoke('media:chooseMusicFolder'),
    getMusicFolder: invoke('media:getMusicFolder'),
    listTracks: invoke('media:listTracks'),
    getTrackUrl: invoke('media:getTrackUrl'),
    importUserFile: invoke('media:importUserFile'),
    getUserFileUrl: invoke('media:getUserFileUrl'),
    exportPlaylist: invoke('media:exportPlaylist'),
    importPlaylist: invoke('media:importPlaylist'),
  },
});
