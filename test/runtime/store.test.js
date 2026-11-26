import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { reduce } from '../../web/core/machine.js';
import { EventType } from '../../web/core/events.js';
import { createInitialState } from '../../web/core/state.js';
import { GapKind } from '../../web/core/ticks.js';
import { lastTickAt, lastTickGap, levelTargets } from '../../web/core/queries.js';
import { createManualClock } from '../../web/runtime/clock.js';
import { createStore } from '../../web/runtime/store.js';
import { createTicker, TICK_INTERVAL_MS } from '../../web/runtime/ticker.js';

function createTestStore() {
  const clock = createManualClock({ mono: 0, wall: 1_000_000 });
  const log = [];
  const effects = { run: (edges, levels) => log.push(['effects', edges, levels]) };
  const store = createStore({ reduce, initialState: createInitialState(), clock, effects, levelTargets });
  store.subscribe(() => log.push(['notify']));
  return { store, clock, log };
}

describe('Laufzeit-Store', () => {
  it('stempelt Ereignisse mit der Zeitquelle', () => {
    const { store, clock } = createTestStore();
    clock.advance(250);
    store.dispatch(EventType.TICK);
    assert.deepEqual(lastTickAt(store.getState()), { mono: 250, wall: 1_000_250 });
  });

  it('benachrichtigt erst die Oberfläche und startet danach die Effekte mit den Soll-Werten', () => {
    const { store, log } = createTestStore();
    store.dispatch(EventType.TICK);
    assert.deepEqual(log, [
      ['notify'],
      ['effects', [], { keepAwake: false, musicAllowed: true, signal: null }],
    ]);
  });

  it('erkennt mit simulierter Zeit eine Systemuhr-Änderung', () => {
    const { store, clock } = createTestStore();
    store.dispatch(EventType.TICK);
    clock.advance(50);
    clock.shiftWall(-3_600_000);
    store.dispatch(EventType.TICK);
    assert.equal(lastTickGap(store.getState()).kind, GapKind.WALL_JUMP);
  });

  it('Abmeldung beendet Benachrichtigungen', () => {
    const { store } = createTestStore();
    let count = 0;
    const unsubscribe = store.subscribe(() => { count += 1; });
    store.dispatch(EventType.TICK);
    unsubscribe();
    store.dispatch(EventType.TICK);
    assert.equal(count, 1);
  });
});

describe('Prüftakt (11.5 Nr. 7)', () => {
  function fakeTimers() {
    const timers = { active: new Map(), nextId: 1 };
    return {
      timers,
      setInterval(fn, ms) { const id = timers.nextId++; timers.active.set(id, { fn, ms }); return id; },
      clearInterval(id) { timers.active.delete(id); },
      fire() { for (const { fn } of timers.active.values()) fn(); },
    };
  }

  it('löst sofort und dann alle 50 ms einen Takt aus und lässt sich stoppen', () => {
    const dispatched = [];
    const timers = fakeTimers();
    const ticker = createTicker({ dispatch: (type) => dispatched.push(type) }, timers);

    ticker.start();
    ticker.start();
    assert.deepEqual(dispatched, [EventType.TICK]);
    assert.equal(timers.timers.active.size, 1);
    assert.equal([...timers.timers.active.values()][0].ms, TICK_INTERVAL_MS);

    timers.fire();
    assert.equal(dispatched.length, 2);

    ticker.stop();
    assert.equal(timers.timers.active.size, 0);
  });
});
