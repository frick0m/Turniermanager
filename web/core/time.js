// Zeiteinheiten, Grenzen und Rechenregeln für Spieluhr und Zeitfelder.
// Alle Zeiten im Kern sind Millisekunden.

export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;

/** Spieldauer: 1:00 bis 180:00 (4.4). */
export const GAME_DURATION_MIN_MS = 1 * MINUTE_MS;
export const GAME_DURATION_MAX_MS = 180 * MINUTE_MS;

/** Restzeit: 00:00 bis 180:00 (5.2). */
export const REMAINING_MAX_MS = 180 * MINUTE_MS;

/** Reihenzeit: 15 bis 300 Sekunden oder null = aus (4.4, 5.4). */
export const INTERVAL_MIN_S = 15;
export const INTERVAL_MAX_S = 300;

/** Sync-Raster (5.3). */
export const SYNC_GRID_MS = 10 * SECOND_MS;

/** Rückgängig-Frist (4.7). */
export const UNDO_WINDOW_MS = 10 * SECOND_MS;

// Gleitkomma-Toleranz: Eine Restzeit von exakt X,000 s soll als X angezeigt
// werden, auch wenn die Subtraktion monotoner Zeiten minimal darüber liegt.
const EPSILON_MS = 1e-6;

/**
 * Angezeigte ganze Sekunden der Restzeit – aufgerundet wie die Stadionuhr (5.1).
 * Die Anzeige springt genau dann auf X, wenn die Restzeit X,000 s erreicht.
 */
export function displayedSeconds(remainingMs) {
  return Math.max(0, Math.ceil((remainingMs - EPSILON_MS) / SECOND_MS));
}

/** Nächstgelegener 10-Sekunden-Wert (5.3). */
export function nearestSyncValue(remainingMs) {
  return Math.round(remainingMs / SYNC_GRID_MS) * SYNC_GRID_MS;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function isValidGameDuration(ms) {
  return Number.isInteger(ms) && ms % SECOND_MS === 0
    && ms >= GAME_DURATION_MIN_MS && ms <= GAME_DURATION_MAX_MS;
}

export function isValidInterval(seconds) {
  return seconds === null
    || (Number.isInteger(seconds) && seconds >= INTERVAL_MIN_S && seconds <= INTERVAL_MAX_S);
}

export function isValidRemaining(ms) {
  return Number.isFinite(ms) && ms >= 0 && ms <= REMAINING_MAX_MS;
}

/**
 * Liest eine Eingabe aus einem Zeitfeld (`MM:SS` bzw. nur Ziffern) in Millisekunden.
 * - "17:30" → 17:30, "90:00" → 90:00
 * - nur Ziffern, höchstens zwei: Minuten ("20" → 20:00)
 * - nur Ziffern, drei bis fünf: die letzten beiden sind Sekunden ("1730" → 17:30)
 * Liefert null bei ungültiger Eingabe.
 */
export function parseClockInput(text) {
  const value = String(text ?? '').trim();
  let minutes;
  let seconds;
  const withColon = /^(\d{1,3}):(\d{2})$/.exec(value);
  if (withColon) {
    minutes = Number(withColon[1]);
    seconds = Number(withColon[2]);
  } else if (/^\d{1,2}$/.test(value)) {
    minutes = Number(value);
    seconds = 0;
  } else if (/^\d{3,5}$/.test(value)) {
    minutes = Number(value.slice(0, -2));
    seconds = Number(value.slice(-2));
  } else {
    return null;
  }
  if (seconds >= 60) return null;
  return (minutes * 60 + seconds) * SECOND_MS;
}
