// Bearbeitungsschritte des Planeditors (Spezifikation 8.2). Alle Funktionen
// sind rein und liefern einen neuen Plan. Speichern ist immer möglich, auch
// mit Fehlern; ein fehlerhafter Plan lässt sich nur nicht laden.

import { isKnownBlockType, kindOf, kindOfType } from './blockKinds.js';
import {
  DEFAULT_GAME_END_SIGNAL, DEFAULT_GAME_MINUTES, DEFAULT_INTERVAL_SECONDS, blockEndSignal, planGameEndSignal,
  planGameMinutes, planIntervalSeconds,
} from './blockTypes.js';
import { PLAN_FORMAT_VERSION } from './plan.js';
import { computeScheduleIfPossible, endsAtFixedStart, scheduledMinutes } from './schedule.js';

const DEFAULT_START_TIME = '10:00';

/** Neuer, leerer Plan mit Standardwerten 24 min / 60 s / Endsignal an (8.2). */
export function createNewPlan(date) {
  return {
    formatVersion: PLAN_FORMAT_VERSION,
    name: 'Neues Turnier',
    plannedStart: `${date}T${DEFAULT_START_TIME}`,
    defaultGameMinutes: DEFAULT_GAME_MINUTES,
    defaultIntervalSeconds: DEFAULT_INTERVAL_SECONDS,
    defaultGameEndSignal: DEFAULT_GAME_END_SIGNAL,
    blocks: [],
  };
}

/** Block-IDs vergibt der Editor automatisch: b1, b2, … (8.2). */
export function nextBlockId(plan) {
  let max = 0;
  for (const block of plan.blocks) {
    const match = /^b(\d+)$/.exec(block.id ?? '');
    if (match) max = Math.max(max, Number(match[1]));
  }
  let candidate = max + 1;
  const ids = new Set(plan.blocks.map((block) => block.id));
  while (ids.has(`b${candidate}`)) candidate += 1;
  return `b${candidate}`;
}

const NO_FIELDS = Object.freeze({ interval: false, endSignal: false });

/**
 * Welche typabhängigen Felder der Editor für einen Block zeigt: { interval, endSignal }.
 * Ein ungültiger Typ (z. B. aus einem Import) zeigt keine Zusatzfelder.
 */
export function editorFieldsOf(block) {
  return isKnownBlockType(block.type) ? kindOf(block).editorFields : NO_FIELDS;
}

/** Neuer Block eines Typs; Spielblöcke werden fortlaufend benannt („Spiel 3“) und erhalten die Standardwerte. */
export function createBlock(plan, type) {
  const kind = kindOfType(type);
  return {
    id: nextBlockId(plan),
    name: kind.defaultName(plan),
    type,
    durationMinutes: kind.defaultDuration(plan),
    fixedStart: null,
    ...kind.defaultFields(plan),
  };
}

/** Fügt einen neuen Block an Position `index` ein (Standard: am Ende). */
export function addBlock(plan, type, index = plan.blocks.length) {
  const blocks = [...plan.blocks];
  blocks.splice(index, 0, createBlock(plan, type));
  return { ...plan, blocks };
}

export function removeBlock(plan, index) {
  return { ...plan, blocks: plan.blocks.filter((_, i) => i !== index) };
}

/** Dupliziert einen Block direkt dahinter, mit neuer ID. */
export function duplicateBlock(plan, index) {
  const blocks = [...plan.blocks];
  blocks.splice(index + 1, 0, { ...structuredClone(plan.blocks[index]), id: nextBlockId(plan) });
  return { ...plan, blocks };
}

/** Verschiebt einen Block von `from` nach `to`. */
export function moveBlock(plan, from, to) {
  if (to < 0 || to >= plan.blocks.length || from === to) return plan;
  const blocks = [...plan.blocks];
  const [block] = blocks.splice(from, 1);
  blocks.splice(to, 0, block);
  return { ...plan, blocks };
}

/**
 * Ändert Felder eines Blocks. Beim Wechsel des Typs werden typfremde Felder
 * entfernt; ein Block, der auf `normal` umgestellt wird, erhält die
 * Standardwerte des Plans (8.2).
 */
export function updateBlock(plan, index, changes) {
  const current = plan.blocks[index];
  let block = { ...current, ...changes };
  if (changes.type && changes.type !== current.type) {
    const kind = kindOfType(changes.type);
    const { intervalSeconds, endSignal, ...rest } = block;
    block = { ...rest, ...kind.defaultFields(plan) };
    if (kind.takesDefaultDurationOnTypeChange) block.durationMinutes = kind.defaultDuration(plan);
  }
  return { ...plan, blocks: plan.blocks.map((b, i) => (i === index ? block : b)) };
}

/**
 * Stellt Block `index` auf „im Anschluss“ (8.2). Lief der Uhrzeitblock davor
 * bis zu dessen fester Uhrzeit, übernimmt er die bis dahin abgeleitete Dauer,
 * damit sich der Zeitplan nicht verschiebt – außer mit `keepPrevious`
 * (z. B. wenn er in der Plankorrektur gesperrt ist).
 */
export function startAfterPrevious(plan, index, { keepPrevious = false } = {}) {
  const changed = updateBlock(plan, index, { fixedStart: null });
  if (keepPrevious || !endsAtFixedStart(plan, index - 1)) return changed;
  const schedule = computeScheduleIfPossible(plan);
  if (!schedule) return changed;
  return updateBlock(changed, index - 1, { durationMinutes: scheduledMinutes(schedule.blocks[index - 1]) });
}

/** Ändert Turnierangaben (Name, Turnierstart, Standardwerte). */
export function updatePlanInfo(plan, changes) {
  return { ...plan, ...changes };
}

const isGameBlock = (block) => isKnownBlockType(block.type) && kindOf(block).hasGameTimer;

/** Standardwerte des Plans für Spielblöcke: Spieldauer, Reihenzeit, Endsignal (8.2). */
function gameDefaults(plan) {
  return {
    durationMinutes: planGameMinutes(plan),
    intervalSeconds: planIntervalSeconds(plan),
    endSignal: planGameEndSignal(plan),
  };
}

function differsFromDefaults(block, defaults) {
  return block.durationMinutes !== defaults.durationMinutes
    || (block.intervalSeconds ?? null) !== defaults.intervalSeconds
    || blockEndSignal(block) !== defaults.endSignal;
}

/** Spielblöcke, deren Werte von den Standardwerten abweichen (für die Rückfrage, 8.2). */
export function gameBlocksDifferingFromDefaults(plan) {
  const defaults = gameDefaults(plan);
  return plan.blocks.filter((block) => isGameBlock(block) && differsFromDefaults(block, defaults));
}

/** „Standardwerte auf alle Spielblöcke anwenden“ (8.2). */
export function applyDefaultsToGameBlocks(plan) {
  const defaults = gameDefaults(plan);
  return {
    ...plan,
    blocks: plan.blocks.map((block) => (isGameBlock(block) ? { ...block, ...defaults } : block)),
  };
}

const INVALID_FILE_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;

/**
 * Dateiname (Plan-ID) aus dem Turniernamen, eindeutig gegenüber `existingIds`
 * (Vergleich ohne Groß-/Kleinschreibung, da Windows-Dateinamen so verglichen werden).
 */
export function suggestPlanId(name, existingIds) {
  let base = String(name ?? '').replace(INVALID_FILE_CHARS, '-').replace(/\s+/g, ' ').trim()
    .replace(/[. ]+$/, '').slice(0, 80);
  if (base === '') base = 'Turnierplan';
  const taken = new Set(existingIds.map((id) => id.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base} (${n})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Freier Turniername für einen umbenannten Import („Name (2)“). */
export function uniquePlanName(name, existingNames) {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  if (!taken.has(String(name).toLowerCase())) return name;
  for (let n = 2; ; n += 1) {
    const candidate = `${name} (${n})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
