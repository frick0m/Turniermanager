// Verhalten je Blockart als Strategie-Objekt (Spezifikation 11.4 O, 11.5 Nr. 4).
// Statt verstreuter Abfragen auf den Blocktyp fragt der übrige Kern die
// Strategie des Blocks: kindOf(block).
//
// Spielblock (`normal`): eigener Spieltimer.
// Uhrzeitblöcke (`pause`, `penalty`): kein eigener Timer; Countdown nach der
// Uhrzeit (Phase 2). Sie unterscheiden sich nur bei Musik und Endsignal.

import { BlockType, blockEndSignal } from './plan.js';
import * as timer from './gameTimer.js';
import { emptyMarks } from './marks.js';

/** Status eines Blocks in der Blockliste nach Abschluss seines letzten Durchlaufs (6.3). */
export const CompletionStatus = Object.freeze({
  COMPLETED: 'completed',
  INTERRUPTED: 'interrupted',
});

const gameKind = Object.freeze({
  hasGameTimer: true,
  musicAllowed: false,

  /** Endsignal bei 00:00 (5.7). */
  endSignalEnabled() {
    return true;
  },

  /** Neuer Durchlauf mit den gegebenen Werten, Status `stopped` (4.4). */
  createRun(base, { durationMs, intervalSeconds }) {
    return {
      ...base,
      game: {
        durationMs, intervalSeconds, everStarted: false, timer: timer.createTimer(durationMs), marks: emptyMarks(), endCount: 0,
      },
    };
  },

  /** „Weitermachen“ (4.6): übernimmt Werte und Timer des letzten Durchlaufs. */
  continueRun(base, previous) {
    return {
      ...base,
      game: {
        durationMs: previous.game.durationMs,
        intervalSeconds: previous.game.intervalSeconds,
        everStarted: false,
        timer: timer.continueFrom(previous.game.timer),
        // Zustände der Buzzer-Marken werden übernommen (4.6).
        marks: structuredClone(previous.game.marks),
        endCount: 0,
      },
    };
  },

  /** Werte, die „Neu starten“ und „Block neu starten“ übernehmen. */
  settingsOf(run) {
    return { durationMs: run.game.durationMs, intervalSeconds: run.game.intervalSeconds };
  },

  /** Ein Spielblock mit bisherigem Durchlauf fragt „Neu starten / Weitermachen“ (4.5, 4.6). */
  offersReentryChoice(previousRun) {
    return previousRun !== null;
  },

  /** Ein nie gestarteter Spieldurchlauf wird beim Verlassen verworfen (4.1). */
  discardOnLeave(run) {
    return !run.game.everStarted;
  },

  freeze(run, at) {
    return { ...run, frozen: true, endedAt: at, game: { ...run.game, timer: timer.freeze(run.game.timer, at.mono) } };
  },

  /** „Nächster Block“ und Sprung brauchen eine Bestätigung bei gestartetem, nicht abgelaufenem Spiel (4.5). */
  isGameInProgress(run) {
    const { status } = run.game.timer;
    return status === timer.TimerStatus.RUNNING || status === timer.TimerStatus.PAUSED;
  },

  completionStatus(run) {
    return run.game.timer.status === timer.TimerStatus.FINISHED
      ? CompletionStatus.COMPLETED
      : CompletionStatus.INTERRUPTED;
  },
});

function clockKind({ musicAllowed, endSignal }) {
  return Object.freeze({
    hasGameTimer: false,
    musicAllowed,
    /** Pausenblock: je Block abschaltbar (Standard an); Penaltyblock: nie (5.7). */
    endSignalEnabled(block) {
      return endSignal && blockEndSignal(block);
    },
    createRun(base) {
      return { ...base, game: null };
    },
    continueRun(base) {
      return { ...base, game: null };
    },
    settingsOf() {
      return null;
    },
    offersReentryChoice() {
      return false;
    },
    discardOnLeave() {
      return false;
    },
    freeze(run, at) {
      return { ...run, frozen: true, endedAt: at };
    },
    isGameInProgress() {
      return false;
    },
    completionStatus() {
      return CompletionStatus.COMPLETED;
    },
  });
}

const KINDS = Object.freeze({
  [BlockType.GAME]: gameKind,
  [BlockType.PAUSE]: clockKind({ musicAllowed: true, endSignal: true }),
  [BlockType.PENALTY]: clockKind({ musicAllowed: false, endSignal: false }),
});

export function kindOf(block) {
  const kind = KINDS[block.type];
  if (!kind) throw new Error(`Unbekannter Blocktyp: ${block.type}`);
  return kind;
}
