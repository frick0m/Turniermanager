// Auflösung des eigenen Protokolls `app://` (Spezifikation 11.2, 11.5 Nr. 3).
// Bewusst ohne Electron-Import, damit die Pfadprüfung unter Node testbar ist.

import path from 'node:path';

export const APP_SCHEME = 'app';
export const APP_HOST = 'local';
export const APP_ENTRY_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;

/** Eigene Dateien aus dem App-Datenverzeichnis (userFiles.js) liegen unter diesem Pfad. */
export const USER_FILES_PREFIX = '/user-files/';
/** Titel aus dem gewählten Musikordner (musicFolder.js). */
export const MUSIC_PREFIX = '/music/';

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
});

/**
 * Bildet eine `app://`-URL auf eine Datei unterhalb von `webRoot` ab.
 * Liefert null für fremde Hosts und für Pfade, die aus `webRoot` herausführen.
 * @param {string} webRoot absoluter Pfad des Ordners `web/`
 * @param {string} requestUrl
 * @returns {string | null}
 */
export function resolveAppPath(webRoot, requestUrl) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST) return null;

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  if (pathname === '/' || pathname === '') pathname = '/index.html';

  const root = path.resolve(webRoot);
  const resolved = path.resolve(root, `.${pathname}`);
  const relative = path.relative(root, resolved);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return resolved;
}

/**
 * Bildet `app://local/user-files/<Name>` auf eine Datei direkt im Ordner der
 * eigenen Dateien ab. Liefert null für alles andere (keine Unterordner, kein Verlassen).
 */
export function resolveUserFilePath(userFilesRoot, requestUrl) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST || !url.pathname.startsWith(USER_FILES_PREFIX)) return null;
  let name;
  try {
    name = decodeURIComponent(url.pathname.slice(USER_FILES_PREFIX.length));
  } catch {
    return null;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name.includes('..')) return null;
  return path.join(path.resolve(userFilesRoot), name);
}

/** Gehört die Anfrage zu den eigenen Dateien? */
export function isUserFileRequest(requestUrl) {
  try {
    return new URL(requestUrl).pathname.startsWith(USER_FILES_PREFIX);
  } catch {
    return false;
  }
}

/** Gehört die Anfrage zum Musikordner? */
export function isMusicRequest(requestUrl) {
  try {
    const url = new URL(requestUrl);
    return url.host === APP_HOST && url.pathname.startsWith(MUSIC_PREFIX);
  } catch {
    return false;
  }
}

/**
 * Titel-ID (relativer Pfad mit „/“) aus `app://local/music/<Pfad>` oder null.
 * Ob die ID gültig ist und im Musikordner liegt, prüft musicFolder.js.
 */
export function musicTrackIdFromUrl(requestUrl) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST || !url.pathname.startsWith(MUSIC_PREFIX)) return null;
  try {
    return url.pathname.slice(MUSIC_PREFIX.length).split('/').map(decodeURIComponent).join('/');
  } catch {
    return null;
  }
}

/** MIME-Typ anhand der Dateiendung; unbekannte Endungen gelten als Binärdaten. */
export function mimeTypeFor(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}
