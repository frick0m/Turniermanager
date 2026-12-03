// Phase 3: Reihenwechsel-Buzzer, Nachhol-Regel, Endsignal (Spezifikation 5.4–5.7, 4.7).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EventType as E } from '../../web/core/events.js';
import * as q from '../../web/core/queries.js';
import { CrossingMode, crossMarks, emptyMarks, markValues } from '../../web/core/marks.js';
import {
  BLOCK, MIN, SEC, createDriver, samplePlan,
} from '../helpers.js';

const mmss = (m, s = 0) => m * MIN + s * SEC;
const wallAt = (h, m) => new Date(2026, 10, 21, h, m).getTime();

/** Spiel 1 aktiv, wartet auf den Pfiff (24:00, Reihenzeit 60 s). */
function atGame1(options) {
  return createDriver(options).load().dispatch(E.BLOCK_NEXT);
}

const kinds = (signals) => signals.map((s) => `${s.kind}:${s.key.split(':').pop()}`);
const clock = (d) => q.gameClock(d.state, d.mono);
const next = (d) => q.nextLineChange(d.state, d.mono);

describe('Buzzer-Marken (5.4)', () => {
  it('Marke n = Spieldauer − n × Reihenzeit, ohne 00:00', () => {
    const sixty = markValues(mmss(24), 60);
    assert.equal(sixty.length, 23);
    assert.equal(sixty[0], mmss(23));
    assert.equal(sixty.at(-1), mmss(1));
    const ninety = markValues(mmss(24), 90);
    assert.deepEqual([ninety[0], ninety[1], ninety.at(-1)], [mmss(22, 30), mmss(21), mmss(1, 30)]);
    assert.deepEqual(markValues(mmss(20), 90).slice(0, 3), [mmss(18, 30), mmss(17), mmss(15, 30)]);
    assert.equal(markValues(mmss(20), 90).at(-1), mmss(0, 30), 'Spezifikation 1.5 korrigiert: letzte Marke 00:30');
    assert.deepEqual(markValues(mmss(24), null), []);
  });

  it('Nachhol-Regel: zuletzt überschrittene Marke ertönt höchstens 5 s darüber (einschließlich)', () => {
    const game = { durationMs: mmss(24), intervalSeconds: 60, marks: emptyMarks() };
    const within = crossMarks(game, mmss(23, 30), mmss(20, 55), CrossingMode.CATCH_UP);
    assert.equal(within.soundedMark, mmss(21));
    assert.deepEqual(within.marks.skipped, [mmss(23), mmss(22)]);
    const beyond = crossMarks(game, mmss(23, 30), mmss(20, 54, 999 / 1000), CrossingMode.CATCH_UP);
    assert.equal(beyond.soundedMark, null);
    assert.equal(beyond.marks.skipped.length, 3);
  });
});

describe('Buzzer im Spiel (5.4, 5.5)', () => {
  it('ertönt genau, wenn die Restzeit den Markenwert erreicht; ertönte Marke nie wieder', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(59_950);
    assert.deepEqual(d.takeSignals(), []);
    d.advance(50);
    const [signal] = d.takeSignals();
    assert.equal(signal.kind, 'lineChange');
    assert.match(signal.key, new RegExp(`^buzzer:t\\w+-r2:${mmss(23)}$`));
    assert.deepEqual(next(d), { markMs: mmss(22), inMs: MIN });

    d.dispatch(E.REMAINING_ADJUST, { deltaMs: 30 * SEC }).advance(40 * SEC);
    assert.deepEqual(d.takeSignals(), [], '23:00 ertönt nach Korrektur nach oben nicht erneut');
  });

  it('während der Pause steht alles still, der nächste Wechsel auch', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(30 * SEC).dispatch(E.GAME_PAUSE);
    assert.deepEqual(next(d), { markMs: mmss(23), inMs: 30 * SEC });
    d.advance(5 * MIN);
    assert.deepEqual(d.takeSignals(), []);
    assert.deepEqual(next(d), { markMs: mmss(23), inMs: 30 * SEC });
    d.dispatch(E.GAME_RESUME).advance(30 * SEC);
    assert.equal(d.takeSignals().length, 1);
  });

  it('Korrektur nach unten bei laufendem Timer: Nachhol-Regel', () => {
    // 23:10 → −10 s = 23:00 genau getroffen → ertönt sofort
    const exact = atGame1().dispatch(E.GAME_START).advance(50 * SEC);
    exact.dispatch(E.REMAINING_ADJUST, { deltaMs: -10 * SEC });
    assert.deepEqual(kinds(exact.takeSignals()), [`lineChange:${mmss(23)}`]);

    // 23:10 → −30 s = 22:40: 23:00 liegt 20 s darüber → still übersprungen
    const far = atGame1().dispatch(E.GAME_START).advance(50 * SEC);
    far.dispatch(E.REMAINING_ADJUST, { deltaMs: -30 * SEC });
    assert.deepEqual(far.takeSignals(), []);
    assert.deepEqual(next(far), { markMs: mmss(22), inMs: 40 * SEC });
  });

  it('Sync über eine Marke: höchstens ein Buzzer', () => {
    // Tool zeigt 23:04,3, Tafel springt auf 23:00 → Sync
    const d = atGame1().dispatch(E.GAME_START).advance(55_700);
    d.dispatch(E.SYNC);
    assert.equal(clock(d).remainingMs, mmss(23));
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(23)}`]);
  });

  it('Tippfehler 7:30 statt 17:30 und Zurücknahme: keine Buzzer gehen verloren', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(10 * SEC);
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(7, 30) });
    assert.deepEqual(d.takeSignals(), []);
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(17, 30) });
    assert.deepEqual(next(d), { markMs: mmss(17), inMs: 30 * SEC });
    d.advance(30 * SEC);
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(17)}`]);
  });

  it('Korrektur im Status stopped: Einstieg in ein laufendes Spiel mit korrektem Raster', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: mmss(17, 30) });
    assert.deepEqual(next(d), { markMs: mmss(17), inMs: 30 * SEC });
    d.dispatch(E.GAME_START).advance(30 * SEC);
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(17)}`]);
  });

  it('Korrektur in paused oder finished überspringt still', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(50 * SEC).dispatch(E.GAME_PAUSE);
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: -11 * SEC });
    assert.deepEqual(d.takeSignals(), []);
    assert.equal(next(d).markMs, mmss(22));
  });

  it('vor dem Anpfiff genau auf eine Marke gestellt: Buzzer beim Start', () => {
    // Ablauf aus der Praxis: Spiel 1 wartet, 6 × −10 s auf 23:00, dann Start.
    const d = atGame1();
    for (let i = 0; i < 6; i += 1) d.dispatch(E.REMAINING_ADJUST, { deltaMs: -10 * SEC });
    assert.deepEqual(d.takeSignals(), []);
    assert.deepEqual(next(d), { markMs: mmss(23), inMs: 0 }, '„Nächster Wechsel: 23:00 (in 0:00)“');
    d.dispatch(E.GAME_START);
    assert.equal(q.upcomingSignal(d.state).atMono, d.mono, 'Ton sofort zum Start vorausgeplant');
    d.advance(50);
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(23)}`]);
    assert.equal(next(d).markMs, mmss(22));
  });

  it('pausiert genau auf eine Marke gestellt: Buzzer bei „Weiter“', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(50 * SEC).dispatch(E.GAME_PAUSE);
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: -10 * SEC });
    assert.deepEqual(d.takeSignals(), []);
    assert.deepEqual(next(d), { markMs: mmss(23), inMs: 0 });
    d.dispatch(E.GAME_RESUME).advance(50);
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(23)}`]);
  });

  it('genau getroffene Marke ertönt nur einmal, auch nach erneuter Korrektur', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: mmss(23) }).dispatch(E.GAME_START).advance(SEC);
    d.takeSignals();
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(23) }).advance(SEC);
    assert.deepEqual(d.takeSignals(), []);
  });

  it('Änderung der Spieldauer setzt alle Marken zurück; Reihenzeit „aus“ = keine Marken', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: mmss(17, 30) });
    d.dispatch(E.GAME_SET_DURATION, { durationMs: mmss(20) });
    assert.deepEqual(next(d), { markMs: mmss(19), inMs: MIN });
    d.dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null });
    assert.equal(next(d), null);
  });

  it('Reihenzeit-Änderung nach korrigierter Restzeit: Marken darüber bleiben übersprungen', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: mmss(17, 30) }).dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 90 });
    assert.deepEqual(next(d), { markMs: mmss(16, 30), inMs: MIN });
  });

  it('„Weitermachen“ übernimmt die Markenzustände', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(MIN + SEC);
    d.takeSignals();
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 }).dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1, mode: 'continue' });
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: 2 * SEC }).dispatch(E.GAME_RESUME).advance(5 * SEC);
    assert.deepEqual(d.takeSignals(), [], '23:00 war schon ertönt');
    assert.equal(next(d).markMs, mmss(22));
  });

  it('Buzzer nur in Spielblöcken', () => {
    const d = createDriver().load().advance(5 * MIN);
    assert.deepEqual(d.takeSignals(), []);
    assert.equal(q.nextLineChange(d.state, d.mono), null);
  });
});

describe('Endsignal im Spielblock (5.7)', () => {
  function oneMinuteGame() {
    return atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null })
      .dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START);
  }

  it('ertönt bei 00:00 durch Zeitablauf – und erneut nach nachträglich hinzugefügter Zeit', () => {
    const d = oneMinuteGame().advance(MIN);
    assert.deepEqual(kinds(d.takeSignals()), ['end:1']);
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: 10 * SEC }).dispatch(E.GAME_RESUME).advance(10 * SEC);
    assert.deepEqual(kinds(d.takeSignals()), ['end:2']);
  });

  it('ertönt bei Sync auf 00:00, nicht bei manueller Korrektur auf 00:00', () => {
    const synced = oneMinuteGame().advance(56 * SEC).dispatch(E.SYNC);
    assert.deepEqual(kinds(synced.takeSignals()), ['end:1']);
    const corrected = oneMinuteGame().advance(10 * SEC).dispatch(E.REMAINING_SET, { remainingMs: 0 });
    assert.deepEqual(corrected.takeSignals(), []);
  });

  it('nicht beim Weitermachen eines Durchlaufs mit Restzeit 00:00', () => {
    const d = oneMinuteGame().advance(MIN).dispatch(E.BLOCK_NEXT);
    d.takeSignals();
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1, mode: 'continue' }).advance(5 * SEC);
    assert.deepEqual(d.takeSignals(), []);
  });
});

describe('Endsignal im Spielblock abgeschaltet (5.7, Stadionsirene)', () => {
  /** Spiel 1 (1 min, Reihenzeit 20 s) mit abgeschaltetem Endsignal, gestartet. */
  function silentEndGame(intervalSeconds = 20) {
    const plan = samplePlan();
    plan.blocks[BLOCK.GAME_1].endSignal = false;
    return createDriver().load(plan).dispatch(E.BLOCK_NEXT)
      .dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_SET_INTERVAL, { intervalSeconds })
      .dispatch(E.GAME_START);
  }

  it('bei 00:00 kein Signal, der Timer endet trotzdem; Buzzer-Marken bleiben', () => {
    const d = silentEndGame().advance(MIN);
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(0, 40)}`, `lineChange:${mmss(0, 20)}`]);
    assert.equal(clock(d).status, 'finished');
    assert.equal(q.upcomingSignal(d.state), null);
  });

  it('auch bei Sync auf 00:00 kein Signal, auch kein Nachhol-Buzzer knapp darüber', () => {
    const d = silentEndGame(57).advance(56 * SEC); // Marke bei 00:03, Restzeit 00:04
    d.takeSignals();
    d.dispatch(E.SYNC);
    assert.deepEqual(d.takeSignals(), []);
    assert.equal(clock(d).status, 'finished');
  });

  it('Vorausplanung: nach der letzten Marke nichts mehr', () => {
    const d = silentEndGame().advance(40 * SEC);
    assert.equal(q.upcomingSignal(d.state), null);
    assert.equal(q.levelTargets(d.state).signal, null);
  });

  it('andere Spielblöcke behalten ihr Endsignal', () => {
    const d = silentEndGame().advance(MIN).dispatch(E.BLOCK_NEXT).dispatch(E.BLOCK_NEXT)
      .dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null })
      .dispatch(E.GAME_START);
    d.takeSignals();
    assert.equal(q.upcomingSignal(d.state).kind, 'end');
    d.advance(MIN);
    assert.deepEqual(kinds(d.takeSignals()), ['end:1']);
  });
});

describe('Endsignal im Pausenblock (5.7)', () => {
  const loadAt = (h, m) => createDriver({ wall: wallAt(h, m) }).load();

  it('ertönt einmal, wenn der Countdown kontinuierlich 00:00 erreicht', () => {
    const d = loadAt(11, 14).advance(2 * MIN);
    assert.deepEqual(kinds(d.takeSignals()), ['end:1']);
    d.advance(MIN);
    assert.deepEqual(d.takeSignals(), []);
  });

  it('nicht bei abgeschaltetem Endsignal und nie im Penaltyblock', () => {
    const teardown = loadAt(13, 30).advance(3 * MIN);
    assert.equal(q.activeBlockInfo(teardown.state).index, BLOCK.TEARDOWN);
    assert.deepEqual(teardown.takeSignals(), []);
    const penalty = loadAt(13, 8).advance(2 * MIN);
    assert.equal(q.activeBlockInfo(penalty.state).index, BLOCK.PENALTY);
    assert.deepEqual(penalty.takeSignals(), []);
  });

  it('nicht beim Aktivieren eines bereits überfälligen Pausenblocks', () => {
    const d = loadAt(11, 50).dispatch(E.BLOCK_NEXT).advance(MIN);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.PAUSE_2);
    d.takeSignals();
    const late = loadAt(11, 50).dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_1 }).advance(MIN);
    assert.deepEqual(late.takeSignals(), []);
  });

  it('nach „Pause anpassen“ wieder scharf, wenn der Countdown wieder positiv ist', () => {
    const d = loadAt(11, 14).advance(2 * MIN);
    d.takeSignals();
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: wallAt(11, 20) }).advance(4 * MIN);
    assert.deepEqual(kinds(d.takeSignals()), ['end:2']);
  });

  it('nicht bei Sprung der Systemuhr, Standby oder Plankorrektur über 00:00', () => {
    const clockJump = loadAt(11, 14).shiftWall(5 * MIN).advance(SEC);
    assert.deepEqual(clockJump.takeSignals(), []);

    const standby = loadAt(11, 14).jump(5 * MIN).advance(SEC);
    assert.deepEqual(standby.takeSignals(), []);

    const corrected = loadAt(11, 14);
    const plan = q.tournamentPlan(corrected.state);
    plan.blocks[BLOCK.PREP].durationMinutes = 70;
    corrected.dispatch(E.CORRECTION_APPLY, { plan }).advance(10 * MIN);
    assert.deepEqual(corrected.takeSignals(), []);
  });

  it('wird vorausgeplant, solange der Countdown scharf ist', () => {
    const d = loadAt(11, 14);
    const upcoming = q.upcomingSignal(d.state);
    assert.equal(upcoming.kind, 'end');
    assert.equal(upcoming.atMono, d.mono + MIN);
  });
});

describe('Rückgängig mit Buzzer-Marken (4.7)', () => {
  it('überschrittene Marke ertönt nach der Nachhol-Regel (bis 5 s)', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(57 * SEC).dispatch(E.BLOCK_NEXT).advance(8 * SEC);
    d.takeSignals();
    d.dispatch(E.UNDO);
    assert.deepEqual(kinds(d.takeSignals()), [`lineChange:${mmss(23)}`]);
    assert.equal(clock(d).remainingMs, mmss(22, 55));
  });

  it('länger als 5 s überschritten: still übersprungen', () => {
    // 23:02 beim Wechsel, 9 s später 22:53: 23:00 liegt 7 s darüber
    const d = atGame1().dispatch(E.GAME_START).advance(58 * SEC).dispatch(E.BLOCK_NEXT).advance(9 * SEC);
    d.takeSignals();
    d.dispatch(E.UNDO);
    assert.deepEqual(d.takeSignals(), []);
    assert.equal(next(d).markMs, mmss(22));
  });

  it('erreicht der Timer dabei 00:00: finished ohne Endsignal', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START)
      .advance(55 * SEC).dispatch(E.BLOCK_NEXT).advance(8 * SEC);
    d.takeSignals();
    d.dispatch(E.UNDO);
    assert.equal(clock(d).status, 'finished');
    assert.ok(!d.takeSignals().some((s) => s.kind === 'end'));
  });

  it('ein in der Zwischenzeit erreichtes 00:00 im Uhrzeitblock: kein Endsignal', () => {
    const d = createDriver({ wall: wallAt(11, 14) }).load();
    d.advance(30 * SEC).dispatch(E.BLOCK_NEXT).advance(40 * SEC).dispatch(E.UNDO).advance(5 * SEC);
    assert.deepEqual(d.takeSignals(), []);
  });
});

describe('Eindeutige Signal-Schlüssel (11.5 Nr. 5)', () => {
  function buzzerKeyAfterLoad(d) {
    d.load().dispatch(E.BLOCK_NEXT).dispatch(E.GAME_START).advance(MIN);
    return d.takeSignals().find((s) => s.kind === 'lineChange').key;
  }

  it('nach Beenden und erneutem Laden wiederholen sich keine Schlüssel', () => {
    const d = createDriver();
    const first = buzzerKeyAfterLoad(d);
    d.dispatch(E.TOURNAMENT_END).advance(SEC);
    const second = buzzerKeyAfterLoad(d);
    assert.notEqual(first, second, 'sonst hält die Effekt-Schicht den Buzzer für schon gespielt');
  });

  it('Rückgängig behält die Schlüssel des wiederhergestellten Durchlaufs', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(30 * SEC).dispatch(E.BLOCK_NEXT).dispatch(E.UNDO).advance(30 * SEC);
    const [signal] = d.takeSignals();
    assert.match(signal.key, /-r2:/);
  });
});

describe('Vorausplanung des nächsten Signals (11.5 Nr. 7)', () => {
  it('nächste Marke bzw. 00:00 bei laufendem Timer, nichts bei pausiertem', () => {
    const d = atGame1();
    assert.equal(q.upcomingSignal(d.state), null);
    d.dispatch(E.GAME_START);
    const start = d.mono;
    const upcoming = q.upcomingSignal(d.state);
    assert.equal(upcoming.kind, 'lineChange');
    assert.match(upcoming.key, new RegExp(`-r2:${mmss(23)}$`));
    assert.equal(upcoming.atMono, start + MIN);
    d.dispatch(E.GAME_PAUSE);
    assert.equal(q.upcomingSignal(d.state), null);
  });

  it('ohne Reihenzeit: das Endsignal', () => {
    const d = atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null }).dispatch(E.GAME_START);
    assert.equal(q.upcomingSignal(d.state).kind, 'end');
    assert.equal(q.upcomingSignal(d.state).atMono, d.mono + mmss(24));
  });

  it('als Soll-Wert der Effekt-Schicht und wieder lesbar', () => {
    const d = atGame1().dispatch(E.GAME_START);
    const target = q.levelTargets(d.state).signal;
    assert.deepEqual(q.parseSignalTarget(target), q.upcomingSignal(d.state));
    assert.equal(q.parseSignalTarget(null), null);
  });
});
