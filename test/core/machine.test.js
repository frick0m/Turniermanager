import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { reduce } from '../../web/core/machine.js';
import { EventType, createEvent } from '../../web/core/events.js';
import { RUNTIME_SCHEMA_VERSION, createInitialState } from '../../web/core/state.js';
import { GapKind } from '../../web/core/ticks.js';
import { lastTickAt, lastTickGap, levelTargets } from '../../web/core/queries.js';

const tick = (mono, wall) => createEvent(EventType.TICK, { mono, wall });

describe('Zustandsautomat (11.5 Nr. 4)', () => {
  it('Anfangszustand trägt die Schemaversion und ist serialisierbar', () => {
    const state = createInitialState();
    assert.equal(state.schemaVersion, RUNTIME_SCHEMA_VERSION);
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  });

  it('ein Takt merkt sich seinen Zeitstempel', () => {
    const { state, effects } = reduce(createInitialState(), tick(100, 1_000));
    assert.deepEqual(lastTickAt(state), { mono: 100, wall: 1_000 });
    assert.equal(lastTickGap(state), null);
    assert.deepEqual(effects, []);
  });

  it('verändert den übergebenen Zustand nicht', () => {
    const before = createInitialState();
    const frozen = JSON.stringify(before);
    reduce(before, tick(100, 1_000));
    assert.equal(JSON.stringify(before), frozen);
  });

  it('merkt sich eine erkannte Takt-Lücke und behält sie bei normalen Takten', () => {
    let { state } = reduce(createInitialState(), tick(0, 0));
    ({ state } = reduce(state, tick(10_000, 10_000)));
    assert.equal(lastTickGap(state).kind, GapKind.STALL);
    assert.deepEqual(lastTickGap(state).at, { mono: 10_000, wall: 10_000 });

    ({ state } = reduce(state, tick(10_050, 10_050)));
    assert.equal(lastTickGap(state).kind, GapKind.STALL);
  });

  it('lehnt Ereignisse ohne gültigen Zeitstempel ab', () => {
    assert.throws(() => reduce(createInitialState(), { type: EventType.TICK }), TypeError);
    assert.throws(() => reduce(createInitialState(), { type: EventType.TICK, at: { mono: 1 } }), TypeError);
    assert.throws(() => reduce(createInitialState(), { at: { mono: 1, wall: 1 } }), TypeError);
  });

  it('lehnt unbekannte Ereignisse ab', () => {
    assert.throws(() => reduce(createInitialState(), createEvent('gibtEsNicht', { mono: 0, wall: 0 })), /Unbekanntes Ereignis/);
  });

  it('ohne Turnier: kein Wachhalten, Musik erlaubt (7, 9.2)', () => {
    assert.deepEqual(levelTargets(createInitialState()), { keepAwake: false, musicAllowed: true, signal: null });
  });
});
