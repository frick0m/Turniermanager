// Laufzeit-Store: stempelt Ereignisse mit der Zeitquelle, führt sie durch den
// Kern, benachrichtigt die Oberfläche und startet danach die Effekte.
// Reihenfolge nach 11.5 Nr. 5: erst Zustandsänderung, dann Effekte.

import { createEvent } from '../core/events.js';

/**
 * @param {object} options
 * @param {(state:object, event:object) => {state:object, effects:Array}} options.reduce
 * @param {object} options.initialState
 * @param {import('./clock.js').Clock} options.clock
 * @param {{ run(edges:Array, levels:object): void }} options.effects
 * @param {(state:object) => object} options.levelTargets
 */
export function createStore({ reduce, initialState, clock, effects, levelTargets }) {
  let state = initialState;
  const listeners = new Set();

  function notify() {
    for (const listener of listeners) listener(state);
  }

  return {
    getState() {
      return state;
    },

    /** Löst ein Ereignis zum aktuellen Zeitpunkt der Zeitquelle aus. */
    dispatch(type, payload) {
      const event = createEvent(type, clock.now(), payload);
      const result = reduce(state, event);
      state = result.state;
      notify();
      effects.run(result.effects, levelTargets(state));
      return state;
    },

    /** @returns {() => void} Abmeldefunktion */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
