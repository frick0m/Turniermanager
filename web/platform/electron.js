// Electron-Implementierung der Plattformschnittstelle (Spezifikation 11.1).
// Spricht den Hauptprozess ausschließlich über die Preload-Brücke
// `window.tmBridge` an (electron/preload.cjs). Antworten kommen als Umschlag
// { ok, value } | { ok: false, code, message } und werden hier wieder zu
// Werten bzw. PlatformError.
//
// Alle Themen sind an den Hauptprozess angebunden.

import { LifecycleEvent, PlatformError, PlatformErrorCode } from './contract.js';

async function unwrap(promise) {
  const result = await promise;
  if (result?.ok) return result.value;
  throw new PlatformError(result?.code ?? PlatformErrorCode.STORAGE_FAILED, result?.message);
}

/**
 * Meldet nur Änderungen an den Audio-Ausgängen (5.8): `devicechange` kommt auch
 * bei Mikrofonen und Kameras. Verglichen wird die Liste der Ausgänge
 * einschließlich des Standard-Ausgangs (Gruppe des Eintrags `default`).
 */
export function watchAudioOutputs(mediaDevices, callback) {
  const signature = async () => {
    if (typeof mediaDevices.enumerateDevices !== 'function') return null;
    const outputs = (await mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audiooutput');
    const standard = outputs.find((device) => device.deviceId === 'default');
    return JSON.stringify({
      ids: outputs.map((device) => device.deviceId).sort(),
      standard: standard ? `${standard.groupId}|${standard.label}` : null,
    });
  };
  let known = signature().catch(() => null);
  let active = true;
  const listener = () => {
    const previous = known;
    known = signature().catch(() => null);
    Promise.all([previous, known]).then(([before, after]) => {
      // Ohne Geräteliste (z. B. keine Berechtigung) lieber warnen als schweigen.
      if (active && (before === null || after === null || before !== after)) callback();
    });
  };
  mediaDevices.addEventListener('devicechange', listener);
  return () => {
    active = false;
    mediaDevices.removeEventListener('devicechange', listener);
  };
}

/**
 * @param {object} bridge die von preload.cjs bereitgestellte Brücke
 * @param {object} [options] für Tests austauschbar
 * @param {MediaDevices} [options.mediaDevices]
 */
export function createElectronPlatform(bridge, {
  mediaDevices = globalThis.navigator?.mediaDevices,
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
    runtime: {
      load: () => unwrap(bridge.runtime.load()),
      save: (snapshot) => unwrap(bridge.runtime.save(snapshot)),
      clear: () => unwrap(bridge.runtime.clear()),
    },
    settings: {
      get: (key) => unwrap(bridge.settings.get(key)),
      set: (key, value) => unwrap(bridge.settings.set(key, value)),
      getAll: () => unwrap(bridge.settings.getAll()),
    },
    media: {
      chooseMusicFolder: () => unwrap(bridge.media.chooseMusicFolder()),
      getMusicFolder: () => unwrap(bridge.media.getMusicFolder()),
      listTracks: () => unwrap(bridge.media.listTracks()),
      getTrackUrl: (trackId) => unwrap(bridge.media.getTrackUrl(trackId)),
      importUserFile: (kind) => unwrap(bridge.media.importUserFile(kind)),
      getUserFileUrl: (fileId) => unwrap(bridge.media.getUserFileUrl(fileId)),
      exportPlaylist: (content) => unwrap(bridge.media.exportPlaylist(content)),
      importPlaylist: () => unwrap(bridge.media.importPlaylist()),
    },
    system: {
      getInfo: () => unwrap(bridge.system.getInfo()),
      logError: (entry) => unwrap(bridge.system.logError(entry)),
      openLogFolder: () => unwrap(bridge.system.openLogFolder()),
      // Der Protokollordner lässt sich direkt öffnen.
      exportLog: async () => ({ status: 'unavailable' }),
      setKeepAwake: (on) => unwrap(bridge.system.setKeepAwake(Boolean(on))),
      onLifecycle(callback) {
        return bridge.system.onLifecycle((event) => {
          if (Object.values(LifecycleEvent).includes(event)) callback(event);
        });
      },
      onAudioOutputChange(callback) {
        if (!mediaDevices?.addEventListener) return () => {};
        return watchAudioOutputs(mediaDevices, callback);
      },
    },
  };
}
