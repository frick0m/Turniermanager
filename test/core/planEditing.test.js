import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as edit from '../../web/core/planEditing.js';
import { normalizePlan, plansEqual, validatePlan, withStartDate } from '../../web/core/plan.js';
import { computeSchedule } from '../../web/core/schedule.js';
import { samplePlan } from '../helpers.js';

describe('Planeditor (8.2)', () => {
  it('neuer Plan: Standardwerte 24 min / 60 s / Endsignal an, Datum, keine Blöcke', () => {
    const plan = edit.createNewPlan('2026-12-05');
    assert.equal(plan.plannedStart, '2026-12-05T10:00');
    assert.equal(plan.defaultGameMinutes, 24);
    assert.equal(plan.defaultIntervalSeconds, 60);
    assert.equal(plan.defaultGameEndSignal, true);
    assert.deepEqual(plan.blocks, []);
    assert.match(validatePlan(plan).errors[0].message, /keine Blöcke/);
  });

  it('neue Spielblöcke übernehmen die Standardwerte und werden fortlaufend benannt', () => {
    let plan = {
      ...edit.createNewPlan('2026-12-05'), defaultGameMinutes: 20, defaultIntervalSeconds: 90, defaultGameEndSignal: false,
    };
    plan = edit.addBlock(plan, 'pause');
    plan = edit.addBlock(plan, 'normal');
    plan = edit.addBlock(plan, 'normal');
    plan = edit.addBlock(plan, 'penalty');
    assert.deepEqual(plan.blocks.map((b) => [b.id, b.name, b.durationMinutes]), [
      ['b1', 'Pause', 5], ['b2', 'Spiel 1', 20], ['b3', 'Spiel 2', 20], ['b4', 'Penaltyschießen', 15],
    ]);
    assert.equal(plan.blocks[1].intervalSeconds, 90);
    assert.equal(plan.blocks[1].endSignal, false, 'Standard-Endsignal gilt nur für Spielblöcke');
    assert.equal(plan.blocks[0].endSignal, true);
    assert.equal('endSignal' in plan.blocks[3], false);
    assert.deepEqual(validatePlan(plan).errors, []);
  });

  it('Block an Position einfügen; IDs bleiben eindeutig', () => {
    const plan = edit.addBlock(samplePlan(), 'pause', 1);
    assert.equal(plan.blocks[1].id, 'b1');
    assert.equal(new Set(plan.blocks.map((b) => b.id)).size, plan.blocks.length);
  });

  it('neue Block-ID folgt auf die höchste; IDs gelöschter Blöcke werden nicht wieder vergeben', () => {
    let plan = edit.createNewPlan('2026-12-05');
    for (let count = 0; count < 3; count += 1) plan = edit.addBlock(plan, 'pause');
    plan = edit.removeBlock(plan, 1);
    assert.deepEqual(plan.blocks.map((b) => b.id), ['b1', 'b3']);
    assert.equal(edit.nextBlockId(plan), 'b4');
  });

  it('„im Anschluss“ statt fester Uhrzeit: die Pause davor behält ihr Ende (3.2)', () => {
    const plan = edit.startAfterPrevious(samplePlan(), 5);
    assert.equal(plan.blocks[5].fixedStart, null);
    assert.equal(plan.blocks[4].durationMinutes, 22, 'abgeleitete Dauer 12:08–12:30 übernommen');
    assert.equal(computeSchedule(plan).blocks[5].startMs, computeSchedule(samplePlan()).blocks[5].startMs);

    const kept = edit.startAfterPrevious(samplePlan(), 5, { keepPrevious: true });
    assert.equal(kept.blocks[4].durationMinutes, 20, 'z. B. gesperrt in der Plankorrektur');

    const afterGame = edit.startAfterPrevious(edit.updateBlock(samplePlan(), 6, { fixedStart: '13:00' }), 6);
    assert.equal(afterGame.blocks[5].durationMinutes, 24, 'Spielblock davor bleibt unverändert');
  });

  it('Umstellen auf „normal“ übernimmt die Standardwerte; typfremde Felder entfallen', () => {
    let plan = { ...samplePlan(), defaultGameMinutes: 20, defaultIntervalSeconds: 45, defaultGameEndSignal: false };
    plan = edit.updateBlock(plan, 0, { type: 'normal' });
    assert.equal(plan.blocks[0].durationMinutes, 20);
    assert.equal(plan.blocks[0].intervalSeconds, 45);
    assert.equal(plan.blocks[0].endSignal, false, 'Endsignal der Pause wird nicht übernommen');

    plan = edit.updateBlock(plan, 1, { type: 'penalty' });
    assert.equal('intervalSeconds' in plan.blocks[1], false);
    assert.equal('endSignal' in plan.blocks[1], false);
    plan = edit.updateBlock(plan, 1, { type: 'pause' });
    assert.equal(plan.blocks[1].endSignal, true);
    assert.deepEqual(validatePlan(plan).errors, []);
  });

  it('duplizieren, verschieben, löschen', () => {
    let plan = edit.duplicateBlock(samplePlan(), 1);
    assert.equal(plan.blocks[2].name, 'Spiel 1');
    assert.notEqual(plan.blocks[2].id, plan.blocks[1].id);
    plan = edit.moveBlock(plan, 2, 0);
    assert.equal(plan.blocks[0].name, 'Spiel 1');
    assert.equal(edit.moveBlock(plan, 0, -1), plan);
    plan = edit.removeBlock(plan, 0);
    assert.equal(plan.blocks.length, samplePlan().blocks.length);
  });

  it('Standardwerte auf alle Spielblöcke anwenden – vorher abweichende auflisten', () => {
    let plan = edit.updateBlock(samplePlan(), 3, { durationMinutes: 20 });
    plan = { ...plan, defaultIntervalSeconds: 90 };
    assert.deepEqual(edit.gameBlocksDifferingFromDefaults(plan).map((b) => b.id), ['game-1', 'game-2', 'game-3']);
    plan = edit.applyDefaultsToGameBlocks(plan);
    assert.deepEqual(edit.gameBlocksDifferingFromDefaults(plan), []);
    assert.equal(plan.blocks[3].durationMinutes, 24);
    assert.equal(plan.blocks[0].durationMinutes, 75);
  });

  it('Standardwerte anwenden: auch das Endsignal, Pausenblöcke bleiben unberührt', () => {
    let plan = edit.updateBlock(samplePlan(), 3, { endSignal: false });
    assert.deepEqual(edit.gameBlocksDifferingFromDefaults(plan).map((b) => b.id), ['game-2']);
    plan = { ...plan, defaultGameEndSignal: false };
    assert.deepEqual(edit.gameBlocksDifferingFromDefaults(plan).map((b) => b.id), ['game-1', 'game-3']);
    plan = edit.applyDefaultsToGameBlocks(plan);
    assert.deepEqual(plan.blocks.filter((b) => b.type === 'normal').map((b) => b.endSignal), [false, false, false]);
    assert.equal(plan.blocks[0].endSignal, undefined);
    assert.equal(plan.blocks[7].endSignal, false);
  });

  it('Plan-ID aus dem Namen: Dateiname ohne verbotene Zeichen, eindeutig', () => {
    assert.equal(edit.suggestPlanId('Herbstturnier 2026', []), 'Herbstturnier 2026');
    assert.equal(edit.suggestPlanId('U11: Halle/Nord?', []), 'U11- Halle-Nord-');
    assert.equal(edit.suggestPlanId('  ', []), 'Turnierplan');
    assert.equal(edit.suggestPlanId('Turnier.', []), 'Turnier');
    assert.equal(edit.suggestPlanId('Cup', ['cup', 'Cup (2)']), 'Cup (3)');
  });

  it('eindeutiger Name beim umbenannten Import', () => {
    assert.equal(edit.uniquePlanName('Cup', ['Liga']), 'Cup');
    assert.equal(edit.uniquePlanName('Cup', ['cup', 'Cup (2)']), 'Cup (3)');
  });
});

describe('Normalisierung und Vergleich (8.3)', () => {
  it('fehlende Felder gelten mit ihren Standardwerten als gleich', () => {
    const explicit = samplePlan();
    explicit.blocks = explicit.blocks.map((b) => ({ ...b, fixedStart: b.fixedStart ?? null }));
    explicit.blocks[0].endSignal = true;
    explicit.blocks[1].endSignal = true;
    explicit.defaultGameEndSignal = true;
    assert.ok(plansEqual(samplePlan(), explicit));
    assert.ok(!plansEqual(samplePlan(), { ...explicit, defaultGameEndSignal: false }));
  });

  it('unbekannte Felder werden beim Normalisieren entfernt', () => {
    const plan = { ...samplePlan(), farbe: 'rot' };
    assert.equal('farbe' in normalizePlan(plan), false);
    assert.ok(plansEqual(plan, samplePlan()));
  });

  it('Änderungen werden erkannt', () => {
    assert.ok(!plansEqual(samplePlan(), withStartDate(samplePlan(), '2026-11-22')));
    assert.ok(!plansEqual(samplePlan(), edit.updateBlock(samplePlan(), 2, { name: 'Eispause' })));
  });
});
