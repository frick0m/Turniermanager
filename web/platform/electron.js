// Electron-Implementierung der Plattformschnittstelle (Spezifikation 11.1).
// Spricht den Hauptprozess ausschließlich über die Preload-Brücke
// `window.tmBridge` an (electron/preload.cjs). Antworten kommen als Umschlag
// { ok, value } | { ok: false, code, message } und werden hier wieder zu
// Werten bzw. PlatformError.
//
// Stand: `system`, `plans` (Plandateien im App-Datenverzeichnis) und die
// eigenen Dateien aus `media` (importUserFile, getUserFileUrl) sind an den
// Hauptprozess angebunden. Laufzeitdaten und Einstellungen liegen vorerst im
// Arbeitsspeicher (Phase 4: SQLite), die Musikfunktionen ebenso (Phase 5).

import { createMemoryPlatform } from './memory.js';
import { LifecycleEvent, PlatformError, PlatformErrorCode } from './contract.js';

async function unwrap(promise) {
  const result = await promise;
  if (result?.ok) return result.value;
  throw new PlatformError(result?.code ?? PlatformErrorCode.STORAGE_FAILED, result?.message);
}

/**
 * @param {object} bridge die von preload.cjs bereitgestellte Brücke
 * @param {object} [options] für Tests austauschbar
 * @param {MediaDevices} [options.mediaDevices]
 * @param {object} [options.interim] Übergangsweise genutzte Speicher-Implementierung
 */
export function createElectronPlatform(bridge, {
  mediaDevices = globalThis.navigator?.mediaDevices,
  interim = createMemoryPlatform({ platformName: 'electron' }),
} = {}) {
  return {
    plans: {
      list: () => unwrap(bridge.plans.list()),
      read: (id) => unwrap(bridge.plans.read(id)),
      write: (id, plan) => unwrap(bridge.plans.write(id, plan)),
      remove: (id) => unwrap(bridge.plans.remove(id)),
      importFile: () => unwrap(bridge.plans.importFile()),
      exportFile: (id) => unwrap(bridge.plans.exportFile(id)),
    },
    runtime: interim.runtime,
    settings: interim.settings,
    media: {
      ...interim.media,
      importUserFile: (kind) => unwrap(bridge.media.importUserFile(kind)),
      getUserFileUrl: (fileId) => unwrap(bridge.media.getUserFileUrl(fileId)),
    },
    system: {
      getInfo: () => unwrap(bridge.system.getInfo()),
      logError: (entry) => unwrap(bridge.system.logError(entry)),
      setKeepAwake: (on) => unwrap(bridge.system.setKeepAwake(Boolean(on))),
      onLifecycle(callback) {
        return bridge.system.onLifecycle((event) => {
          if (Object.values(LifecycleEvent).includes(event)) callback(event);
        });
      },
      onAudioOutputChange(callback) {
        if (!mediaDevices?.addEventListener) return () => {};
        const listener = () => callback();
        mediaDevices.addEventListener('devicechange', listener);
        return () => mediaDevices.removeEventListener('devicechange', listener);
      },
    },
  };
}
