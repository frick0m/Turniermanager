// Latenztest (Doc/Teil5.md, Paket 5, E10/E11): spielt im festen Takt einen Ton
// mit dem aktuellen Signal-Vorlauf und meldet jeden Schlag genau zu seinem
// Zeitpunkt, damit die Oberfläche dazu hart aufblinkt. Der Zeitnehmer stellt den
// Vorlauf so ein, dass Ton und Aufblinken zusammenfallen.
//
// - Der Ton wird über den Signal-Player eingeplant (gleicher Weg wie die Signale),
//   aber ohne Schlüssel und ohne die Vormerkung eines echten Signals zu berühren.
// - Jeder Ton wird PREPARE_MS vor seinem Schlag eingeplant. Das liegt über dem
//   größten Vorlauf; eine Änderung des Vorlaufs wirkt so ab dem nächsten Ton.

import { LATENCY_CLICK_ID } from './sounds.js';
import { LEAD_MAX_MS } from '../runtime/signalSettings.js';

/** Ton im Test (E11, vom Nutzer auf 2 s geändert): kurzer Ton alle 2 s oder der Reihenwechsel-Buzzer alle 3 s. */
export const LatencyTestSound = Object.freeze({ CLICK: 'click', BUZZER: 'buzzer' });

const SOUND_SETUP = Object.freeze({
  [LatencyTestSound.CLICK]: { bufferKind: LATENCY_CLICK_ID, intervalMs: 2000 },
  [LatencyTestSound.BUZZER]: { bufferKind: 'lineChange', intervalMs: 3000 },
});

/** So lange vor dem Schlag wird der Ton eingeplant: größter Vorlauf plus Reserve für Timer. */
export const PREPARE_MS = LEAD_MAX_MS + 200;
/** Abstand des ersten Schlags nach dem Start. */
const FIRST_BEAT_DELAY_MS = PREPARE_MS + 300;

/**
 * @param {object} deps
 * @param {{ testAt(kind: string, atMono: number): boolean }} deps.player
 * @param {(beat: { count: number, atMono: number }) => void} deps.onBeat Schlag erreicht (Aufblinken)
 * @param {() => number} [deps.monoNow]
 * @param {{ setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout }} [deps.timers]
 */
export function createLatencyTest({
  player, onBeat, monoNow = () => performance.now(), timers = globalThis,
}) {
  let setup = null;
  let count = 0;
  let prepareTimer = null;
  let beatTimer = null;

  function clearTimers() {
    if (prepareTimer !== null) timers.clearTimeout(prepareTimer);
    if (beatTimer !== null) timers.clearTimeout(beatTimer);
    prepareTimer = null;
    beatTimer = null;
  }

  function planBeat(atMono) {
    prepareTimer = timers.setTimeout(() => {
      prepareTimer = null;
      player.testAt(setup.bufferKind, atMono);
      beatTimer = timers.setTimeout(() => {
        beatTimer = null;
        count += 1;
        try {
          onBeat({ count, atMono });
        } catch {
          // Anzeige darf den Takt nie anhalten
        }
        planBeat(atMono + setup.intervalMs);
      }, Math.max(0, atMono - monoNow()));
    }, Math.max(0, atMono - PREPARE_MS - monoNow()));
  }

  return {
    get running() {
      return setup !== null;
    },

    /** Startet (bzw. startet neu mit anderem Ton). @param {string} sound LatencyTestSound */
    start(sound) {
      clearTimers();
      setup = SOUND_SETUP[sound] ?? SOUND_SETUP[LatencyTestSound.CLICK];
      count = 0;
      planBeat(monoNow() + FIRST_BEAT_DELAY_MS);
    },

    /** Beendet den Takt; ein schon eingeplanter Ton klingt noch aus. */
    stop() {
      clearTimers();
      setup = null;
    },
  };
}
