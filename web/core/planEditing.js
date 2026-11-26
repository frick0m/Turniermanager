// Bearbeitungsschritte des Planeditors (Spezifikation 8.2). Alle Funktionen
// sind rein und liefern einen neuen Plan. Speichern ist immer möglich, auch
// mit Fehlern; ein fehlerhafter Plan lässt sich nur nicht laden.

import {
  BlockType, DEFAULT_GAME_MINUTES, DEFAULT_INTERVAL_SECONDS, PLAN_FORMAT_VERSION,
} from './plan.js';

const DEFAULT_START_TIME = '10:00';

/** Neuer, leerer Plan mit Standardwerten 24 min / 60 s (8.2). */
export function createNewPlan(date) {
  return {
    formatVersion: PLAN_FORMAT_VERSION,
    name: 'Neues Turnier',
    plannedStart: `${date}T${DEFAULT_START_TIME}`,
    defaultGameMinutes: DEFAULT_GAME_MINUTES,
    defaultIntervalSeconds: DEFAULT_INTERVAL_SECONDS,
    blocks: [],
  };
}

const gameMinutes = (plan) => plan.defaultGameMinutes ?? DEFAULT_GAME_MINUTES;
const gameInterval = (plan) => (plan.defaultIntervalSeconds === undefined ? DEFAULT_INTERVAL_SECONDS : plan.defaultIntervalSeconds);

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

/** Typabhängige Felder: Spielblöcke übernehmen die Standardwerte des Plans. */
function fieldsForType(plan, type) {
  switch (type) {
    case BlockType.GAME:
      return { durationMinutes: gameMinutes(plan), intervalSeconds: gameInterval(plan) };
    case BlockType.PAUSE:
      return { endSignal: true };
    default:
      return {};
  }
}

const DEFAULT_NAMES = Object.freeze({
  [BlockType.GAME]: 'Spiel',
  [BlockType.PAUSE]: 'Pause',
  [BlockType.PENALTY]: 'Penaltyschießen',
});

const DEFAULT_DURATIONS = Object.freeze({
  [BlockType.PAUSE]: 5,
  [BlockType.PENALTY]: 15,
});

/** Neuer Block eines Typs; Spielblöcke werden fortlaufend benannt („Spiel 3“). */
export function createBlock(plan, type) {
  let name = DEFAULT_NAMES[type];
  if (type === BlockType.GAME) {
    name = `Spiel ${plan.blocks.filter((block) => block.type === BlockType.GAME).length + 1}`;
  }
  return {
    id: nextBlockId(plan),
    name,
    type,
    durationMinutes: DEFAULT_DURATIONS[type] ?? gameMinutes(plan),
    fixedStart: null,
    ...fieldsForType(plan, type),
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
    const { intervalSeconds, endSignal, ...rest } = block;
    block = { ...rest, ...fieldsForType(plan, changes.type) };
    if (changes.type === BlockType.GAME) block.durationMinutes = gameMinutes(plan);
  }
  return { ...plan, blocks: plan.blocks.map((b, i) => (i === index ? block : b)) };
}

/** Ändert Turnierangaben (Name, Turnierstart, Standardwerte). */
export function updatePlanInfo(plan, changes) {
  return { ...plan, ...changes };
}

/** Spielblöcke, deren Werte von den Standardwerten abweichen (für die Rückfrage, 8.2). */
export function gameBlocksDifferingFromDefaults(plan) {
  return plan.blocks.filter((block) => block.type === BlockType.GAME
    && (block.durationMinutes !== gameMinutes(plan) || (block.intervalSeconds ?? null) !== gameInterval(plan)));
}

/** „Standardwerte auf alle Spielblöcke anwenden“ (8.2). */
export function applyDefaultsToGameBlocks(plan) {
  return {
    ...plan,
    blocks: plan.blocks.map((block) => (block.type === BlockType.GAME
      ? { ...block, durationMinutes: gameMinutes(plan), intervalSeconds: gameInterval(plan) }
      : block)),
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
