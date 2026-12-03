import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeSchedule, entryBlockIndex, isPlanForOtherDay, localDateString, minutesToTimeOfDay, timeOfDayToMinutes,
} from '../../web/core/schedule.js';
import { validatePlan } from '../../web/core/plan.js';
import { BLOCK, samplePlan } from '../helpers.js';

const at = (h, m, s = 0) => new Date(2026, 10, 21, h, m, s).getTime();

describe('Einstiegsblock nach Uhrzeit (4.2)', () => {
  const schedule = computeSchedule(samplePlan());

  it('vor dem Turnierstart: erster Block', () => {
    assert.equal(entryBlockIndex(schedule, at(7, 0)), BLOCK.PREP);
  });

  it('während des Turniers: Block, in dessen Zeitraum die Uhrzeit fällt', () => {
    assert.equal(entryBlockIndex(schedule, at(10, 0)), BLOCK.PREP);
    assert.equal(entryBlockIndex(schedule, at(11, 15)), BLOCK.GAME_1);
    assert.equal(entryBlockIndex(schedule, at(11, 50)), BLOCK.GAME_2);
    assert.equal(entryBlockIndex(schedule, at(13, 31, 59)), BLOCK.TEARDOWN);
  });

  it('in einer Lücke: der folgende Block', () => {
    const plan = samplePlan();
    plan.blocks[BLOCK.PENALTY].fixedStart = '13:00'; // Spiel 3 endet 12:54
    assert.equal(entryBlockIndex(computeSchedule(plan), at(12, 57)), BLOCK.PENALTY);
  });

  it('vor einer festen Uhrzeit: die Pause davor, bis zu dieser Uhrzeit (3.2)', () => {
    assert.equal(entryBlockIndex(schedule, at(12, 29)), BLOCK.PAUSE_2);
    assert.equal(entryBlockIndex(schedule, at(12, 30)), BLOCK.GAME_3);
  });

  it('bei Überschneidung: der spätere Block', () => {
    const plan = samplePlan();
    plan.blocks[BLOCK.PENALTY].fixedStart = '12:50'; // Spiel 3 endet 12:54
    assert.equal(entryBlockIndex(computeSchedule(plan), at(12, 52)), BLOCK.PENALTY);
  });

  it('nach dem Turnierende: letzter Block', () => {
    assert.equal(entryBlockIndex(schedule, at(13, 32)), BLOCK.TEARDOWN);
    assert.equal(entryBlockIndex(schedule, at(23, 0)), BLOCK.TEARDOWN);
  });
});

describe('Datums- und Uhrzeithilfen', () => {
  it('lokales Datum und Prüfung auf anderen Tag', () => {
    assert.equal(localDateString(at(0, 0)), '2026-11-21');
    assert.equal(localDateString(at(23, 59)), '2026-11-21');
    assert.equal(isPlanForOtherDay(samplePlan(), at(9, 0)), false);
    assert.equal(isPlanForOtherDay(samplePlan(), at(9, 0) + 86_400_000), true);
  });

  it('Minuten ↔ HH:MM', () => {
    assert.equal(minutesToTimeOfDay(12 * 60 + 35), '12:35');
    assert.equal(minutesToTimeOfDay(-1), null);
    assert.equal(minutesToTimeOfDay(24 * 60), null);
    assert.equal(timeOfDayToMinutes('09:05'), 545);
    assert.equal(timeOfDayToMinutes('9:05'), null);
  });
});

describe('Prüfung im laufenden Turnier (8)', () => {
  it('feste Uhrzeit vor dem Turnierstart ist dort nur eine Warnung', () => {
    const plan = samplePlan();
    plan.blocks[BLOCK.GAME_3].fixedStart = '09:30';
    assert.equal(validatePlan(plan).errors.length, 1);
    const running = validatePlan(plan, { running: true });
    assert.deepEqual(running.errors, []);
    assert.ok(running.warnings.some((w) => /vor dem Turnierstart/.test(w.message)));
  });
});
