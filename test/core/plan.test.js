import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { validatePlan } from '../../web/core/plan.js';
import { computeSchedule } from '../../web/core/schedule.js';
import { samplePlan } from '../helpers.js';

const at = (h, m) => new Date(2026, 10, 21, h, m).getTime();

function withBlock(index, changes) {
  const plan = samplePlan();
  plan.blocks[index] = { ...plan.blocks[index], ...changes };
  return plan;
}

function errorMessages(plan) {
  return validatePlan(plan).errors.map((e) => e.message).join('\n');
}

describe('Zeitplan (3.2)', () => {
  it('berechnet Anschluss, feste Uhrzeiten und Turnierende', () => {
    const schedule = computeSchedule(samplePlan());
    const starts = schedule.blocks.map((b) => new Date(b.startMs).toTimeString().slice(0, 5));
    assert.deepEqual(starts, ['10:00', '11:15', '11:39', '11:44', '12:08', '12:30', '12:54', '13:09']);
    assert.equal(schedule.startMs, at(10, 0));
    assert.equal(schedule.endMs, at(13, 32));
  });
});

describe('Planprüfung (8)', () => {
  it('der Beispielplan ist fehlerfrei; Lücke vor „Spiel 3“ ist ein Hinweis', () => {
    const result = validatePlan(samplePlan());
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.equal(result.hints.length, 1);
    assert.equal(result.hints[0].blockId, 'game-3');
    assert.match(result.hints[0].message, /Lücke von 2 min/);
  });

  it('unbekannte Zusatzfelder werden ignoriert', () => {
    const plan = samplePlan();
    plan.extra = 'x';
    plan.blocks[0].farbe = 'blau';
    assert.deepEqual(validatePlan(plan).errors, []);
  });

  it('kein Objekt, keine Blöcke', () => {
    assert.match(errorMessages(null), /kein gültiges Objekt/);
    assert.match(errorMessages([]), /kein gültiges Objekt/);
    assert.match(errorMessages({ ...samplePlan(), blocks: [] }), /keine Blöcke/);
    assert.match(errorMessages({ ...samplePlan(), blocks: undefined }), /keine Blöcke/);
  });

  it('Formatversion, Name, Turnierstart', () => {
    assert.match(errorMessages({ ...samplePlan(), formatVersion: undefined }), /Formatversion fehlt/);
    assert.match(errorMessages({ ...samplePlan(), formatVersion: 2 }), /nicht unterstützt/);
    assert.match(errorMessages({ ...samplePlan(), name: ' ' }), /Name des Turniers/);
    assert.match(errorMessages({ ...samplePlan(), plannedStart: '2026-02-30T10:00' }), /Turnierstart/);
    assert.match(errorMessages({ ...samplePlan(), plannedStart: '21.11.2026 10:00' }), /Turnierstart/);
  });

  it('Standardwerte außerhalb des Bereichs', () => {
    assert.match(errorMessages({ ...samplePlan(), defaultGameMinutes: 0 }), /Standard-Spieldauer/);
    assert.match(errorMessages({ ...samplePlan(), defaultIntervalSeconds: 10 }), /Standard-Reihenzeit/);
    assert.deepEqual(validatePlan({ ...samplePlan(), defaultIntervalSeconds: null }).errors, []);
  });

  it('Block-IDs fehlen oder sind doppelt', () => {
    assert.match(errorMessages(withBlock(1, { id: '' })), /Block-ID fehlt/);
    assert.match(errorMessages(withBlock(1, { id: 'prep' })), /doppelt/);
  });

  it('Pflichtfelder und Blocktyp', () => {
    assert.match(errorMessages(withBlock(1, { name: '' })), /Name fehlt/);
    assert.match(errorMessages(withBlock(1, { type: 'spiel' })), /Blocktyp/);
    assert.match(errorMessages(withBlock(1, { durationMinutes: 0 })), /Dauer/);
    assert.match(errorMessages(withBlock(1, { durationMinutes: 181 })), /Dauer/);
    assert.match(errorMessages(withBlock(1, { durationMinutes: 24.5 })), /Dauer/);
  });

  it('Reihenzeit nur bei Spielblöcken und im Bereich', () => {
    assert.match(errorMessages(withBlock(0, { intervalSeconds: 60 })), /nur bei Spielblöcken/);
    assert.deepEqual(validatePlan(withBlock(0, { intervalSeconds: null })).errors, []);
    assert.match(errorMessages(withBlock(1, { intervalSeconds: 14 })), /Reihenzeit/);
    assert.match(errorMessages(withBlock(1, { intervalSeconds: 301 })), /Reihenzeit/);
  });

  it('Spielblock ohne Reihenzeit ist ein Hinweis', () => {
    const { errors, hints } = validatePlan(withBlock(1, { intervalSeconds: undefined }));
    assert.deepEqual(errors, []);
    assert.ok(hints.some((h) => h.blockId === 'game-1' && /keine Reihenzeit/.test(h.message)));
  });

  it('Endsignal bei Spiel- und Pausenblöcken an oder aus, nicht beim Penaltyblock', () => {
    assert.deepEqual(validatePlan(withBlock(1, { endSignal: false })).errors, []);
    assert.match(errorMessages(withBlock(1, { endSignal: 'ja' })), /an oder aus/);
    assert.match(errorMessages(withBlock(6, { endSignal: false })), /nur bei Spiel- und Pausenblöcken/);
    assert.match(errorMessages(withBlock(0, { endSignal: 'ja' })), /an oder aus/);
  });

  it('Standard-Endsignal der Spielblöcke: an oder aus', () => {
    assert.deepEqual(validatePlan({ ...samplePlan(), defaultGameEndSignal: false }).errors, []);
    assert.match(errorMessages({ ...samplePlan(), defaultGameEndSignal: 1 }), /Standard-Endsignal/);
  });

  it('feste Uhrzeit: gültig, nicht beim ersten Block, nicht vor dem Turnierstart', () => {
    assert.match(errorMessages(withBlock(5, { fixedStart: '25:00' })), /feste Uhrzeit/);
    assert.match(errorMessages(withBlock(0, { fixedStart: '10:00' })), /erste Block/);
    assert.match(errorMessages(withBlock(5, { fixedStart: '09:30' })), /vor dem Turnierstart/);
  });

  it('Überschneidung durch feste Uhrzeit ist eine Warnung', () => {
    const { errors, warnings } = validatePlan(withBlock(5, { fixedStart: '12:20' }));
    assert.deepEqual(errors, []);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0].message, /Überschneidung/);
  });

  it('Turnierende nach Mitternacht ist ein Fehler, genau Mitternacht nicht', () => {
    const late = { ...samplePlan(), plannedStart: '2026-11-21T21:00' };
    late.blocks = late.blocks.map((b) => ({ ...b, fixedStart: undefined }));
    // Dauer gesamt 210 min → Ende 00:30
    assert.match(errorMessages(late), /nach Mitternacht/);

    const exact = { ...late, plannedStart: '2026-11-21T20:30' };
    assert.deepEqual(validatePlan(exact).errors, []);
  });
});
