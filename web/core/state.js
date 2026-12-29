// Zustand des Kerns. Der gesamte Zustand ist ein serialisierbares Objekt;
// Speicherung und Wiederherstellung sind ein Abbild davon (11.5 Nr. 4, Nr. 9).

/** Version des Laufzeitschemas (11.5 Nr. 10). Bei inkompatiblen Änderungen erhöhen und Migration ergänzen. */
export const RUNTIME_SCHEMA_VERSION = 1;

/** Art einer Unterbrechung (9.1 Programmneustart, 9.2 Standby). */
export const InterruptionKind = Object.freeze({
  RESTART: 'restart',
  STANDBY: 'standby',
});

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
    /**
     * Hinweis nach einer Unterbrechung (9.1, 9.2) oder null:
     * { kind: 'restart' | 'standby', durationMs: number|null, gameWasRunning: boolean, sinceWall?: number }.
     * Wird nicht gespeichert.
     */
    interruption: null,
    /**
     * App im Hintergrund (9.2, nur Android)? Dann löst ein ablaufender Pausen-Countdown
     * kein Endsignal aus. Wird nicht gespeichert.
     */
    inBackground: false,
  };
}
