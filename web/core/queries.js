// Abfragefunktionen: Die Oberfläche und die Effekt-Schicht lesen den Zustand
// ausschließlich hierüber, nie über seine innere Struktur (Gesetz von Demeter, 11.4).

/** Zeitstempel des letzten Takts oder null. */
export function lastTickAt(state) {
  return state.ticks.last;
}

/** Zuletzt erkannte Takt-Lücke oder null. */
export function lastTickGap(state) {
  return state.ticks.lastGap;
}

/**
 * Soll-Werte der Zustands-Effekte (11.5 Nr. 5). Die Effekt-Schicht gleicht sie
 * laufend mit dem Ist-Zustand ab.
 * Phase 0: Es gibt noch kein Turnier, daher kein Wachhalten und Musik erlaubt (7, 9.2).
 */
export function levelTargets(_state) {
  return {
    keepAwake: false,
    musicAllowed: true,
  };
}
