// Grundbegriffe der Blöcke (Spezifikation 2, 8): Typen und Standardwerte.
// Bewusst ohne weitere Abhängigkeiten, damit plan.js und blockKinds.js beide
// darauf aufbauen können, ohne sich gegenseitig zu importieren.

export const BlockType = Object.freeze({
  GAME: 'normal',
  PAUSE: 'pause',
  PENALTY: 'penalty',
});

export const DEFAULT_GAME_MINUTES = 24;
export const DEFAULT_INTERVAL_SECONDS = 60;
export const DEFAULT_GAME_END_SIGNAL = true;

/** Grenzen für Dauern (Minuten) und Reihenzeiten (Sekunden) im Plan (8). */
export const PLAN_DURATION_MIN = 1;
export const PLAN_DURATION_MAX = 180;
export const PLAN_INTERVAL_MIN = 15;
export const PLAN_INTERVAL_MAX = 300;

/** Reihenzeit eines Blocks; fehlend gilt als aus (null). */
export function blockIntervalSeconds(block) {
  return block.intervalSeconds ?? null;
}

/** Endsignal eines Spiel- oder Pausenblocks; fehlend gilt als an. */
export function blockEndSignal(block) {
  return block.endSignal ?? true;
}

/** Standard-Spieldauer eines Plans in Minuten (fehlend: 24). */
export function planGameMinutes(plan) {
  return plan.defaultGameMinutes ?? DEFAULT_GAME_MINUTES;
}

/** Standard-Reihenzeit eines Plans in Sekunden (fehlend: 60, null = aus). */
export function planIntervalSeconds(plan) {
  return plan.defaultIntervalSeconds === undefined ? DEFAULT_INTERVAL_SECONDS : plan.defaultIntervalSeconds;
}

/** Standard-Endsignal neuer Spielblöcke (fehlend: an), z. B. aus bei automatischer Stadionsirene. */
export function planGameEndSignal(plan) {
  return plan.defaultGameEndSignal ?? DEFAULT_GAME_END_SIGNAL;
}
