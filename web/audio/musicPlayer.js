// Musikwiedergabe (Spezifikation 7.3).
//
// Ein <audio>-Element läuft über den Audio-Kontext der Signale:
//   Element → Lautstärke/Ausblenden → Ducking → Ausgang
// - Ausblenden: Rampe der Lautstärke auf 0, danach Stopp (0 ms = sofort).
// - Ducking: Die Signalausgabe meldet jeden Ton mit Startzeit und Dauer in
//   Audio-Zeit. Die Musik wird genau für diese Zeit deutlich leiser und danach
//   wieder auf die eingestellte Lautstärke geführt. Weil beides im selben
//   Audio-Kontext geplant wird, passt das auch für vorausgeplante Signale.
// Die Musik greift nie in Timer oder Signale ein; Fehler meldet sie nur.

/** Lautstärkefaktor während eines Signals (ca. −14 dB). */
export const DUCK_LEVEL = 0.2;
const DUCK_ATTACK_S = 0.08;
const DUCK_RELEASE_S = 0.4;
/** Weiche Lautstärkeänderung, damit der Regler nicht knackt. */
const VOLUME_SMOOTHING_S = 0.05;

/**
 * @param {object} deps
 * @param {() => AudioContext} deps.getContext gemeinsamer Audio-Kontext mit den Signalen
 * @param {() => HTMLAudioElement} [deps.createElement]
 * @param {{ setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout }} [deps.timers]
 * @param {() => void} [deps.onEnded] Titel zu Ende gespielt
 * @param {(error: unknown) => void} [deps.onError] Titel nicht abspielbar
 * @param {(durationMs: number) => void} [deps.onDuration] Dauer des Titels bekannt
 */
export function createMusicPlayer({
  getContext, createElement = () => new Audio(), timers = globalThis,
  onEnded = () => {}, onError = () => {}, onDuration = () => {},
}) {
  let element = null;
  let ctx = null;
  let volumeGain = null;
  let duckGain = null;
  let volume = 0.8;
  let fade = null; // { timer, resolve }
  const ducks = new Map(); // id → { start, end } in Audio-Zeit (s)

  function graph() {
    if (element) return;
    ctx = getContext();
    element = createElement();
    element.preload = 'auto';
    const source = ctx.createMediaElementSource(element);
    volumeGain = ctx.createGain();
    duckGain = ctx.createGain();
    volumeGain.gain.value = volume;
    source.connect(volumeGain);
    volumeGain.connect(duckGain);
    duckGain.connect(ctx.destination);
    element.addEventListener('ended', () => onEnded());
    element.addEventListener('error', () => {
      // Fehler beim Leeren der Quelle (stopNow) sind keine Abspielfehler.
      if (element.getAttribute('src')) onError(element.error);
    });
    element.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(element.duration) && element.duration > 0) onDuration(element.duration * 1000);
    });
  }

  function setGain(value) {
    const now = ctx.currentTime;
    volumeGain.gain.cancelScheduledValues(now);
    volumeGain.gain.setTargetAtTime(value, now, VOLUME_SMOOTHING_S / 3);
  }

  /** Laufendes Ausblenden abbrechen; das Promise des Ausblendens wird erfüllt. */
  function cancelFade() {
    if (!fade) return;
    timers.clearTimeout(fade.timer);
    const { resolve } = fade;
    fade = null;
    resolve();
  }

  function stopNow() {
    cancelFade();
    if (!element) return;
    element.pause();
    element.removeAttribute('src');
    element.load();
    setGain(volume);
  }

  /** Ducking-Verlauf aus allen bekannten Signalen neu planen. */
  function applyDucks() {
    if (!duckGain) return;
    const now = ctx.currentTime;
    const param = duckGain.gain;
    // Vergangene Fenster vergessen, überlappende bzw. dicht folgende zusammenfassen.
    for (const [id, w] of ducks) if (w.end + DUCK_RELEASE_S <= now) ducks.delete(id);
    const merged = [];
    for (const w of [...ducks.values()].sort((a, b) => a.start - b.start)) {
      const last = merged.at(-1);
      if (last && w.start <= last.end + DUCK_RELEASE_S + DUCK_ATTACK_S) last.end = Math.max(last.end, w.end);
      else merged.push({ ...w });
    }
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    for (const w of merged) {
      if (w.start > now) {
        const attackAt = w.start - DUCK_ATTACK_S;
        if (attackAt > now) param.setValueAtTime(1, attackAt);
        param.linearRampToValueAtTime(DUCK_LEVEL, w.start);
      } else {
        param.setValueAtTime(DUCK_LEVEL, now);
      }
      const end = Math.max(now, w.end);
      param.setValueAtTime(DUCK_LEVEL, end);
      param.linearRampToValueAtTime(1, end + DUCK_RELEASE_S);
    }
    if (merged.length === 0) param.linearRampToValueAtTime(1, now + DUCK_RELEASE_S);
  }

  return {
    /** Titel laden und abspielen. Wirft, wenn das Abspielen nicht beginnt. */
    async start(url) {
      graph();
      cancelFade();
      element.src = url;
      setGain(volume);
      await element.play();
    },

    async resume() {
      graph();
      cancelFade();
      setGain(volume);
      await element.play();
    },

    pause() {
      cancelFade();
      element?.pause();
    },

    /**
     * Stoppen, bei `fadeMs` > 0 nach Ausblenden (7.3).
     * @returns {Promise<void>} erfüllt, wenn gestoppt oder durch einen neuen Start abgelöst
     */
    stop({ fadeMs = 0 } = {}) {
      if (!element || element.paused || fadeMs <= 0) {
        stopNow();
        return Promise.resolve();
      }
      cancelFade();
      const now = ctx.currentTime;
      const param = volumeGain.gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(0, now + fadeMs / 1000);
      return new Promise((resolve) => {
        fade = {
          resolve,
          timer: timers.setTimeout(() => {
            fade = null;
            stopNow();
            resolve();
          }, fadeMs),
        };
      });
    },

    setVolume(value) {
      volume = Math.min(1, Math.max(0, value));
      if (volumeGain && !fade) setGain(volume);
    },

    /** Signal ertönt von `when` bis `when + duration` (Audio-Zeit in s). */
    duck(id, when, duration) {
      if (!duckGain) return;
      ducks.set(id, { start: when, end: when + duration });
      applyDucks();
    },

    /** Geplantes Signal entfällt (neu geplant oder abgebrochen). */
    unduck(id) {
      if (ducks.delete(id)) applyDucks();
    },

    get positionMs() {
      return element ? element.currentTime * 1000 : 0;
    },

    get durationMs() {
      return element && Number.isFinite(element.duration) ? element.duration * 1000 : null;
    },

    restartTrack() {
      if (element) element.currentTime = 0;
    },
  };
}
