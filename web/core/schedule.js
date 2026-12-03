// Geplanter Zeitplan (Spezifikation 3.2). Die Plan-Uhrzeiten sind lokale Zeit
// des Geräts; alle Ergebnisse sind Millisekunden seit Epoche.

import { isKnownBlockType, kindOf } from './blockKinds.js';
import { MINUTE_MS } from './time.js';

/** Liest `YYYY-MM-DDTHH:MM`. Liefert { year, month, day, hour, minute } oder null. */
export function parsePlannedStart(text) {
  if (typeof text !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59) return null;
  const date = new Date(year, month - 1, day, hour, minute);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return { year, month, day, hour, minute };
}

/** Liest `HH:MM`. Liefert { hour, minute } oder null. */
export function parseTimeOfDay(text) {
  if (typeof text !== 'string') return null;
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

const pad = (n) => String(n).padStart(2, '0');

/** Lokales Kalenderdatum eines Zeitpunkts: `YYYY-MM-DD`. */
export function localDateString(epochMs) {
  const date = new Date(epochMs);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Minuten seit Mitternacht → `HH:MM`; null außerhalb des Tages. */
export function minutesToTimeOfDay(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 23 * 60 + 59) return null;
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** `HH:MM` → Minuten seit Mitternacht oder null. */
export function timeOfDayToMinutes(text) {
  const time = parseTimeOfDay(text);
  return time ? time.hour * 60 + time.minute : null;
}

/** Zeitpunkt einer Uhrzeit `HH:MM` am Turniertag des Plans (lokale Zeit). */
export function timeOnTournamentDay(plan, text) {
  const start = parsePlannedStart(plan.plannedStart);
  const time = parseTimeOfDay(text);
  if (!start || !time) return null;
  return new Date(start.year, start.month - 1, start.day, time.hour, time.minute).getTime();
}

/** Fällt das Datum des Plans nicht auf den Tag von `wallMs`? (4.2 Datumsprüfung) */
export function isPlanForOtherDay(plan, wallMs) {
  return plan.plannedStart.slice(0, 10) !== localDateString(wallMs);
}

/**
 * Einstiegsblock nach Uhrzeit (4.2):
 * - vor dem geplanten Turnierstart: erster Block,
 * - während des Turniers: Block, in dessen Zeitraum die Uhrzeit fällt
 *   (bei Überschneidung der spätere, in einer Lücke der folgende),
 * - nach dem geplanten Turnierende: letzter Block.
 */
export function entryBlockIndex(schedule, wallMs) {
  const last = schedule.blocks.length - 1;
  if (wallMs < schedule.startMs) return 0;
  if (wallMs >= schedule.endMs) return last;
  let current = -1;
  schedule.blocks.forEach((block, index) => {
    if (block.startMs <= wallMs && wallMs < block.endMs) current = index;
  });
  if (current !== -1) return current;
  const following = schedule.blocks.findIndex((block) => block.startMs > wallMs);
  return following === -1 ? last : following;
}

/**
 * Endet der Block `index` mit dem festen Beginn des Folgeblocks (3.2, 4.3)?
 * Das gilt für Uhrzeitblöcke (Pause, Penalty): Ihre Dauer ergibt sich dann aus
 * dem Zeitplan, die eingetragene Dauer hat keine Bedeutung.
 */
export function endsAtFixedStart(plan, index) {
  const block = plan.blocks[index];
  const next = plan.blocks[index + 1];
  return Boolean(next?.fixedStart) && isKnownBlockType(block?.type) && kindOf(block).endsAtNextFixedStart;
}

/**
 * Berechnet die geplanten Zeitpunkte eines strukturell gültigen Plans.
 * Erster Block: Turnierstart; feste Uhrzeit: am Turniertag; sonst Ende des Vorgängers.
 * Ende: Beginn plus Dauer; ein Uhrzeitblock vor einer festen Uhrzeit endet mit
 * dieser (`untilFixedStart`), frühestens mit seinem Beginn.
 * @returns {{ startMs:number, endMs:number, dayEndMs:number,
 *             blocks: Array<{id:string, startMs:number, endMs:number, untilFixedStart:boolean}> }}
 */
export function computeSchedule(plan) {
  const start = parsePlannedStart(plan.plannedStart);
  const startMs = new Date(start.year, start.month - 1, start.day, start.hour, start.minute).getTime();
  const dayEndMs = new Date(start.year, start.month - 1, start.day + 1, 0, 0).getTime();
  const fixedStartMs = plan.blocks.map((block, index) => (index > 0 && block.fixedStart
    ? timeOnTournamentDay(plan, block.fixedStart)
    : null));

  const blocks = [];
  let previousEnd = startMs;
  plan.blocks.forEach((block, index) => {
    const blockStart = index === 0 ? startMs : (fixedStartMs[index] ?? previousEnd);
    const untilFixedStart = endsAtFixedStart(plan, index);
    const blockEnd = untilFixedStart
      ? Math.max(blockStart, fixedStartMs[index + 1])
      : blockStart + block.durationMinutes * MINUTE_MS;
    blocks.push({ id: block.id, startMs: blockStart, endMs: blockEnd, untilFixedStart });
    previousEnd = blockEnd;
  });

  return { startMs, endMs: previousEnd, dayEndMs, blocks };
}

/** Wie computeSchedule, aber für Entwürfe: null, solange Start, Dauern oder feste Uhrzeiten unvollständig sind. */
export function computeScheduleIfPossible(plan) {
  if (!parsePlannedStart(plan.plannedStart) || plan.blocks.length === 0) return null;
  const computable = plan.blocks.every((block, index) => (endsAtFixedStart(plan, index)
    || (Number.isInteger(block.durationMinutes) && block.durationMinutes >= 1))
    && (index === 0 || !block.fixedStart || parseTimeOfDay(block.fixedStart)));
  return computable ? computeSchedule(plan) : null;
}

/** Dauer eines Blocks laut Zeitplan in ganzen Minuten (bei `untilFixedStart` abgeleitet). */
export function scheduledMinutes(entry) {
  return Math.round((entry.endMs - entry.startMs) / MINUTE_MS);
}

/**
 * Zielzeitpunkt nach dem Block `index`: geplanter Start des Folgeblocks, beim
 * letzten Block das geplante Turnierende (4.3, 6.1).
 * @returns {{ targetMs: number, nextIndex: number|null }}
 */
export function targetAfterBlock(schedule, index) {
  const nextIndex = index + 1;
  if (nextIndex >= schedule.blocks.length) return { targetMs: schedule.endMs, nextIndex: null };
  return { targetMs: schedule.blocks[nextIndex].startMs, nextIndex };
}
