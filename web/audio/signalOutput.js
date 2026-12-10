// Gemeinsame Ausgabe von Ton und optischem Doppel (Spezifikation 5.8).
//
// Ein vorausgeplantes Signal blinkt genau auf seiner Marke auf (Timer auf die
// monotone Zeit), nicht erst beim nächsten Takt. Der Ton startet um den
// Signal-Vorlauf früher und ist dann in der Halle ebenfalls auf der Marke zu
// hören (Doc/Teil5.md, E8). Löst der Kern dasselbe Signal per Takt aus,
// verhindert der Schlüssel ein zweites Aufblinken. Ein vom Kern sofort
// ausgelöstes Signal (z. B. Nachhol-Buzzer, Sync auf 00:00) klingt und blinkt
// sofort. Wird ein schon begonnener Ton vor seiner Marke verworfen (Pause kurz
// davor), blinkt es sofort, weil der Ton zu Ende läuft (E15).

const MAX_REMEMBERED_KEYS = 200;

/**
 * @param {object} deps
 * @param {ReturnType<import('./signalPlayer.js').createSignalPlayer>} deps.player
 * @param {(kind: string) => void} deps.flash optisches Doppel
 * @param {() => number} [deps.monoNow]
 * @param {{ setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout }} [deps.timers]
 * @param {(message: string) => void} [deps.onDiagnostic]
 */
export function createSignalOutput({
  player, flash, monoNow = () => performance.now(), timers = globalThis, onDiagnostic = () => {},
}) {
  const flashed = new Set();
  let timer = null;

  function flashOnce(kind, key, via) {
    if (flashed.has(key)) return;
    try {
      onDiagnostic(`Aufblinken ${key} (${via})`);
    } catch {
      // Diagnose darf nie stören
    }
    flashed.add(key);
    if (flashed.size > MAX_REMEMBERED_KEYS) flashed.delete(flashed.values().next().value);
    flash(kind);
  }

  return {
    /** Nächstes Signal vorausplanen bzw. abbrechen (Zustands-Effekt). */
    schedule(target) {
      const started = player.schedule(target);
      if (started) flashOnce(started.kind, started.key, 'Ton begonnen, Vormerkung verworfen');
      if (timer !== null) {
        timers.clearTimeout(timer);
        timer = null;
      }
      if (!target) return;
      timer = timers.setTimeout(() => {
        timer = null;
        flashOnce(target.kind, target.key, `Timer, ${Math.round(monoNow() - target.atMono)}ms nach Soll`);
      }, Math.max(0, target.atMono - monoNow()));
    },

    /** Vom Kern ausgelöstes Signal (Ereignis-Effekt). */
    signal(kind, key) {
      player.play(kind, key);
      flashOnce(kind, key, 'Kern');
    },
  };
}
