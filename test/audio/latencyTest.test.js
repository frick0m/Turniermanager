import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LatencyTestSound, PREPARE_MS, createLatencyTest } from '../../web/audio/latencyTest.js';
import { LATENCY_CLICK_ID } from '../../web/audio/sounds.js';
import { LEAD_MAX_MS } from '../../web/runtime/signalSettings.js';

function setup() {
  const clock = { mono: 0 };
  const timers = { list: new Map(), nextId: 1 };
  const fakeTimers = {
    setTimeout(fn, ms) { const id = timers.nextId++; timers.list.set(id, { fn, at: clock.mono + ms }); return id; },
    clearTimeout(id) { timers.list.delete(id); },
  };
  const tones = [];
  const beats = [];
  const player = { testAt: (kind, atMono) => { tones.push({ kind, atMono, at: clock.mono }); return true; } };
  const test = createLatencyTest({
    player, onBeat: (beat) => beats.push({ ...beat, at: clock.mono }), monoNow: () => clock.mono, timers: fakeTimers,
  });
  /** Zeit bis `mono` laufen lassen, fällige Timer der Reihe nach ausführen. */
  function advanceTo(mono) {
    for (;;) {
      const due = [...timers.list].filter(([, t]) => t.at <= mono).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.list.delete(due[0]);
      clock.mono = due[1].at;
      due[1].fn();
    }
    clock.mono = mono;
  }
  return { test, tones, beats, timers, advanceTo };
}

describe('Latenztest (Doc/Teil5.md, E10, E11)', () => {
  it('Vorbereitung liegt über dem größten Vorlauf', () => {
    assert.ok(PREPARE_MS > LEAD_MAX_MS);
  });

  it('T9: kurzer Ton alle 2 s, eingeplant vor dem Schlag; Schlag genau auf seinem Zeitpunkt', () => {
    const { test, tones, beats, advanceTo } = setup();
    test.start(LatencyTestSound.CLICK);
    advanceTo(5500);
    assert.equal(beats.length, 3);
    assert.deepEqual(beats.map((b) => b.at), beats.map((b) => b.atMono), 'Schlag genau zum Zeitpunkt');
    assert.equal(beats[1].atMono - beats[0].atMono, 2000);
    assert.equal(beats[2].atMono - beats[1].atMono, 2000);
    assert.ok(tones.every((t) => t.kind === LATENCY_CLICK_ID && t.atMono - t.at === PREPARE_MS));
    assert.deepEqual(beats.map((b) => b.count), [1, 2, 3]);
  });

  it('T9: mit Reihenwechsel-Ton alle 3 s; Wechsel des Tons beginnt neu', () => {
    const { test, tones, beats, advanceTo } = setup();
    test.start(LatencyTestSound.BUZZER);
    advanceTo(8000);
    assert.equal(beats[1].atMono - beats[0].atMono, 3000);
    assert.ok(tones.every((t) => t.kind === 'lineChange'));
    test.start(LatencyTestSound.CLICK);
    const before = beats.length;
    advanceTo(10_100);
    assert.equal(beats.at(-1).count, beats.length - before);
  });

  it('Stopp räumt alle Timer ab; danach kommen weder Töne noch Schläge', () => {
    const { test, tones, beats, timers, advanceTo } = setup();
    test.start(LatencyTestSound.CLICK);
    advanceTo(1500);
    test.stop();
    assert.equal(test.running, false);
    assert.equal(timers.list.size, 0);
    const counts = [tones.length, beats.length];
    advanceTo(10_000);
    assert.deepEqual([tones.length, beats.length], counts);
  });
});
