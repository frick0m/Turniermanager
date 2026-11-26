// Effekt-Schicht (Spezifikation 11.5 Nr. 5).
//
// - Ereignis-Effekte (z. B. „Signal spielen“) werden genau einmal ausgeführt.
//   Ein bereits ausgeführter Schlüssel wird nie erneut ausgeführt.
// - Zustands-Effekte (z. B. Wachhalten, Musik erlaubt) werden bei jedem Lauf
//   zwischen Soll und Ist abgeglichen; nach einem Fehler wird es beim nächsten
//   Lauf erneut versucht.
// - Effekte laufen isoliert voneinander. Fehler werden an `onError` gemeldet
//   (Banner) und brechen weder andere Effekte noch den Timer ab.

const MAX_REMEMBERED_KEYS = 1000;

/**
 * @param {object} options
 * @param {Record<string, (payload:any) => any>} [options.handlers] Ausführung je Ereignis-Effekt-Typ
 * @param {Record<string, (target:any) => any>} [options.levels] Anwendung je Zustands-Effekt
 * @param {(error: {source:string, name:string, error:unknown}) => void} [options.onError]
 */
export function createEffectRunner({ handlers = {}, levels = {}, onError = () => {} } = {}) {
  const executedKeys = new Set();
  const actualLevels = new Map();
  const failingLevels = new Set();

  function report(source, name, error) {
    try {
      onError({ source, name, error });
    } catch {
      // Fehler in der Fehlermeldung dürfen nichts weiter stören.
    }
  }

  function rememberKey(key) {
    executedKeys.add(key);
    if (executedKeys.size > MAX_REMEMBERED_KEYS) {
      executedKeys.delete(executedKeys.values().next().value);
    }
  }

  function runEdge(effect) {
    if (executedKeys.has(effect.key)) return;
    rememberKey(effect.key);
    const handler = handlers[effect.type];
    if (!handler) {
      report('edge', effect.type, new Error(`Kein Handler für Effekt "${effect.type}"`));
      return;
    }
    try {
      const result = handler(effect.payload);
      if (result && typeof result.then === 'function') {
        result.catch((error) => report('edge', effect.type, error));
      }
    } catch (error) {
      report('edge', effect.type, error);
    }
  }

  function markLevelFailed(name, error) {
    actualLevels.delete(name);
    if (!failingLevels.has(name)) {
      failingLevels.add(name);
      report('level', name, error);
    }
  }

  function markLevelApplied(name, target) {
    actualLevels.set(name, target);
    failingLevels.delete(name);
  }

  function reconcileLevel(name, target) {
    const apply = levels[name];
    if (!apply) return;
    if (actualLevels.has(name) && Object.is(actualLevels.get(name), target)) return;
    // Vorläufig als angewendet merken, damit ein laufender asynchroner Abgleich
    // nicht bei jedem Takt erneut gestartet wird.
    actualLevels.set(name, target);
    try {
      const result = apply(target);
      if (result && typeof result.then === 'function') {
        result.then(
          () => { if (Object.is(actualLevels.get(name), target)) markLevelApplied(name, target); },
          (error) => { if (Object.is(actualLevels.get(name), target)) markLevelFailed(name, error); },
        );
      } else {
        markLevelApplied(name, target);
      }
    } catch (error) {
      markLevelFailed(name, error);
    }
  }

  return {
    /**
     * @param {Array<{type:string, key:string, payload?:any}>} edgeEffects
     * @param {Record<string, any>} levelTargets
     */
    run(edgeEffects, levelTargets) {
      for (const effect of edgeEffects) runEdge(effect);
      for (const [name, target] of Object.entries(levelTargets)) reconcileLevel(name, target);
    },
  };
}
