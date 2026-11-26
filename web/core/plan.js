// Turnierplan: Blocktypen, Standardwerte und Validierung (Spezifikation 8).

import { computeSchedule, parsePlannedStart, parseTimeOfDay } from './schedule.js';
import { INTERVAL_MAX_S, INTERVAL_MIN_S } from './time.js';

export const PLAN_FORMAT_VERSION = 1;

export const BlockType = Object.freeze({
  GAME: 'normal',
  PAUSE: 'pause',
  PENALTY: 'penalty',
});

export const DEFAULT_GAME_MINUTES = 24;
export const DEFAULT_INTERVAL_SECONDS = 60;

const DURATION_MIN = 1;
const DURATION_MAX = 180;

/** Reihenzeit eines Blocks; fehlend gilt als aus (null). */
export function blockIntervalSeconds(block) {
  return block.intervalSeconds ?? null;
}

/** Endsignal eines Pausenblocks; fehlend gilt als an. */
export function blockEndSignal(block) {
  return block.endSignal ?? true;
}

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';
const isIntegerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export const PLAN_DURATION_MIN = DURATION_MIN;
export const PLAN_DURATION_MAX = DURATION_MAX;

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
  const normalized = {
    id: block.id,
    name: block.name,
    type: block.type,
    durationMinutes: block.durationMinutes,
    fixedStart: block.fixedStart ?? null,
  };
  if (block.type === BlockType.GAME) normalized.intervalSeconds = block.intervalSeconds ?? null;
  if (block.type === BlockType.PAUSE) normalized.endSignal = block.endSignal ?? true;
  return normalized;
}

/**
 * Einheitliche Form eines Plans: fehlende Felder mit ihren Standardwerten,
 * unbekannte Zusatzfelder entfernt. Grundlage für Vergleich und Speichern.
 */
export function normalizePlan(plan) {
  return {
    formatVersion: plan.formatVersion,
    name: plan.name,
    plannedStart: plan.plannedStart,
    defaultGameMinutes: plan.defaultGameMinutes ?? DEFAULT_GAME_MINUTES,
    defaultIntervalSeconds: plan.defaultIntervalSeconds === undefined ? DEFAULT_INTERVAL_SECONDS : plan.defaultIntervalSeconds,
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
 * dem Turnierstart nur eine Warnung; ein Turnierende nach Mitternacht bleibt ein Fehler.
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

  if (plan.defaultGameMinutes !== undefined && !isIntegerIn(plan.defaultGameMinutes, DURATION_MIN, DURATION_MAX)) {
    error('Die Standard-Spieldauer muss eine ganze Zahl von 1 bis 180 Minuten sein.');
  }
  if (plan.defaultIntervalSeconds !== undefined && plan.defaultIntervalSeconds !== null
      && !isIntegerIn(plan.defaultIntervalSeconds, INTERVAL_MIN_S, INTERVAL_MAX_S)) {
    error('Die Standard-Reihenzeit muss eine ganze Zahl von 15 bis 300 Sekunden sein oder „aus“.');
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

    if (!Object.values(BlockType).includes(block.type)) {
      error(`${label}: Der Blocktyp „${block.type}“ ist ungültig.`, id);
    }

    if (!isIntegerIn(block.durationMinutes, DURATION_MIN, DURATION_MAX)) {
      error(`${label}: Die Dauer muss eine ganze Zahl von 1 bis 180 Minuten sein.`, id);
    }

    const interval = block.intervalSeconds ?? null;
    if (block.type === BlockType.GAME) {
      if (interval !== null && !isIntegerIn(interval, INTERVAL_MIN_S, INTERVAL_MAX_S)) {
        error(`${label}: Die Reihenzeit muss eine ganze Zahl von 15 bis 300 Sekunden sein oder „aus“.`, id);
      }
      if (interval === null) hints.push({ blockId: id, message: `${label} („${block.name}“) hat keine Reihenzeit – das Spiel läuft ohne Reihenwechsel-Buzzer.` });
    } else if (interval !== null) {
      error(`${label}: Eine Reihenzeit ist nur bei Spielblöcken erlaubt.`, id);
    }

    if (block.endSignal !== undefined && block.type !== BlockType.PAUSE) {
      error(`${label}: Das Endsignal ist nur bei Pausenblöcken einstellbar.`, id);
    }
    if (block.endSignal !== undefined && typeof block.endSignal !== 'boolean') {
      error(`${label}: Das Endsignal muss an oder aus sein.`, id);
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
  schedule.blocks.forEach((entry, index) => {
    const block = plan.blocks[index];
    const label = `Block ${index + 1}`;
    if (block.fixedStart && entry.startMs < schedule.startMs) {
      const message = `${label}: Die feste Uhrzeit ${block.fixedStart} liegt vor dem Turnierstart.`;
      if (running) warnings.push({ blockId: block.id, message });
      else error(message, block.id);
    }
    if (index === 0 || !block.fixedStart) return;
    const previousEnd = schedule.blocks[index - 1].endMs;
    if (entry.startMs < previousEnd) {
      warnings.push({ blockId: block.id, message: `${label} („${block.name}“) beginnt fest um ${block.fixedStart}, bevor der vorherige Block endet (Überschneidung).` });
    } else if (entry.startMs > previousEnd) {
      hints.push({ blockId: block.id, message: `Vor ${label} („${block.name}“) liegt eine Lücke von ${Math.round((entry.startMs - previousEnd) / 60000)} min.` });
    }
  });
  if (schedule.endMs > schedule.dayEndMs) {
    error('Das geplante Turnierende liegt nach Mitternacht.');
  }

  return { errors, warnings, hints };
}
