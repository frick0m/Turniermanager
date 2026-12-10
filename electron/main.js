// Electron-Hauptprozess (Spezifikation 11.2, 11.5 Nr. 2, Nr. 3).

import { app, BrowserWindow, Menu, protocol, session } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import {
  APP_ENTRY_URL, APP_SCHEME, isMusicRequest, isUserFileRequest, mimeTypeFor, musicTrackIdFromUrl,
  resolveAppPath, resolveUserFilePath,
} from './app-protocol.js';
import { openTrackResponse } from './musicFolder.js';
import { registerIpcHandlers } from './ipc.js';
import { createPermissionPolicy, installPermissionPolicy } from './permissions.js';
import { describeStartTimes } from './startDiagnostics.js';
import { USER_FILES_DIRECTORY } from './userFiles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(here, '..', 'web');
const PRELOAD = path.join(here, 'preload.cjs');
const WINDOW_ICON = path.join(WEB_ROOT, 'assets', 'icon.png');

// Eigene Kopfzeile statt Fensterrahmen: Windows zeichnet nur die Knöpfe −, □, ×
// in den Farben der Kopfzeile (--surface, --text in web/ui/styles.css).
const TITLE_BAR_OVERLAY = { color: '#1b2027', symbolColor: '#f2f4f7', height: 40 };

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
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);

  let mainWindow = null;

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.on('window-all-closed', () => app.quit());

  app.whenReady().then(() => {
    const readyMs = uptimeMs();
    const { music, logFile } = registerIpcHandlers();
    // Kein Menü: Es enthält nichts für den Turnierbetrieb, und mit ihm entfallen
    // Neu laden (Strg+R) und Entwicklerwerkzeuge (Strg+Shift+I) während des Spiels.
    Menu.setApplicationMenu(null);
    // Vor dem ersten Fenster: Berechtigungen sind gesperrt, Ablehnungen werden protokolliert.
    installPermissionPolicy(session.defaultSession, createPermissionPolicy({
      log: (message) => logFile.info('security', message),
    }));
    registerAppProtocol(music);
    mainWindow = createMainWindow();
    mainWindow.on('closed', () => { mainWindow = null; });
    logFile.info('app', describeStartTimes({ readyMs, windowMs: uptimeMs() }));
  });
}

/** Zeit seit dem Start des Hauptprozesses (ms). */
function uptimeMs() {
  return process.uptime() * 1000;
}

/** Musik nur aus dem gewählten Ordner, mit Teilbereichen für die Wiedergabe (7.1, 11.2). */
async function serveMusic(music, request) {
  const filePath = await music.trackPath(musicTrackIdFromUrl(request.url));
  if (!filePath) return new Response('Nicht gefunden', { status: 404 });
  try {
    const { status, headers, stream } = await openTrackResponse(filePath, request.headers.get('range'), mimeTypeFor(filePath));
    return new Response(stream ? Readable.toWeb(stream) : null, { status, headers });
  } catch {
    return new Response('Nicht gefunden', { status: 404 });
  }
}

function registerAppProtocol(music) {
  const userFilesRoot = path.join(app.getPath('userData'), USER_FILES_DIRECTORY);
  protocol.handle(APP_SCHEME, async (request) => {
    if (isMusicRequest(request.url)) return serveMusic(music, request);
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
    icon: WINDOW_ICON,
    backgroundColor: '#111418',
    // Kopfzeile der App ist die Titelleiste (Ziehfläche per CSS app-region).
    titleBarStyle: 'hidden',
    titleBarOverlay: TITLE_BAR_OVERLAY,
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
