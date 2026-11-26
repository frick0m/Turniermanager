// Uhrzeitblöcke (Pause, Penalty): Countdown-Ziel, „Pause anpassen“ und
// Endsignal im Pausenblock (Spezifikation 4.3, 5.7, 6.1).

import { kindOf } from './blockKinds.js';
import { PLAN_DURATION_MAX, PLAN_DURATION_MIN } from './blockTypes.js';
import { validatePlan } from './plan.js';
import { computeSchedule, minutesToTimeOfDay, targetAfterBlock, timeOfDayToMinutes } from './schedule.js';
import { MINUTE_MS } from './time.js';
import {
  activeBlock, activeRun, blockAt, endSignal, replaceRun,
} from './tournament.js';

/**
 * Zielzeitpunkt des Countdowns im Uhrzeitblock bzw. der „Zeit bis zum nächsten
 * Block“: geplanter Start des Folgeblocks, beim letzten Block das geplante Turnierende.
 * @returns {{ targetMs: number, nextIndex: number|null }}
 */
export function nextBlockTarget(tournament) {
  return targetAfterBlock(computeSchedule(tournament.plan), tournament.activeIndex);
}

function replaceBlock(plan, index, block) {
  return { ...plan, blocks: plan.blocks.map((b, i) => (i === index ? block : b)) };
}

/**
 * Schaltet das Endsignal des aktiven Pausenblocks wieder scharf, wenn der
 * Countdown (wieder) positiv ist (4.3, 5.7) – nach „Pause anpassen“ oder einer
 * Plankorrektur, die den Block verlängert.
 */
export function rearmIfPositive(tournament, wall) {
  const run = activeRun(tournament);
  const block = activeBlock(tournament);
  if (!run?.clock || run.clock.endArmed || !kindOf(block).endSignalEnabled(block)) return tournament;
  if (nextBlockTarget(tournament).targetMs <= wall) return tournament;
  return replaceRun(tournament, { ...run, clock: { ...run.clock, endArmed: true } });
}

/**
 * „Pause anpassen“ (4.3): verschiebt den Zielzeitpunkt des Countdowns im
 * aktiven Uhrzeitblock. Beginnt der Folgeblock im Anschluss (oder ist der
 * aktive Block der letzte), ändert sich die Dauer des aktiven Blocks; hat der
 * Folgeblock eine feste Uhrzeit, wird diese verschoben. Wirkt auf die Turnierkopie.
 * @returns {{ tournament: object, warnings: Array } | { error: string }}
 */
export function moveClockBlockEnd(tournament, targetMs, wall = null) {
  const block = activeBlock(tournament);
  if (kindOf(block).hasGameTimer) return { error: 'Nur in Pausen- und Penaltyblöcken möglich' };
  const { targetMs: currentTarget, nextIndex } = nextBlockTarget(tournament);
  const deltaMinutes = Math.round((targetMs - currentTarget) / MINUTE_MS);
  if (deltaMinutes === 0) return { tournament, warnings: [] };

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

  const before = new Set(validatePlan(tournament.plan, { running: true }).warnings.map((w) => w.message));
  const { errors, warnings } = validatePlan(plan, { running: true });
  if (errors.length > 0) return { error: errors[0].message };
  const moved = { ...tournament, plan };
  return {
    tournament: wall === null ? moved : rearmIfPositive(moved, wall),
    // Neu entstandene zeitliche Konflikte (z. B. Überschneidung) als Warnung melden (3.2, 8.3).
    warnings: warnings.filter((w) => !before.has(w.message)),
  };
}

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
