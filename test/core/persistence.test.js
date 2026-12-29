// Phase 4: Abbild für die Speicherung, Wiederherstellung nach Neustart,
// Standby (Spezifikation 9, 9.1, 9.2, 11.5 Nr. 9, Nr. 10).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EventType as E } from '../../web/core/events.js';
import * as q from '../../web/core/queries.js';
import { SnapshotProblem, checkSnapshot } from '../../web/core/persistence.js';
import { RUNTIME_SCHEMA_VERSION } from '../../web/core/state.js';
import { withStartDate } from '../../web/core/plan.js';
import { BLOCK, MIN, SEC, createDriver, samplePlan } from '../helpers.js';

const wallAt = (h, m, day = 21) => new Date(2026, 10, day, h, m).getTime();
const mmss = (m, s = 0) => m * MIN + s * SEC;
const kinds = (signals) => signals.map((s) => s.kind);

/** Speichert den Stand wie die Plattform (JSON) und stellt ihn in einem „neuen Programmlauf“ wieder her. */
function restart(driver, { afterMs = 62 * SEC, mono = 500 } = {}) {
  const stored = JSON.parse(JSON.stringify(q.runtimeSnapshot(driver.state, driver.now)));
  const fresh = createDriver({ mono, wall: driver.now.wall + afterMs });
  const checked = checkSnapshot(stored);
  assert.equal(checked.ok, true);
  fresh.dispatch(E.RUNTIME_RESTORE, { snapshot: checked.snapshot });
  return { fresh, stored };
}

/** Spiel 1 läuft seit 90 s (Restzeit 22:30), 23:00 ist ertönt. */
function runningGame() {
  const d = createDriver().load().dispatch(E.BLOCK_NEXT).dispatch(E.GAME_START).advance(90 * SEC);
  d.takeSignals();
  return d;
}

describe('Abbild für die Speicherung (9)', () => {
  it('ohne Turnier gibt es nichts zu speichern', () => {
    assert.equal(q.runtimeSnapshot(createDriver().state, createDriver().now), null);
  });

  it('enthält Schemaversion, Speicherzeitpunkt, Turnierkopie, Durchläufe und Vorgaben – nicht die Rückgängig-Frist', () => {
    const d = runningGame().dispatch(E.BLOCK_NEXT).dispatch(E.UNDO);
    const snapshot = q.runtimeSnapshot(d.state, d.now);
    assert.equal(snapshot.schemaVersion, RUNTIME_SCHEMA_VERSION);
    assert.equal(snapshot.savedAt, d.now.wall);
    assert.equal(snapshot.tournament.plan.name, 'Beispielturnier');
    assert.ok(snapshot.tournament.runs.length >= 2);
    assert.equal('undo' in snapshot, false);
    assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot, 'als JSON speicherbar');
  });

  it('ein laufender Spieltimer wird zum Speicherzeitpunkt festgehalten', () => {
    const d = runningGame();
    const snapshot = q.runtimeSnapshot(d.state, d.now);
    const game = snapshot.tournament.runs.find((r) => r.id === snapshot.tournament.activeRunId).game;
    assert.equal(snapshot.gameWasRunning, true);
    assert.equal(game.timer.status, 'paused');
    assert.equal(game.timer.remainingMs, mmss(22, 30));
    assert.equal(game.timer.anchorMono, null);
    assert.equal(q.gameClock(d.state, d.mono).status, 'running', 'der laufende Zustand selbst bleibt unverändert');
  });
});

describe('Wiederherstellung nach Programmneustart (9.1)', () => {
  it('zuvor laufender Spieltimer kommt pausiert zurück; Unterbrechung ohne Anrechnung der Zeit', () => {
    const { fresh } = restart(runningGame(), { afterMs: 62 * SEC });
    const clock = q.gameClock(fresh.state, fresh.mono);
    assert.equal(clock.status, 'paused');
    assert.equal(clock.remainingMs, mmss(22, 30));
    assert.deepEqual(q.interruptionInfo(fresh.state), { kind: 'restart', durationMs: 62 * SEC, gameWasRunning: true });
    assert.equal(q.undoRemainingMs(fresh.state, fresh.mono), 0);
  });

  it('nach „Weiter“ läuft er weiter; verbrauchte Marken ertönen nicht erneut; Hinweis verschwindet', () => {
    const { fresh } = restart(runningGame());
    fresh.dispatch(E.REMAINING_ADJUST, { deltaMs: 40 * SEC }); // pausiert über 23:00 zurück
    fresh.dispatch(E.GAME_RESUME).advance(45 * SEC);
    assert.deepEqual(fresh.takeSignals(), [], '23:00 war schon ertönt');
    assert.equal(q.interruptionInfo(fresh.state), null);
  });

  it('Blockliste, Laufzeitvorgabe und Übersprungen bleiben erhalten', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 })
      .dispatch(E.GAME_SET_DURATION, { durationMs: mmss(20), applyToFollowing: true });
    const { fresh } = restart(d);
    assert.equal(q.blockList(fresh.state)[BLOCK.GAME_1].status, 'skipped');
    assert.equal(q.runtimeDefaults(fresh.state).durationMs, mmss(20));
    assert.equal(q.activeBlockInfo(fresh.state).index, BLOCK.GAME_2);
  });

  it('Uhrzeitblock: Countdown nach der Uhrzeit; während der Unterbrechung erreichtes 00:00 ohne Endsignal', () => {
    const d = createDriver({ wall: wallAt(11, 10) }).load();
    const { fresh } = restart(d, { afterMs: 10 * MIN });
    fresh.advance(SEC);
    assert.deepEqual(fresh.takeSignals(), []);
    assert.equal(q.clockCountdown(fresh.state, fresh.now.wall).overdue, true);
  });

  it('Uhrzeitblock noch nicht abgelaufen: Endsignal bleibt scharf', () => {
    const d = createDriver({ wall: wallAt(11, 10) }).load();
    const { fresh } = restart(d, { afterMs: MIN });
    fresh.advance(5 * MIN);
    assert.deepEqual(kinds(fresh.takeSignals()), ['end']);
  });

  it('die Turnierkopie bleibt mit ihrem Vergleichsstand: Korrekturen gelten weiter als nicht gespeichert', () => {
    const d = createDriver().load();
    d.dispatch(E.CORRECTION_APPLY, { plan: { ...q.tournamentPlan(d.state), name: 'Wintercup' } });
    const { fresh } = restart(d);
    assert.equal(q.hasUnsavedCorrections(fresh.state), true);
    assert.equal(q.tournamentName(fresh.state), 'Wintercup');
  });
});

describe('Prüfung gespeicherter Stände (11.5 Nr. 10)', () => {
  it('neuere Schemaversion: weder lesen noch schreiben', () => {
    const snapshot = q.runtimeSnapshot(runningGame().state, runningGame().now);
    assert.deepEqual(checkSnapshot({ ...snapshot, schemaVersion: RUNTIME_SCHEMA_VERSION + 1 }), { ok: false, problem: SnapshotProblem.NEWER_VERSION });
  });

  it('unlesbare Stände werden abgelehnt', () => {
    for (const broken of [null, {}, { schemaVersion: 1 }, { schemaVersion: 1, savedAt: 1, tournament: { runs: [], plan: { blocks: [] } } }]) {
      assert.equal(checkSnapshot(broken).ok, false);
    }
  });

  it('Stand von einem anderen Kalendertag wird erkannt (4.2)', () => {
    const snapshot = { savedAt: wallAt(23, 50, 20) };
    assert.equal(q.snapshotFromOtherDay(snapshot, wallAt(0, 10, 21)), true);
    assert.equal(q.snapshotFromOtherDay(snapshot, wallAt(23, 59, 20)), false);
  });

  it('„Fortsetzen“ mit Datum auf heute ist keine Korrektur', () => {
    const file = withStartDate(samplePlan(), '2026-11-20');
    const d = createDriver().dispatch(E.TOURNAMENT_LOAD, { planId: 'p', plan: file, reference: file });
    d.dispatch(E.TOURNAMENT_SET_DATE, { date: '2026-11-21' });
    assert.equal(q.tournamentPlan(d.state).plannedStart, '2026-11-21T10:00');
    assert.equal(q.hasUnsavedCorrections(d.state), false);
  });
});

describe('Standby (9.2)', () => {
  it('Standby pausiert den laufenden Spieltimer; nach dem Aufwachen bleibt er pausiert, mit Dauer', () => {
    const d = runningGame().dispatch(E.SYSTEM_SUSPEND);
    assert.equal(q.gameClock(d.state, d.mono).status, 'paused');
    assert.deepEqual(q.interruptionInfo(d.state), { kind: 'standby', durationMs: null, gameWasRunning: true });
    d.jump(20 * MIN).dispatch(E.SYSTEM_RESUME).advance(SEC);
    assert.equal(q.gameClock(d.state, d.mono).status, 'paused');
    assert.equal(q.gameClock(d.state, d.mono).remainingMs, mmss(22, 30));
    assert.equal(q.interruptionInfo(d.state).durationMs, 20 * MIN);
    d.dispatch(E.GAME_RESUME);
    assert.equal(q.interruptionInfo(d.state), null);
  });

  it('Takt-Lücke ohne Standby-Ereignis zeigt ebenfalls den Hinweis', () => {
    const d = runningGame().jump(5 * MIN).dispatch(E.TICK);
    assert.equal(q.gameClock(d.state, d.mono).status, 'paused');
    assert.equal(q.interruptionInfo(d.state).kind, 'standby');
    assert.equal(q.interruptionInfo(d.state).durationMs, 5 * MIN);
  });

  it('Uhrzeitblöcke sind vom Standby nicht betroffen', () => {
    const d = createDriver().load().dispatch(E.SYSTEM_SUSPEND);
    assert.equal(q.interruptionInfo(d.state), null);
  });

  it('Hintergrund: ein dort erreichtes 00:00 im Pausenblock löst kein Endsignal aus', () => {
    const d = createDriver({ wall: wallAt(11, 14) }).load().dispatch(E.SYSTEM_SUSPEND, { background: true });
    assert.equal(q.levelTargets(d.state).signal, null, 'nichts vorausplanen');
    d.advance(2 * MIN).dispatch(E.SYSTEM_RESUME).advance(MIN);
    assert.deepEqual(d.takeSignals(), []);
  });

  it('Rückkehr aus dem Hintergrund vor 00:00: Endsignal ertönt normal', () => {
    const d = createDriver({ wall: wallAt(11, 14) }).load().dispatch(E.SYSTEM_SUSPEND, { background: true });
    d.advance(10 * SEC).dispatch(E.SYSTEM_RESUME);
    assert.match(q.levelTargets(d.state).signal, /^end\|/);
    d.advance(2 * MIN);
    assert.equal(d.takeSignals().length, 1);
  });

  it('Hinweis lässt sich schließen', () => {
    const d = runningGame().dispatch(E.SYSTEM_SUSPEND).dispatch(E.INTERRUPTION_DISMISS);
    assert.equal(q.interruptionInfo(d.state), null);
  });
});
