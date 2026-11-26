// Signalausgabe (Spezifikation 5.8, 11.5 Nr. 7).
//
// - Das jeweils nächste Signal wird im Web-Audio-System auf seinen Zeitpunkt
//   vorausgeplant (`schedule`) und bei jeder Zustandsänderung neu geplant oder
//   abgebrochen. So hängt die Genauigkeit nicht vom 50-ms-Takt ab.
// - Signale, die der Kern auslöst (`play`), werden per Schlüssel gegen doppelte
//   Wiedergabe geschützt: Ein bereits vorausgeplantes Signal spielt nicht erneut.
// - Der monotone Zeitpunkt (performance.now()) wird über getOutputTimestamp()
//   in Audio-Zeit umgerechnet; damit ist die Ausgabelatenz berücksichtigt.
// - Ist der Audio-Kontext nicht aktiv, meldet der Player das (Banner); das
//   optische Doppel übernimmt die Oberfläche (12).

const CANCEL_GUARD_MS = 5;
const MAX_REMEMBERED_KEYS = 200;

/**
 * @param {object} deps
 * @param {() => AudioContext} deps.createContext
 * @param {() => number} [deps.monoNow] monotone Zeit in ms
 * @param {(problem: string) => void} [deps.onProblem]
 */
export function createSignalPlayer({ createContext, monoNow = () => performance.now(), onProblem = () => {} }) {
  let ctx = null;
  let output = null;
  let volume = 1;
  const buffers = { lineChange: null, end: null };
  const keys = new Map(); // Schlüssel → geplanter monotoner Zeitpunkt
  let pending = null; // { kind, key, atMono, source }

  function context() {
    if (!ctx) {
      ctx = createContext();
      output = ctx.createGain();
      output.gain.value = volume;
      output.connect(ctx.destination);
    }
    return ctx;
  }

  function remember(key, atMono) {
    keys.set(key, atMono);
    if (keys.size > MAX_REMEMBERED_KEYS) keys.delete(keys.keys().next().value);
  }

  /** Monotoner Zeitpunkt → Zeit des Audio-Kontexts (s), nie in der Vergangenheit. */
  function audioTimeFor(atMono) {
    const audio = context();
    let time = audio.currentTime + (atMono - monoNow()) / 1000;
    const stamp = typeof audio.getOutputTimestamp === 'function' ? audio.getOutputTimestamp() : null;
    if (stamp && stamp.performanceTime > 0) {
      time = stamp.contextTime + (atMono - stamp.performanceTime) / 1000;
    }
    return Math.max(time, audio.currentTime);
  }

  function checkRunning() {
    if (context().state !== 'running') {
      onProblem('suspended');
      return false;
    }
    return true;
  }

  function start(kind, atMono) {
    const buffer = buffers[kind];
    if (!buffer) return null;
    const source = context().createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    source.start(atMono === null ? 0 : audioTimeFor(atMono));
    return source;
  }

  function cancelPending() {
    if (!pending) return;
    // Bereits begonnene Signale laufen zu Ende.
    if (pending.atMono > monoNow() + CANCEL_GUARD_MS) {
      try {
        pending.source?.stop();
      } catch {
        // schon beendet
      }
      keys.delete(pending.key);
    }
    pending = null;
  }

  return {
    /**
     * Audiopuffer je Signalart setzen (eingebaut gerendert oder aus Datei dekodiert).
     * Ein bereits vorausgeplantes Signal dieser Art wird mit dem neuen Klang neu eingeplant.
     */
    setBuffer(kind, buffer) {
      buffers[kind] = buffer;
      if (pending?.kind === kind && pending.atMono > monoNow() + CANCEL_GUARD_MS) {
        try {
          pending.source?.stop();
        } catch {
          // schon beendet
        }
        pending = { ...pending, source: start(kind, pending.atMono) };
        if (pending.source) remember(pending.key, pending.atMono);
      }
    },

    /** Für das Dekodieren eigener Dateien. */
    get audioContext() {
      return context();
    },

    setVolume(value) {
      volume = Math.min(1, Math.max(0, value));
      if (output) output.gain.value = volume;
    },

    /** Audio-Kontext nach Nutzeraktion bzw. Rückkehr aus dem Hintergrund wieder aktivieren (11.5 Nr. 7). */
    async resume() {
      const audio = context();
      if (audio.state !== 'running') await audio.resume();
    },

    isRunning() {
      return context().state === 'running';
    },

    /**
     * Plant das nächste Signal voraus bzw. bricht ein geplantes ab.
     * @param {{ kind: string, key: string, atMono: number } | null} target
     */
    schedule(target) {
      if (pending && target && pending.key === target.key && pending.atMono === target.atMono) return;
      cancelPending();
      if (!target || keys.has(target.key)) return;
      checkRunning();
      const source = start(target.kind, target.atMono);
      // Ohne geladenen Klang nur vormerken; setBuffer plant dann nach.
      if (source) remember(target.key, target.atMono);
      pending = { kind: target.kind, key: target.key, atMono: target.atMono, source };
    },

    /** Vom Kern ausgelöstes Signal: sofort spielen, außer es war schon geplant bzw. gespielt. */
    play(kind, key) {
      if (keys.has(key)) return false;
      remember(key, monoNow());
      if (!checkRunning()) return false;
      start(kind, null);
      return true;
    },

    /** Testton (5.8). */
    test(kind) {
      if (!checkRunning()) return false;
      start(kind, null);
      return true;
    },
  };
}
