// Kern als reiner Zustandsautomat (Spezifikation 11.5 Nr. 4):
//   reduce(Zustand, Ereignis) → { state: neuer Zustand, effects: Ereignis-Effekte }
//
// Regeln:
// - Keine Seiteneffekte, keine Zeitabfragen, kein DOM, keine Plattform-Aufrufe.
//   Die Zeit kommt ausschließlich über den Zeitstempel des Ereignisses.
// - Der übergebene Zustand wird nie verändert; es entsteht ein neues Objekt.
// - Ereignis-Effekte sind Objekte { type, key, payload }. Der Schlüssel schützt
//   vor Doppelausführung (11.5 Nr. 5). Zustands-Effekte werden nicht hier
//   erzeugt, sondern über Abfragen (queries.js) aus dem Zustand abgeleitet.

import { EventType, assertValidEvent } from './events.js';
import { GapKind, classifyTickGap } from './ticks.js';

const handlers = {
  [EventType.TICK]: handleTick,
};

/**
 * @param {object} state aktueller Zustand
 * @param {import('./events.js').CoreEvent} event
 * @returns {{ state: object, effects: Array<{type:string, key:string, payload?:object}> }}
 */
export function reduce(state, event) {
  assertValidEvent(event);
  const handler = handlers[event.type];
  if (!handler) {
    throw new Error(`Unbekanntes Ereignis: ${event.type}`);
  }
  return handler(state, event);
}

function handleTick(state, event) {
  const gap = classifyTickGap(state.ticks.last, event.at);
  const lastGap = gap.kind === GapKind.NONE
    ? state.ticks.lastGap
    : { kind: gap.kind, monoDelta: gap.monoDelta, wallDelta: gap.wallDelta, at: event.at };

  return {
    state: {
      ...state,
      ticks: { last: event.at, lastGap },
    },
    effects: [],
  };
}
