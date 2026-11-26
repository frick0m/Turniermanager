// Zustand des Kerns. Der gesamte Zustand ist ein serialisierbares Objekt;
// Speicherung und Wiederherstellung sind ein Abbild davon (11.5 Nr. 4, Nr. 9).

/** Version des Laufzeitschemas (11.5 Nr. 10). Bei inkompatiblen Änderungen erhöhen und Migration ergänzen. */
export const RUNTIME_SCHEMA_VERSION = 1;

export function createInitialState() {
  return {
    schemaVersion: RUNTIME_SCHEMA_VERSION,
    ticks: {
      /** Zeitstempel des letzten Takts oder null vor dem ersten Takt. */
      last: null,
      /** Zuletzt erkannte Takt-Lücke oder null. */
      lastGap: null,
    },
  };
}
