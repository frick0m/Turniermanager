// IPC-Handler des Hauptprozesses für die Preload-Brücke.
// Stand Phase 0: Thema `system`. Pläne, Laufzeitdaten (SQLite) und
// Einstellungen folgen in Phase 4, Medien in Phase 5.

import { app, ipcMain, powerMonitor, powerSaveBlocker, BrowserWindow } from 'electron';

let keepAwakeBlockerId = null;

function setKeepAwake(on) {
  if (on && keepAwakeBlockerId === null) {
    // 'prevent-display-sleep' hält System und Bildschirm wach (9.2).
    keepAwakeBlockerId = powerSaveBlocker.start('prevent-display-sleep');
  } else if (!on && keepAwakeBlockerId !== null) {
    powerSaveBlocker.stop(keepAwakeBlockerId);
    keepAwakeBlockerId = null;
  }
}

function sendLifecycle(event) {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('system:lifecycle', event);
  }
}

export function registerIpcHandlers() {
  ipcMain.handle('system:getInfo', () => ({
    appVersion: app.getVersion(),
    platform: 'electron',
  }));

  ipcMain.handle('system:logError', (_event, entry) => {
    // Phase 4: rotierende Logdatei im App-Datenverzeichnis (11.5 Nr. 16).
    const source = typeof entry?.source === 'string' ? entry.source : 'unbekannt';
    const message = typeof entry?.message === 'string' ? entry.message : String(entry);
    console.error(`[${source}] ${message}`);
  });

  ipcMain.handle('system:setKeepAwake', (_event, on) => {
    setKeepAwake(Boolean(on));
  });

  powerMonitor.on('suspend', () => sendLifecycle('suspend'));
  powerMonitor.on('resume', () => sendLifecycle('resume'));
}
