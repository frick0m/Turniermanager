// Gemeinsame Testhilfen: Beispielplan und ein Treiber, der Ereignisse mit
// simulierter Zeit durch den Kern schickt.

import { reduce } from '../web/core/machine.js';
import { createEvent } from '../web/core/events.js';
import { createInitialState } from '../web/core/state.js';

/** Beispielplan aus Spezifikation 8 (vereinsneutral). */
export function samplePlan() {
  return {
    formatVersion: 1,
    name: 'Beispielturnier',
    plannedStart: '2026-11-21T10:00',
    defaultGameMinutes: 24,
    defaultIntervalSeconds: 60,
    blocks: [
      { id: 'prep', name: 'Vorbereitung', type: 'pause', durationMinutes: 75 },
      { id: 'game-1', name: 'Spiel 1', type: 'normal', durationMinutes: 24, intervalSeconds: 60 },
      { id: 'pause-1', name: 'Pause', type: 'pause', durationMinutes: 5 },
      { id: 'game-2', name: 'Spiel 2', type: 'normal', durationMinutes: 24, intervalSeconds: 60 },
      { id: 'pause-2', name: 'Pause', type: 'pause', durationMinutes: 20 },
      { id: 'game-3', name: 'Spiel 3', type: 'normal', durationMinutes: 24, intervalSeconds: 60, fixedStart: '12:30' },
      { id: 'penalty', name: 'Penaltyschießen', type: 'penalty', durationMinutes: 15 },
      { id: 'teardown', name: 'Abbau', type: 'pause', durationMinutes: 23, endSignal: false },
    ],
  };
}

export const BLOCK = Object.freeze({
  PREP: 0, GAME_1: 1, PAUSE_1: 2, GAME_2: 3, PAUSE_2: 4, GAME_3: 5, PENALTY: 6, TEARDOWN: 7,
});

export const MIN = 60_000;
export const SEC = 1000;

/**
 * Treiber für den Kern mit simulierter Zeit. Zwischen zwei Ereignissen
 * vergeht nur Zeit, wenn `advance` aufgerufen wird; `advance` schickt dabei
 * Takte im 50-ms-Raster, damit keine Takt-Lücke entsteht.
 */
export function createDriver({ mono = 1000, wall = new Date(2026, 10, 21, 9, 0).getTime() } = {}) {
  let state = createInitialState();
  let now = { mono, wall };
  let effects = [];
  let signals = [];

  const driver = {
    get state() { return state; },
    get now() { return { ...now }; },
    get mono() { return now.mono; },
    get effects() { return effects; },

    /** Seit dem letzten Aufruf ausgelöste Signale ({ kind, key }) – danach geleert. */
    takeSignals() {
      const taken = signals;
      signals = [];
      return taken;
    },

    dispatch(type, payload) {
      const result = reduce(state, createEvent(type, now, payload));
      state = result.state;
      effects = result.effects;
      signals.push(...effects.filter((e) => e.type === 'signal').map((e) => ({ ...e.payload, mono: now.mono })));
      return driver;
    },

    /** Lässt Zeit vergehen und schickt Takte im 50-ms-Raster. */
    advance(ms) {
      const target = now.mono + ms;
      while (now.mono < target) {
        const step = Math.min(50, target - now.mono);
        now = { mono: now.mono + step, wall: now.wall + step };
        driver.dispatch('tick');
      }
      return driver;
    },

    /** Springt in der Zeit, ohne Takte dazwischen (z. B. Standby). */
    jump(ms) {
      now = { mono: now.mono + ms, wall: now.wall + ms };
      return driver;
    },

    /** Verstellt nur die Systemuhr (reale Zeit), die monotone Zeit bleibt. */
    shiftWall(ms) {
      now = { ...now, wall: now.wall + ms };
      return driver;
    },

    load(plan = samplePlan(), planId = 'beispiel') {
      return driver.dispatch('tournament/load', { planId, plan });
    },
  };
  driver.dispatch('tick');
  return driver;
}
