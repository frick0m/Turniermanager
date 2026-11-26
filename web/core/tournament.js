// Laufendes Turnier: Turnierkopie, Durchläufe, Blockwechsel und Laufzeitvorgabe
// (Spezifikation 4.1–4.12). Alle Funktionen sind rein und liefern ein neues
// Turnier-Objekt oder – wenn die Aktion nicht möglich ist – das unveränderte bzw. null.

import { kindOf } from './blockKinds.js';
import { blockIntervalSeconds } from './plan.js';
import * as timer from './gameTimer.js';
import { MINUTE_MS, isValidGameDuration, isValidInterval } from './time.js';

export const ActivationMode = Object.freeze({
  NEW: 'new',
  RESTART: 'restart',
  CONTINUE: 'continue',
});

export const RunKind = Object.freeze({
  NEW: 'new',
  CONTINUED: 'continued',
});

export const DefaultField = Object.freeze({
  DURATION: 'duration',
  INTERVAL: 'interval',
});

/**
 * Turnierkopie des Plans anlegen und den Einstiegsblock aktivieren (4.2).
 * Phase 1: Einstieg immer beim ersten Block; die Wahl nach Uhrzeit folgt in Phase 2.
 */
export function createTournament(planId, plan, at) {
  const tournament = {
    planId,
    plan: structuredClone(plan),
    activeIndex: -1,
    activeRunId: null,
    runs: [],
    skippedBlockIds: [],
    defaults: { duration: null, interval: null },
    nextRunNumber: 1,
  };
  return addRun(tournament, 0, ActivationMode.NEW, null, at);
}

// ---------------------------------------------------------------- Abfragen

export function blockCount(tournament) {
  return tournament.plan.blocks.length;
}

export function blockAt(tournament, index) {
  return tournament.plan.blocks[index] ?? null;
}

export function indexOfBlock(tournament, blockId) {
  return tournament.plan.blocks.findIndex((block) => block.id === blockId);
}

export function activeBlock(tournament) {
  return blockAt(tournament, tournament.activeIndex);
}

export function activeRun(tournament) {
  return tournament.runs.find((run) => run.id === tournament.activeRunId) ?? null;
}

/** Letzter Durchlauf eines Blocks (einschließlich des aktiven) oder null. */
export function lastRunOf(tournament, blockId) {
  for (let i = tournament.runs.length - 1; i >= 0; i -= 1) {
    if (tournament.runs[i].blockId === blockId) return tournament.runs[i];
  }
  return null;
}

/** Hat der Block einen gestarteten Durchlauf? (4.12) */
export function hasStartedRun(tournament, blockId, { excludeRunId = null } = {}) {
  return tournament.runs.some((run) => run.blockId === blockId && run.id !== excludeRunId && run.game?.everStarted);
}

function planSettings(block) {
  return { durationMs: block.durationMinutes * MINUTE_MS, intervalSeconds: blockIntervalSeconds(block) };
}

/** Gilt eine Laufzeitvorgabe für den Block an `index`? (4.12) */
function defaultCovers(tournament, entry, index, { excludeRunId = null } = {}) {
  if (!entry) return false;
  const anchorIndex = indexOfBlock(tournament, entry.anchorBlockId);
  if (anchorIndex === -1 || anchorIndex > index) return false;
  return !hasStartedRun(tournament, blockAt(tournament, index).id, { excludeRunId });
}

/** Spieldauer und Reihenzeit, die ein neuer Durchlauf am Block `index` erhält (4.4, 4.12). */
export function effectiveSettings(tournament, index, options) {
  const block = blockAt(tournament, index);
  const settings = planSettings(block);
  const { duration, interval } = tournament.defaults;
  if (defaultCovers(tournament, duration, index, options)) settings.durationMs = duration.durationMs;
  if (defaultCovers(tournament, interval, index, options)) settings.intervalSeconds = interval.intervalSeconds;
  return settings;
}

// ------------------------------------------------------------ Blockwechsel

function addRun(tournament, index, mode, previous, at) {
  const block = blockAt(tournament, index);
  const kind = kindOf(block);
  const base = {
    id: `run-${tournament.nextRunNumber}`,
    number: tournament.nextRunNumber,
    blockId: block.id,
    kind: mode === ActivationMode.CONTINUE ? RunKind.CONTINUED : RunKind.NEW,
    activatedAt: at,
    endedAt: null,
    frozen: false,
  };
  let run;
  if (mode === ActivationMode.CONTINUE) run = kind.continueRun(base, previous);
  else if (mode === ActivationMode.RESTART) run = kind.createRun(base, kind.settingsOf(previous));
  else run = kind.createRun(base, effectiveSettings(tournament, index));

  return {
    ...tournament,
    runs: [...tournament.runs, run],
    activeIndex: index,
    activeRunId: run.id,
    nextRunNumber: tournament.nextRunNumber + 1,
  };
}

/** Beendet den aktiven Durchlauf: festschreiben bzw. verwerfen, wenn nie gestartet (4.1). */
function leaveActive(tournament, at) {
  const run = activeRun(tournament);
  if (!run) return tournament;
  const kind = kindOf(activeBlock(tournament));
  const runs = kind.discardOnLeave(run)
    ? tournament.runs.filter((r) => r.id !== run.id)
    : tournament.runs.map((r) => (r.id === run.id ? kind.freeze(run, at) : r));
  return { ...tournament, runs, activeRunId: null };
}

/** Kennzeichnet bei einem Vorwärtssprung ausgelassene Blöcke ohne Durchlauf (4.6). */
function markSkipped(tournament, fromIndex, toIndex) {
  const skipped = new Set(tournament.skippedBlockIds);
  for (let i = fromIndex + 1; i < toIndex; i += 1) {
    const { id } = blockAt(tournament, i);
    if (!lastRunOf(tournament, id)) skipped.add(id);
  }
  return { ...tournament, skippedBlockIds: [...skipped] };
}

/**
 * Was braucht die Aktivierung des Blocks `index`?
 * @returns {{ choice: boolean, previous: object|null }} choice: Rückfrage „Neu starten / Weitermachen“ nötig
 */
export function activationRequirement(tournament, index) {
  const block = blockAt(tournament, index);
  const previous = lastRunOf(tournament, block.id);
  return { choice: kindOf(block).offersReentryChoice(previous), previous };
}

/**
 * Aktiviert den Block `targetIndex` (Nächster Block, Sprung, Block neu starten).
 * Bei einem Spielblock mit bisherigem Durchlauf muss `mode` RESTART oder CONTINUE sein.
 * @returns {object|null} neues Turnier oder null, wenn die Aktivierung so nicht möglich ist
 */
export function switchToBlock(tournament, targetIndex, mode, at) {
  if (!Number.isInteger(targetIndex) || !blockAt(tournament, targetIndex)) return null;
  const { choice, previous } = activationRequirement(tournament, targetIndex);
  let effectiveMode = ActivationMode.NEW;
  if (choice) {
    if (mode !== ActivationMode.RESTART && mode !== ActivationMode.CONTINUE) return null;
    effectiveMode = mode;
  }
  // „Weitermachen“ am aktiven Block selbst gibt es nicht.
  if (effectiveMode === ActivationMode.CONTINUE && targetIndex === tournament.activeIndex) return null;

  const fromIndex = tournament.activeIndex;
  let next = leaveActive(tournament, at);
  if (targetIndex > fromIndex + 1) next = markSkipped(next, fromIndex, targetIndex);
  return addRun(next, targetIndex, effectiveMode, previous, at);
}

/** Nächster Block (4.5); beim letzten Block nicht verfügbar. */
export function nextBlock(tournament, mode, at) {
  if (tournament.activeIndex >= blockCount(tournament) - 1) return null;
  return switchToBlock(tournament, tournament.activeIndex + 1, mode, at);
}

/** Sprung (4.6); der aktive Block ist kein Sprungziel. */
export function jumpToBlock(tournament, index, mode, at) {
  if (index === tournament.activeIndex) return null;
  return switchToBlock(tournament, index, mode, at);
}

/** Block neu starten (4.9): nur bei Spielblöcken. */
export function restartActiveBlock(tournament, at) {
  if (!kindOf(activeBlock(tournament)).hasGameTimer) return null;
  return switchToBlock(tournament, tournament.activeIndex, ActivationMode.RESTART, at);
}

// --------------------------------------------------------------- Spieluhr

function updateActiveGame(tournament, update) {
  const run = activeRun(tournament);
  if (!run?.game) return tournament;
  const game = update(run.game);
  if (game === run.game) return tournament;
  const everStarted = game.everStarted || game.timer.status === timer.TimerStatus.RUNNING;
  const updated = { ...run, game: { ...game, everStarted } };
  return { ...tournament, runs: tournament.runs.map((r) => (r.id === run.id ? updated : r)) };
}

function updateActiveTimer(tournament, update) {
  return updateActiveGame(tournament, (game) => {
    const next = update(game.timer);
    return next === game.timer ? game : { ...game, timer: next };
  });
}

export const startGame = (t, at) => updateActiveTimer(t, (tm) => timer.start(tm, at.mono));
export const pauseGame = (t, at) => updateActiveTimer(t, (tm) => timer.pause(tm, at.mono));
export const resumeGame = (t, at) => updateActiveTimer(t, (tm) => timer.resume(tm, at.mono));
export const adjustRemaining = (t, deltaMs, at) => updateActiveTimer(t, (tm) => timer.adjustBy(tm, deltaMs, at.mono));
export const setRemaining = (t, remainingMs, at) => updateActiveTimer(t, (tm) => timer.setRemaining(tm, remainingMs, at.mono));

/** Sync (5.3). @returns {{ tournament, reachedZero }} */
export function syncGame(tournament, at) {
  let reachedZero = false;
  const next = updateActiveTimer(tournament, (tm) => {
    const result = timer.sync(tm, at.mono);
    reachedZero = result.reachedZero;
    return result.timer;
  });
  return { tournament: next, reachedZero };
}

/** Zeitablauf bis `mono`. @returns {{ tournament, reachedZero }} */
export function advanceTime(tournament, mono) {
  let reachedZero = false;
  const next = updateActiveTimer(tournament, (tm) => {
    const result = timer.advance(tm, mono);
    reachedZero = result.reachedZero;
    return result.timer;
  });
  return { tournament: next, reachedZero };
}

/** Pausiert einen laufenden Spieltimer rückdatiert auf `mono` (Takt-Lücke, 11.5 Nr. 8). */
export function pauseGameAt(tournament, mono) {
  return updateActiveTimer(tournament, (tm) => timer.pauseAt(tm, mono));
}

// --------------------------------------------- Spieldauer, Reihenzeit, Vorgabe

function updateWaitingGame(tournament, update) {
  return updateActiveGame(tournament, (game) => (
    game.timer.status === timer.TimerStatus.STOPPED ? update(game) : game
  ));
}

function withDefault(tournament, field, entry) {
  return { ...tournament, defaults: { ...tournament.defaults, [field]: entry } };
}

/**
 * Spieldauer im Status `stopped` (4.4). Setzt Restzeit (und später alle Buzzer-Marken) zurück.
 * Mit `applyToFollowing` wird sie zur Laufzeitvorgabe ab diesem Block (4.12).
 */
export function setGameDuration(tournament, durationMs, applyToFollowing) {
  if (!isValidGameDuration(durationMs)) return tournament;
  const run = activeRun(tournament);
  if (run?.game?.timer.status !== timer.TimerStatus.STOPPED) return tournament;
  // Unveränderte Spieldauer (z. B. nur „für alle folgenden“ angehakt) lässt
  // eine bereits korrigierte Restzeit stehen.
  const next = updateWaitingGame(tournament, (game) => (
    game.durationMs === durationMs ? game : { ...game, durationMs, timer: timer.createTimer(durationMs) }
  ));
  if (!applyToFollowing) return next;
  return withDefault(next, DefaultField.DURATION, { anchorBlockId: activeBlock(next).id, durationMs });
}

/** Reihenzeit im Status `stopped` (4.4), optional als Laufzeitvorgabe (4.12). */
export function setGameInterval(tournament, intervalSeconds, applyToFollowing) {
  if (!isValidInterval(intervalSeconds)) return tournament;
  const run = activeRun(tournament);
  if (run?.game?.timer.status !== timer.TimerStatus.STOPPED) return tournament;
  const next = updateWaitingGame(tournament, (game) => (
    game.intervalSeconds === intervalSeconds ? game : { ...game, intervalSeconds }
  ));
  if (!applyToFollowing) return next;
  return withDefault(next, DefaultField.INTERVAL, { anchorBlockId: activeBlock(next).id, intervalSeconds });
}

/**
 * Hebt eine Laufzeitvorgabe auf (4.12). Ein wartendes Spiel, das noch die
 * Vorgabewerte trägt, erhält wieder die Planwerte.
 */
export function clearDefault(tournament, field) {
  const entry = tournament.defaults[field];
  if (!entry) return tournament;
  const cleared = withDefault(tournament, field, null);
  const run = activeRun(tournament);
  if (!run?.game || !defaultCovers(tournament, entry, tournament.activeIndex, { excludeRunId: run.id })) {
    return cleared;
  }
  const plan = planSettings(activeBlock(tournament));
  return updateWaitingGame(cleared, (game) => {
    if (field === DefaultField.DURATION && game.durationMs === entry.durationMs) {
      return { ...game, durationMs: plan.durationMs, timer: timer.createTimer(plan.durationMs) };
    }
    if (field === DefaultField.INTERVAL && game.intervalSeconds === entry.intervalSeconds) {
      return { ...game, intervalSeconds: plan.intervalSeconds };
    }
    return game;
  });
}
