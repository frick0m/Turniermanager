// Capacitor-Implementierung der Plattformschnittstelle für Android
// (Spezifikation 11.1, Doc/Android.md A4). Spricht das Betriebssystem nur über
// `window.Capacitor.Plugins` an:
// - LocalFiles (eigenes Plugin, android/…/LocalFilesPlugin.java): Pläne, Protokoll
// - CapacitorSQLite: Laufzeitstand und Einstellungen
// - App: Hintergrund/Vordergrund, Version; KeepAwake: Bildschirm wach halten
//
// Noch nicht umgesetzt (Doc/Android.md, Schritt 3): Musikordner, Dateidialoge
// und die Meldung bei Wechsel des Audio-Ausgabegeräts.

import { createCapacitorDatabase } from './capacitorDatabase.js';
import { LifecycleEvent, PlatformError, PlatformErrorCode } from './contract.js';

/** Ereignisse des App-Plugins; `pause` kommt auch bei der Ein-/Aus-Taste. */
const LIFECYCLE_LISTENERS = Object.freeze({
  pause: LifecycleEvent.BACKGROUND,
  resume: LifecycleEvent.FOREGROUND,
});

/** Fehler der Plugins tragen bei LocalFiles schon einen Code des Vertrags. */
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

const notYet = async () => {
  throw new PlatformError(PlatformErrorCode.UNAVAILABLE, 'In dieser Testversion für Android noch nicht verfügbar.');
};
const notFound = async (id) => {
  throw new PlatformError(PlatformErrorCode.NOT_FOUND, `„${id}“ nicht gefunden`);
};

/** @param {object} plugins `window.Capacitor.Plugins` */
export function createCapacitorPlatform({
  LocalFiles, CapacitorSQLite, App, KeepAwake,
}) {
  const { runtime, settings } = createCapacitorDatabase(CapacitorSQLite);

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
      importFile: notYet,
      async exportFile(id) {
        await readPlan(id);
        return notYet();
      },
    },
    runtime,
    settings,
    media: {
      chooseMusicFolder: notYet,
      getMusicFolder: async () => null,
      listTracks: async () => [],
      getTrackUrl: notFound,
      importUserFile: notYet,
      getUserFileUrl: notFound,
      exportPlaylist: notYet,
      importPlaylist: notYet,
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
      // Der App-Speicher ist unter Android nicht einsehbar (Entscheidung 5: Export folgt).
      openLogFolder: async () => ({ status: 'unavailable' }),
      async setKeepAwake(on) {
        await translated(on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
      },
      onLifecycle(callback) {
        let active = true;
        const handles = Object.entries(LIFECYCLE_LISTENERS).map(([name, event]) => (
          App.addListener(name, () => { if (active) callback(event); })
        ));
        return () => {
          active = false;
          for (const handle of handles) Promise.resolve(handle).then((listener) => listener.remove());
        };
      },
      onAudioOutputChange: () => () => {},
    },
  };
}
