// Laufendes Turnier: Turnierkopie, Durchläufe, Blockwechsel und Laufzeitvorgabe
// (Spezifikation 4.1–4.12). Alle Funktionen sind rein und liefern ein neues
// Turnier-Objekt oder – wenn die Aktion nicht möglich ist – das unveränderte bzw. null.

import { kindOf } from './blockKinds.js';
import {
  PLAN_DURATION_MAX, PLAN_DURATION_MIN, blockIntervalSeconds, blocksEqual, planStartDate, planStartTime,
  plansEqual, validatePlan, withStartDate,
} from './plan.js';
import {
  computeSchedule, entryBlockIndex, minutesToTimeOfDay, timeOfDayToMinutes,
} from './schedule.js';
import * as timer from './gameTimer.js';
import {
  CrossingMode, crossMarks, emptyMarks, marksForWaitingGame,
} from './marks.js';
import { MINUTE_MS, isValidGameDuration, isValidInterval } from './time.js';

/** Signalarten (5.4, 5.7). */
export const SignalKind = Object.freeze({
  LINE_CHANGE: 'lineChange',
  END: 'end',
});

/** Schlüssel schützen jedes Signal vor Doppelausführung (11.5 Nr. 5). */
export const lineChangeSignal = (runId, markMs) => ({ kind: SignalKind.LINE_CHANGE, key: `buzzer:${runId}:${markMs}` });
export const endSignal = (runId, count) => ({ kind: SignalKind.END, key: `end:${runId}:${count}` });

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
 * Turnierkopie des Plans anlegen und einmalig den Einstiegsblock nach Uhrzeit
 * aktivieren (4.2).
 * @param {object} source
 * @param {string} source.planId ID der Plandatei
 * @param {object} source.plan Plan, mit dem das Turnier läuft (ggf. mit Datum aus der Datumsprüfung)
 * @param {object|null} [source.reference] Inhalt der Plandatei zum Vergleich (8.3); null, wenn sie fehlt
 * @param {boolean} [source.dateCorrected] Datum wurde in der Plankorrektur geändert (beim Zurücksetzen mit Korrekturen)
 */
export function createTournament({ planId, plan, reference = null, dateCorrected = false }, at) {
  const tournament = {
    // Eindeutig je Laden bzw. Zurücksetzen: Durchlauf-IDs und damit die
    // Signal-Schlüssel wiederholen sich nie, auch nicht im nächsten Turnier.
    id: `t${Math.round(at.wall).toString(36)}${Math.round(at.mono).toString(36)}`,
    planId,
    plan: structuredClone(plan),
    reference: reference ? structuredClone(reference) : null,
    dateCorrected,
    activeIndex: -1,
    activeRunId: null,
    runs: [],
    skippedBlockIds: [],
    defaults: { duration: null, interval: null },
    nextRunNumber: 1,
  };
  const entry = entryBlockIndex(computeSchedule(tournament.plan), at.wall);
  return addRun(tournament, entry, ActivationMode.NEW, null, at);
}

// ------------------------------------------- Turnierkopie und Plandatei (8.3)

/**
 * Plan, wie er bei der Speicher-Rückfrage in die Plandatei geschrieben würde:
 * Das Datum wird nur übernommen, wenn es in der Plankorrektur geändert wurde.
 */
export function planForSaving(tournament) {
  const { plan, reference, dateCorrected } = tournament;
  if (dateCorrected || !reference) return structuredClone(plan);
  return withStartDate(structuredClone(plan), planStartDate(reference));
}

/**
 * Enthält die Turnierkopie Korrekturen, die nicht in der Plandatei stehen?
 * Eine Datumsanpassung aus der Ladeprüfung zählt nicht. Fehlt die Plandatei, gilt: ja.
 */
export function hasUnsavedCorrections(tournament) {
  if (!tournament.reference) return true;
  return !plansEqual(planForSaving(tournament), tournament.reference);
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
    id: `${tournament.id}-r${tournament.nextRunNumber}`,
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

  if (!kind.hasGameTimer) {
    // Endsignal nur, wenn der Countdown bei Aktivierung noch nicht abgelaufen ist (5.7).
    const schedule = computeSchedule(tournament.plan);
    const targetMs = index + 1 < blockCount(tournament) ? schedule.blocks[index + 1].startMs : schedule.endMs;
    run = { ...run, clock: { endArmed: kind.endSignalEnabled(block) && at.wall < targetMs, endCount: 0 } };
  }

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

function replaceRun(tournament, run) {
  return { ...tournament, runs: tournament.runs.map((r) => (r.id === run.id ? run : r)) };
}

/**
 * Ändert den aktiven Spieldurchlauf. `change(game, run)` liefert { game, signals }.
 * @returns {{ tournament: object, signals: Array<{kind:string, key:string}> }}
 */
function changeActiveGame(tournament, change) {
  const run = activeRun(tournament);
  if (!run?.game) return { tournament, signals: [] };
  const { game, signals = [] } = change(run.game, run);
  if (game === run.game) return { tournament, signals };
  const everStarted = game.everStarted || game.timer.status === timer.TimerStatus.RUNNING;
  return { tournament: replaceRun(tournament, { ...run, game: { ...game, everStarted } }), signals };
}

function updateActiveGame(tournament, update) {
  return changeActiveGame(tournament, (game) => ({ game: update(game) })).tournament;
}

/** Timer-Änderung ohne Wirkung auf Marken (Start, Pause, Weiter). */
function updateActiveTimer(tournament, update) {
  return updateActiveGame(tournament, (game) => {
    const next = update(game.timer);
    return next === game.timer ? game : { ...game, timer: next };
  });
}

/**
 * Restzeit-Änderung durch Korrektur oder Sync mit Wirkung auf die Marken (5.5):
 * bei laufendem Timer Nachhol-Regel, sonst still übersprungen; nach oben
 * werden übersprungene Marken wieder offen.
 */
function correctActiveGame(tournament, at, changeTimer) {
  return changeActiveGame(tournament, (game, run) => {
    const from = timer.remainingAt(game.timer, at.mono);
    const wasRunning = game.timer.status === timer.TimerStatus.RUNNING;
    const { timer: next, reachedZero = false } = changeTimer(game.timer);
    if (next === game.timer) return { game };
    const to = timer.remainingAt(next, at.mono);
    const crossing = crossMarks(game, from, to, wasRunning ? CrossingMode.CATCH_UP : CrossingMode.SILENT);
    const signals = crossing.soundedMark === null ? [] : [lineChangeSignal(run.id, crossing.soundedMark)];
    let { endCount } = game;
    if (reachedZero) {
      endCount += 1;
      signals.push(endSignal(run.id, endCount));
    }
    return { game: { ...game, timer: next, marks: crossing.marks, endCount }, signals };
  });
}

export const startGame = (t, at) => updateActiveTimer(t, (tm) => timer.start(tm, at.mono));
export const pauseGame = (t, at) => updateActiveTimer(t, (tm) => timer.pause(tm, at.mono));
export const resumeGame = (t, at) => updateActiveTimer(t, (tm) => timer.resume(tm, at.mono));

/** Relative Korrektur (5.2). Korrektur auf 00:00 beendet ohne Endsignal. @returns {{ tournament, signals }} */
export const adjustRemaining = (t, deltaMs, at) => correctActiveGame(t, at, (tm) => ({ timer: timer.adjustBy(tm, deltaMs, at.mono) }));

/** Absolute Korrektur, gültig ab `at` (5.2). @returns {{ tournament, signals }} */
export const setRemaining = (t, remainingMs, at) => correctActiveGame(t, at, (tm) => ({ timer: timer.setRemaining(tm, remainingMs, at.mono) }));

/** Sync (5.3); Sync auf 00:00 löst das Endsignal aus. @returns {{ tournament, signals }} */
export const syncGame = (t, at) => correctActiveGame(t, at, (tm) => timer.sync(tm, at.mono));

/**
 * Zeitablauf von `fromMono` bis `toMono` (5.5, 5.7): erreichte offene Marken
 * ertönen, bei 00:00 folgt das Endsignal.
 * Mit `replay` (Rückgängig, 4.7) gilt stattdessen die Nachhol-Regel und es gibt kein Endsignal.
 * @returns {{ tournament, signals }}
 */
export function advanceTime(tournament, fromMono, toMono, { replay = false } = {}) {
  return changeActiveGame(tournament, (game, run) => {
    if (game.timer.status !== timer.TimerStatus.RUNNING) return { game };
    const start = fromMono === null ? game.timer.anchorMono : Math.max(fromMono, game.timer.anchorMono);
    const from = timer.remainingAt(game.timer, start);
    const { timer: next, reachedZero } = timer.advance(game.timer, toMono);
    const to = timer.remainingAt(next, toMono);
    const crossing = crossMarks(game, from, to, replay ? CrossingMode.CATCH_UP : CrossingMode.ELAPSE);
    if (next === game.timer && crossing.marks === game.marks) return { game };
    const signals = crossing.soundedMark === null ? [] : [lineChangeSignal(run.id, crossing.soundedMark)];
    let { endCount } = game;
    if (reachedZero && !replay) {
      endCount += 1;
      signals.push(endSignal(run.id, endCount));
    }
    return { game: { ...game, timer: next, marks: crossing.marks, endCount }, signals };
  });
}

/** Pausiert einen laufenden Spieltimer rückdatiert auf `mono` (Takt-Lücke, 11.5 Nr. 8). */
export function pauseGameAt(tournament, mono) {
  return updateActiveTimer(tournament, (tm) => timer.pauseAt(tm, mono));
}

// ------------------------------------------- Endsignal im Pausenblock (5.7)

/**
 * Prüft, ob der Countdown des aktiven Uhrzeitblocks 00:00 erreicht hat. Das
 * Endsignal ertönt nur, wenn der Countdown bei laufender App kontinuierlich
 * über 00:00 läuft (`continuous`: keine Takt-Lücke, kein Uhrzeitsprung) und das
 * Endsignal für den Block eingeschaltet ist. Danach ist es nicht mehr scharf.
 * @returns {{ tournament, signals }}
 */
export function checkClockBlockEnd(tournament, previousWall, wall, continuous) {
  const run = activeRun(tournament);
  if (!run?.clock?.endArmed) return { tournament, signals: [] };
  const { targetMs } = nextBlockTarget(tournament);
  if (wall < targetMs) return { tournament, signals: [] };
  const block = activeBlock(tournament);
  const fire = continuous && previousWall !== null && previousWall < targetMs && kindOf(block).endSignalEnabled(block);
  const endCount = run.clock.endCount + (fire ? 1 : 0);
  return {
    tournament: replaceRun(tournament, { ...run, clock: { endArmed: false, endCount } }),
    signals: fire ? [endSignal(run.id, endCount)] : [],
  };
}

/** Ein bereits abgelaufener Countdown löst kein Endsignal mehr aus (z. B. nach Rückgängig, 5.7). */
export function disarmIfOverdue(tournament, wall) {
  const run = activeRun(tournament);
  if (!run?.clock?.endArmed || wall < nextBlockTarget(tournament).targetMs) return tournament;
  return replaceRun(tournament, { ...run, clock: { ...run.clock, endArmed: false } });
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
    game.durationMs === durationMs
      ? game
      : { ...game, durationMs, timer: timer.createTimer(durationMs), marks: emptyMarks() }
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
    game.intervalSeconds === intervalSeconds ? game : {
      ...game,
      intervalSeconds,
      marks: marksForWaitingGame(game.durationMs, intervalSeconds, game.timer.remainingMs),
    }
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
      return { ...game, durationMs: plan.durationMs, timer: timer.createTimer(plan.durationMs), marks: emptyMarks() };
    }
    if (field === DefaultField.INTERVAL && game.intervalSeconds === entry.intervalSeconds) {
      return {
        ...game,
        intervalSeconds: plan.intervalSeconds,
        marks: marksForWaitingGame(game.durationMs, plan.intervalSeconds, game.timer.remainingMs),
      };
    }
    return game;
  });
}

// ------------------------------------------------ Uhrzeitblöcke (4.3, 6.1)

/**
 * Zielzeitpunkt des Countdowns im Uhrzeitblock bzw. der „Zeit bis zum nächsten
 * Block“: geplanter Start des Folgeblocks, beim letzten Block das geplante Turnierende.
 * @returns {{ targetMs: number, nextIndex: number|null }}
 */
export function nextBlockTarget(tournament) {
  const schedule = computeSchedule(tournament.plan);
  const nextIndex = tournament.activeIndex + 1;
  if (nextIndex >= blockCount(tournament)) return { targetMs: schedule.endMs, nextIndex: null };
  return { targetMs: schedule.blocks[nextIndex].startMs, nextIndex };
}

function replaceBlock(plan, index, block) {
  return { ...plan, blocks: plan.blocks.map((b, i) => (i === index ? block : b)) };
}

/**
 * „Pause anpassen“ (4.3): verschiebt den Zielzeitpunkt des Countdowns im
 * aktiven Uhrzeitblock. Beginnt der Folgeblock im Anschluss (oder ist der
 * aktive Block der letzte), ändert sich die Dauer des aktiven Blocks; hat der
 * Folgeblock eine feste Uhrzeit, wird diese verschoben. Wirkt auf die Turnierkopie.
 * @returns {{ tournament: object } | { error: string }}
 */
export function moveClockBlockEnd(tournament, targetMs, wall = null) {
  const block = activeBlock(tournament);
  if (kindOf(block).hasGameTimer) return { error: 'Nur in Pausen- und Penaltyblöcken möglich' };
  const { targetMs: currentTarget, nextIndex } = nextBlockTarget(tournament);
  const deltaMinutes = Math.round((targetMs - currentTarget) / MINUTE_MS);
  if (deltaMinutes === 0) return { tournament };

  let plan;
  const next = nextIndex === null ? null : blockAt(tournament, nextIndex);
  if (next?.fixedStart) {
    const fixedStart = minutesToTimeOfDay(timeOfDayToMinutes(next.fixedStart) + deltaMinutes);
    if (!fixedStart) return { error: 'Die neue Uhrzeit liegt nicht mehr am Turniertag' };
    plan = replaceBlock(tournament.plan, nextIndex, { ...next, fixedStart });
  } else {
    const durationMinutes = block.durationMinutes + deltaMinutes;
    if (durationMinutes < PLAN_DURATION_MIN) return { error: 'Der Block kann nicht vor seinem geplanten Beginn enden' };
    if (durationMinutes > PLAN_DURATION_MAX) return { error: 'Ein Block kann höchstens 180 Minuten dauern' };
    plan = replaceBlock(tournament.plan, tournament.activeIndex, { ...block, durationMinutes });
  }

  const { errors } = validatePlan(plan, { running: true });
  if (errors.length > 0) return { error: errors[0].message };
  let moved = { ...tournament, plan };
  // Wird ein überfälliger Countdown wieder positiv, ist das Endsignal erneut scharf (4.3, 5.7).
  const run = activeRun(moved);
  if (wall !== null && run.clock && !run.clock.endArmed && kindOf(block).endSignalEnabled(block)
      && nextBlockTarget(moved).targetMs > wall) {
    moved = replaceRun(moved, { ...run, clock: { ...run.clock, endArmed: true } });
  }
  return { tournament: moved };
}

// ------------------------------------------------------ Plankorrektur (8.3)

/** IDs der gesperrten Blöcke: Blöcke mit Durchlauf und der aktive Spielblock (8.3). */
export function lockedBlockIds(tournament) {
  const locked = new Set(tournament.runs.map((run) => run.blockId));
  const active = activeBlock(tournament);
  if (!kindOf(active).hasGameTimer) locked.delete(active.id);
  else locked.add(active.id);
  return locked;
}

/** Blöcke, für die eine Laufzeitvorgabe gilt: { blockId: { duration, interval } } (4.12, 8.3). */
export function defaultsAffectedBlocks(tournament) {
  const result = {};
  tournament.plan.blocks.forEach((block, index) => {
    if (!kindOf(block).hasGameTimer || index === tournament.activeIndex) return;
    const duration = defaultCovers(tournament, tournament.defaults.duration, index);
    const interval = defaultCovers(tournament, tournament.defaults.interval, index);
    if (duration || interval) result[block.id] = { duration, interval };
  });
  return result;
}

function shiftFixedStarts(plan, deltaMinutes) {
  return {
    ...plan,
    blocks: plan.blocks.map((block) => {
      if (!block.fixedStart) return block;
      const shifted = minutesToTimeOfDay(timeOfDayToMinutes(block.fixedStart) + deltaMinutes);
      return { ...block, fixedStart: shifted ?? 'ungültig' };
    }),
  };
}

/** Verschiebung der Startuhrzeit in Minuten zwischen zwei Plänen. */
export function startTimeShiftMinutes(before, after) {
  return timeOfDayToMinutes(planStartTime(after)) - timeOfDayToMinutes(planStartTime(before));
}

/**
 * Prüft eine Plankorrektur (8.3) und bereitet den neuen Plan vor.
 * @param {object} tournament
 * @param {object} corrected bearbeitete Turnierkopie aus dem Editor
 * @param {{ shiftFixedTimes?: boolean }} [options] feste Uhrzeiten um die Verschiebung der Startzeit mitverschieben (3.2)
 * @returns {{ errors: Array, warnings: Array, plan: object }}
 */
export function validateCorrection(tournament, corrected, { shiftFixedTimes = false } = {}) {
  const current = tournament.plan;
  const delta = shiftFixedTimes && corrected?.plannedStart && current.plannedStart
    ? startTimeShiftMinutes(current, corrected) : 0;
  const plan = delta ? shiftFixedStarts(corrected, delta) : corrected;
  const reference = delta ? shiftFixedStarts(current, delta) : current;

  const result = validatePlan(plan, { running: true });
  const locked = lockedBlockIds(tournament);
  const errors = result.errors.filter((e) => !locked.has(e.blockId));
  if (!Array.isArray(plan?.blocks)) return { errors, warnings: result.warnings, plan };

  // Vor und einschließlich des aktiven Blocks: keine Änderung der Reihenfolge.
  for (let i = 0; i <= tournament.activeIndex; i += 1) {
    if (plan.blocks[i]?.id !== current.blocks[i].id) {
      errors.push({
        blockId: current.blocks[i].id,
        message: 'Blöcke bis einschließlich des aktiven Blocks können nicht verschoben, eingefügt oder gelöscht werden.',
      });
      break;
    }
  }

  // Gesperrte Blöcke bleiben unverändert.
  for (const id of locked) {
    const before = reference.blocks.find((b) => b.id === id);
    const after = plan.blocks.find((b) => b.id === id);
    if (!after) {
      errors.push({ blockId: id, message: `„${before.name}“ ist bereits gelaufen und kann nicht gelöscht werden.` });
    } else if (!blocksEqual(before, after)) {
      errors.push({ blockId: id, message: `„${before.name}“ ist bereits gelaufen bzw. aktiv und kann nicht geändert werden.` });
    }
  }

  // Aktiver Uhrzeitblock: nur die Dauer ist änderbar.
  const active = activeBlock(tournament);
  if (!locked.has(active.id)) {
    const after = plan.blocks.find((b) => b.id === active.id);
    const before = reference.blocks.find((b) => b.id === active.id);
    if (after && !blocksEqual(before, after, ['durationMinutes'])) {
      errors.push({ blockId: active.id, message: `Beim aktiven Block „${active.name}“ ist nur die Dauer änderbar.` });
    }
  }

  return { errors, warnings: result.warnings, plan };
}

/**
 * „In laufendes Turnier übernehmen“ (8.3): ersetzt die Turnierkopie.
 * Spieluhr, Durchläufe und Laufzeitvorgaben bleiben unverändert.
 * @returns {object|null} neues Turnier oder null bei Fehlern
 */
export function applyCorrection(tournament, corrected, options) {
  const { errors, plan } = validateCorrection(tournament, corrected, options);
  if (errors.length > 0) return null;
  const copy = structuredClone(plan);
  const ids = new Set(copy.blocks.map((b) => b.id));
  const activeId = activeBlock(tournament).id;
  return {
    ...tournament,
    plan: copy,
    dateCorrected: tournament.dateCorrected || planStartDate(copy) !== planStartDate(tournament.plan),
    activeIndex: copy.blocks.findIndex((b) => b.id === activeId),
    skippedBlockIds: tournament.skippedBlockIds.filter((id) => ids.has(id)),
  };
}
