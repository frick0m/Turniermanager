// Abfragefunktionen: Die Oberfläche und die Effekt-Schicht lesen den Zustand
// ausschließlich hierüber, nie über seine innere Struktur (Gesetz von Demeter, 11.4).
// Zeitabhängige Abfragen erhalten den aktuellen monotonen Zeitpunkt `mono`.

import { CompletionStatus, kindOf } from './blockKinds.js';
import { TimerStatus, remainingAt } from './gameTimer.js';
import { nextOpenMark } from './marks.js';
import {
  computeSchedule, isPlanForOtherDay, localDateString, scheduledMinutes,
} from './schedule.js';
import { UNDO_WINDOW_MS } from './time.js';
import * as tm from './tournament.js';
import * as clockBlocks from './clockBlocks.js';
import * as correction from './correction.js';
import { createSnapshot } from './persistence.js';

export { InterruptionKind } from './state.js';

export { TimerStatus } from './gameTimer.js';

/** Status eines Blocks in der Blockliste (6.3). */
export const BlockListStatus = Object.freeze({
  PLANNED: 'planned',
  ACTIVE: 'active',
  COMPLETED: CompletionStatus.COMPLETED,
  INTERRUPTED: CompletionStatus.INTERRUPTED,
  SKIPPED: 'skipped',
});

/** Was die große Taste bzw. die Leertaste auslöst. */
export const PrimaryAction = Object.freeze({
  START: 'start',
  PAUSE: 'pause',
  RESUME: 'resume',
  NEXT_BLOCK: 'nextBlock',
  NONE: 'none',
});

// ------------------------------------------------------------- Allgemein

/** Zeitstempel des letzten Ereignisses oder null. */
export function lastTickAt(state) {
  return state.ticks.last;
}

/** Zuletzt erkannte Takt-Lücke oder null. */
export function lastTickGap(state) {
  return state.ticks.lastGap;
}

export function hasTournament(state) {
  return state.tournament !== null;
}

/** Name des laufenden Turniers oder null. */
export function tournamentName(state) {
  return state.tournament?.plan.name ?? null;
}

/** ID der Plandatei des laufenden Turniers oder null. */
export function tournamentPlanId(state) {
  return state.tournament?.planId ?? null;
}

/** Kennung des laufenden Turniers (neu bei jedem Laden bzw. Zurücksetzen) oder null. */
export function tournamentId(state) {
  return state.tournament?.id ?? null;
}

/**
 * Soll-Werte der Zustands-Effekte (11.5 Nr. 5).
 * - keepAwake: solange ein Turnier läuft (9.2)
 * - musicAllowed: ohne Turnier oder im Pausenblock (7)
 * - signal: nächstes vorauszuplanendes Signal als Text `Art|Schlüssel|monotone Zeit` oder null (11.5 Nr. 7)
 */
export function levelTargets(state) {
  const t = state.tournament;
  if (!t) return { keepAwake: false, musicAllowed: true, signal: null };
  const upcoming = upcomingSignal(state);
  return {
    keepAwake: true,
    musicAllowed: kindOf(tm.activeBlock(t)).musicAllowed,
    signal: upcoming ? `${upcoming.kind}|${upcoming.key}|${upcoming.atMono}` : null,
  };
}

/** Liest den Soll-Wert `signal` aus levelTargets wieder als Objekt. */
export function parseSignalTarget(text) {
  if (!text) return null;
  const [kind, key, atMono] = text.split('|');
  return { kind, key, atMono: Number(atMono) };
}

// Pausen-Countdown nach der Uhrzeit: monotoner Zeitpunkt auf 10 ms gerundet,
// damit kleine Schwankungen zwischen Uhrzeit und monotoner Zeit kein
// ständiges Neuplanen auslösen.
const CLOCK_SIGNAL_GRID_MS = 10;

/**
 * Nächstes Signal, das im Audiosystem vorausgeplant werden kann (11.5 Nr. 7):
 * nächste offene Buzzer-Marke bzw. 00:00 bei laufendem Spieltimer, oder das
 * Endsignal eines scharfen Pausen-Countdowns (nicht im Hintergrund, 9.2). { kind, key, atMono } oder null.
 */
export function upcomingSignal(state) {
  const t = state.tournament;
  if (!t) return null;
  const run = tm.activeRun(t);
  if (run?.game) {
    const { timer } = run.game;
    if (timer.status !== TimerStatus.RUNNING) return null;
    const mark = nextOpenMark(run.game, timer.remainingMs);
    if (mark !== null) {
      return { ...tm.lineChangeSignal(run.id, mark), atMono: timer.anchorMono + (timer.remainingMs - mark) };
    }
    if (!tm.activeEndSignalEnabled(t)) return null;
    return { ...tm.endSignal(run.id, run.game.endCount + 1), atMono: timer.anchorMono + timer.remainingMs };
  }
  if (run?.clock?.endArmed && !state.inBackground && tm.activeEndSignalEnabled(t) && state.ticks.last) {
    const { targetMs } = clockBlocks.nextBlockTarget(t);
    const offset = state.ticks.last.wall - state.ticks.last.mono;
    const atMono = Math.round((targetMs - offset) / CLOCK_SIGNAL_GRID_MS) * CLOCK_SIGNAL_GRID_MS;
    return { ...tm.endSignal(run.id, run.clock.endCount + 1), atMono };
  }
  return null;
}

/**
 * Nächster Reihenwechsel (5.6): nächste offene Marke unterhalb der Restzeit
 * und Countdown dorthin. { markMs, inMs } oder null („–“).
 */
export function nextLineChange(state, mono) {
  const game = activeGame(state);
  if (!game) return null;
  const remaining = remainingAt(game.timer, mono);
  const mark = nextOpenMark(game, remaining);
  return mark === null ? null : { markMs: mark, inMs: remaining - mark };
}

// --------------------------------------------------------- Aktiver Block

function activeGame(state) {
  const t = state.tournament;
  return t ? tm.activeRun(t)?.game ?? null : null;
}

function blockSummary(block, index) {
  return { index, id: block.id, name: block.name, type: block.type };
}

/** Aktiver Block: { index, id, name, type, hasGameTimer, isLast, plannedStartMs } oder null. */
export function activeBlockInfo(state) {
  const t = state.tournament;
  if (!t) return null;
  const block = tm.activeBlock(t);
  return {
    ...blockSummary(block, t.activeIndex),
    hasGameTimer: kindOf(block).hasGameTimer,
    isLast: t.activeIndex === tm.blockCount(t) - 1,
    plannedStartMs: computeSchedule(t.plan).blocks[t.activeIndex].startMs,
  };
}

/**
 * Hinweis nach einer Unterbrechung (9.1, 9.2) oder null:
 * { kind: 'restart' | 'standby', durationMs (null = noch im Standby), gameWasRunning }
 */
export function interruptionInfo(state) {
  const info = state.interruption;
  return info ? { kind: info.kind, durationMs: info.durationMs, gameWasRunning: info.gameWasRunning } : null;
}

/** Abbild für die Speicherung (9) oder null ohne Turnier. */
export function runtimeSnapshot(state, now) {
  return createSnapshot(state, now);
}

/** Läuft gerade ein Spieltimer? (für das Speichern ≥ 1×/s, 9) */
export function gameIsRunning(state) {
  return state.tournament ? tm.isGameRunning(state.tournament) : false;
}

/** Stammt ein gespeicherter Stand von einem anderen Kalendertag? (4.2, 9.1) */
export function snapshotFromOtherDay(snapshot, wall) {
  return localDateString(snapshot.savedAt) !== localDateString(wall);
}

/** ID des aktiven Durchlaufs oder null (z. B. um Bedienzustände je Spiel zurückzusetzen). */
export function activeRunId(state) {
  return state.tournament?.activeRunId ?? null;
}

/** Folgeblock: { index, id, name, type } oder null beim letzten Block. */
export function nextBlockInfo(state) {
  const t = state.tournament;
  if (!t) return null;
  const block = tm.blockAt(t, t.activeIndex + 1);
  return block ? blockSummary(block, t.activeIndex + 1) : null;
}

/**
 * Spieluhr des aktiven Spielblocks oder null bei Uhrzeitblöcken.
 * { status, remainingMs, durationMs, intervalSeconds, settingsEditable, remainingDiffersFromDuration }
 * Die aktive Blocklaufzeit wird bewusst nicht geliefert (3.1).
 */
export function gameClock(state, mono) {
  const game = activeGame(state);
  if (!game) return null;
  const { status } = game.timer;
  const remainingMs = remainingAt(game.timer, mono);
  return {
    status,
    remainingMs,
    durationMs: game.durationMs,
    intervalSeconds: game.intervalSeconds,
    settingsEditable: status === TimerStatus.STOPPED,
    remainingDiffersFromDuration: status === TimerStatus.STOPPED && remainingMs !== game.durationMs,
  };
}

/** Aktive Laufzeitvorgaben (4.12): { durationMs: number|null, intervalSeconds: number|null|undefined } */
export function runtimeDefaults(state) {
  const defaults = state.tournament?.defaults;
  return {
    durationMs: defaults?.duration?.durationMs ?? null,
    hasInterval: Boolean(defaults?.interval),
    intervalSeconds: defaults?.interval?.intervalSeconds ?? null,
  };
}

// ---------------------------------------------------- Verfügbare Aktionen

const HINTS = Object.freeze({
  noTournament: 'Kein Turnier geladen – erst einen Plan laden',
  clockBlock: 'Kein Spiel aktiv – erst „Weiter zu …“ / „Nächster Block“',
  finished: 'Spiel abgelaufen – erst „Nächster Block“ oder Restzeit korrigieren',
  zeroRemaining: 'Restzeit 00:00 – erst Spieldauer oder Restzeit einstellen',
  syncStopped: 'Sync nur bei laufendem Spiel – erst „Start“',
  syncPaused: 'Sync nur bei laufendem Spiel – erst „Weiter“',
  syncFinished: 'Sync nur bei laufendem Spiel – das Spiel ist abgelaufen',
  syncClockBlock: 'Sync nur bei laufendem Spiel',
  correctionClockBlock: 'Zeitkorrektur nur in Spielblöcken',
});

/**
 * Funktion der Leertaste (10.1): Start/Pause/Weiter oder ein Hinweis.
 * @returns {{ action: string, hint: string|null }}
 */
export function spaceAction(state, mono) {
  if (!state.tournament) return { action: PrimaryAction.NONE, hint: HINTS.noTournament };
  const clock = gameClock(state, mono);
  if (!clock) return { action: PrimaryAction.NONE, hint: HINTS.clockBlock };
  switch (clock.status) {
    case TimerStatus.STOPPED:
      return clock.remainingMs > 0
        ? { action: PrimaryAction.START, hint: null }
        : { action: PrimaryAction.NONE, hint: HINTS.zeroRemaining };
    case TimerStatus.RUNNING:
      return { action: PrimaryAction.PAUSE, hint: null };
    case TimerStatus.PAUSED:
      return { action: PrimaryAction.RESUME, hint: null };
    default:
      return { action: PrimaryAction.NONE, hint: HINTS.finished };
  }
}

/**
 * Funktion der großen Taste (10.1): wie die Leertaste, im Uhrzeitblock aber
 * „Weiter zu: ‹nächster Block›“ (4.3).
 * @returns {{ action: string, hint: string|null, targetName: string|null }}
 */
export function primaryButton(state, mono) {
  const info = activeBlockInfo(state);
  if (info && !info.hasGameTimer) {
    const next = nextBlockInfo(state);
    return next
      ? { action: PrimaryAction.NEXT_BLOCK, hint: null, targetName: next.name }
      : { action: PrimaryAction.NONE, hint: 'Letzter Block', targetName: null };
  }
  return { ...spaceAction(state, mono), targetName: null };
}

/** Sync verfügbar? (5.3) @returns {{ available: boolean, hint: string|null }} */
export function syncAvailability(state, mono) {
  const clock = gameClock(state, mono);
  if (!clock) return { available: false, hint: state.tournament ? HINTS.syncClockBlock : HINTS.noTournament };
  const notRunning = {
    [TimerStatus.STOPPED]: HINTS.syncStopped,
    [TimerStatus.PAUSED]: HINTS.syncPaused,
    [TimerStatus.FINISHED]: HINTS.syncFinished,
  };
  if (clock.status !== TimerStatus.RUNNING) return { available: false, hint: notRunning[clock.status] };
  return { available: true, hint: null };
}

/** Zeitkorrektur verfügbar? (5.2: in allen Status eines Spielblocks) */
export function correctionAvailability(state, mono) {
  if (!state.tournament) return { available: false, hint: HINTS.noTournament };
  if (!gameClock(state, mono)) return { available: false, hint: HINTS.correctionClockBlock };
  return { available: true, hint: null };
}

function reentryChoice(t, index, mono) {
  const { choice, previous } = tm.activationRequirement(t, index);
  if (!choice) return null;
  return {
    durationMs: previous.game.durationMs,
    intervalSeconds: previous.game.intervalSeconds,
    remainingMs: remainingAt(previous.game.timer, mono),
  };
}

function leavingGameInProgress(t) {
  const run = tm.activeRun(t);
  return Boolean(run) && kindOf(tm.activeBlock(t)).isGameInProgress(run);
}

/**
 * Anforderungen an „Nächster Block“ (4.5).
 * @returns {{ available: boolean, targetName: string|null, confirmLeavingGame: boolean,
 *             choice: null | { durationMs, intervalSeconds, remainingMs } }}
 */
export function nextBlockRequirement(state, mono) {
  const t = state.tournament;
  const next = nextBlockInfo(state);
  if (!t || !next) return { available: false, targetName: null, confirmLeavingGame: false, choice: null };
  return {
    available: true,
    targetName: next.name,
    confirmLeavingGame: leavingGameInProgress(t),
    choice: reentryChoice(t, next.index, mono),
  };
}

/**
 * Anforderungen an einen Sprung zum Block `index` (4.6).
 * @returns {{ allowed: boolean, targetName: string|null, leavingGameInProgress: boolean,
 *             choice: null | { durationMs, intervalSeconds, remainingMs } }}
 */
export function jumpRequirement(state, index, mono) {
  const t = state.tournament;
  const block = t ? tm.blockAt(t, index) : null;
  if (!block || index === t.activeIndex) {
    return { allowed: false, targetName: block?.name ?? null, leavingGameInProgress: false, choice: null };
  }
  return {
    allowed: true,
    targetName: block.name,
    leavingGameInProgress: leavingGameInProgress(t),
    choice: reentryChoice(t, index, mono),
  };
}

/** „Block neu starten“ (4.9): { available, needsConfirm } */
export function restartRequirement(state) {
  const t = state.tournament;
  if (!t || !kindOf(tm.activeBlock(t)).hasGameTimer) return { available: false, needsConfirm: false };
  return { available: true, needsConfirm: leavingGameInProgress(t) };
}

/** Verbleibende Rückgängig-Frist in ms (0 = kein Rückgängig möglich) (4.7). */
export function undoRemainingMs(state, mono) {
  if (!state.undo) return 0;
  return Math.max(0, UNDO_WINDOW_MS - (mono - state.undo.at.mono));
}

// -------------------------------------------------------------- Blockliste

function listStatus(t, block, index) {
  if (index === t.activeIndex) return BlockListStatus.ACTIVE;
  const last = tm.lastRunOf(t, block.id);
  if (last) return kindOf(block).completionStatus(last);
  if (index < t.activeIndex && t.skippedBlockIds.includes(block.id)) return BlockListStatus.SKIPPED;
  return BlockListStatus.PLANNED;
}

/**
 * Blockliste (6.3).
 * Je Block: { index, id, name, type, durationMinutes, plannedStartMs, status,
 *             interruptedRemainingMs (nur „unterbrochen“), withoutInterval (Spielblock ohne effektive Reihenzeit),
 *             overdue (nächster Block, dessen geplanter Start bereits vorbei ist, 6.1) }
 */
export function blockList(state, wall = null) {
  const t = state.tournament;
  if (!t) return [];
  const schedule = computeSchedule(t.plan);
  return t.plan.blocks.map((block, index) => {
    const status = listStatus(t, block, index);
    const last = tm.lastRunOf(t, block.id);
    const kind = kindOf(block);
    let withoutInterval = false;
    if (kind.hasGameTimer) {
      const interval = index === t.activeIndex
        ? tm.activeRun(t).game.intervalSeconds
        : tm.effectiveSettings(t, index).intervalSeconds;
      withoutInterval = interval === null;
    }
    return {
      ...blockSummary(block, index),
      // Laut Zeitplan: vor einer festen Uhrzeit ergibt sich die Dauer eines Uhrzeitblocks (3.2).
      durationMinutes: scheduledMinutes(schedule.blocks[index]),
      plannedStartMs: schedule.blocks[index].startMs,
      status,
      interruptedRemainingMs: status === BlockListStatus.INTERRUPTED ? last.game.timer.remainingMs : null,
      withoutInterval,
      overdue: wall !== null && index === t.activeIndex + 1 && schedule.blocks[index].startMs <= wall,
    };
  });
}

// --------------------------------------------------- Zeitplan (3.2, 6, 4.3)

/** Geplanter Turnierstart und geplantes Turnierende (ms) oder null. */
export function tournamentTimes(state) {
  const t = state.tournament;
  if (!t) return null;
  const schedule = computeSchedule(t.plan);
  return { startMs: schedule.startMs, endMs: schedule.endMs };
}

/**
 * Zeit bis zum nächsten geplanten Blockstart bzw. zum Turnierende (6.1).
 * { name (null = Turnierende), plannedStartMs, remainingMs (negativ = überfällig), overdue }
 */
export function nextBlockTiming(state, wall) {
  const t = state.tournament;
  if (!t) return null;
  const { targetMs, nextIndex } = clockBlocks.nextBlockTarget(t);
  const remainingMs = targetMs - wall;
  return {
    name: nextIndex === null ? null : tm.blockAt(t, nextIndex).name,
    plannedStartMs: targetMs,
    remainingMs,
    overdue: remainingMs < 0,
  };
}

/**
 * Countdown im Uhrzeitblock bis zum geplanten Start des nächsten Blocks bzw.
 * zum Turnierende (4.3); null bei Spielblöcken. Negativ = überfällig.
 */
export function clockCountdown(state, wall) {
  const t = state.tournament;
  if (!t || kindOf(tm.activeBlock(t)).hasGameTimer) return null;
  return nextBlockTiming(state, wall);
}

/**
 * Zeitplanabweichung (6.2) in ms: negativ = vor dem Plan, positiv = dahinter.
 * Spielblock: (jetzt + Restzeit) − geplantes Blockende; in stopped/paused eine Prognose.
 * Uhrzeitblock: max(0, jetzt − Zielzeitpunkt).
 * @returns {{ deviationMs: number, forecast: boolean } | null}
 */
export function scheduleDeviation(state, now) {
  const t = state.tournament;
  if (!t) return null;
  const clock = gameClock(state, now.mono);
  if (!clock) {
    const { targetMs } = clockBlocks.nextBlockTarget(t);
    return { deviationMs: Math.max(0, now.wall - targetMs), forecast: false };
  }
  const plannedEnd = computeSchedule(t.plan).blocks[t.activeIndex].endMs;
  return {
    deviationMs: now.wall + clock.remainingMs - plannedEnd,
    forecast: clock.status === TimerStatus.STOPPED || clock.status === TimerStatus.PAUSED,
  };
}

/** Vorschau für „Pause anpassen“ (4.3): { possible, error, warnings } für einen neuen Zielzeitpunkt. */
export function clockBlockEndPreview(state, targetMs) {
  const t = state.tournament;
  if (!t) return { possible: false, error: 'Kein Turnier geladen' };
  const result = clockBlocks.moveClockBlockEnd(t, targetMs);
  return result.error
    ? { possible: false, error: result.error, warnings: [] }
    : { possible: true, error: null, warnings: result.warnings };
}

// -------------------------------------------------- Plandatei und Korrektur

/** Fällt das Datum des Plans nicht auf den Tag von `wall`? (4.2) */
export function planNeedsDateCheck(plan, wall) {
  return isPlanForOtherDay(plan, wall);
}

/** Turnierkopie (zum Öffnen im Editor, 8.3) oder null. */
export function tournamentPlan(state) {
  return state.tournament ? structuredClone(state.tournament.plan) : null;
}

/** Enthält die Turnierkopie nicht gespeicherte Korrekturen? (8.3, 4.10) */
export function hasUnsavedCorrections(state) {
  return state.tournament ? tm.hasUnsavedCorrections(state.tournament) : false;
}

/** Plan für die Speicher-Rückfrage (Datum nur bei Änderung in der Plankorrektur). */
export function planForSaving(state) {
  return state.tournament ? tm.planForSaving(state.tournament) : null;
}

/** Fehlte die Plandatei beim Laden bzw. Zurücksetzen? */
export function planFileMissing(state) {
  return Boolean(state.tournament) && state.tournament.reference === null;
}

/** Wurde das Datum in der Plankorrektur geändert? (für „Turnier zurücksetzen“ mit Korrekturen) */
export function dateCorrected(state) {
  return Boolean(state.tournament?.dateCorrected);
}

/**
 * Rahmen für die Plankorrektur im Editor (8.3):
 * { activeIndex, lockedBlockIds, activeClockBlockId (nur Dauer änderbar), defaultsAffected }
 */
export function correctionContext(state) {
  const t = state.tournament;
  if (!t) return null;
  const active = tm.activeBlock(t);
  return {
    activeIndex: t.activeIndex,
    lockedBlockIds: [...correction.lockedBlockIds(t)],
    activeClockBlockId: kindOf(active).hasGameTimer ? null : active.id,
    defaultsAffected: correction.defaultsAffectedBlocks(t),
  };
}

/** Prüft eine Plankorrektur vor dem Übernehmen: { errors, warnings } (8.3). */
export function checkCorrection(state, plan, options) {
  if (!state.tournament) return { errors: [{ blockId: null, message: 'Kein Turnier geladen' }], warnings: [] };
  const { errors, warnings } = correction.validateCorrection(state.tournament, plan, options);
  return { errors, warnings };
}

/** Muss beim Übernehmen nach dem Mitverschieben fester Uhrzeiten gefragt werden? (3.2) */
export function correctionNeedsShiftQuestion(state, plan) {
  return state.tournament ? correction.needsShiftQuestion(state.tournament, plan) : false;
}

/**
 * Angaben für „Turnier zurücksetzen“ (4.10) aus Turnierkopie bzw. Plandatei.
 * @returns {{ plan, reference, dateCorrected, fromCopy } | null}
 */
export function resetSource(state, filePlan, useCopy) {
  return state.tournament ? tm.resetSource(state.tournament, filePlan, useCopy) : null;
}
