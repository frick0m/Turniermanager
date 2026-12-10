// Spieluhr eines Spieldurchlaufs (Spezifikation 4.8, 4.11, 5.1–5.3).
//
// Die Restzeit wird aus Ankerwert und Ankerzeit abgeleitet, nie aufsummiert
// (11.5 Nr. 4): Läuft der Timer, gelten `remainingMs` und `elapsedMs` zum
// monotonen Zeitpunkt `anchorMono`. In allen anderen Status ist `anchorMono`
// null und die Werte gelten unverändert.
//
// Alle Funktionen sind rein und liefern ein neues Timer-Objekt.

import {
  REMAINING_MAX_MS, SyncDirection, clamp, syncValue,
} from './time.js';

export const TimerStatus = Object.freeze({
  STOPPED: 'stopped',
  RUNNING: 'running',
  PAUSED: 'paused',
  FINISHED: 'finished',
});

/** @typedef {{ status: string, remainingMs: number, elapsedMs: number, anchorMono: number|null }} Timer */

/** Neuer Timer im Status `stopped`, Restzeit = Spieldauer. */
export function createTimer(durationMs) {
  return { status: TimerStatus.STOPPED, remainingMs: durationMs, elapsedMs: 0, anchorMono: null };
}

/** Restzeit zum monotonen Zeitpunkt `mono` (nie negativ). */
export function remainingAt(timer, mono) {
  if (timer.status !== TimerStatus.RUNNING) return timer.remainingMs;
  return Math.max(0, timer.remainingMs - (mono - timer.anchorMono));
}

/** Aktive Blocklaufzeit zum Zeitpunkt `mono` – rein intern, nie angezeigt (3.1). */
export function elapsedAt(timer, mono) {
  if (timer.status !== TimerStatus.RUNNING) return timer.elapsedMs;
  return timer.elapsedMs + clamp(mono - timer.anchorMono, 0, timer.remainingMs);
}

/** Hält den Wert zum Zeitpunkt `mono` fest, ohne Anker. */
function settled(timer, mono, status) {
  return { status, remainingMs: remainingAt(timer, mono), elapsedMs: elapsedAt(timer, mono), anchorMono: null };
}

function anchored(timer, mono, remainingMs) {
  return { status: TimerStatus.RUNNING, remainingMs, elapsedMs: elapsedAt(timer, mono), anchorMono: mono };
}

/**
 * Lässt die Zeit bis `mono` verstreichen. Erreicht ein laufender Timer 00:00,
 * wechselt er nach `finished` (4.11).
 * @returns {{ timer: Timer, reachedZero: boolean }}
 */
export function advance(timer, mono) {
  if (timer.status !== TimerStatus.RUNNING || remainingAt(timer, mono) > 0) {
    return { timer, reachedZero: false };
  }
  return {
    timer: {
      status: TimerStatus.FINISHED,
      remainingMs: 0,
      elapsedMs: timer.elapsedMs + timer.remainingMs,
      anchorMono: null,
    },
    reachedZero: true,
  };
}

/** Start beim Pfiff (4.8): nur aus `stopped` mit Restzeit > 0. */
export function start(timer, mono) {
  if (timer.status !== TimerStatus.STOPPED || timer.remainingMs <= 0) return timer;
  return { ...timer, status: TimerStatus.RUNNING, anchorMono: mono };
}

/** Pause (4.8). */
export function pause(timer, mono) {
  if (timer.status !== TimerStatus.RUNNING) return timer;
  return settled(timer, mono, TimerStatus.PAUSED);
}

/** Weiter (4.8): nur aus `paused` mit Restzeit > 0. */
export function resume(timer, mono) {
  if (timer.status !== TimerStatus.PAUSED || timer.remainingMs <= 0) return timer;
  return { ...timer, status: TimerStatus.RUNNING, anchorMono: mono };
}

/**
 * Setzt die Restzeit auf einen Wert, gültig ab `mono` (5.2).
 * - `stopped` bleibt `stopped`, auch bei 00:00.
 * - `running`/`paused` auf 00:00 → `finished` (ohne Endsignal).
 * - `finished` auf einen positiven Wert → `paused`.
 */
export function setRemaining(timer, valueMs, mono) {
  const value = clamp(valueMs, 0, REMAINING_MAX_MS);
  switch (timer.status) {
    case TimerStatus.STOPPED:
      return { ...timer, remainingMs: value };
    case TimerStatus.RUNNING:
      return value === 0
        ? { ...settled(timer, mono, TimerStatus.FINISHED), remainingMs: 0 }
        : anchored(timer, mono, value);
    case TimerStatus.PAUSED:
      return { ...timer, status: value === 0 ? TimerStatus.FINISHED : TimerStatus.PAUSED, remainingMs: value };
    case TimerStatus.FINISHED:
      return { ...timer, status: value > 0 ? TimerStatus.PAUSED : TimerStatus.FINISHED, remainingMs: value };
    default:
      return timer;
  }
}

/** Relative Korrektur (5.2), begrenzt bei 00:00. */
export function adjustBy(timer, deltaMs, mono) {
  return setRemaining(timer, remainingAt(timer, mono) + deltaMs, mono);
}

/**
 * Sync im 10-Sekunden-Raster (5.3), nur bei laufendem Timer: ▼ abrunden, ▲ aufrunden,
 * jeweils mit Reaktionstoleranz (`syncValue`).
 * Erreicht die Restzeit dabei 00:00, wechselt der Timer nach `finished`;
 * anders als bei einer Korrektur gilt das als Erreichen von 00:00 (Endsignal, 5.7).
 * @param {string} [direction] SyncDirection
 * @returns {{ timer: Timer, reachedZero: boolean }}
 */
export function sync(timer, mono, direction = SyncDirection.DOWN) {
  if (timer.status !== TimerStatus.RUNNING) return { timer, reachedZero: false };
  const target = syncValue(remainingAt(timer, mono), direction);
  const next = setRemaining(timer, target, mono);
  return { timer: next, reachedZero: target === 0 };
}

/** Hält einen laufenden Timer an, als wäre er zum Zeitpunkt `mono` pausiert worden. */
export function pauseAt(timer, mono) {
  if (timer.status !== TimerStatus.RUNNING) return timer;
  return pause(timer, Math.max(mono, timer.anchorMono));
}

/** Zustand beim Verlassen des Blocks: Ein laufender Timer wird festgehalten (Status `paused`). */
export function freeze(timer, mono) {
  return timer.status === TimerStatus.RUNNING ? pause(timer, mono) : timer;
}

/** Timer für „Weitermachen“ (4.6): Status `paused`, bei Restzeit 00:00 `finished`. */
export function continueFrom(timer) {
  return {
    status: timer.remainingMs > 0 ? TimerStatus.PAUSED : TimerStatus.FINISHED,
    remainingMs: timer.remainingMs,
    elapsedMs: timer.elapsedMs,
    anchorMono: null,
  };
}
