import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { DUCK_LEVEL, createMusicPlayer } from '../../web/audio/musicPlayer.js';

/** Gain-Parameter, der die geplanten Werte als Liste festhält. */
function fakeParam(initial) {
  const param = {
    value: initial,
    events: [],
    cancelScheduledValues(time) { param.events = param.events.filter((e) => e.time < time); },
    setValueAtTime(value, time) { param.events.push({ type: 'set', value, time }); },
    setTargetAtTime(value, time) { param.events.push({ type: 'target', value, time }); param.value = value; },
    linearRampToValueAtTime(value, time) { param.events.push({ type: 'ramp', value, time }); },
  };
  return param;
}

function setup() {
  const ctx = {
    currentTime: 10,
    destination: {},
    gains: [],
    createMediaElementSource() { return { connect() {} }; },
    createGain() {
      const gain = { gain: fakeParam(1), connect() {} };
      ctx.gains.push(gain);
      return gain;
    },
  };
  const listeners = {};
  const element = {
    paused: true,
    currentTime: 0,
    duration: NaN,
    error: null,
    attributes: {},
    set src(url) { element.attributes.src = url; },
    getAttribute(name) { return element.attributes[name] ?? null; },
    removeAttribute(name) { delete element.attributes[name]; },
    addEventListener(type, fn) { listeners[type] = fn; },
    async play() { element.paused = false; },
    pause() { element.paused = true; },
    load() {},
    emit(type) { listeners[type]?.(); },
  };
  const timers = { list: [] };
  const events = { ended: 0, errors: 0, durations: [] };
  const player = createMusicPlayer({
    getContext: () => ctx,
    createElement: () => element,
    timers: {
      setTimeout(fn, ms) { timers.list.push({ fn, ms }); return timers.list.length; },
      clearTimeout(id) { timers.list[id - 1] = null; },
    },
    onEnded: () => { events.ended += 1; },
    onError: () => { events.errors += 1; },
    onDuration: (ms) => events.durations.push(ms),
  });
  const runTimers = () => {
    for (const timer of timers.list.splice(0)) timer?.fn();
  };
  return { player, ctx, element, events, runTimers, volumeGain: () => ctx.gains[0].gain, duckGain: () => ctx.gains[1].gain };
}

describe('Musikplayer (7.3)', () => {
  it('Stopp mit Ausblenden: Rampe auf 0 über die eingestellte Dauer, danach angehalten', async () => {
    const { player, element, ctx, runTimers, volumeGain } = setup();
    await player.start('app://local/music/a.mp3');
    const stopped = player.stop({ fadeMs: 1500 });
    assert.deepEqual(volumeGain().events.at(-1), { type: 'ramp', value: 0, time: ctx.currentTime + 1.5 });
    assert.equal(element.paused, false, 'läuft während des Ausblendens weiter');
    runTimers();
    await stopped;
    assert.equal(element.paused, true);
    assert.equal(element.getAttribute('src'), null);
  });

  it('Ausblenddauer 0 stoppt sofort', async () => {
    const { player, element } = setup();
    await player.start('app://local/music/a.mp3');
    await player.stop({ fadeMs: 0 });
    assert.equal(element.paused, true);
  });

  it('ein neuer Start während des Ausblendens beendet das Ausblenden', async () => {
    const { player, element, runTimers } = setup();
    await player.start('app://local/music/a.mp3');
    const stopped = player.stop({ fadeMs: 1500 });
    await player.start('app://local/music/b.mp3');
    await stopped;
    runTimers();
    assert.equal(element.paused, false, 'der neue Titel wird nicht vom alten Ausblenden gestoppt');
  });

  it('Ducking: während eines Signals leiser, danach zurück auf die Lautstärke', async () => {
    const { player, duckGain } = setup();
    await player.start('app://local/music/a.mp3');
    player.duck('s1', 12, 2);
    const events = duckGain().events;
    assert.ok(events.some((e) => e.type === 'ramp' && e.value === DUCK_LEVEL && e.time === 12), 'leiser zum Signalbeginn');
    assert.ok(events.some((e) => e.type === 'set' && e.value === DUCK_LEVEL && e.time === 14), 'leise bis Signalende');
    assert.deepEqual(events.at(-1).value, 1, 'danach wieder volle Lautstärke');
    player.unduck('s1');
    assert.ok(!duckGain().events.some((e) => e.value === DUCK_LEVEL), 'abgebrochenes Signal: kein Ducking');
  });

  it('überlappende Signale werden zu einem Ducking-Fenster zusammengefasst', async () => {
    const { player, duckGain } = setup();
    await player.start('app://local/music/a.mp3');
    player.duck('a', 12, 1);
    player.duck('b', 12.5, 2);
    const ramps = duckGain().events.filter((e) => e.type === 'ramp' && e.value === 1);
    assert.equal(ramps.length, 1);
    assert.ok(Math.abs(ramps[0].time - (14.5 + 0.4)) < 1e-9);
  });

  it('Ende und Dauer werden gemeldet; Leeren der Quelle ist kein Abspielfehler', async () => {
    const { player, element, events } = setup();
    await player.start('app://local/music/a.mp3');
    element.duration = 180;
    element.emit('loadedmetadata');
    element.emit('ended');
    assert.deepEqual(events.durations, [180_000]);
    assert.equal(events.ended, 1);
    await player.stop();
    element.emit('error');
    assert.equal(events.errors, 0);
    await player.start('app://local/music/kaputt.mp3');
    element.emit('error');
    assert.equal(events.errors, 1);
  });
});
