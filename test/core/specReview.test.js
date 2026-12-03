// Befunde aus dem Abgleich mit Spezifikation 1.5 (Doc/Offene-Punkte.md):
// jeder Test stellt den gemeldeten Ablauf nach.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EventType as E } from '../../web/core/events.js';
import * as q from '../../web/core/queries.js';
import { validatePlan } from '../../web/core/plan.js';
import * as edit from '../../web/core/planEditing.js';
import { BLOCK, MIN, SEC, createDriver, samplePlan } from '../helpers.js';

const wallAt = (h, m) => new Date(2026, 10, 21, h, m).getTime();
const loadAt = (h, m) => createDriver({ wall: wallAt(h, m) }).load();
const mmss = (m, s = 0) => m * MIN + s * SEC;
const kinds = (signals) => signals.map((s) => s.kind);

describe('Plankorrektur: Mitverschieben aus dem Turniertag heraus (3.2, 8.3, 12)', () => {
  it('wird abgelehnt, auch wenn der betroffene Block gesperrt ist; die Anzeige bleibt intakt', () => {
    const d = loadAt(12, 35).dispatch(E.GAME_START).advance(SEC).dispatch(E.BLOCK_NEXT);
    const plan = { ...q.tournamentPlan(d.state), plannedStart: '2026-11-21T22:00' };
    const { errors } = q.checkCorrection(d.state, plan, { shiftFixedTimes: true });
    assert.ok(errors.some((e) => /nicht mehr am Turniertag/.test(e.message)), errors.map((e) => e.message).join(' | '));
    d.dispatch(E.CORRECTION_APPLY, { plan, shiftFixedTimes: true });
    assert.equal(q.tournamentPlan(d.state).blocks[BLOCK.GAME_3].fixedStart, '12:30');
    assert.doesNotThrow(() => q.blockList(d.state, d.now.wall));
  });
});

describe('Zurücksetzen mit den Korrekturen von heute (4.10, 8.3)', () => {
  it('gelingt auch, wenn die Kopie eine feste Uhrzeit vor dem Start enthält (dort nur Warnung)', () => {
    const d = loadAt(9, 0);
    d.dispatch(E.CORRECTION_APPLY, { plan: { ...q.tournamentPlan(d.state), plannedStart: '2026-11-21T13:00' } });
    const source = q.resetSource(d.state, samplePlan(), true);
    assert.equal(source.fromCopy, true);
    assert.equal(validatePlan(source.plan).errors.length, 1, 'als Plandatei fehlerhaft');
    assert.doesNotThrow(() => d.dispatch(E.TOURNAMENT_LOAD, { planId: 'beispiel', ...source }));
    assert.equal(q.tournamentPlan(d.state).plannedStart, '2026-11-21T13:00');
  });

  it('Quelle: Plandatei bzw. Kopie, wenn die Datei fehlt; Datum aus der Korrektur nur mit Kopie', () => {
    const d = loadAt(9, 0);
    d.dispatch(E.CORRECTION_APPLY, { plan: { ...q.tournamentPlan(d.state), plannedStart: '2026-11-22T10:00' } });
    const file = q.resetSource(d.state, samplePlan(), false);
    assert.deepEqual([file.fromCopy, file.dateCorrected, file.plan.plannedStart], [false, false, '2026-11-21T10:00']);
    const missing = q.resetSource(d.state, null, false);
    assert.deepEqual([missing.fromCopy, missing.dateCorrected, missing.reference], [true, true, null]);
  });
});

describe('Laufzeitvorgabe und Plankorrektur (4.12)', () => {
  it('der Block, an dem die Vorgabe hängt, ist nicht löschbar', () => {
    const d = loadAt(11, 0).dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 })
      .dispatch(E.GAME_SET_DURATION, { durationMs: mmss(20), applyToFollowing: true })
      .dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_1 });
    const plan = edit.removeBlock(q.tournamentPlan(d.state), BLOCK.GAME_2);
    const { errors } = q.checkCorrection(d.state, plan);
    assert.match(errors[0].message, /trägt die Laufzeitvorgabe/);
  });
});

describe('Endsignal im Pausenblock nach Plankorrektur (5.7, 8.3)', () => {
  it('wird wieder scharf, wenn die Korrektur einen überfälligen Countdown wieder positiv macht', () => {
    const d = loadAt(11, 14).advance(2 * MIN);
    d.takeSignals();
    const plan = q.tournamentPlan(d.state);
    plan.blocks[BLOCK.PREP].durationMinutes = 80; // Ende 11:20
    d.dispatch(E.CORRECTION_APPLY, { plan }).advance(4 * MIN);
    assert.deepEqual(kinds(d.takeSignals()), ['end']);
  });

  it('auch über die feste Uhrzeit des Folgeblocks, bis zu der die Pause reicht (3.2)', () => {
    const d = loadAt(12, 29).advance(2 * MIN); // Pause 2 bis 12:30, jetzt überfällig
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.PAUSE_2);
    d.takeSignals();
    const plan = q.tournamentPlan(d.state);
    plan.blocks[BLOCK.GAME_3].fixedStart = '12:35';
    d.dispatch(E.CORRECTION_APPLY, { plan }).advance(4 * MIN);
    assert.deepEqual(kinds(d.takeSignals()), ['end']);
  });
});

describe('Pause anpassen meldet neue zeitliche Konflikte (3.2, 8.3)', () => {
  it('Überschneidung erst, wenn die feste Uhrzeit des Folgeblocks vor den Beginn der Pause rückt', () => {
    const d = loadAt(12, 15); // Pause 2 ab 12:08, Folgeblock Spiel 3 fest um 12:30
    const planned = q.clockCountdown(d.state, d.now.wall).plannedStartMs;
    assert.deepEqual(q.clockBlockEndPreview(d.state, planned - 5 * MIN).warnings, [], 'Pause endet einfach früher');
    const preview = q.clockBlockEndPreview(d.state, planned - 25 * MIN);
    assert.equal(preview.possible, true);
    assert.match(preview.warnings[0].message, /Überschneidung/);
  });
});

describe('Sync auf 00:00 (5.4, 5.7)', () => {
  it('nur das Endsignal, kein gleichzeitiger Nachhol-Buzzer', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT)
      .dispatch(E.GAME_SET_DURATION, { durationMs: mmss(1) })
      .dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 57 }) // Marke bei 00:03
      .dispatch(E.GAME_START).advance(56 * SEC); // Restzeit 00:04, Sync rundet auf 00:00
    d.takeSignals();
    d.dispatch(E.SYNC);
    assert.deepEqual(kinds(d.takeSignals()), ['end']);
  });
});

describe('„Übersprungen“ nach einem verworfenen Besuch (4.6)', () => {
  it('entfällt, sobald der Block einen Durchlauf erhält – auch wenn dieser später verworfen wird', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_2 })
      .dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1 })
      .dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_2 });
    assert.equal(q.blockList(d.state)[BLOCK.GAME_1].status, 'planned');
  });
});

describe('Mitternacht (8, 14)', () => {
  it('auch ein Block mittendrin darf nicht nach Mitternacht enden', () => {
    const plan = samplePlan();
    plan.blocks[BLOCK.PAUSE_2] = { ...plan.blocks[BLOCK.PAUSE_2], durationMinutes: 30 };
    plan.blocks[BLOCK.GAME_2] = { ...plan.blocks[BLOCK.GAME_2], fixedStart: '23:50' };
    const messages = validatePlan(plan).errors.map((e) => e.message);
    assert.ok(messages.some((m) => /Block 4 .* endet nach Mitternacht/.test(m)), messages.join(' | '));
  });
});

describe('Korrektur nach oben genau auf eine übersprungene Marke (5.5, Entscheidung A)', () => {
  it('Tippfehler 7:00 statt 17:00, pausiert zurück auf genau 17:00: Buzzer bei „Weiter“', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT).dispatch(E.GAME_START).advance(SEC).dispatch(E.GAME_PAUSE);
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(7) });
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(17) });
    assert.deepEqual(q.nextLineChange(d.state, d.mono), { markMs: mmss(17), inMs: 0 });
    d.dispatch(E.GAME_RESUME).advance(50);
    assert.deepEqual(kinds(d.takeSignals()), ['lineChange']);
  });

  it('bei laufendem Timer genau auf 17:00 zurück: Buzzer sofort', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT).dispatch(E.GAME_START).advance(SEC);
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(7, 10) });
    d.takeSignals();
    d.dispatch(E.REMAINING_SET, { remainingMs: mmss(17) }).advance(50);
    assert.deepEqual(kinds(d.takeSignals()), ['lineChange']);
  });
});
