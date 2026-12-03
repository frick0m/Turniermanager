// IPC-Handler des Hauptprozesses für die Preload-Brücke.
// Jede Antwort ist ein Umschlag { ok: true, value } | { ok: false, code, message },
// weil Fehlerklassen IPC nicht überstehen; der Electron-Adapter macht daraus
// wieder PlatformError.
//
// Alle Themen der Plattformschnittstelle: `system`, `plans` (Plandateien),
// `runtime` und `settings` (SQLite) sowie `media` (Musikordner, eigene Dateien).

import {
  app, BrowserWindow, dialog, ipcMain, powerMonitor, powerSaveBlocker, shell,
} from 'electron';
import os from 'node:os';
import path from 'node:path';

import { PlatformErrorCode } from '../web/platform/contract.js';
import { PLANS_DIRECTORY, createPlanStore } from './planStore.js';
import { USER_FILES_DIRECTORY, createUserFileStore } from './userFiles.js';
import { LOG_DIRECTORY, createLogFile } from './logFile.js';
import { DATABASE_FILE, DatabaseStatus, openDatabase } from './database.js';
import { MUSIC_FOLDER_FILE, createMusicFolderStore } from './musicFolder.js';
import { describeStart, isPortable } from './startDiagnostics.js';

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
  logFile.info('app', describeStart({
    appVersion: app.getVersion(),
    versions: process.versions,
    packaged: app.isPackaged,
    portable: isPortable(process.env),
    system: { platform: process.platform, release: os.release(), arch: process.arch },
  }));
  handle('system:logError', (entry) => {
    const level = entry?.level === 'info' ? 'info' : 'error';
    const source = typeof entry?.source === 'string' ? entry.source : 'unbekannt';
    const message = typeof entry?.message === 'string' ? entry.message : String(entry);
    const stack = level === 'error' && typeof entry?.stack === 'string' ? ` | ${entry.stack}` : '';
    if (level === 'error') console.error(`[${source}] ${message}`);
    return logFile.append(`[${level}] [${source}] ${message}${stack}`);
  });

  // Öffnet nur den festen Protokollordner; die Oberfläche übergibt keinen Pfad.
  handle('system:openLogFolder', () => logFile.openFolder((folder) => shell.openPath(folder)));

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

  // Musikordner (7.1): Der Pfad bleibt im Hauptprozess, die Oberfläche kennt nur Name und Titel.
  const music = createMusicFolderStore(path.join(app.getPath('userData'), MUSIC_FOLDER_FILE), {
    showOpenDialog: (options) => dialog.showOpenDialog(parentWindow(), options),
    showSaveDialog: (options) => dialog.showSaveDialog(parentWindow(), options),
  });
  handle('media:chooseMusicFolder', () => music.chooseMusicFolder());
  handle('media:getMusicFolder', () => music.getMusicFolder());
  handle('media:listTracks', () => music.listTracks());
  handle('media:getTrackUrl', (trackId) => music.getTrackUrl(trackId));
  handle('media:exportPlaylist', (content) => music.exportPlaylist(content));
  handle('media:importPlaylist', () => music.importPlaylist());

  // Laufzeitdaten und Geräteeinstellungen in SQLite (9, 11.5 Nr. 1). Startprüfung von node:sqlite (11.5 Nr. 2).
  let openedDb = null;
  const database = openDatabase(path.join(app.getPath('userData'), DATABASE_FILE)).then((db) => {
    openedDb = db;
    logFile.append(db.status === DatabaseStatus.OK
      ? '[info] [db] Datenbank bereit'
      : `[error] [db] Datenbank ${db.status}: ${db.reason}`);
    return db;
  });
  // Synchron schließen, auch bei app.exit(): Die Datei ist dann frei und das WAL zurückgeschrieben.
  const closeDb = () => openedDb?.close();
  app.on('will-quit', closeDb);
  process.on('exit', closeDb);
  const withDb = (fn) => async (...args) => fn(await database, ...args);
  handle('runtime:load', withDb((db) => db.runtime.load()));
  handle('runtime:save', withDb((db, snapshot) => db.runtime.save(snapshot)));
  handle('runtime:clear', withDb((db) => db.runtime.clear()));
  handle('settings:get', withDb((db, key) => db.settings.get(key)));
  handle('settings:set', withDb((db, key, value) => db.settings.set(key, value)));
  handle('settings:getAll', withDb((db) => db.settings.getAll()));

  powerMonitor.on('suspend', () => sendLifecycle('suspend'));
  powerMonitor.on('resume', () => sendLifecycle('resume'));

  return { music, logFile };
}
