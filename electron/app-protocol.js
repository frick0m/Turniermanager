// Auflösung des eigenen Protokolls `app://` (Spezifikation 11.2, 11.5 Nr. 3).
// Bewusst ohne Electron-Import, damit die Pfadprüfung unter Node testbar ist.

import path from 'node:path';

export const APP_SCHEME = 'app';
export const APP_HOST = 'local';
export const APP_ENTRY_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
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

/** MIME-Typ anhand der Dateiendung; unbekannte Endungen gelten als Binärdaten. */
export function mimeTypeFor(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}
