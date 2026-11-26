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
