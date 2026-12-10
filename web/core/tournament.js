// Laufendes Turnier: Turnierkopie, Durchläufe, Blockwechsel, Spieluhr und
// Laufzeitvorgabe (Spezifikation 4.1–4.12, 5.2–5.5). Alle Funktionen sind rein
// und liefern ein neues Turnier-Objekt oder – wenn die Aktion nicht möglich ist –
// das unveränderte bzw. null.
//
// Ausgelagert: Uhrzeitblöcke und Pausen-Endsignal (clockBlocks.js),
// Plankorrektur (correction.js).

import { kindOf } from './blockKinds.js';
import { blockIntervalSeconds } from './blockTypes.js';
import { planStartDate, plansEqual, withStartDate } from './plan.js';
import { computeSchedule, entryBlockIndex, targetAfterBlock } from './schedule.js';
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

/**
 * Quelle für „Turnier zurücksetzen“ (4.10): mit den Korrekturen von heute
 * (Turnierkopie) oder mit der gespeicherten Plandatei. Fehlt die Plandatei,
 * wird die Kopie verwendet. Liefert die Angaben für TOURNAMENT_LOAD.
 * @returns {{ plan: object, reference: object|null, dateCorrected: boolean, fromCopy: boolean }}
 */
export function resetSource(tournament, filePlan, useCopy) {
  const fromCopy = useCopy || !filePlan;
  return {
    plan: structuredClone(fromCopy ? tournament.plan : filePlan),
    reference: filePlan ? structuredClone(filePlan) : null,
    dateCorrected: fromCopy && tournament.dateCorrected,
    fromCopy,
  };
}

/** Läuft der Spieltimer des aktiven Blocks gerade? */
export function isGameRunning(tournament) {
  return activeRun(tournament)?.game?.timer.status === timer.TimerStatus.RUNNING;
}

/** Datum der Turnierkopie setzen (Datumsprüfung nach „Fortsetzen“, 4.2) – keine Korrektur. */
export function setTournamentDate(tournament, date) {
  return { ...tournament, plan: withStartDate(tournament.plan, date) };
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

/** Ertönt im aktiven Block ein Endsignal (5.7)? Beim Spielblock je Block abschaltbar. */
export function activeEndSignalEnabled(tournament) {
  const block = activeBlock(tournament);
  return block !== null && kindOf(block).endSignalEnabled(block);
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
export function defaultCovers(tournament, entry, index, { excludeRunId = null } = {}) {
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
    const { targetMs } = targetAfterBlock(computeSchedule(tournament.plan), index);
    run = { ...run, clock: { endArmed: kind.endSignalEnabled(block) && at.wall < targetMs, endCount: 0 } };
  }

  return {
    ...tournament,
    // Die Kennzeichnung „übersprungen“ entfällt, sobald der Block einen Durchlauf erhält (4.6).
    skippedBlockIds: tournament.skippedBlockIds.filter((id) => id !== block.id),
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

export function replaceRun(tournament, run) {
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
  const endSignalOn = activeEndSignalEnabled(tournament);
  return changeActiveGame(tournament, (game, run) => {
    const from = timer.remainingAt(game.timer, at.mono);
    const wasRunning = game.timer.status === timer.TimerStatus.RUNNING;
    const { timer: next, reachedZero = false } = changeTimer(game.timer);
    if (next === game.timer) return { game };
    const to = timer.remainingAt(next, at.mono);
    const crossing = crossMarks(game, from, to, wasRunning ? CrossingMode.CATCH_UP : CrossingMode.SILENT);
    let signals = crossing.soundedMark === null ? [] : [lineChangeSignal(run.id, crossing.soundedMark)];
    let { endCount } = game;
    if (reachedZero) {
      // Bei 00:00 nur das Endsignal, auch wenn eine Marke knapp darüber nachgeholt würde (5.4, 5.7).
      // Ist es abgeschaltet (Stadionsirene), ertönt gar nichts.
      signals = [];
      if (endSignalOn) {
        endCount += 1;
        signals.push(endSignal(run.id, endCount));
      }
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

/** Sync ▼/▲ (5.3); Sync auf 00:00 löst das Endsignal aus. @returns {{ tournament, signals }} */
export const syncGame = (t, at, direction) => correctActiveGame(t, at, (tm) => timer.sync(tm, at.mono, direction));

/**
 * Zeitablauf von `fromMono` bis `toMono` (5.5, 5.7): erreichte offene Marken
 * ertönen, bei 00:00 folgt das Endsignal, sofern es für den Block an ist.
 * Mit `replay` (Rückgängig, 4.7) gilt stattdessen die Nachhol-Regel und es gibt kein Endsignal.
 * @returns {{ tournament, signals }}
 */
export function advanceTime(tournament, fromMono, toMono, { replay = false } = {}) {
  const endSignalOn = activeEndSignalEnabled(tournament);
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
    if (reachedZero && !replay && endSignalOn) {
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
