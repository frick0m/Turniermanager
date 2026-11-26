// Prüftakt (Spezifikation 11.5 Nr. 7): ca. alle 50 ms ein Takt-Ereignis.
// Der Takt treibt nur die Prüfung an; die Zeit selbst stammt immer aus dem
// Zeitstempel des Ereignisses, nicht aus der Anzahl der Takte.

import { EventType } from '../core/events.js';

export const TICK_INTERVAL_MS = 50;

/**
 * @param {{ dispatch(type:string): void }} store
 * @param {{ setInterval: typeof setInterval, clearInterval: typeof clearInterval }} [timers]
 */
export function createTicker(store, timers = globalThis) {
  let handle = null;
  return {
    start() {
      if (handle !== null) return;
      store.dispatch(EventType.TICK);
      handle = timers.setInterval(() => store.dispatch(EventType.TICK), TICK_INTERVAL_MS);
    },
    stop() {
      if (handle === null) return;
      timers.clearInterval(handle);
      handle = null;
    },
  };
}
