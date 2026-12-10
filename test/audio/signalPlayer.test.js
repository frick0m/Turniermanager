import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createSignalPlayer } from '../../web/audio/signalPlayer.js';
import {
  LEAD_MAX_MS, defaultSignalSettings, normalizeLeadMs, normalizeSignalSettings, sameSoundForBoth, soundLabel,
} from '../../web/runtime/signalSettings.js';

/** Nachgebildeter Audio-Kontext: Audio-Zeit = monotone Zeit / 1000 + 100 s, Ausgabelatenz 20 ms. */
function createFake({ state = 'running', lookaheadMs = Infinity, onSound, onSoundCancelled } = {}) {
  const clock = { mono: 5000 };
  const sources = [];
  const ctx = {
    state,
    get currentTime() { return clock.mono / 1000 + 100; },
    destination: {},
    createGain() { return { gain: { value: 1 }, connect() {} }; },
    createBufferSource() {
      const source = {
        buffer: null, startedAt: null, stopped: false,
        connect() {},
        start(when) { this.startedAt = when; },
        stop() { this.stopped = true; },
      };
      sources.push(source);
      return source;
    },
    getOutputTimestamp() {
      return { contextTime: clock.mono / 1000 + 100 - 0.02, performanceTime: clock.mono };
    },
    async resume() { ctx.state = 'running'; },
  };
  const problems = [];
  const timers = { list: new Map(), nextId: 1 };
  const player = createSignalPlayer({
    createContext: () => ctx,
    monoNow: () => clock.mono,
    onProblem: (p) => problems.push(p),
    lookaheadMs,
    onSound,
    onSoundCancelled,
    timers: {
      setTimeout(fn, ms) { const id = timers.nextId++; timers.list.set(id, { fn, ms }); return id; },
      clearTimeout(id) { timers.list.delete(id); },
    },
  });
  player.setBuffer('lineChange', { name: 'buzzer' });
  player.setBuffer('end', { name: 'horn' });
  /** Lässt die Zeit bis `mono` laufen und führt fällige Timer aus. */
  function advanceTo(mono) {
    const start = clock.mono;
    for (const [id, t] of [...timers.list]) {
      if (start + t.ms <= mono) {
        timers.list.delete(id);
        clock.mono = start + t.ms;
        t.fn();
      }
    }
    clock.mono = mono;
  }
  return { player, ctx, clock, sources, problems, timers, advanceTo };
}

describe('Signal-Player (5.8, 11.5 Nr. 7)', () => {
  it('plant das nächste Signal auf seinen Zeitpunkt voraus, Ausgabelatenz eingerechnet', () => {
    const { player, sources } = createFake();
    player.schedule({ kind: 'lineChange', key: 'buzzer:run-1:1380000', atMono: 65_000 });
    assert.equal(sources.length, 1);
    assert.equal(sources[0].buffer.name, 'buzzer');
    assert.ok(Math.abs(sources[0].startedAt - (65 + 100 - 0.02)) < 1e-9);
  });

  it('gleiches Ziel wird nicht doppelt geplant; geändertes Ziel ersetzt das alte', () => {
    const { player, sources } = createFake();
    const target = { kind: 'lineChange', key: 'a', atMono: 65_000 };
    player.schedule(target);
    player.schedule({ ...target });
    player.schedule({ ...target, atMono: 65_010 });
    assert.equal(sources.length, 1, 'kleine Verschiebung (Rundung) plant nicht neu');
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 66_000 });
    assert.equal(sources[0].stopped, true);
    assert.equal(sources.length, 2);
  });

  it('Pause oder Korrektur: geplantes Signal wird abgebrochen', () => {
    const { player, sources } = createFake();
    player.schedule({ kind: 'end', key: 'end:run-1:1', atMono: 65_000 });
    player.schedule(null);
    assert.equal(sources[0].stopped, true);
    // Abgebrochenes Signal darf später wieder geplant werden.
    player.schedule({ kind: 'end', key: 'end:run-1:1', atMono: 70_000 });
    assert.equal(sources.length, 2);
  });

  it('meldet jeden eingeplanten Ton mit Audio-Zeit und Dauer für das Ducking der Musik (7.3)', () => {
    const sounds = [];
    const cancelled = [];
    const { player, sources } = createFake({
      onSound: (sound) => sounds.push(sound),
      onSoundCancelled: (id) => cancelled.push(id),
    });
    player.setBuffer('end', { name: 'horn', duration: 2.5 });
    player.schedule({ kind: 'end', key: 'end:r1:1', atMono: 65_000 });
    assert.equal(sounds.length, 1);
    assert.equal(sounds[0].id, sources[0]);
    assert.equal(sounds[0].when, sources[0].startedAt);
    assert.equal(sounds[0].duration, 2.5);
    player.schedule(null);
    assert.deepEqual(cancelled, [sources[0]], 'abgebrochener Ton hebt das Ducking auf');
  });

  it('ein Fehler beim Melden an die Musik stört das Signal nicht', () => {
    const { player, sources } = createFake({ onSound: () => { throw new Error('Musik kaputt'); } });
    assert.equal(player.play('lineChange', 'x'), true);
    assert.equal(sources.length, 1);
  });

  it('ein bereits begonnenes Signal läuft zu Ende', () => {
    const { player, sources, clock } = createFake();
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 6000 });
    clock.mono = 6010;
    player.schedule(null);
    assert.equal(sources[0].stopped, false);
  });

  it('begonnen zählt nach Audio-Zeit: wegen der Ausgabelatenz schon vor dem hörbaren Zeitpunkt', () => {
    const { player, sources, clock } = createFake();
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 6000 });
    // 15 ms vor dem hörbaren Zeitpunkt rendert das Audiosystem den Ton bereits (Latenz 20 ms).
    clock.mono = 5985;
    player.schedule(null);
    assert.equal(sources[0].stopped, false, 'kein abgehackter Ton');
    assert.equal(player.play('lineChange', 'a'), false, 'und kein Doppel');
  });

  it('vom Kern ausgelöste Signale: kein Doppel zu einem begonnenen', () => {
    const { player, sources, clock } = createFake();
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 6000 });
    clock.mono = 6040; // Takt nach der Marke
    assert.equal(player.play('lineChange', 'a'), false);
    assert.equal(sources.length, 1);
    assert.equal(player.play('lineChange', 'b'), true, 'Nachhol-Buzzer ohne Vorausplanung spielt sofort');
    assert.equal(sources[1].startedAt, clock.mono / 1000 + 100);
    assert.equal(player.play('lineChange', 'b'), false);
  });

  it('Nachhol-Buzzer für ein nur vorgemerktes Signal spielt sofort (Korrektur kurz vor der Marke)', () => {
    const { player, sources } = createFake();
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 5600 }); // Marke in 0,6 s
    assert.equal(player.play('lineChange', 'a'), true, 'Pfeil ↓ überschreitet die Marke → sofort');
    assert.equal(sources[0].stopped, true, 'Vormerkung entfällt');
    assert.equal(sources.length, 2);
    player.schedule({ kind: 'lineChange', key: 'b', atMono: 20_000 }); // nächste Marke
    assert.equal(sources[1].stopped, false, 'der gespielte Nachhol-Buzzer läuft weiter');
    assert.equal(player.play('lineChange', 'a'), false);
  });

  it('beschreibt den Audio-Kontext fürs technische Protokoll', () => {
    const { player, ctx } = createFake();
    Object.assign(ctx, { sampleRate: 48_000, baseLatency: 0.0107, outputLatency: 0.042 });
    assert.equal(player.describeAudio(), 'Audio running, 48000 Hz, Basislatenz 11 ms, Ausgabelatenz 42 ms, Signal-Vorlauf 0 ms');
    ctx.outputLatency = undefined;
    player.setLead(120);
    assert.match(player.describeAudio(), /Ausgabelatenz unbekannt, Signal-Vorlauf 120 ms$/);
  });

  it('meldet einen nicht aktiven Audio-Kontext', async () => {
    const { player, problems } = createFake({ state: 'suspended' });
    assert.equal(player.play('end', 'x'), false);
    assert.deepEqual(problems, ['suspended']);
    await player.resume();
    assert.equal(player.isRunning(), true);
    assert.equal(player.test('end'), true);
  });

  it('wird der Klang gewechselt, plant der Player das anstehende Signal mit dem neuen Klang neu', () => {
    const { player, sources } = createFake();
    player.schedule({ kind: 'end', key: 'e', atMono: 65_000 });
    player.setBuffer('end', { name: 'neu' });
    assert.equal(sources[0].stopped, true);
    assert.equal(sources[1].buffer.name, 'neu');
    player.setBuffer('lineChange', { name: 'anders' });
    assert.equal(sources.length, 2, 'andere Signalart bleibt unberührt');
  });

  it('ohne geladenen Klang wird nur vorgemerkt und nach dem Laden eingeplant', () => {
    const { player, sources } = createFake();
    player.setBuffer('end', null);
    player.schedule({ kind: 'end', key: 'e', atMono: 65_000 });
    assert.equal(sources.length, 0);
    player.setBuffer('end', { name: 'horn' });
    assert.equal(sources.length, 1);
    assert.ok(Math.abs(sources[0].startedAt - (65 + 100 - 0.02)) < 1e-9, 'zum geplanten Zeitpunkt');
  });

  it('Lautstärke wird begrenzt', () => {
    const { player } = createFake();
    player.setVolume(1.5);
    player.setVolume(-1);
    assert.doesNotThrow(() => player.setVolume(0.4));
  });
});

describe('Kurze Vorausplanung (Uhren laufen nicht auseinander)', () => {
  it('weit entfernte Signale werden erst 1 s vorher im Audiosystem eingeplant', () => {
    const { player, sources, timers, advanceTo } = createFake({ lookaheadMs: 1000 });
    player.schedule({ kind: 'end', key: 'e', atMono: 5000 + 24 * 60_000 });
    assert.equal(sources.length, 0);
    assert.equal([...timers.list.values()][0].ms, 24 * 60_000 - 1000);
    advanceTo(5000 + 24 * 60_000 - 1000);
    assert.equal(sources.length, 1);
    assert.ok(Math.abs(sources[0].startedAt - ((5000 + 24 * 60_000) / 1000 + 100 - 0.02)) < 1e-9);
  });

  it('nahe Signale sofort; Abbruch vor dem Einplanen räumt den Timer ab', () => {
    const { player, sources, timers } = createFake({ lookaheadMs: 1000 });
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 5500 });
    assert.equal(sources.length, 1);
    player.schedule({ kind: 'lineChange', key: 'b', atMono: 60_000 });
    assert.equal(timers.list.size, 1);
    player.schedule(null);
    assert.equal(timers.list.size, 0);
  });

  it('Nachhol-Buzzer für ein noch nicht eingeplantes Signal spielt sofort', () => {
    const { player, sources, timers } = createFake({ lookaheadMs: 1000 });
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 30_000 });
    assert.equal(player.play('lineChange', 'a'), true);
    assert.equal(timers.list.size, 0);
    assert.equal(sources.length, 1);
  });
});

describe('Signal-Vorlauf (Doc/Teil5.md, E8, E12–E15)', () => {
  const MARK = 65_000;
  const audioAt = (mono) => mono / 1000 + 100 - 0.02; // Umrechnung des Fakes inkl. 20 ms Latenz

  it('T1: ohne Vorlauf unverändert, mit 200 ms startet der Ton 200 ms früher', () => {
    const { player, sources } = createFake();
    player.schedule({ kind: 'lineChange', key: 'a', atMono: MARK });
    assert.ok(Math.abs(sources[0].startedAt - audioAt(MARK)) < 1e-9);
    player.setLead(200);
    assert.equal(sources[0].stopped, true, 'noch nicht begonnen → neu eingeplant (T6)');
    assert.ok(Math.abs(sources[1].startedAt - audioAt(MARK - 200)) < 1e-9);
  });

  it('T6: die Vorausplanung bleibt trotz Vorlauf erhalten', () => {
    const { player, sources, timers, advanceTo } = createFake({ lookaheadMs: 1000 });
    player.setLead(300);
    player.schedule({ kind: 'end', key: 'e', atMono: 5000 + 60_000 });
    assert.equal([...timers.list.values()][0].ms, 60_000 - 300 - 1000);
    advanceTo(5000 + 60_000 - 1300);
    assert.equal(sources.length, 1);
    assert.ok(Math.abs(sources[0].startedAt - audioAt(5000 + 60_000 - 300)) < 1e-9);
  });

  it('kleine Verschiebung des Ziels plant trotz Vorlauf nicht neu (Toleranz bezieht sich auf die Marke)', () => {
    const { player, sources } = createFake();
    player.setLead(200);
    player.schedule({ kind: 'lineChange', key: 'a', atMono: MARK });
    player.schedule({ kind: 'lineChange', key: 'a', atMono: MARK + 10 });
    assert.equal(sources.length, 1);
  });

  it('T3/E13: Nachhol-Buzzer und Testton spielen unabhängig vom Vorlauf sofort', () => {
    const { player, sources, clock } = createFake();
    player.setLead(300);
    player.play('lineChange', 'nachhol');
    player.test('end');
    assert.equal(sources[0].startedAt, clock.mono / 1000 + 100);
    assert.equal(sources[1].startedAt, clock.mono / 1000 + 100);
  });

  it('T7/E14: Marke näher als der Vorlauf → Ton sofort, der Kern-Auslöser danach ist kein Doppel', () => {
    const { player, sources, clock } = createFake();
    player.setLead(200);
    player.schedule({ kind: 'lineChange', key: 'a', atMono: clock.mono + 100 });
    assert.equal(sources[0].startedAt, clock.mono / 1000 + 100, 'auf „jetzt“ geklemmt');
    clock.mono += 120;
    assert.equal(player.play('lineChange', 'a'), false);
    assert.equal(sources.length, 1);
  });

  it('T8/E15: Pause nach Tonbeginn, vor der Marke → Ton läuft weiter und wird als begonnen gemeldet', () => {
    const { player, sources, clock } = createFake();
    player.setLead(300);
    player.schedule({ kind: 'lineChange', key: 'a', atMono: 6000 });
    clock.mono = 5800; // Ton läuft seit 100 ms, Marke erst in 200 ms
    assert.deepEqual(player.schedule(null), { kind: 'lineChange', key: 'a' });
    assert.equal(sources[0].stopped, false);
    assert.equal(player.play('lineChange', 'a'), false, 'nach „Weiter“ an der Marke kein zweiter Ton');
    assert.equal(player.schedule(null), null, 'nichts mehr vorgemerkt');
  });

  it('nicht begonnener Ton wird beim Abbruch nicht als begonnen gemeldet', () => {
    const { player } = createFake();
    player.setLead(300);
    player.schedule({ kind: 'lineChange', key: 'a', atMono: MARK });
    assert.equal(player.schedule(null), null);
  });

  it('Latenztest-Ton: mit Vorlauf, ohne die Vormerkung eines echten Signals zu berühren', () => {
    const { player, sources } = createFake();
    player.setBuffer('latency-click', { name: 'klick' });
    player.schedule({ kind: 'end', key: 'e', atMono: MARK });
    player.setLead(100);
    assert.equal(player.testAt('latency-click', 7000), true);
    const click = sources.at(-1);
    assert.equal(click.buffer.name, 'klick');
    assert.ok(Math.abs(click.startedAt - audioAt(6900)) < 1e-9);
    assert.equal(sources.filter((s) => s.buffer.name === 'horn' && !s.stopped).length, 1, 'Endsignal bleibt vorgemerkt');
  });
});

describe('Signal-Einstellungen (5.8)', () => {
  it('T2: Vorlauf wird begrenzt, Unbrauchbares wird 0 (auch beim Laden)', () => {
    assert.equal(normalizeLeadMs(120.4), 120);
    assert.equal(normalizeLeadMs(-30), 0);
    assert.equal(normalizeLeadMs(900), LEAD_MAX_MS);
    for (const bad of ['x', null, undefined, '', NaN, Infinity, {}]) assert.equal(normalizeLeadMs(bad), 0, String(bad));
    assert.equal(normalizeSignalSettings({ leadMs: '250' }).leadMs, 250);
    assert.equal(normalizeSignalSettings({}).leadMs, 0);
    assert.equal(defaultSignalSettings().leadMs, 0);
  });

  it('Standard: volle Lautstärke, zwei verschiedene eingebaute Töne', () => {
    const settings = defaultSignalSettings();
    assert.equal(settings.volume, 1);
    assert.equal(sameSoundForBoth(settings), false);
    assert.equal(soundLabel(settings.lineChange), 'Hupe tief');
  });

  it('ungültige gespeicherte Werte fallen auf Standard zurück', () => {
    const settings = normalizeSignalSettings({ volume: 7, lineChange: { type: 'builtin', id: 'gibtsnicht' }, end: null });
    assert.deepEqual(settings, { ...defaultSignalSettings(), volume: 1 });
    assert.equal(normalizeSignalSettings({ volume: 'x' }).volume, 1);
  });

  it('dieselbe Datei zweimal gewählt (zwei Kopien) gilt als gleicher Ton', () => {
    const settings = normalizeSignalSettings({
      lineChange: { type: 'file', fileId: 'signal-a.wav', name: 'Hupe.wav' },
      end: { type: 'file', fileId: 'signal-b.wav', name: 'hupe.WAV' },
    });
    assert.equal(sameSoundForBoth(settings), true);
  });

  it('gleicher Ton für beide Signale wird erkannt', () => {
    const same = normalizeSignalSettings({
      lineChange: { type: 'file', fileId: 'signal-1', name: 'hupe.wav' },
      end: { type: 'file', fileId: 'signal-1', name: 'hupe.wav' },
    });
    assert.equal(sameSoundForBoth(same), true);
    assert.equal(soundLabel(same.end), 'Eigene Datei: hupe.wav');
  });
});
