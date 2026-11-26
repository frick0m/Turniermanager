// Verhalten je Blockart als Strategie-Objekt (Spezifikation 11.4 O, 11.5 Nr. 4).
// Statt verstreuter Abfragen auf den Blocktyp fragt der übrige Code die
// Strategie des Blocks: kindOf(block). Das gilt für den Turnierablauf ebenso
// wie für Planprüfung, Normalisierung und Planeditor.
//
// Spielblock (`normal`): eigener Spieltimer, Reihenzeit, Endsignal bei 00:00.
// Uhrzeitblöcke (`pause`, `penalty`): kein eigener Timer; Countdown nach der
// Uhrzeit. Sie unterscheiden sich bei Musik und Endsignal.

import {
  BlockType, PLAN_INTERVAL_MAX, PLAN_INTERVAL_MIN, blockEndSignal, planGameMinutes, planIntervalSeconds,
} from './blockTypes.js';
import * as timer from './gameTimer.js';
import { emptyMarks } from './marks.js';

/** Status eines Blocks in der Blockliste nach Abschluss seines letzten Durchlaufs (6.3). */
export const CompletionStatus = Object.freeze({
  COMPLETED: 'completed',
  INTERRUPTED: 'interrupted',
});

const isIntegerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

const gameKind = Object.freeze({
  type: BlockType.GAME,
  hasGameTimer: true,
  musicAllowed: false,

  // ---------------------------------------------------------------- Plan (8)
  /** Welche typabhängigen Felder der Editor zeigt. */
  editorFields: Object.freeze({ interval: true, endSignal: false }),

  /** Typabhängige Felder eines neuen Blocks: Standard-Reihenzeit des Plans (8.2). */
  defaultFields(plan) {
    return { intervalSeconds: planIntervalSeconds(plan) };
  },

  /** Dauer eines neuen Blocks: Standard-Spieldauer des Plans (8.2). */
  defaultDuration(plan) {
    return planGameMinutes(plan);
  },

  /** Wird ein Block auf `normal` umgestellt, erhält er auch die Standard-Spieldauer (8.2). */
  takesDefaultDurationOnTypeChange: true,

  defaultName(plan) {
    return `Spiel ${plan.blocks.filter((block) => block.type === BlockType.GAME).length + 1}`;
  },

  /** Typabhängige Prüfungen (8): Reihenzeit 15–300 oder aus; kein Endsignal-Feld. */
  validateFields(block, label, addError, addHint) {
    const interval = block.intervalSeconds ?? null;
    if (interval !== null && !isIntegerIn(interval, PLAN_INTERVAL_MIN, PLAN_INTERVAL_MAX)) {
      addError(`${label}: Die Reihenzeit muss eine ganze Zahl von 15 bis 300 Sekunden sein oder „aus“.`);
    }
    if (interval === null) addHint(`${label} („${block.name}“) hat keine Reihenzeit – das Spiel läuft ohne Reihenwechsel-Buzzer.`);
    if (block.endSignal !== undefined) addError(`${label}: Das Endsignal ist nur bei Pausenblöcken einstellbar.`);
  },

  normalizeFields(block) {
    return { intervalSeconds: block.intervalSeconds ?? null };
  },

  // -------------------------------------------------------- Ablauf (4, 5)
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

function clockKind({ type, musicAllowed, endSignal, defaultName, defaultDuration }) {
  return Object.freeze({
    type,
    hasGameTimer: false,
    musicAllowed,

    editorFields: Object.freeze({ interval: false, endSignal }),

    defaultFields() {
      return endSignal ? { endSignal: true } : {};
    },

    defaultDuration() {
      return defaultDuration;
    },

    /** Beim Umstellen auf einen Uhrzeitblock bleibt die bisherige Dauer. */
    takesDefaultDurationOnTypeChange: false,

    defaultName() {
      return defaultName;
    },

    /** Uhrzeitblöcke haben keine Reihenzeit; ein Endsignal-Feld nur der Pausenblock (8). */
    validateFields(block, label, addError) {
      if ((block.intervalSeconds ?? null) !== null) addError(`${label}: Eine Reihenzeit ist nur bei Spielblöcken erlaubt.`);
      if (block.endSignal === undefined) return;
      if (!endSignal) addError(`${label}: Das Endsignal ist nur bei Pausenblöcken einstellbar.`);
      else if (typeof block.endSignal !== 'boolean') addError(`${label}: Das Endsignal muss an oder aus sein.`);
    },

    normalizeFields(block) {
      return endSignal ? { endSignal: blockEndSignal(block) } : {};
    },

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
  [BlockType.PAUSE]: clockKind({
    type: BlockType.PAUSE, musicAllowed: true, endSignal: true, defaultName: 'Pause', defaultDuration: 5,
  }),
  [BlockType.PENALTY]: clockKind({
    type: BlockType.PENALTY, musicAllowed: false, endSignal: false, defaultName: 'Penaltyschießen', defaultDuration: 15,
  }),
});

/** Gibt es diesen Blocktyp? */
export function isKnownBlockType(type) {
  return Object.hasOwn(KINDS, type);
}

/** Strategie zu einem Blocktyp (z. B. im Editor beim Anlegen). */
export function kindOfType(type) {
  const kind = KINDS[type];
  if (!kind) throw new Error(`Unbekannter Blocktyp: ${type}`);
  return kind;
}

export function kindOf(block) {
  return kindOfType(block.type);
}
