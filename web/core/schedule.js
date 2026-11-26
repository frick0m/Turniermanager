// Geplanter Zeitplan (Spezifikation 3.2). Die Plan-Uhrzeiten sind lokale Zeit
// des Geräts; alle Ergebnisse sind Millisekunden seit Epoche.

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

/**
 * Berechnet die geplanten Zeitpunkte eines strukturell gültigen Plans.
 * Erster Block: Turnierstart; feste Uhrzeit: am Turniertag; sonst Ende des Vorgängers.
 * @returns {{ startMs:number, endMs:number, dayEndMs:number, blocks: Array<{id:string, startMs:number, endMs:number}> }}
 */
export function computeSchedule(plan) {
  const start = parsePlannedStart(plan.plannedStart);
  const startMs = new Date(start.year, start.month - 1, start.day, start.hour, start.minute).getTime();
  const dayEndMs = new Date(start.year, start.month - 1, start.day + 1, 0, 0).getTime();

  const blocks = [];
  let previousEnd = startMs;
  plan.blocks.forEach((block, index) => {
    let blockStart = previousEnd;
    if (index === 0) {
      blockStart = startMs;
    } else if (block.fixedStart) {
      const time = parseTimeOfDay(block.fixedStart);
      blockStart = new Date(start.year, start.month - 1, start.day, time.hour, time.minute).getTime();
    }
    const blockEnd = blockStart + block.durationMinutes * MINUTE_MS;
    blocks.push({ id: block.id, startMs: blockStart, endMs: blockEnd });
    previousEnd = blockEnd;
  });

  return { startMs, endMs: previousEnd, dayEndMs, blocks };
}
