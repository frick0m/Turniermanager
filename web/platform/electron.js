// Electron-Implementierung der Plattformschnittstelle (Spezifikation 11.1).
// Spricht den Hauptprozess ausschließlich über die Preload-Brücke
// `window.tmBridge` an (electron/preload.cjs).
//
// Stand Phase 0: Das Thema `system` ist an den Hauptprozess angebunden.
// Pläne, Laufzeitdaten, Einstellungen und Medien liegen vorerst im
// Arbeitsspeicher; sie werden in Phase 4 (SQLite, Pläne als Dateien) bzw.
// Phase 5 (Musik, Logo, Signaltöne) an den Hauptprozess angebunden.

import { createMemoryPlatform } from './memory.js';
import { LifecycleEvent } from './contract.js';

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
    plans: interim.plans,
    runtime: interim.runtime,
    settings: interim.settings,
    media: interim.media,
    system: {
      getInfo: () => bridge.system.getInfo(),
      logError: (entry) => bridge.system.logError(entry),
      setKeepAwake: (on) => bridge.system.setKeepAwake(Boolean(on)),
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
