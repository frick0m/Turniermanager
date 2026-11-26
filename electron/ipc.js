// IPC-Handler des Hauptprozesses für die Preload-Brücke.
// Jede Antwort ist ein Umschlag { ok: true, value } | { ok: false, code, message },
// weil Fehlerklassen IPC nicht überstehen; der Electron-Adapter macht daraus
// wieder PlatformError.
//
// Stand: Themen `system`, `plans` (Plandateien seit Phase 2) und aus `media` die
// eigenen Dateien (Signaltöne seit Phase 3). Laufzeitdaten (SQLite) und
// Einstellungen folgen in Phase 4, Musik in Phase 5.

import { app, BrowserWindow, dialog, ipcMain, powerMonitor, powerSaveBlocker } from 'electron';
import path from 'node:path';

import { PlatformErrorCode } from '../web/platform/contract.js';
import { PLANS_DIRECTORY, createPlanStore } from './planStore.js';
import { USER_FILES_DIRECTORY, createUserFileStore } from './userFiles.js';
import { LOG_DIRECTORY, createLogFile } from './logFile.js';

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

/** Registriert einen Handler, dessen Ergebnis bzw. Fehler als Umschlag zurückgeht. */
function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, value: await fn(...args) };
    } catch (error) {
      return {
        ok: false,
        code: error?.name === 'PlatformError' ? error.code : PlatformErrorCode.STORAGE_FAILED,
        message: error?.message ?? String(error),
      };
    }
  });
}

const parentWindow = () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];

export function registerIpcHandlers() {
  handle('system:getInfo', () => ({ appVersion: app.getVersion(), platform: 'electron' }));

  // Technisches Protokoll: rotierende Logdatei im App-Datenverzeichnis (11.5 Nr. 16).
  const logFile = createLogFile(path.join(app.getPath('userData'), LOG_DIRECTORY));
  logFile.append(`[info] [app] Start, Version ${app.getVersion()}, Electron ${process.versions.electron}`);
  handle('system:logError', (entry) => {
    const level = entry?.level === 'info' ? 'info' : 'error';
    const source = typeof entry?.source === 'string' ? entry.source : 'unbekannt';
    const message = typeof entry?.message === 'string' ? entry.message : String(entry);
    const stack = level === 'error' && typeof entry?.stack === 'string' ? ` | ${entry.stack}` : '';
    if (level === 'error') console.error(`[${source}] ${message}`);
    return logFile.append(`[${level}] [${source}] ${message}${stack}`);
  });

  handle('system:setKeepAwake', (on) => setKeepAwake(Boolean(on)));

  const plans = createPlanStore(path.join(app.getPath('userData'), PLANS_DIRECTORY), {
    showOpenDialog: (options) => dialog.showOpenDialog(parentWindow(), options),
    showSaveDialog: (options) => dialog.showSaveDialog(parentWindow(), options),
  });
  handle('plans:list', () => plans.list());
  handle('plans:read', (id) => plans.read(id));
  handle('plans:write', (id, plan) => plans.write(id, plan));
  handle('plans:remove', (id) => plans.remove(id));
  handle('plans:importFile', () => plans.importFile());
  handle('plans:exportFile', (id) => plans.exportFile(id));

  const userFiles = createUserFileStore(path.join(app.getPath('userData'), USER_FILES_DIRECTORY), {
    showOpenDialog: (options) => dialog.showOpenDialog(parentWindow(), options),
  });
  handle('media:importUserFile', (kind) => userFiles.importUserFile(kind));
  handle('media:getUserFileUrl', (fileId) => userFiles.getUserFileUrl(fileId));

  powerMonitor.on('suspend', () => sendLifecycle('suspend'));
  powerMonitor.on('resume', () => sendLifecycle('resume'));
}
