// Ereignisse des Kerns (Spezifikation 11.5 Nr. 4).
// Jedes Ereignis trägt einen Zeitstempel mit monotoner Zeit (`mono`, ms aus
// performance.now()) und realer Uhrzeit (`wall`, ms seit Epoche aus Date.now()).

export const EventType = Object.freeze({
  /** Prüftakt (ca. 50 ms). */
  TICK: 'tick',

  /**
   * Plan laden bzw. Turnier zurücksetzen und Turnier beginnen (4.2, 4.10).
   * payload: { planId, plan, reference?, dateCorrected? } – `plan` muss fehlerfrei sein;
   * `reference` ist der Inhalt der Plandatei (null, wenn sie fehlt).
   */
  TOURNAMENT_LOAD: 'tournament/load',
  /** Turnier beenden. */
  TOURNAMENT_END: 'tournament/end',
  /** Gespeicherten Stand nach Programmstart wiederherstellen (9.1). payload: { snapshot } (geprüft) */
  RUNTIME_RESTORE: 'runtime/restore',
  /** Datum der Turnierkopie setzen – Datumsprüfung nach „Fortsetzen“, keine Korrektur (4.2). payload: { date } */
  TOURNAMENT_SET_DATE: 'tournament/setDate',
  /** System geht in Standby bzw. App in den Hintergrund (9.2): { background?: boolean }. */
  SYSTEM_SUSPEND: 'system/suspend',
  /** System ist aus dem Standby zurück bzw. App wieder im Vordergrund (9.2). */
  SYSTEM_RESUME: 'system/resume',
  /** Hinweis zur Unterbrechung schließen. */
  INTERRUPTION_DISMISS: 'interruption/dismiss',
  /** Plankorrektur übernehmen (8.3). payload: { plan, shiftFixedTimes } */
  CORRECTION_APPLY: 'tournament/applyCorrection',
  /** „Pause anpassen“ im Uhrzeitblock (4.3). payload: { targetMs } neuer Zielzeitpunkt */
  CLOCK_BLOCK_SET_END: 'clockBlock/setEnd',

  /** Spieltimer starten (Pfiff). */
  GAME_START: 'game/start',
  /** Spieltimer anhalten. */
  GAME_PAUSE: 'game/pause',
  /** Spieltimer fortsetzen. */
  GAME_RESUME: 'game/resume',
  /** payload: { durationMs, applyToFollowing } */
  GAME_SET_DURATION: 'game/setDuration',
  /** payload: { intervalSeconds (null = aus), applyToFollowing } */
  GAME_SET_INTERVAL: 'game/setInterval',
  /** payload: { field: 'duration' | 'interval' } */
  DEFAULT_CLEAR: 'default/clear',

  /** payload: { deltaMs } */
  REMAINING_ADJUST: 'remaining/adjust',
  /** payload: { remainingMs } – gilt ab diesem Zeitpunkt */
  REMAINING_SET: 'remaining/set',
  /** Sync im 10-Sekunden-Raster (5.3). payload?: { direction: 'down' | 'up' } – ohne Angabe ▼ */
  SYNC: 'remaining/sync',

  /** payload: { mode?: 'restart' | 'continue' } */
  BLOCK_NEXT: 'block/next',
  /** payload: { index, mode?: 'restart' | 'continue' } */
  BLOCK_JUMP: 'block/jump',
  /** Aktiven Spielblock neu starten. */
  BLOCK_RESTART: 'block/restart',
  /** Letzten Blockwechsel rückgängig machen. */
  UNDO: 'undo',
});

/**
 * @typedef {{ mono: number, wall: number }} Timestamp
 * @typedef {{ type: string, at: Timestamp, payload?: object }} CoreEvent
 */

/** Erzeugt ein Ereignis mit Zeitstempel. */
export function createEvent(type, at, payload) {
  const event = { type, at: { mono: at.mono, wall: at.wall } };
  if (payload !== undefined) event.payload = payload;
  return event;
}

/** Wirft bei fehlerhaft aufgebauten Ereignissen (Programmierfehler, kein Bedienfehler). */
export function assertValidEvent(event) {
  if (!event || typeof event.type !== 'string') {
    throw new TypeError('Ereignis ohne Typ');
  }
  const at = event.at;
  if (!at || !Number.isFinite(at.mono) || !Number.isFinite(at.wall)) {
    throw new TypeError(`Ereignis "${event.type}" ohne gültigen Zeitstempel { mono, wall }`);
  }
}
