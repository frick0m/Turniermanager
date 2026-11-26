// Plankorrektur während des Turniers (Spezifikation 8.3, 3.2): gesperrte
// Blöcke, Prüfung und Übernahme in die Turnierkopie.

import { kindOf } from './blockKinds.js';
import { rearmIfPositive } from './clockBlocks.js';
import { blocksEqual, planStartDate, planStartTime, validatePlan } from './plan.js';
import { minutesToTimeOfDay, timeOfDayToMinutes } from './schedule.js';
import { activeBlock, defaultCovers } from './tournament.js';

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

/** Verschiebung der Startuhrzeit in Minuten zwischen zwei Plänen. */
export function startTimeShiftMinutes(before, after) {
  return timeOfDayToMinutes(planStartTime(after)) - timeOfDayToMinutes(planStartTime(before));
}

/**
 * Verschiebt alle festen Uhrzeiten um `deltaMinutes`.
 * @returns {{ plan: object, outside: object[] }} outside: Blöcke, deren Uhrzeit den Turniertag verlassen würde
 */
function shiftFixedStarts(plan, deltaMinutes) {
  const outside = [];
  const blocks = plan.blocks.map((block) => {
    if (!block.fixedStart) return block;
    const shifted = minutesToTimeOfDay(timeOfDayToMinutes(block.fixedStart) + deltaMinutes);
    if (!shifted) {
      outside.push(block);
      return block;
    }
    return { ...block, fixedStart: shifted };
  });
  return { plan: { ...plan, blocks }, outside };
}

/**
 * Muss bei der Übernahme gefragt werden, ob feste Uhrzeiten mitverschoben
 * werden? Ja, wenn sich die Startuhrzeit ändert und es feste Uhrzeiten gibt (3.2).
 */
export function needsShiftQuestion(tournament, corrected) {
  return planStartTime(tournament.plan) !== planStartTime(corrected)
    && corrected.blocks.some((block) => block.fixedStart);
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
  const shiftedPlan = delta ? shiftFixedStarts(corrected, delta) : { plan: corrected, outside: [] };
  const { plan } = shiftedPlan;
  const reference = delta ? shiftFixedStarts(current, delta).plan : current;

  const result = validatePlan(plan, { running: true });
  const locked = lockedBlockIds(tournament);
  const errors = result.errors.filter((e) => !locked.has(e.blockId));
  if (!Array.isArray(plan?.blocks)) return { errors, warnings: result.warnings, plan };

  // Mitverschieben darf keine feste Uhrzeit aus dem Turniertag schieben – auch nicht bei gesperrten Blöcken.
  for (const block of shiftedPlan.outside) {
    errors.push({
      blockId: null,
      message: `Durch das Mitverschieben läge die feste Uhrzeit von „${block.name}“ nicht mehr am Turniertag.`,
    });
  }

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

  // Der Block, an dem eine Laufzeitvorgabe hängt, bleibt erhalten (4.12).
  for (const entry of Object.values(tournament.defaults)) {
    if (!entry || plan.blocks.some((b) => b.id === entry.anchorBlockId)) continue;
    const anchor = current.blocks.find((b) => b.id === entry.anchorBlockId);
    errors.push({
      blockId: null,
      message: `„${anchor?.name ?? entry.anchorBlockId}“ trägt die Laufzeitvorgabe und kann nicht gelöscht werden – erst „Vorgabe aufheben“.`,
    });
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
 * Spieluhr, Durchläufe und Laufzeitvorgaben bleiben unverändert. Wird der
 * Countdown des aktiven Pausenblocks dadurch wieder positiv, ist das
 * Endsignal erneut scharf.
 * @returns {object|null} neues Turnier oder null bei Fehlern
 */
export function applyCorrection(tournament, corrected, options, wall = null) {
  const { errors, plan } = validateCorrection(tournament, corrected, options);
  if (errors.length > 0) return null;
  const copy = structuredClone(plan);
  const ids = new Set(copy.blocks.map((b) => b.id));
  const activeId = activeBlock(tournament).id;
  const applied = {
    ...tournament,
    plan: copy,
    dateCorrected: tournament.dateCorrected || planStartDate(copy) !== planStartDate(tournament.plan),
    activeIndex: copy.blocks.findIndex((b) => b.id === activeId),
    skippedBlockIds: tournament.skippedBlockIds.filter((id) => ids.has(id)),
  };
  return wall === null ? applied : rearmIfPositive(applied, wall);
}
