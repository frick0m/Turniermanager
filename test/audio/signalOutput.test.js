import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createSignalOutput } from '../../web/audio/signalOutput.js';

function setup({ startedOnDrop = null } = {}) {
  const log = [];
  const timers = { list: new Map(), nextId: 1 };
  const fakeTimers = {
    setTimeout(fn, ms) { const id = timers.nextId++; timers.list.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.list.delete(id); },
  };
  const player = {
    schedule: (target) => {
      log.push(['schedule', target?.key ?? null]);
      return target === null ? startedOnDrop : null;
    },
    play: (kind, key) => log.push(['play', key]),
  };
  const output = createSignalOutput({
    player, flash: (kind) => log.push(['flash', kind]), monoNow: () => 1000, timers: fakeTimers,
  });
  const fire = () => { for (const [id, t] of [...timers.list]) { timers.list.delete(id); t.fn(); } };
  return { output, log, timers, fire };
}

describe('Ton und optisches Doppel gemeinsam (5.8)', () => {
  it('vorausgeplantes Signal blinkt zum Zeitpunkt des Tons, der spätere Takt blinkt nicht erneut', () => {
    const { output, log, timers, fire } = setup();
    output.schedule({ kind: 'lineChange', key: 'a', atMono: 61_000 });
    assert.equal([...timers.list.values()][0].ms, 60_000);
    fire();
    output.signal('lineChange', 'a');
    assert.deepEqual(log, [['schedule', 'a'], ['flash', 'lineChange'], ['play', 'a']]);
  });

  it('abgebrochene Planung blinkt nicht', () => {
    const { output, log, timers } = setup();
    output.schedule({ kind: 'lineChange', key: 'a', atMono: 61_000 });
    output.schedule(null);
    assert.equal(timers.list.size, 0);
    assert.deepEqual(log, [['schedule', 'a'], ['schedule', null]]);
  });

  it('T8/E15: Pause nach Tonbeginn (Vorlauf) → sofort genau ein Aufblinken, an der Marke keins mehr', () => {
    const { output, log, timers } = setup({ startedOnDrop: { kind: 'lineChange', key: 'a' } });
    output.schedule({ kind: 'lineChange', key: 'a', atMono: 1200 });
    output.schedule(null);
    assert.equal(timers.list.size, 0, 'Blink-Timer der Marke entfällt');
    output.signal('lineChange', 'a'); // nach „Weiter“ erreicht der Kern die Marke
    assert.deepEqual(log, [['schedule', 'a'], ['schedule', null], ['flash', 'lineChange'], ['play', 'a']]);
  });

  it('sofort ausgelöstes Signal klingt und blinkt sofort', () => {
    const { output, log } = setup();
    output.signal('end', 'e');
    assert.deepEqual(log, [['play', 'e'], ['flash', 'end']]);
  });
});
