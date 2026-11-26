// Zustand des Kerns. Der gesamte Zustand ist ein serialisierbares Objekt;
// Speicherung und Wiederherstellung sind ein Abbild davon (11.5 Nr. 4, Nr. 9).

/** Version des Laufzeitschemas (11.5 Nr. 10). Bei inkompatiblen Änderungen erhöhen und Migration ergänzen. */
export const RUNTIME_SCHEMA_VERSION = 1;

export function createInitialState() {
  return {
    schemaVersion: RUNTIME_SCHEMA_VERSION,
    ticks: {
      /** Zeitstempel des letzten Ereignisses oder null. */
      last: null,
      /** Zuletzt erkannte Takt-Lücke oder null. */
      lastGap: null,
    },
    /** Laufendes Turnier (tournament.js) oder null. */
    tournament: null,
    /**
     * Rückgängig-Angebot nach einem Blockwechsel (4.7) oder null:
     * { tournament: Stand vor dem Wechsel, at: Zeitpunkt des Wechsels }.
     * Wird nicht gespeichert (9) – bei der Speicherung (Phase 4) weglassen.
     */
    undo: null,
  };
}
