// Abbild des Laufzeitzustands für die Speicherung und dessen Wiederherstellung
// (Spezifikation 9, 9.1, 11.5 Nr. 9, Nr. 10). Rein, ohne Plattformzugriff.
//
// Gespeichert wird die Turnierkopie mit allen Durchläufen, Laufzeitvorgaben und
// Übersprungen-Kennzeichnungen sowie der Speicherzeitpunkt. Monotone Zeiten
// gelten nur innerhalb eines Programmlaufs: Ein laufender Spieltimer wird
// deshalb zum Speicherzeitpunkt festgehalten (Restzeit, aktive Blocklaufzeit)
// und als `paused` abgelegt – die Zeit, in der die App geschlossen ist, zählt
// nicht (9.1). Die Rückgängig-Frist wird nicht gespeichert.

import { TimerStatus, elapsedAt, remainingAt } from './gameTimer.js';
import { RUNTIME_SCHEMA_VERSION } from './state.js';

export const SnapshotProblem = Object.freeze({
  /** Gespeichert von einer neueren Programmversion: nicht lesen, nicht schreiben (11.5 Nr. 10). */
  NEWER_VERSION: 'newerVersion',
  /** Kein lesbares Abbild. */
  INVALID: 'invalid',
});

function settleRun(run, mono) {
  if (run.game?.timer.status !== TimerStatus.RUNNING) return run;
  const { timer } = run.game;
  return {
    ...run,
    game: {
      ...run.game,
      timer: { status: TimerStatus.PAUSED, remainingMs: remainingAt(timer, mono), elapsedMs: elapsedAt(timer, mono), anchorMono: null },
    },
  };
}

/**
 * Abbild zum Speichern oder null ohne Turnier.
 * @param {object} state Zustand des Kerns
 * @param {{ mono: number, wall: number }} now
 */
export function createSnapshot(state, now) {
  const t = state.tournament;
  if (!t) return null;
  const active = t.runs.find((run) => run.id === t.activeRunId);
  return {
    schemaVersion: RUNTIME_SCHEMA_VERSION,
    savedAt: now.wall,
    // Lief der Spieltimer beim Speichern? Dann zeigt die Wiederherstellung den Hinweis „Weiter, dann Sync“ (9.1).
    gameWasRunning: active?.game?.timer.status === TimerStatus.RUNNING,
    tournament: { ...t, runs: t.runs.map((run) => settleRun(run, now.mono)) },
  };
}

/**
 * Prüft ein gespeichertes Abbild.
 * @returns {{ ok: true, snapshot: object } | { ok: false, problem: string }}
 */
export function checkSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || !Number.isInteger(snapshot.schemaVersion)) {
    return { ok: false, problem: SnapshotProblem.INVALID };
  }
  if (snapshot.schemaVersion > RUNTIME_SCHEMA_VERSION) return { ok: false, problem: SnapshotProblem.NEWER_VERSION };
  const t = snapshot.tournament;
  if (!t || typeof t !== 'object' || !Array.isArray(t.runs) || !Array.isArray(t.plan?.blocks)
      || !Number.isFinite(snapshot.savedAt) || !t.runs.some((run) => run.id === t.activeRunId)) {
    return { ok: false, problem: SnapshotProblem.INVALID };
  }
  // Ältere Schemaversionen würden hier migriert (11.5 Nr. 10); bisher gibt es nur Version 1.
  return { ok: true, snapshot };
}

/**
 * Turnier aus einem geprüften Abbild: Kein Timer läuft (9.1). Ein Pausen-
 * Countdown, der während der Unterbrechung 00:00 erreicht hat, löst kein
 * Endsignal mehr aus – das erledigt der Kern beim Wiederherstellen.
 */
export function tournamentFromSnapshot(snapshot) {
  const t = structuredClone(snapshot.tournament);
  return {
    ...t,
    runs: t.runs.map((run) => (run.game?.timer.status === TimerStatus.RUNNING
      ? { ...run, game: { ...run.game, timer: { ...run.game.timer, status: TimerStatus.PAUSED, anchorMono: null } } }
      : run)),
  };
}
