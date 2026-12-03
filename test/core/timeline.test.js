// Phase 2: Einstieg nach Uhrzeit, Countdown, Zeit bis zum nächsten Block,
// Zeitplanabweichung, Pause anpassen, Turnierkopie und Plankorrektur.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EventType as E } from '../../web/core/events.js';
import * as q from '../../web/core/queries.js';
import { withStartDate } from '../../web/core/plan.js';
import * as edit from '../../web/core/planEditing.js';
import { BLOCK, MIN, SEC, createDriver, samplePlan } from '../helpers.js';

const wallAt = (h, m, s = 0) => new Date(2026, 10, 21, h, m, s).getTime();
const driverAt = (h, m, s = 0) => createDriver({ wall: wallAt(h, m, s) });

function loaded(h, m, options = {}) {
  const plan = options.plan ?? samplePlan();
  return driverAt(h, m).dispatch(E.TOURNAMENT_LOAD, {
    planId: 'beispiel', plan, reference: options.reference === undefined ? samplePlan() : options.reference,
  });
}

const now = (d) => d.now;
const active = (d) => q.activeBlockInfo(d.state);

describe('Laden mit Einstiegsblock nach Uhrzeit (4.2)', () => {
  it('lädt mitten im Turnier den laut Uhrzeit aktuellen Block; Spiel wartet auf den Pfiff', () => {
    const d = loaded(11, 50);
    assert.equal(active(d).index, BLOCK.GAME_2);
    assert.equal(q.gameClock(d.state, d.mono).status, 'stopped');
    assert.equal(q.blockList(d.state)[BLOCK.GAME_1].status, 'planned');
  });

  it('nach dem Turnierende: letzter Block', () => {
    assert.equal(active(loaded(15, 0)).index, BLOCK.TEARDOWN);
  });

  it('Datumsprüfung erkennt einen Plan von einem anderen Tag', () => {
    assert.equal(q.planNeedsDateCheck(samplePlan(), wallAt(9, 0)), false);
    assert.equal(q.planNeedsDateCheck(withStartDate(samplePlan(), '2026-11-20'), wallAt(9, 0)), true);
  });
});

describe('Countdown im Uhrzeitblock und Zeit bis zum nächsten Block (4.3, 6.1)', () => {
  it('Countdown bis zum geplanten Start des nächsten Blocks', () => {
    const d = loaded(9, 0);
    const countdown = q.clockCountdown(d.state, d.now.wall);
    assert.equal(countdown.name, 'Spiel 1');
    assert.equal(countdown.plannedStartMs, wallAt(11, 15));
    assert.equal(countdown.remainingMs, 2 * 60 * MIN + 15 * MIN);
    assert.equal(countdown.overdue, false);
  });

  it('danach überfällig mit negativer Zeit; der Block bleibt aktiv', () => {
    const d = loaded(11, 14).advance(2 * MIN);
    const countdown = q.clockCountdown(d.state, d.now.wall);
    assert.equal(countdown.overdue, true);
    assert.equal(countdown.remainingMs, -MIN);
    assert.equal(active(d).index, BLOCK.PREP);
    assert.equal(q.blockList(d.state, d.now.wall)[BLOCK.GAME_1].overdue, true);
  });

  it('im Spielblock kein Countdown, aber Zeit bis zum nächsten Block', () => {
    const d = loaded(11, 20);
    assert.equal(q.clockCountdown(d.state, d.now.wall), null);
    const timing = q.nextBlockTiming(d.state, d.now.wall);
    assert.equal(timing.name, 'Pause');
    assert.equal(timing.remainingMs, 19 * MIN);
  });

  it('beim letzten Block: Turnierende', () => {
    const d = loaded(13, 20);
    const timing = q.nextBlockTiming(d.state, d.now.wall);
    assert.equal(timing.name, null);
    assert.equal(timing.plannedStartMs, wallAt(13, 32));
    assert.equal(timing.remainingMs, 12 * MIN);
  });

  it('der Countdown folgt der Systemuhr', () => {
    const d = loaded(11, 0).shiftWall(10 * MIN).advance(SEC);
    assert.equal(q.clockCountdown(d.state, d.now.wall).remainingMs, 5 * MIN - SEC);
  });
});

describe('Zeitplanabweichung (6.2)', () => {
  it('Spiel wartet auf den Pfiff: Prognose wächst mit', () => {
    const d = loaded(11, 15);
    assert.deepEqual(q.scheduleDeviation(d.state, now(d)), { deviationMs: 0, forecast: true });
    d.advance(2 * MIN);
    assert.deepEqual(q.scheduleDeviation(d.state, now(d)), { deviationMs: 2 * MIN, forecast: true });
  });

  it('laufendes Spiel: keine Prognose; ein verkürztes Spiel holt auf', () => {
    const d = loaded(11, 17).dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN }).dispatch(E.GAME_START);
    const deviation = q.scheduleDeviation(d.state, now(d));
    assert.equal(deviation.forecast, false);
    assert.equal(deviation.deviationMs, -2 * MIN);
  });

  it('pausiertes Spiel ist wieder eine Prognose', () => {
    const d = loaded(11, 15).dispatch(E.GAME_START).advance(MIN).dispatch(E.GAME_PAUSE);
    assert.equal(q.scheduleDeviation(d.state, now(d)).forecast, true);
  });

  it('Uhrzeitblock: null, solange der Countdown läuft, danach die Überfälligkeit', () => {
    const d = loaded(11, 0);
    assert.deepEqual(q.scheduleDeviation(d.state, now(d)), { deviationMs: 0, forecast: false });
    d.advance(17 * MIN);
    assert.equal(q.scheduleDeviation(d.state, now(d)).deviationMs, 2 * MIN);
  });
});

describe('Pause anpassen (4.3)', () => {
  const countdownTarget = (d) => q.clockCountdown(d.state, d.now.wall).plannedStartMs;

  it('Folgeblock im Anschluss: +5 min verlängert den aktiven Block, Folgezeiten verschieben sich', () => {
    const d = loaded(11, 0);
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: countdownTarget(d) + 5 * MIN });
    assert.equal(countdownTarget(d), wallAt(11, 20));
    const list = q.blockList(d.state);
    assert.equal(list[BLOCK.PREP].durationMinutes, 80);
    assert.equal(list[BLOCK.GAME_2].plannedStartMs, wallAt(11, 49));
    assert.equal(list[BLOCK.GAME_3].plannedStartMs, wallAt(12, 30), 'feste Uhrzeit bleibt');
  });

  it('Folgeblock mit fester Uhrzeit: diese wird verschoben, die Pause reicht bis dahin', () => {
    const d = loaded(12, 15);
    assert.equal(active(d).index, BLOCK.PAUSE_2);
    assert.equal(q.blockList(d.state)[BLOCK.PAUSE_2].durationMinutes, 22, '12:08 bis 12:30');
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: countdownTarget(d) + 5 * MIN });
    assert.equal(countdownTarget(d), wallAt(12, 35));
    assert.equal(q.tournamentPlan(d.state).blocks[BLOCK.GAME_3].fixedStart, '12:35');
    assert.equal(q.tournamentPlan(d.state).blocks[BLOCK.PAUSE_2].durationMinutes, 20, 'eingetragene Dauer unverändert');
    assert.equal(q.blockList(d.state)[BLOCK.PAUSE_2].durationMinutes, 27);
  });

  it('Ende auf HH:MM setzen und −5 min', () => {
    const d = loaded(11, 0);
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: wallAt(11, 30) });
    assert.equal(countdownTarget(d), wallAt(11, 30));
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: countdownTarget(d) - 5 * MIN });
    assert.equal(countdownTarget(d), wallAt(11, 25));
  });

  it('letzter Block: verschiebt das Turnierende', () => {
    const d = loaded(13, 20);
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: wallAt(13, 40) });
    assert.equal(q.tournamentTimes(d.state).endMs, wallAt(13, 40));
  });

  it('nicht möglich: vor dem Beginn des Blocks, nach Mitternacht, im Spielblock', () => {
    const d = loaded(11, 0);
    assert.match(q.clockBlockEndPreview(d.state, wallAt(10, 0)).error, /vor seinem geplanten Beginn/);
    const late = loaded(13, 20);
    assert.match(q.clockBlockEndPreview(late.state, wallAt(23, 59) + 2 * MIN).error, /180 Minuten|Mitternacht/);
    const game = loaded(11, 20);
    assert.equal(q.clockBlockEndPreview(game.state, wallAt(12, 0)).possible, false);
    game.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: wallAt(12, 0) });
    assert.equal(q.tournamentPlan(game.state).blocks[BLOCK.GAME_1].durationMinutes, 24);
  });

  it('ist eine Korrektur der Turnierkopie, nicht der Plandatei', () => {
    const d = loaded(11, 0);
    assert.equal(q.hasUnsavedCorrections(d.state), false);
    d.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs: wallAt(11, 20) });
    assert.equal(q.hasUnsavedCorrections(d.state), true);
  });
});

describe('Turnierkopie und Plandatei (8.3)', () => {
  it('Datumsanpassung aus der Ladeprüfung gilt nicht als Korrektur und wird nicht gespeichert', () => {
    const file = withStartDate(samplePlan(), '2026-11-14');
    const d = loaded(9, 0, { plan: withStartDate(file, '2026-11-21'), reference: file });
    assert.equal(q.hasUnsavedCorrections(d.state), false);
    d.dispatch(E.CORRECTION_APPLY, { plan: { ...q.tournamentPlan(d.state), name: 'Wintercup' } });
    assert.equal(q.hasUnsavedCorrections(d.state), true);
    const toSave = q.planForSaving(d.state);
    assert.equal(toSave.plannedStart, '2026-11-14T10:00');
    assert.equal(toSave.name, 'Wintercup');
  });

  it('ein in der Plankorrektur geändertes Datum wird gespeichert', () => {
    const d = loaded(9, 0);
    d.dispatch(E.CORRECTION_APPLY, { plan: withStartDate(q.tournamentPlan(d.state), '2026-11-22') });
    assert.equal(q.dateCorrected(d.state), true);
    assert.equal(q.planForSaving(d.state).plannedStart, '2026-11-22T10:00');
  });

  it('fehlende Plandatei: Korrekturen gelten als nicht gespeichert', () => {
    const d = loaded(9, 0, { reference: null });
    assert.equal(q.planFileMissing(d.state), true);
    assert.equal(q.hasUnsavedCorrections(d.state), true);
  });
});

describe('Plankorrektur (8.3)', () => {
  /** Spiel 1 gelaufen und verlassen, aktiv: Pause (11:39–11:44). */
  function midTournament() {
    const d = loaded(11, 15).dispatch(E.GAME_START).advance(MIN).dispatch(E.BLOCK_NEXT);
    return d;
  }
  const check = (d, plan, options) => q.checkCorrection(d.state, plan, options);

  it('Blöcke hinter dem aktiven Block sind frei änderbar, einfügbar, verschiebbar, löschbar', () => {
    const d = midTournament();
    let plan = q.tournamentPlan(d.state);
    plan = edit.updateBlock(plan, BLOCK.GAME_2, { durationMinutes: 20, intervalSeconds: 90 });
    plan = edit.addBlock(plan, 'pause', BLOCK.GAME_2 + 1);
    plan = edit.moveBlock(plan, BLOCK.PENALTY + 1, BLOCK.GAME_3 + 1);
    plan = edit.removeBlock(plan, plan.blocks.length - 1);
    assert.deepEqual(check(d, plan).errors, []);
    d.dispatch(E.CORRECTION_APPLY, { plan });
    assert.equal(q.tournamentPlan(d.state).blocks.length, 8);
    assert.equal(active(d).name, 'Pause');
    assert.equal(q.blockList(d.state)[BLOCK.GAME_1].status, 'interrupted');
  });

  it('der aktive Uhrzeitblock: nur die Dauer ist änderbar', () => {
    const d = midTournament();
    const plan = q.tournamentPlan(d.state);
    assert.deepEqual(check(d, edit.updateBlock(plan, BLOCK.PAUSE_1, { durationMinutes: 10 })).errors, []);
    assert.match(check(d, edit.updateBlock(plan, BLOCK.PAUSE_1, { name: 'Eispause' })).errors[0].message, /nur die Dauer/);
  });

  it('gelaufene Blöcke und der aktive Spielblock sind gesperrt', () => {
    const d = midTournament();
    const plan = q.tournamentPlan(d.state);
    assert.match(check(d, edit.updateBlock(plan, BLOCK.GAME_1, { durationMinutes: 20 })).errors[0].message, /bereits gelaufen/);
    // Die Vorbereitung hatte keinen Durchlauf (Einstieg bei „Spiel 1“) und ist deshalb nicht gesperrt.
    assert.deepEqual(check(d, edit.updateBlock(plan, BLOCK.PREP, { name: 'Aufbau' })).errors, []);

    const game = loaded(11, 20);
    const gamePlan = q.tournamentPlan(game.state);
    assert.match(q.checkCorrection(game.state, edit.updateBlock(gamePlan, BLOCK.GAME_1, { intervalSeconds: 90 })).errors[0].message, /aktiv/);
  });

  it('vor und am aktiven Block nichts einfügen, verschieben oder löschen', () => {
    const d = midTournament();
    const plan = q.tournamentPlan(d.state);
    assert.ok(check(d, edit.addBlock(plan, 'pause', 0)).errors.length > 0);
    assert.ok(check(d, edit.moveBlock(plan, BLOCK.GAME_2, BLOCK.PREP)).errors.length > 0);
  });

  it('Name und Startzeit des Turniers sind änderbar; Mitternacht bleibt ein Fehler', () => {
    const d = midTournament();
    const plan = { ...q.tournamentPlan(d.state), name: 'Neuer Name', plannedStart: '2026-11-21T10:30' };
    assert.deepEqual(check(d, plan).errors, []);
    const withoutFixed = edit.updateBlock(plan, BLOCK.GAME_3, { fixedStart: null });
    assert.match(check(d, { ...withoutFixed, plannedStart: '2026-11-21T21:00' }).errors[0].message, /Mitternacht/);
  });

  it('feste Uhrzeiten auf Nachfrage um denselben Betrag mitverschieben (3.2)', () => {
    const d = midTournament();
    const plan = { ...q.tournamentPlan(d.state), plannedStart: '2026-11-21T10:15' };
    d.dispatch(E.CORRECTION_APPLY, { plan, shiftFixedTimes: true });
    assert.equal(q.tournamentPlan(d.state).blocks[BLOCK.GAME_3].fixedStart, '12:45');

    const other = midTournament();
    other.dispatch(E.CORRECTION_APPLY, { plan, shiftFixedTimes: false });
    assert.equal(q.tournamentPlan(other.state).blocks[BLOCK.GAME_3].fixedStart, '12:30');
  });

  it('zeitliche Konflikte sind nur Warnungen', () => {
    const d = midTournament();
    const plan = edit.updateBlock(q.tournamentPlan(d.state), BLOCK.GAME_3, { fixedStart: '09:00' });
    const result = check(d, plan);
    assert.deepEqual(result.errors, []);
    assert.ok(result.warnings.length > 0);
  });

  it('ein aktiver Spielblock verhindert keine Korrektur späterer Blöcke', () => {
    const d = loaded(12, 40);
    // Spiel 3 aktiv und damit gesperrt; Korrektur eines späteren Blocks bleibt möglich.
    const corrected = edit.updateBlock(q.tournamentPlan(d.state), BLOCK.TEARDOWN, { durationMinutes: 30 });
    assert.deepEqual(check(d, corrected).errors, []);
  });

  it('Übernahme: Spieluhr und Laufzeitvorgabe bleiben, Rückgängig-Frist endet', () => {
    const d = loaded(11, 15).dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN, applyToFollowing: true })
      .dispatch(E.GAME_START).advance(MIN).dispatch(E.BLOCK_NEXT);
    assert.ok(q.undoRemainingMs(d.state, d.mono) > 0);
    d.dispatch(E.CORRECTION_APPLY, { plan: q.tournamentPlan(d.state) });
    assert.equal(q.undoRemainingMs(d.state, d.mono), 0);
    assert.equal(q.runtimeDefaults(d.state).durationMs, 20 * MIN);
    assert.deepEqual(Object.keys(q.correctionContext(d.state).defaultsAffected), ['game-2', 'game-3']);
  });

  it('eine fehlerhafte Korrektur wird nicht übernommen', () => {
    const d = midTournament();
    const before = q.tournamentPlan(d.state);
    d.dispatch(E.CORRECTION_APPLY, { plan: edit.updateBlock(before, BLOCK.GAME_1, { name: 'x' }) });
    assert.deepEqual(q.tournamentPlan(d.state), before);
  });

  it('Übersprungen-Kennzeichnung wird neu bestimmt', () => {
    const d = loaded(9, 0).dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_2 });
    assert.equal(q.blockList(d.state)[BLOCK.GAME_2].status, 'skipped');
    const plan = q.tournamentPlan(d.state);
    d.dispatch(E.CORRECTION_APPLY, { plan });
    assert.equal(q.blockList(d.state)[BLOCK.GAME_2].status, 'skipped');
  });

  it('Korrekturkontext: gesperrte Blöcke und aktiver Uhrzeitblock', () => {
    const ctx = q.correctionContext(midTournament().state);
    assert.deepEqual(ctx.lockedBlockIds, ['game-1']);
    assert.equal(ctx.activeClockBlockId, 'pause-1');
    assert.equal(ctx.activeIndex, BLOCK.PAUSE_1);
  });
});
