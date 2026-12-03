// Turnierplan: Format, Normalisierung und Validierung (Spezifikation 8).
// Typabhängige Regeln liefert die jeweilige Blockart (blockKinds.js).

import { isKnownBlockType, kindOf } from './blockKinds.js';
import {
  PLAN_DURATION_MAX, PLAN_DURATION_MIN, PLAN_INTERVAL_MAX, PLAN_INTERVAL_MIN, planGameEndSignal, planGameMinutes,
  planIntervalSeconds,
} from './blockTypes.js';
import {
  computeSchedule, endsAtFixedStart, parsePlannedStart, parseTimeOfDay,
} from './schedule.js';

export {
  BlockType, DEFAULT_GAME_END_SIGNAL, DEFAULT_GAME_MINUTES, DEFAULT_INTERVAL_SECONDS, PLAN_DURATION_MAX, PLAN_DURATION_MIN,
  blockEndSignal, blockIntervalSeconds, planGameEndSignal,
} from './blockTypes.js';

export const PLAN_FORMAT_VERSION = 1;

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';
const isIntegerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

/** Datumsteil des Turnierstarts: `YYYY-MM-DD`. */
export function planStartDate(plan) {
  return plan.plannedStart.slice(0, 10);
}

/** Uhrzeitteil des Turnierstarts: `HH:MM`. */
export function planStartTime(plan) {
  return plan.plannedStart.slice(11, 16);
}

/** Kopie des Plans mit anderem Datum, gleiche Uhrzeit (4.2 Datumsprüfung). */
export function withStartDate(plan, date) {
  return { ...plan, plannedStart: `${date}T${planStartTime(plan)}` };
}

function normalizeBlock(block) {
  return {
    id: block.id,
    name: block.name,
    type: block.type,
    durationMinutes: block.durationMinutes,
    fixedStart: block.fixedStart ?? null,
    ...(isKnownBlockType(block.type) ? kindOf(block).normalizeFields(block) : {}),
  };
}

/**
 * Einheitliche Form eines Plans: fehlende Felder mit ihren Standardwerten,
 * unbekannte Zusatzfelder entfernt. Grundlage für Vergleich und Speichern aus dem Editor.
 */
export function normalizePlan(plan) {
  return {
    formatVersion: plan.formatVersion,
    name: plan.name,
    plannedStart: plan.plannedStart,
    defaultGameMinutes: planGameMinutes(plan),
    defaultIntervalSeconds: planIntervalSeconds(plan),
    defaultGameEndSignal: planGameEndSignal(plan),
    blocks: plan.blocks.map(normalizeBlock),
  };
}

/** Gleicher Inhalt nach Normalisierung? */
export function plansEqual(a, b) {
  return JSON.stringify(normalizePlan(a)) === JSON.stringify(normalizePlan(b));
}

/** Gleicher Inhalt eines Blocks nach Normalisierung? `ignore`: Feldnamen, die nicht verglichen werden. */
export function blocksEqual(a, b, ignore = []) {
  const strip = (block) => {
    const normalized = normalizeBlock(block);
    for (const field of ignore) delete normalized[field];
    return JSON.stringify(normalized);
  };
  return strip(a) === strip(b);
}

/**
 * Prüft einen Plan.
 * - errors: Plan kann nicht geladen werden.
 * - warnings: Plan kann geladen werden, Hinweis wichtig (z. B. Überschneidung).
 * - hints: Lücken, Spielblock ohne Reihenzeit.
 * Jeder Eintrag: { blockId: string|null, message: string }
 *
 * Mit `running: true` (laufendes Turnier, 8, 8.3) ist eine feste Uhrzeit vor
 * dem Turnierstart nur eine Warnung; ein Block bzw. Turnierende nach
 * Mitternacht bleibt ein Fehler.
 */
export function validatePlan(plan, { running = false } = {}) {
  const errors = [];
  const warnings = [];
  const hints = [];
  const error = (message, blockId = null) => errors.push({ blockId, message });

  if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) {
    error('Der Plan ist kein gültiges Objekt.');
    return { errors, warnings, hints };
  }

  if (plan.formatVersion === undefined) error('Die Formatversion fehlt.');
  else if (plan.formatVersion !== PLAN_FORMAT_VERSION) error(`Die Formatversion ${plan.formatVersion} wird nicht unterstützt.`);

  if (!isNonEmptyString(plan.name)) error('Der Name des Turniers fehlt.');

  if (!parsePlannedStart(plan.plannedStart)) {
    error('Der Turnierstart fehlt oder ist kein gültiges Datum mit Uhrzeit (JJJJ-MM-TTTHH:MM).');
  }

  if (plan.defaultGameMinutes !== undefined && !isIntegerIn(plan.defaultGameMinutes, PLAN_DURATION_MIN, PLAN_DURATION_MAX)) {
    error('Die Standard-Spieldauer muss eine ganze Zahl von 1 bis 180 Minuten sein.');
  }
  if (plan.defaultIntervalSeconds !== undefined && plan.defaultIntervalSeconds !== null
      && !isIntegerIn(plan.defaultIntervalSeconds, PLAN_INTERVAL_MIN, PLAN_INTERVAL_MAX)) {
    error('Die Standard-Reihenzeit muss eine ganze Zahl von 15 bis 300 Sekunden sein oder „aus“.');
  }
  if (plan.defaultGameEndSignal !== undefined && typeof plan.defaultGameEndSignal !== 'boolean') {
    error('Das Standard-Endsignal der Spielblöcke muss an oder aus sein.');
  }

  if (!Array.isArray(plan.blocks) || plan.blocks.length === 0) {
    error('Der Plan enthält keine Blöcke.');
    return { errors, warnings, hints };
  }

  const seenIds = new Set();
  plan.blocks.forEach((block, index) => {
    const label = `Block ${index + 1}`;
    if (block === null || typeof block !== 'object') {
      error(`${label} ist ungültig.`);
      return;
    }
    const id = isNonEmptyString(block.id) ? block.id : null;
    if (!id) error(`${label}: Die Block-ID fehlt.`);
    else if (seenIds.has(id)) error(`${label}: Die Block-ID „${id}“ ist doppelt.`, id);
    else seenIds.add(id);

    if (!isNonEmptyString(block.name)) error(`${label}: Der Name fehlt.`, id);

    if (!isKnownBlockType(block.type)) {
      error(`${label}: Der Blocktyp „${block.type}“ ist ungültig.`, id);
    } else {
      kindOf(block).validateFields(
        block,
        label,
        (message) => error(message, id),
        (message) => hints.push({ blockId: id, message }),
      );
    }

    // Vor einer festen Uhrzeit ergibt sich die Dauer eines Uhrzeitblocks; die eingetragene zählt nicht (3.2).
    if (!endsAtFixedStart(plan, index) && !isIntegerIn(block.durationMinutes, PLAN_DURATION_MIN, PLAN_DURATION_MAX)) {
      error(`${label}: Die Dauer muss eine ganze Zahl von 1 bis 180 Minuten sein.`, id);
    }

    const fixedStart = block.fixedStart ?? null;
    if (fixedStart !== null) {
      if (index === 0) error(`${label}: Der erste Block kann keine feste Uhrzeit haben.`, id);
      else if (parseTimeOfDay(fixedStart) === null) error(`${label}: Die feste Uhrzeit „${fixedStart}“ ist ungültig (HH:MM).`, id);
    }
  });

  if (errors.length > 0) return { errors, warnings, hints };

  // Zeitliche Prüfungen: Nur bei strukturell fehlerfreiem Plan sinnvoll.
  const schedule = computeSchedule(plan);
  const last = schedule.blocks.length - 1;
  let afterMidnightReported = false;
  schedule.blocks.forEach((entry, index) => {
    const block = plan.blocks[index];
    const label = `Block ${index + 1}`;
    if (block.fixedStart && entry.startMs < schedule.startMs) {
      const message = `${label}: Die feste Uhrzeit ${block.fixedStart} liegt vor dem Turnierstart.`;
      if (running) warnings.push({ blockId: block.id, message });
      else error(message, block.id);
    }
    // Turniere gehen nicht über Mitternacht (14) – auch kein einzelner Block.
    // Gemeldet wird nur der erste betroffene Block.
    if (index !== last && !afterMidnightReported && entry.endMs > schedule.dayEndMs) {
      error(`${label} („${block.name}“) endet nach Mitternacht.`, block.id);
      afterMidnightReported = true;
    }
    // Uhrzeitblock bis zur festen Uhrzeit, die genau mit seinem Beginn zusammenfällt.
    // Liegt sie davor, meldet der Folgeblock die Überschneidung.
    if (entry.untilFixedStart && schedule.blocks[index + 1].startMs === entry.startMs) {
      warnings.push({ blockId: block.id, message: `${label} („${block.name}“) dauert 0 min: Der folgende Block beginnt fest um ${plan.blocks[index + 1].fixedStart}, genau wenn dieser Block beginnt.` });
    }
    if (index === 0 || !block.fixedStart) return;
    const previousEnd = schedule.blocks[index - 1].endMs;
    if (entry.startMs < previousEnd) {
      warnings.push({ blockId: block.id, message: `${label} („${block.name}“) beginnt fest um ${block.fixedStart}, bevor der vorherige Block endet (Überschneidung).` });
    } else if (entry.startMs > previousEnd) {
      hints.push({ blockId: block.id, message: `Vor ${label} („${block.name}“) liegt eine Lücke von ${Math.round((entry.startMs - previousEnd) / 60000)} min.` });
    }
  });
  if (!afterMidnightReported && schedule.endMs > schedule.dayEndMs) {
    error('Das geplante Turnierende liegt nach Mitternacht.');
  }

  return { errors, warnings, hints };
}
