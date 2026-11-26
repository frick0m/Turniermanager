// Zeitquelle (Spezifikation 3, 11.4 D). Der Kern fragt nie selbst die Zeit ab;
// die Laufzeit stempelt jedes Ereignis mit dieser Zeitquelle. In Tests wird
// stattdessen eine simulierte Zeitquelle übergeben.

/** @typedef {{ now(): { mono: number, wall: number } }} Clock */

/** @type {Clock} */
export const systemClock = Object.freeze({
  now() {
    return { mono: performance.now(), wall: Date.now() };
  },
});

/** Simulierte Zeitquelle für Tests und Entwicklung. */
export function createManualClock({ mono = 0, wall = Date.UTC(2026, 10, 21, 9, 0) } = {}) {
  let current = { mono, wall };
  return {
    now() {
      return { ...current };
    },
    /** Lässt beide Zeiten gleichmäßig fortschreiten. */
    advance(ms) {
      current = { mono: current.mono + ms, wall: current.wall + ms };
    },
    /** Verstellt nur die reale Uhrzeit (Systemuhr geändert). */
    shiftWall(ms) {
      current = { ...current, wall: current.wall + ms };
    },
  };
}
