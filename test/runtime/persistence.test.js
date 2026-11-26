import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { reduce } from '../../web/core/machine.js';
import { EventType as E } from '../../web/core/events.js';
import { createInitialState } from '../../web/core/state.js';
import { PlatformError } from '../../web/platform/contract.js';
import { createManualClock } from '../../web/runtime/clock.js';
import { createStore } from '../../web/runtime/store.js';
import { PersistenceProblem, createPersistence } from '../../web/runtime/persistence.js';
import { samplePlan } from '../helpers.js';

const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakeTimers() {
  const list = new Map();
  let nextId = 1;
  return {
    list,
    setInterval(fn, ms) { const id = nextId++; list.set(id, { fn, ms, repeat: true }); return id; },
    clearInterval(id) { list.delete(id); },
    setTimeout(fn, ms) { const id = nextId++; list.set(id, { fn, ms, repeat: false }); return id; },
    clearTimeout(id) { list.delete(id); },
    fire(ms) {
      for (const [id, t] of [...list]) {
        if (t.ms !== ms) continue;
        if (!t.repeat) list.delete(id);
        t.fn();
      }
    },
  };
}

function setup({ failTimes = 0, failCode = 'STORAGE_FAILED' } = {}) {
  const clock = createManualClock({ mono: 1000, wall: new Date(2026, 10, 21, 9, 0).getTime() });
  const store = createStore({
    reduce, initialState: createInitialState(), clock, effects: { run() {} }, levelTargets: () => ({}),
  });
  const writes = [];
  let failures = failTimes;
  const runtime = {
    async save(snapshot) {
      if (failures > 0) { failures -= 1; throw new PlatformError(failCode, 'kaputt'); }
      writes.push(['save', snapshot]);
    },
    async clear() { writes.push(['clear']); },
  };
  const problems = [];
  const timers = fakeTimers();
  const persistence = createPersistence({ store, runtime, clock, timers, onProblem: (p) => problems.push(p.kind) });
  persistence.start();
  return { store, clock, writes, problems, timers, persistence };
}

describe('Speichern des Laufzeitstands (9, 11.5 Nr. 9)', () => {
  it('speichert bei jeder Änderung am Turnier, nicht bei bloßen Takten', async () => {
    const { store, writes } = setup();
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    await settle();
    assert.equal(writes.length, 1);
    store.dispatch(E.TICK);
    store.dispatch(E.TICK);
    await settle();
    assert.equal(writes.length, 1);
    store.dispatch(E.BLOCK_NEXT);
    await settle();
    assert.equal(writes.length, 2);
  });

  it('bei laufendem Spieltimer mindestens einmal pro Sekunde', async () => {
    const { store, writes, timers, clock } = setup();
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    store.dispatch(E.BLOCK_NEXT);
    await settle();
    const before = writes.length;
    timers.fire(1000);
    await settle();
    assert.equal(writes.length, before, 'Spiel wartet: kein Sekundentakt');
    store.dispatch(E.GAME_START);
    await settle();
    clock.advance(1000);
    timers.fire(1000);
    await settle();
    clock.advance(1000);
    timers.fire(1000);
    await settle();
    assert.equal(writes.length, before + 3);
    const last = writes.at(-1)[1];
    const game = last.tournament.runs.find((r) => r.id === last.tournament.activeRunId).game;
    assert.equal(game.timer.remainingMs, 24 * 60_000 - 2000, 'Restzeit zum Speicherzeitpunkt');
  });

  it('höchstens ein Schreibvorgang gleichzeitig, der neueste Stand gewinnt', async () => {
    const { store, writes } = setup();
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    store.dispatch(E.BLOCK_NEXT);
    store.dispatch(E.BLOCK_NEXT);
    store.dispatch(E.BLOCK_NEXT);
    await settle();
    await settle();
    assert.ok(writes.length <= 2, `zusammengefasst: ${writes.length}`);
    assert.equal(writes.at(-1)[1].tournament.activeIndex, 3);
  });

  it('Beenden löscht den gespeicherten Stand (4.10)', async () => {
    const { store, writes } = setup();
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    await settle();
    store.dispatch(E.TOURNAMENT_END);
    await settle();
    assert.deepEqual(writes.at(-1), ['clear']);
  });

  it('Fehler: einmal melden, später erneut versuchen, Erholung melden (12)', async () => {
    const { store, writes, problems, timers } = setup({ failTimes: 2 });
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    await settle();
    assert.deepEqual(problems, ['failed']);
    timers.fire(2000);
    await settle();
    assert.deepEqual(problems, ['failed'], 'zweiter Fehler wird nicht erneut gemeldet');
    timers.fire(2000);
    await settle();
    assert.equal(writes.length, 1);
    assert.deepEqual(problems, ['failed', 'recovered']);
  });

  it('neuere Programmversion: Speichern dauerhaft gesperrt (11.5 Nr. 10)', async () => {
    const { store, writes, problems, persistence } = setup({ failTimes: 99, failCode: 'NEWER_VERSION' });
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    await settle();
    store.dispatch(E.BLOCK_NEXT);
    await settle();
    assert.deepEqual(problems, [PersistenceProblem.BLOCKED]);
    assert.equal(persistence.blocked, true);
    assert.equal(writes.length, 0);
  });

  it('saveNow speichert sofort (Standby, 9.2)', async () => {
    const { store, writes, persistence } = setup();
    store.dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: samplePlan(), reference: samplePlan() });
    await settle();
    await persistence.saveNow();
    assert.equal(writes.length, 2);
  });
});
