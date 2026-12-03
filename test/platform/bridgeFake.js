// Nachbildung der Preload-Brücke für Tests der Electron-Implementierung.
// Antworten kommen wie im echten Hauptprozess als Umschlag
// { ok: true, value } | { ok: false, code, message } (electron/ipc.js).

/** Wandelt ein Objekt mit async-Methoden in Umschlag-Methoden um. */
export function envelope(target) {
  const wrapped = {};
  for (const [name, fn] of Object.entries(target)) {
    if (typeof fn !== 'function') continue;
    wrapped[name] = async (...args) => {
      try {
        return { ok: true, value: await fn.apply(target, args) };
      } catch (error) {
        return { ok: false, code: error?.code ?? 'STORAGE_FAILED', message: error?.message ?? String(error) };
      }
    };
  }
  return wrapped;
}

/**
 * @param {object} plans Implementierung des Themas `plans` (memory oder Plandatei-Ablage)
 * @param {object} [media] Implementierung des Themas `media`
 * @param {{ runtime: object, settings: object }} [stores] Laufzeitdaten und Einstellungen
 */
export function createFakeBridge(plans, media = null, stores = null) {
  const lifecycleListeners = new Set();
  const calls = [];
  const system = envelope({
    getInfo: async () => ({ appVersion: '1.2.3', platform: 'electron' }),
    logError: async (entry) => { calls.push(['logError', entry]); },
    openLogFolder: async () => { calls.push(['openLogFolder']); return { status: 'ok' }; },
    setKeepAwake: async (on) => { calls.push(['setKeepAwake', on]); },
  });
  system.onLifecycle = (callback) => {
    lifecycleListeners.add(callback);
    return () => lifecycleListeners.delete(callback);
  };
  return {
    calls,
    emitLifecycle(event) {
      for (const listener of lifecycleListeners) listener(event);
    },
    system,
    plans: envelope(plans),
    media: media ? envelope(media) : null,
    runtime: stores ? envelope(stores.runtime) : null,
    settings: stores ? envelope(stores.settings) : null,
  };
}
