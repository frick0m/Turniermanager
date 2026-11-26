// Ereignisse des Kerns (Spezifikation 11.5 Nr. 4).
// Jedes Ereignis trägt einen Zeitstempel mit monotoner Zeit (`mono`, ms aus
// performance.now()) und realer Uhrzeit (`wall`, ms seit Epoche aus Date.now()).

export const EventType = Object.freeze({
  TICK: 'tick',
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
