// Musikordner des Geräts (Spezifikation 7.1, 7.2, 11.2).
//
// - Der Benutzer wählt den Ordner über den Ordnerdialog. Der Pfad liegt in einer
//   eigenen Datei im App-Datenverzeichnis und nicht in den Geräteeinstellungen:
//   So kann die Oberfläche den freigegebenen Ordner nicht selbst umsetzen.
// - Titel werden nur gelesen, nie kopiert oder verändert. Ihre ID ist der Pfad
//   relativ zum Musikordner mit „/“ (z. B. „Pause/Titel 1.mp3“).
// - Ausgeliefert wird nur, was im gewählten Ordner liegt (auch nach Auflösen von
//   Verknüpfungen) und eine Audio-Endung hat.
// Bewusst ohne Electron-Import: Dialoge werden übergeben (testbar).

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  mkdir, readdir, readFile, realpath, rename, stat, writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import { PlatformError, PlatformErrorCode } from '../web/platform/contract.js';
import { MUSIC_PREFIX } from './app-protocol.js';

export const MUSIC_FOLDER_FILE = 'musikordner.json';
export const AUDIO_EXTENSIONS = Object.freeze(['.mp3', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav', '.flac', '.webm']);
/** Grenzen gegen versehentlich gewählte Riesenordner (z. B. ein ganzes Laufwerk). */
export const MAX_TRACKS = 5000;
export const MAX_DEPTH = 6;
export const MAX_PLAYLIST_FILE_BYTES = 2 * 1024 * 1024;

const PLAYLIST_EXPORT_FILTER = [{ name: 'Playlist (JSON)', extensions: ['json'] }];
/** Import auch aus anderen Programmen (M3U); die Zuordnung macht der Kern (web/core/m3u.js). */
export const PLAYLIST_IMPORT_FILTER = Object.freeze([{ name: 'Playlist (JSON, M3U)', extensions: ['json', 'm3u', 'm3u8'] }]);

const isAudioFile = (name) => AUDIO_EXTENSIONS.includes(path.extname(name).toLowerCase());

/**
 * Text einer Playlist-Datei. UTF-8 (eigener Export, .m3u8; ein BOM entfällt);
 * ältere .m3u-Dateien ohne gültiges UTF-8 stammen meist aus Windows-Programmen
 * und sind dann Windows-1252 kodiert (Umlaute bleiben richtig).
 * @param {Uint8Array} bytes
 */
export function decodePlaylistText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Prüft eine Titel-ID (relativer Pfad mit „/“) und liefert ihre Bestandteile oder null. */
export function trackSegments(trackId) {
  if (typeof trackId !== 'string' || trackId.length === 0 || trackId.length > 1000) return null;
  if (trackId.includes('\\') || trackId.includes('\0') || !isAudioFile(trackId)) return null;
  const segments = trackId.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) return null;
  return segments;
}

/** Liegt `candidate` innerhalb von `root` (beide absolut)? */
function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

const notFound = (what) => new PlatformError(PlatformErrorCode.NOT_FOUND, `${what} nicht gefunden`);

/**
 * @param {string} stateFile Datei, in der der gewählte Ordner steht
 * @param {object} dialogs
 * @param {(options: object) => Promise<{ canceled: boolean, filePaths: string[] }>} dialogs.showOpenDialog
 * @param {(options: object) => Promise<{ canceled: boolean, filePath?: string }>} dialogs.showSaveDialog
 */
export function createMusicFolderStore(stateFile, { showOpenDialog, showSaveDialog }) {
  let folderPath; // undefined = noch nicht gelesen

  async function currentFolder() {
    if (folderPath !== undefined) return folderPath;
    try {
      const saved = JSON.parse(await readFile(stateFile, 'utf8'));
      folderPath = typeof saved?.path === 'string' && path.isAbsolute(saved.path) ? saved.path : null;
    } catch {
      folderPath = null;
    }
    return folderPath;
  }

  async function saveFolder(chosen) {
    await mkdir(path.dirname(stateFile), { recursive: true });
    const temp = `${stateFile}.tmp`;
    await writeFile(temp, JSON.stringify({ path: chosen }), 'utf8');
    await rename(temp, stateFile);
    folderPath = chosen;
  }

  const folderInfo = (folder) => ({
    id: createHash('sha256').update(folder).digest('hex').slice(0, 16),
    name: path.basename(folder) || folder,
  });

  async function collectTracks(root) {
    const tracks = [];
    async function walk(directory, prefix, depth) {
      const entries = await readdir(directory, { withFileTypes: true });
      for (const entry of entries) {
        if (tracks.length >= MAX_TRACKS) return;
        // Verknüpfungen und versteckte Einträge werden nicht verfolgt.
        if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          if (depth < MAX_DEPTH) {
            try {
              await walk(path.join(directory, entry.name), relative, depth + 1);
            } catch {
              // nicht lesbarer Unterordner: übergehen
            }
          }
        } else if (entry.isFile() && trackSegments(relative)) {
          tracks.push({ id: relative, name: relative });
        }
      }
    }
    await walk(root, '', 0);
    const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
    return tracks.sort((a, b) => collator.compare(a.id, b.id));
  }

  /**
   * Absoluter Pfad eines Titels oder null – nur innerhalb des gewählten
   * Ordners, auch nach Auflösen von Verknüpfungen (11.2).
   */
  async function trackPath(trackId) {
    const segments = trackSegments(trackId);
    const folder = await currentFolder();
    if (!segments || !folder) return null;
    try {
      const root = await realpath(folder);
      const resolved = await realpath(path.join(root, ...segments));
      if (!isInside(root, resolved) || !(await stat(resolved)).isFile()) return null;
      return resolved;
    } catch {
      return null;
    }
  }

  return {
    trackPath,

    async chooseMusicFolder() {
      const result = await showOpenDialog({ title: 'Musikordner wählen', properties: ['openDirectory'] });
      if (result.canceled || result.filePaths.length === 0) return { status: 'cancelled' };
      const chosen = path.resolve(result.filePaths[0]);
      try {
        await saveFolder(chosen);
      } catch (error) {
        throw new PlatformError(PlatformErrorCode.STORAGE_FAILED, `Musikordner konnte nicht gespeichert werden: ${error.message}`);
      }
      return { status: 'ok', folder: folderInfo(chosen) };
    },

    async getMusicFolder() {
      const folder = await currentFolder();
      return folder ? folderInfo(folder) : null;
    },

    async listTracks() {
      const folder = await currentFolder();
      if (!folder) return [];
      try {
        return await collectTracks(folder);
      } catch (error) {
        throw new PlatformError(PlatformErrorCode.FOLDER_UNAVAILABLE, `Musikordner „${path.basename(folder)}“ ist nicht lesbar (${error.code ?? error.message})`);
      }
    },

    async getTrackUrl(trackId) {
      if (!(await trackPath(trackId))) throw notFound(`Titel „${trackId}“`);
      return `app://local${MUSIC_PREFIX}${trackId.split('/').map(encodeURIComponent).join('/')}`;
    },

    async exportPlaylist(content) {
      if (typeof content !== 'string') {
        throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, 'Playlist muss ein String sein');
      }
      const result = await showSaveDialog({ title: 'Playlist exportieren', defaultPath: 'playlist.json', filters: PLAYLIST_EXPORT_FILTER });
      if (result.canceled || !result.filePath) return { status: 'cancelled' };
      try {
        await writeFile(result.filePath, content, 'utf8');
      } catch (error) {
        throw new PlatformError(PlatformErrorCode.STORAGE_FAILED, `Playlist konnte nicht gespeichert werden: ${error.message}`);
      }
      return { status: 'ok' };
    },

    async importPlaylist() {
      const result = await showOpenDialog({ title: 'Playlist importieren', filters: PLAYLIST_IMPORT_FILTER, properties: ['openFile'] });
      if (result.canceled || result.filePaths.length === 0) return { status: 'cancelled' };
      const file = result.filePaths[0];
      try {
        if ((await stat(file)).size > MAX_PLAYLIST_FILE_BYTES) {
          throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, 'Die Datei ist zu groß für eine Playlist.');
        }
        return { status: 'ok', content: decodePlaylistText(await readFile(file)) };
      } catch (error) {
        if (error instanceof PlatformError) throw error;
        throw new PlatformError(PlatformErrorCode.UNREADABLE, `Playlist konnte nicht gelesen werden: ${error.message}`);
      }
    },
  };
}

/**
 * Antwort für eine Musikdatei mit Unterstützung für Teilbereiche (Range), damit
 * die Wiedergabe springen und die Dauer ermitteln kann.
 * @param {string} filePath geprüfter absoluter Pfad
 * @param {string | null} rangeHeader
 * @returns {Promise<{ status: number, headers: Record<string,string>, stream: import('node:stream').Readable | null }>}
 */
export async function openTrackResponse(filePath, rangeHeader, contentType) {
  const { size } = await stat(filePath);
  const range = parseRangeHeader(rangeHeader, size);
  if (range === 'invalid') {
    return { status: 416, headers: { 'content-range': `bytes */${size}` }, stream: null };
  }
  const headers = { 'content-type': contentType, 'accept-ranges': 'bytes' };
  if (size === 0) return { status: 200, headers: { ...headers, 'content-length': '0' }, stream: null };
  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  headers['content-length'] = String(end - start + 1);
  if (range) headers['content-range'] = `bytes ${start}-${end}/${size}`;
  return { status: range ? 206 : 200, headers, stream: createReadStream(filePath, { start, end }) };
}

/**
 * Wertet einen Range-Header „bytes=Start-Ende“ aus (nur ein Bereich).
 * @returns {{ start: number, end: number } | null | 'invalid'} null = ganze Datei
 */
export function parseRangeHeader(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) return 'invalid';
  let start;
  let end;
  if (match[1] === '') {
    // „bytes=-500“: die letzten 500 Bytes
    const suffix = Number(match[2]);
    if (suffix === 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start >= size || start > end) return 'invalid';
  return { start, end };
}
