// Signalausgabe (Spezifikation 5.8, 11.5 Nr. 7).
//
// - Das jeweils nächste Signal wird im Web-Audio-System auf seinen Zeitpunkt
//   vorausgeplant (`schedule`) und bei jeder Zustandsänderung neu geplant oder
//   abgebrochen. So hängt die Genauigkeit nicht vom 50-ms-Takt ab.
// - Signale, die der Kern auslöst (`play`), werden per Schlüssel gegen doppelte
//   Wiedergabe geschützt. Ist das Signal nur vorgemerkt (z. B. Nachhol-Buzzer
//   nach einer Korrektur kurz vor der Marke), spielt es sofort und die
//   Vormerkung entfällt.
// - Der monotone Zeitpunkt (performance.now()) wird über getOutputTimestamp()
//   in Audio-Zeit umgerechnet; damit ist die Ausgabelatenz berücksichtigt.
// - Ob ein geplanter Ton schon begonnen hat, entscheidet die Audio-Zeit
//   (currentTime ≥ Startzeit), nicht die Uhr: Wegen der Ausgabelatenz rendert
//   das Audiosystem einen Ton schon vor seinem hörbaren Zeitpunkt. Ein
//   begonnener Ton wird nie mehr abgebrochen (sonst klingt er abgehackt).
// - Eingeplant wird erst kurz vor dem Zeitpunkt (`lookaheadMs`, Standard 1 s) mit
//   frischem Abgleich zwischen Audio-Uhr und monotoner Uhr. Bei weiter Planung
//   (Endsignal 24 min voraus) könnten beide Uhren sonst auseinanderlaufen und
//   Ton und optisches Doppel versetzt erscheinen.
// - Ist der Audio-Kontext nicht aktiv, meldet der Player das (Banner); das
//   optische Doppel übernimmt die Oberfläche (12).
// - Jeder eingeplante Ton wird mit Startzeit und Dauer (Audio-Zeit) gemeldet,
//   damit die Musik währenddessen leiser wird (Ducking, 7.3).
// - Signal-Vorlauf (Doc/Teil5.md, E8): Vorausgeplante Töne starten um `leadMs`
//   früher und gleichen so die Verzögerung der Anlage aus, die das System nicht
//   meldet. Der Vorlauf wirkt nur bei der Umrechnung auf die Audio-Zeit; die
//   Vormerkung behält die Marke (optisches Doppel, Toleranz beim Neuplanen).
//   Sofort gespielte Töne (Nachhol-Buzzer, Testton) kennen keinen Vorlauf (E13).

const MAX_REMEMBERED_KEYS = 200;
// Kleine Verschiebungen desselben Signals (z. B. Rundung beim Pausen-Countdown)
// lösen kein Neuplanen aus.
const RESCHEDULE_TOLERANCE_MS = 20;
// Sicherheitsabstand, ab dem ein geplanter Ton als „bereits begonnen“ gilt (s).
const STARTED_MARGIN_S = 0.005;

/**
 * @param {object} deps
 * @param {() => AudioContext} deps.createContext
 * @param {() => number} [deps.monoNow] monotone Zeit in ms
 * @param {(problem: string) => void} [deps.onProblem]
 * @param {number} [deps.lookaheadMs] so lange vor dem Zeitpunkt wird im Audiosystem eingeplant
 * @param {{ setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout }} [deps.timers]
 * @param {(message: string) => void} [deps.onDiagnostic] Diagnose für das technische Protokoll
 * @param {(sound: { id: object, when: number, duration: number }) => void} [deps.onSound] Ton eingeplant
 * @param {(id: object) => void} [deps.onSoundCancelled] eingeplanter Ton entfällt
 */
export function createSignalPlayer({
  createContext, monoNow = () => performance.now(), onProblem = () => {}, lookaheadMs = 1000, timers = globalThis,
  onDiagnostic = () => {}, onSound = () => {}, onSoundCancelled = () => {},
}) {
  let ctx = null;
  let output = null;
  let volume = 1;
  let leadMs = 0;
  const buffers = { lineChange: null, end: null };
  const played = new Set(); // Schlüssel bereits begonnener bzw. gespielter Signale
  let pending = null; // vorausgeplant: { kind, key, atMono, source, when, timer }

  function context() {
    if (!ctx) {
      ctx = createContext();
      output = ctx.createGain();
      output.gain.value = volume;
      output.connect(ctx.destination);
    }
    return ctx;
  }

  function remember(key) {
    played.add(key);
    if (played.size > MAX_REMEMBERED_KEYS) played.delete(played.values().next().value);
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

  const diag = (message) => {
    try {
      onDiagnostic(message);
    } catch {
      // Diagnose darf nie stören
    }
  };
  /** Meldungen an die Musik dürfen die Signale nie stören. */
  const notify = (fn, value) => {
    try {
      fn(value);
    } catch {
      // bewusst ignoriert
    }
  };
  /** Latenz in ms; null, wenn der Browser sie nicht meldet. */
  const latencyMs = (seconds) => (Number.isFinite(seconds) ? Math.round(seconds * 1000) : null);
  const audioState = () => {
    const audio = context();
    const outputMs = latencyMs(audio.outputLatency);
    const latency = outputMs === null ? '' : ` latenz=${outputMs}ms`;
    return `audio=${audio.state} t=${audio.currentTime.toFixed(3)}${latency}`;
  };

  function checkRunning() {
    if (context().state !== 'running') {
      diag(`Audio nicht aktiv (${audioState()})`);
      onProblem('suspended');
      return false;
    }
    return true;
  }

  /** @returns {{ source: AudioBufferSourceNode, when: number } | null} */
  function start(kind, atMono) {
    const buffer = buffers[kind];
    if (!buffer) return null;
    const audio = context();
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    // Liegt die Marke näher als der Vorlauf, klemmt audioTimeFor auf „jetzt“ (E14).
    const when = atMono === null ? audio.currentTime : audioTimeFor(atMono - leadMs);
    source.start(when);
    notify(onSound, { id: source, when, duration: buffer.duration });
    return { source, when };
  }

  /** Hat das Audiosystem den vorausgeplanten Ton schon begonnen? */
  function pendingHasStarted() {
    return pending?.source != null && context().currentTime >= pending.when - STARTED_MARGIN_S;
  }

  /**
   * Vormerkung verwerfen; ein bereits begonnener Ton läuft zu Ende und gilt als gespielt.
   * @returns {{ kind: string, key: string } | null} der begonnene Ton (für das sofortige Aufblinken, E15)
   */
  function dropPending() {
    if (!pending) return null;
    if (pending.timer !== null) timers.clearTimeout(pending.timer);
    let started = null;
    if (pendingHasStarted()) {
      remember(pending.key);
      started = { kind: pending.kind, key: pending.key };
      diag(`läuft weiter ${pending.key}`);
    } else {
      try {
        pending.source?.stop();
      } catch {
        // schon beendet
      }
      if (pending.source) notify(onSoundCancelled, pending.source);
      diag(`verworfen ${pending.key}${pending.source ? ' (gestoppt)' : ''}`);
    }
    pending = null;
    return started;
  }

  /** Ein vorgemerktes, noch nicht begonnenes Signal neu einplanen (neuer Klang bzw. Vorlauf). */
  function replanPending(onlyKind = null) {
    if (!pending || pendingHasStarted() || (onlyKind !== null && pending.kind !== onlyKind)) return;
    const { kind, key, atMono } = pending;
    dropPending();
    plan({ kind, key, atMono });
  }

  /** Startet die Vormerkung im Audiosystem (frischer Abgleich der Uhren). */
  function startPending() {
    const started = start(pending.kind, pending.atMono);
    pending.source = started?.source ?? null;
    pending.when = started?.when ?? null;
    diag(started
      ? `eingeplant ${pending.key} in ${Math.round(pending.atMono - monoNow())}ms vorlauf=${leadMs}ms start=${started.when.toFixed(3)} ${audioState()}`
      : `vorgemerkt ohne Klang ${pending.key}`);
  }

  function plan(target) {
    pending = {
      kind: target.kind, key: target.key, atMono: target.atMono, source: null, when: null, timer: null,
    };
    // Der Vorlauf verkürzt die Vorausplanung nicht (E12): früher einplanen.
    const delay = target.atMono - leadMs - monoNow() - lookaheadMs;
    diag(`geplant ${target.key} in ${Math.round(target.atMono - monoNow())}ms`);
    if (delay <= 0) {
      startPending();
      return;
    }
    const planned = pending;
    pending.timer = timers.setTimeout(() => {
      if (pending !== planned) return;
      pending.timer = null;
      startPending();
    }, delay);
  }

  return {
    /**
     * Audiopuffer je Signalart setzen (eingebaut gerendert oder aus Datei dekodiert).
     * Ein vorgemerktes, noch nicht begonnenes Signal dieser Art wird mit dem neuen Klang neu eingeplant.
     */
    setBuffer(kind, buffer) {
      buffers[kind] = buffer;
      replanPending(kind);
    },

    /**
     * Signal-Vorlauf setzen (E8, E12). Ein vorgemerktes, noch nicht begonnenes
     * Signal wird mit dem neuen Vorlauf neu eingeplant.
     * @param {number} ms bereits begrenzt (signalSettings.normalizeLeadMs)
     */
    setLead(ms) {
      const next = Number.isFinite(ms) && ms > 0 ? ms : 0;
      if (next === leadMs) return;
      leadMs = next;
      replanPending();
    },

    get leadMs() {
      return leadMs;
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

    /** Kenndaten des Audio-Kontexts fürs technische Protokoll (Doc/Teil5.md Paket 3). */
    describeAudio() {
      const audio = context();
      const describeLatency = (seconds) => {
        const value = latencyMs(seconds);
        return value === null ? 'unbekannt' : `${value} ms`;
      };
      return `Audio ${audio.state}, ${audio.sampleRate} Hz, Basislatenz ${describeLatency(audio.baseLatency)}, `
        + `Ausgabelatenz ${describeLatency(audio.outputLatency)}, Signal-Vorlauf ${leadMs} ms`;
    },

    /**
     * Plant das nächste Signal voraus bzw. bricht ein geplantes ab.
     * @param {{ kind: string, key: string, atMono: number } | null} target
     * @returns {{ kind: string, key: string } | null} ein verworfenes, aber schon begonnenes Signal (E15)
     */
    schedule(target) {
      if (pending && target && pending.key === target.key
          && Math.abs(pending.atMono - target.atMono) < RESCHEDULE_TOLERANCE_MS) return null;
      const started = dropPending();
      if (!target || played.has(target.key)) return started;
      checkRunning();
      plan(target);
      return started;
    },

    /**
     * Vom Kern ausgelöstes Signal: sofort spielen – außer es hat schon begonnen
     * bzw. wurde gespielt. Ein nur vorgemerktes Signal wird dabei vorgezogen.
     * @returns {boolean} gespielt
     */
    play(kind, key) {
      if (played.has(key)) {
        diag(`Kern-Signal ${key}: schon gespielt`);
        return false;
      }
      if (pending?.key === key) {
        if (pendingHasStarted()) {
          remember(key);
          pending = null;
          diag(`Kern-Signal ${key}: läuft bereits (vorausgeplant)`);
          return false;
        }
        dropPending();
      }
      remember(key);
      if (!checkRunning()) return false;
      const started = start(kind, null);
      diag(`Kern-Signal ${key}: sofort gespielt${started ? '' : ' – KEIN KLANG GELADEN'} ${audioState()}`);
      return started !== null;
    },

    /** Testton (5.8): sofort, ohne Vorlauf (E13). */
    test(kind) {
      if (!checkRunning()) return false;
      start(kind, null);
      return true;
    },

    /**
     * Ton des Latenztests (E10, E11): mit Vorlauf auf `atMono`, ohne Schlüssel und
     * ohne die Vormerkung eines echten Signals zu berühren.
     * @returns {boolean} eingeplant
     */
    testAt(kind, atMono) {
      if (!checkRunning()) return false;
      return start(kind, atMono) !== null;
    },
  };
}
