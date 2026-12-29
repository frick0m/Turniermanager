// Darstellung von Zeiten und Begriffen in der Oberfläche.

import { displayedSeconds } from '../core/time.js';

const pad = (n) => String(n).padStart(2, '0');

/** Restzeit wie auf der Tafel: MM:SS, aufgerundet, auch ab 60 Minuten (5.1). */
export function formatGameClock(ms) {
  const seconds = displayedSeconds(ms);
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

/** Ganze Dauer (z. B. Spieldauer) als MM:SS. */
export function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

/** Dauer einer Unterbrechung (9.1): „1:02“, ab einer Stunde „1:05:09“. */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

/** Spieldauer kurz: „24 min“ bzw. „20:30 min“. */
export function formatMinutes(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds % 60 === 0 ? `${seconds / 60} min` : `${formatDuration(ms)} min`;
}

export function formatInterval(seconds) {
  return seconds === null ? 'aus' : `${seconds} s`;
}

const timeOfDay = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const timeOfDayWithSeconds = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function formatTimeOfDay(epochMs) {
  return timeOfDay.format(new Date(epochMs));
}

export function formatWallClock(epochMs) {
  return timeOfDayWithSeconds.format(new Date(epochMs));
}

const TYPE_LABELS = Object.freeze({
  normal: 'Spielblock',
  pause: 'Pausenblock',
  penalty: 'Penaltyblock',
});

export function blockTypeLabel(type) {
  return TYPE_LABELS[type] ?? type;
}

const STATUS_LABELS = Object.freeze({
  stopped: 'Wartet auf Pfiff',
  running: 'Läuft',
  paused: 'Pausiert',
  finished: 'Abgelaufen',
});

export function timerStatusLabel(status) {
  return STATUS_LABELS[status] ?? status;
}

const LIST_STATUS_LABELS = Object.freeze({
  planned: 'geplant',
  active: 'aktiv',
  completed: 'abgeschlossen',
  interrupted: 'unterbrochen',
  skipped: 'übersprungen',
});

export function listStatusLabel(status) {
  return LIST_STATUS_LABELS[status] ?? status;
}

/** Zeitspanne nach der Uhrzeit (Countdown, Zeit bis zum nächsten Block): ab 60 min H:MM:SS (6). */
function formatSpan(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Countdown nach der Uhrzeit: positiv aufgerundet (00:00 genau am Zielzeitpunkt),
 * überfällig mit Minuszeichen.
 */
export function formatCountdown(ms) {
  if (ms >= 0) return formatSpan(displayedSeconds(ms));
  return `−${formatSpan(Math.floor(-ms / 1000))}`;
}

/** Zeitplanabweichung mit Vorzeichen: „+3:20“, „−1:05“, „±0:00“. */
export function formatDeviation(ms) {
  const seconds = Math.round(ms / 1000);
  if (seconds === 0) return '±00:00';
  return `${seconds > 0 ? '+' : '−'}${formatSpan(Math.abs(seconds))}`;
}

const longDate = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });

export function formatLongDate(epochMs) {
  return longDate.format(new Date(epochMs));
}

/** `YYYY-MM-DD` → `TT.MM.JJJJ`. */
export function formatPlanDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
}

/**
 * `TT.MM.JJJJ` (auch `T.M.JJJJ`), nur Ziffern `TTMMJJJJ` bzw. `TTMMJJ` (20JJ) oder
 * `YYYY-MM-DD` → `YYYY-MM-DD`; null wenn ungültig. Die Zifferntastatur unter Android
 * hat weder Punkt noch Doppelpunkt.
 */
export function parsePlanDate(text) {
  const value = String(text ?? '').trim();
  let year;
  let month;
  let day;
  const german = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  const digits = /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (german) [, day, month, year] = german.map(Number);
  else if (digits) {
    [, day, month, year] = digits.map(Number);
    if (digits[3].length === 2) year += 2000;
  }
  else if (iso) [, year, month, day] = iso.map(Number);
  else return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** `HH:MM` bzw. `H:MM`/`HHMM` → `HH:MM`; null wenn ungültig. */
export function parseTimeInput(text) {
  const value = String(text ?? '').trim();
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

/** Kurze Zeitspanne „M:SS“ (z. B. „in 0:42“ beim nächsten Reihenwechsel, 5.6). */
export function formatShortSpan(ms) {
  const seconds = displayedSeconds(ms);
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}
