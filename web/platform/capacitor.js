// Capacitor-Implementierung der Plattformschnittstelle für Android
// (Spezifikation 11.1, Doc/Android.md A4). Spricht das Betriebssystem nur über
// `window.Capacitor.Plugins` an:
// - LocalFiles, LocalMedia, TextDocuments, AudioOutput (eigene Plugins, android/…/*.java):
//   Pläne und Protokoll; Musikordner, eigene Töne und Logo; Textdateien über die
//   Systemdialoge; Wechsel des Audio-Ausgabegeräts
// - CapacitorSQLite: Laufzeitstand und Einstellungen
// - App: Hintergrund/Vordergrund, Version; KeepAwake: Bildschirm wach halten
//
// Musik und eigene Dateien liefert LocalContentClient.java unter dem Ursprung der App aus.

import { createCapacitorDatabase } from './capacitorDatabase.js';
import { LifecycleEvent, PlatformError, PlatformErrorCode } from './contract.js';

/** Ereignisse des App-Plugins; `pause` kommt auch bei der Ein-/Aus-Taste. */
const LIFECYCLE_LISTENERS = Object.freeze({
  pause: LifecycleEvent.BACKGROUND,
  resume: LifecycleEvent.FOREGROUND,
});

const MUSIC_PREFIX = '/_music/';
const USER_FILES_PREFIX = '/_user-files/';
const JSON_TYPE = 'application/json';

/** Fehler der eigenen Plugins tragen schon einen Code des Vertrags. */
async function translated(promise) {
  try {
    return await promise;
  } catch (error) {
    const code = Object.hasOwn(PlatformErrorCode, error?.code) ? error.code : PlatformErrorCode.STORAGE_FAILED;
    throw new PlatformError(code, error?.message);
  }
}

function parsePlan(id, content) {
  try {
    return JSON.parse(content);
  } catch {
    throw new PlatformError(PlatformErrorCode.UNREADABLE, `Plan „${id}“ ist kein gültiges JSON`);
  }
}

function planName(id, content) {
  try {
    const { name } = JSON.parse(content);
    return typeof name === 'string' && name.trim() !== '' ? name : id;
  } catch {
    return id;
  }
}

const notFound = (what) => new PlatformError(PlatformErrorCode.NOT_FOUND, `${what} nicht gefunden`);

/** Meldet einen Zuhörer an; die gelieferte Abmeldung wirkt sofort, auch wenn das Plugin noch antwortet. */
function listen(plugin, eventName, callback) {
  let active = true;
  const handle = plugin.addListener(eventName, () => { if (active) callback(); });
  return () => {
    active = false;
    Promise.resolve(handle).then((listener) => listener.remove());
  };
}

/** @param {object} plugins `window.Capacitor.Plugins` */
export function createCapacitorPlatform({
  LocalFiles, LocalMedia, TextDocuments, AudioOutput, CapacitorSQLite, App, KeepAwake,
}) {
  const { runtime, settings } = createCapacitorDatabase(CapacitorSQLite);

  const saveText = (fileName, mimeType, content) => translated(TextDocuments.saveText({ fileName, mimeType, content }));
  const readPlan = async (id) => parsePlan(id, (await translated(LocalFiles.readPlan({ id }))).content);

  return {
    plans: {
      async list() {
        const { plans } = await translated(LocalFiles.listPlans());
        return plans
          .map(({ id, content }) => ({ id, name: planName(id, content) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'de'));
      },
      read: readPlan,
      async write(id, plan) {
        await translated(LocalFiles.writePlan({ id, content: `${JSON.stringify(plan, null, 2)}\n` }));
      },
      async remove(id) {
        await translated(LocalFiles.removePlan({ id }));
      },
      importFile: () => translated(TextDocuments.openText()),
      async exportFile(id) {
        const { content } = await translated(LocalFiles.readPlan({ id }));
        return saveText(`${id}.json`, JSON_TYPE, content);
      },
    },
    runtime,
    settings,
    media: {
      chooseMusicFolder: () => translated(LocalMedia.chooseMusicFolder()),
      getMusicFolder: async () => (await translated(LocalMedia.getMusicFolder())).folder ?? null,
      async listTracks() {
        const { ids } = await translated(LocalMedia.listTracks());
        const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
        return ids.sort(collator.compare).map((id) => ({ id, name: id }));
      },
      async getTrackUrl(trackId) {
        if (!(await translated(LocalMedia.hasTrack({ id: trackId }))).found) throw notFound(`Titel „${trackId}“`);
        return MUSIC_PREFIX + trackId.split('/').map(encodeURIComponent).join('/');
      },
      importUserFile: (kind) => translated(LocalMedia.importUserFile({ kind })),
      async getUserFileUrl(fileId) {
        if (!(await translated(LocalMedia.hasUserFile({ id: fileId }))).found) throw notFound(`Datei „${fileId}“`);
        return USER_FILES_PREFIX + encodeURIComponent(fileId);
      },
      async exportPlaylist(content) {
        if (typeof content !== 'string') {
          throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, 'Playlist muss ein String sein');
        }
        return saveText('playlist.json', JSON_TYPE, content);
      },
      async importPlaylist() {
        const { status, content } = await translated(TextDocuments.openText());
        return status === 'ok' ? { status, content } : { status };
      },
    },
    system: {
      async getInfo() {
        const { version } = await translated(App.getInfo());
        return { appVersion: version, platform: 'capacitor' };
      },
      async logError({ source, message, stack, level }) {
        const shownLevel = level === 'info' ? 'info' : 'error';
        const details = shownLevel === 'error' && stack ? ` | ${stack}` : '';
        await translated(LocalFiles.appendLog({ line: `[${shownLevel}] [${source}] ${message}${details}` }));
      },
      // Der App-Speicher ist unter Android nicht einsehbar (Entscheidung 5), dafür der Export.
      openLogFolder: async () => ({ status: 'unavailable' }),
      async exportLog() {
        const { content } = await translated(LocalFiles.readLog());
        return saveText('turniermanager-log.txt', 'text/plain', content);
      },
      async setKeepAwake(on) {
        await translated(on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
      },
      onLifecycle(callback) {
        const unsubscribe = Object.entries(LIFECYCLE_LISTENERS).map(([name, event]) => listen(App, name, () => callback(event)));
        return () => unsubscribe.forEach((stop) => stop());
      },
      onAudioOutputChange: (callback) => listen(AudioOutput, 'change', () => callback()),
    },
  };
}
