// Speicher-Implementierung der Plattformschnittstelle (Spezifikation 11.1).
// Hält alle Daten nur im Arbeitsspeicher. Dient der Entwicklung im Browser und
// den Tests. Über `simulate` lassen sich Benutzer- und Systemaktionen
// nachstellen (Dateiauswahl, Standby, Wechsel des Ausgabegeräts).

import {
  LifecycleEvent, PlatformError, PlatformErrorCode, UserFileKind,
} from './contract.js';

const copy = (value) => (value === undefined ? undefined : structuredClone(value));
const CANCELLED = Object.freeze({ status: 'cancelled' });

/**
 * @param {object} [options]
 * @param {string} [options.appVersion]
 * @param {string} [options.platformName] Name, den system.getInfo() meldet
 */
export function createMemoryPlatform({ appVersion = '0.0.0-dev', platformName = 'memory' } = {}) {
  const plans = new Map();
  const settings = new Map();
  let runtimeSnapshot = null;

  let musicFolder = null; // { id, name, available, tracks: Map<id, {id, name}> }
  const userFiles = new Map(); // id → { id, name, kind }
  let nextId = 1;

  const pendingFilePicks = [];
  const pendingFolderPicks = [];
  const exportedFiles = [];
  const errorLog = [];
  let keepAwake = false;

  const lifecycleListeners = new Set();
  const audioOutputListeners = new Set();

  const notFound = (what) => new PlatformError(PlatformErrorCode.NOT_FOUND, `${what} nicht gefunden`);

  function takeFilePick() {
    return pendingFilePicks.length > 0 ? pendingFilePicks.shift() : null;
  }

  function subscribe(set, callback) {
    set.add(callback);
    return () => set.delete(callback);
  }

  function emit(set, ...args) {
    for (const callback of [...set]) callback(...args);
  }

  const platform = {
    plans: {
      async list() {
        return [...plans.entries()].map(([id, plan]) => ({
          id,
          name: typeof plan?.name === 'string' && plan.name.trim() !== '' ? plan.name : id,
        }));
      },
      async read(id) {
        if (!plans.has(id)) throw notFound(`Plan "${id}"`);
        return copy(plans.get(id));
      },
      async write(id, plan) {
        if (typeof id !== 'string' || id.trim() === '') {
          throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, 'Plan-ID fehlt');
        }
        plans.set(id, copy(plan));
      },
      async remove(id) {
        if (!plans.delete(id)) throw notFound(`Plan "${id}"`);
      },
      async importFile() {
        const pick = takeFilePick();
        if (!pick) return CANCELLED;
        return { status: 'ok', fileName: pick.fileName, content: pick.content };
      },
      async exportFile(id) {
        if (!plans.has(id)) throw notFound(`Plan "${id}"`);
        exportedFiles.push({ kind: 'plan', id, content: JSON.stringify(plans.get(id), null, 2) });
        return { status: 'ok' };
      },
    },

    runtime: {
      async load() {
        return copy(runtimeSnapshot);
      },
      async save(snapshot) {
        runtimeSnapshot = copy(snapshot);
      },
      async clear() {
        runtimeSnapshot = null;
      },
    },

    settings: {
      async get(key) {
        return settings.has(key) ? copy(settings.get(key)) : null;
      },
      async set(key, value) {
        settings.set(key, copy(value));
      },
      async getAll() {
        return Object.fromEntries([...settings.entries()].map(([k, v]) => [k, copy(v)]));
      },
    },

    media: {
      async chooseMusicFolder() {
        const pick = pendingFolderPicks.length > 0 ? pendingFolderPicks.shift() : null;
        if (!pick) return CANCELLED;
        const tracks = new Map();
        for (const name of pick.tracks ?? []) {
          const id = `track-${nextId++}`;
          tracks.set(id, { id, name });
        }
        musicFolder = { id: `folder-${nextId++}`, name: pick.name, available: true, tracks };
        return { status: 'ok', folder: { id: musicFolder.id, name: musicFolder.name } };
      },
      async getMusicFolder() {
        return musicFolder ? { id: musicFolder.id, name: musicFolder.name } : null;
      },
      async listTracks() {
        if (!musicFolder) return [];
        if (!musicFolder.available) {
          throw new PlatformError(PlatformErrorCode.FOLDER_UNAVAILABLE, 'Musikordner nicht lesbar');
        }
        return [...musicFolder.tracks.values()].map((track) => ({ ...track }));
      },
      async getTrackUrl(trackId) {
        if (!musicFolder?.tracks.has(trackId)) throw notFound(`Titel "${trackId}"`);
        return `memory://music/${encodeURIComponent(trackId)}`;
      },
      async importUserFile(kind) {
        if (!Object.values(UserFileKind).includes(kind)) {
          throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, `Unbekannte Dateiart "${kind}"`);
        }
        const pick = takeFilePick();
        if (!pick) return CANCELLED;
        const file = { id: `${kind}-${nextId++}`, name: pick.fileName, kind };
        userFiles.set(file.id, file);
        return { status: 'ok', file: { id: file.id, name: file.name } };
      },
      async getUserFileUrl(fileId) {
        if (!userFiles.has(fileId)) throw notFound(`Datei "${fileId}"`);
        return `memory://files/${encodeURIComponent(fileId)}`;
      },
      async exportPlaylist(content) {
        if (typeof content !== 'string') {
          throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, 'Playlist muss ein String sein');
        }
        exportedFiles.push({ kind: 'playlist', content });
        return { status: 'ok' };
      },
      async importPlaylist() {
        const pick = takeFilePick();
        if (!pick) return CANCELLED;
        return { status: 'ok', content: pick.content };
      },
    },

    system: {
      async getInfo() {
        return { appVersion, platform: platformName };
      },
      async logError(entry) {
        errorLog.push({ ...entry, loggedAt: Date.now() });
      },
      async openLogFolder() {
        // Das Protokoll liegt nur im Speicher, einen Ordner gibt es nicht.
        return { status: 'unavailable' };
      },
      async exportLog() {
        return { status: 'unavailable' };
      },
      async setKeepAwake(on) {
        keepAwake = Boolean(on);
      },
      onLifecycle(callback) {
        return subscribe(lifecycleListeners, callback);
      },
      onAudioOutputChange(callback) {
        return subscribe(audioOutputListeners, callback);
      },
    },

    /** Nur für Entwicklung und Tests – nicht Teil des Vertrags. */
    simulate: {
      /** Nächste Dateiauswahl (Import, eigener Ton, Logo) liefert diese Datei. */
      pickFile(fileName, content = '') {
        pendingFilePicks.push({ fileName, content });
      },
      /** Nächste Ordnerauswahl liefert diesen Musikordner. */
      pickMusicFolder(name, tracks = []) {
        pendingFolderPicks.push({ name, tracks });
      },
      /** Musikordner wird unlesbar (z. B. USB-Stick gezogen). */
      makeMusicFolderUnavailable() {
        if (musicFolder) musicFolder.available = false;
      },
      lifecycle(event) {
        if (!Object.values(LifecycleEvent).includes(event)) throw new TypeError(`Unbekanntes Ereignis ${event}`);
        emit(lifecycleListeners, event);
      },
      audioOutputChange() {
        emit(audioOutputListeners);
      },
      get keepAwake() { return keepAwake; },
      get errorLog() { return errorLog.map((e) => ({ ...e })); },
      get exportedFiles() { return exportedFiles.map((f) => ({ ...f })); },
    },
  };

  return platform;
}
