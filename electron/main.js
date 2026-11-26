// Electron-Hauptprozess (Spezifikation 11.2, 11.5 Nr. 2, Nr. 3).

import { app, BrowserWindow, protocol } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  APP_ENTRY_URL, APP_SCHEME, isUserFileRequest, mimeTypeFor, resolveAppPath, resolveUserFilePath,
} from './app-protocol.js';
import { registerIpcHandlers } from './ipc.js';
import { USER_FILES_DIRECTORY } from './userFiles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(here, '..', 'web');
const PRELOAD = path.join(here, 'preload.cjs');

// Es läuft höchstens eine Instanz (11.2). Eine zweite Instanz holt die erste
// in den Vordergrund und beendet sich.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  start();
}

function start() {
  // Muss vor `ready` registriert werden. `standard` und `secure` sorgen dafür,
  // dass ES-Module, relative Pfade und `'self'` in der CSP wie bei https funktionieren.
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);

  let mainWindow = null;

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.on('window-all-closed', () => app.quit());

  app.whenReady().then(() => {
    registerAppProtocol();
    registerIpcHandlers();
    mainWindow = createMainWindow();
    mainWindow.on('closed', () => { mainWindow = null; });
  });
}

function registerAppProtocol() {
  const userFilesRoot = path.join(app.getPath('userData'), USER_FILES_DIRECTORY);
  protocol.handle(APP_SCHEME, async (request) => {
    const filePath = isUserFileRequest(request.url)
      ? resolveUserFilePath(userFilesRoot, request.url)
      : resolveAppPath(WEB_ROOT, request.url);
    if (!filePath) return new Response('Nicht gefunden', { status: 404 });
    try {
      const body = await readFile(filePath);
      return new Response(body, { headers: { 'content-type': mimeTypeFor(filePath) } });
    } catch {
      return new Response('Nicht gefunden', { status: 404 });
    }
  });
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Turniermanager',
    backgroundColor: '#111418',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Timer und Signale laufen auch bei verdecktem oder minimiertem Fenster (9.2).
      backgroundThrottling: false,
      // Signaltöne ohne vorherige Nutzergeste (11.2).
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  // Keine Navigation weg von der App und keine neuen Fenster.
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_SCHEME}://`)) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  window.loadURL(APP_ENTRY_URL);
  return window;
}
