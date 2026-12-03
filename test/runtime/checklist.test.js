import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createMemoryPlatform } from '../../web/platform/memory.js';
import {
  CHECKLIST_SETTINGS_KEY, checklistItemsFor, createChecklist, normalizeChecklistSetting,
} from '../../web/runtime/checklist.js';

async function setup(platform = createMemoryPlatform()) {
  const checklist = createChecklist({ platform });
  await checklist.load();
  return { platform, checklist };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('Einsatz-Checkliste (10.3)', () => {
  it('Punkte je Plattform: Windows-Hinweis am Desktop, Android-Hinweis auf dem Tablet', () => {
    const desktop = checklistItemsFor('electron').map((item) => item.id);
    const android = checklistItemsFor('capacitor').map((item) => item.id);
    assert.ok(desktop.includes('desktop') && !desktop.includes('android'));
    assert.ok(android.includes('android') && !android.includes('desktop'));
    for (const id of ['power', 'audio-cable', 'sound-check', 'music', 'plan', 'sync']) {
      assert.ok(desktop.includes(id) && android.includes(id), id);
    }
  });

  it('wird beim Laden eines Plans angeboten und blockiert nichts', async () => {
    const { checklist } = await setup();
    assert.equal(checklist.view().open, false, 'ohne Turnier nicht automatisch');
    checklist.tournamentChanged('t1');
    assert.equal(checklist.view().open, true);
    checklist.setOpen(false);
    assert.equal(checklist.view().open, false, 'überspringen = einklappen');
  });

  it('Haken-Stand gilt nur für das laufende Turnier und übersteht einen Neustart', async () => {
    const { platform, checklist } = await setup();
    checklist.tournamentChanged('t1');
    checklist.setChecked('power', true);
    checklist.setChecked('sync', true);
    checklist.setChecked('sync', false);
    assert.equal(checklist.view().done, 1);
    await settle();

    // Neustart mit wiederhergestelltem Turnier: gleicher Stand, nicht erneut aufgeklappt.
    const again = (await setup(platform)).checklist;
    again.tournamentChanged('t1');
    assert.equal(again.view().done, 1);
    assert.equal(again.view().open, false);

    // Neues Turnier (Laden oder Zurücksetzen): leere Liste.
    again.tournamentChanged('t2');
    assert.equal(again.view().done, 0);
    assert.equal(again.view().open, true);
  });

  it('automatisches Anbieten je Gerät abschaltbar; erreichbar bleibt sie', async () => {
    const { platform, checklist } = await setup();
    checklist.setAutoShow(false);
    checklist.tournamentChanged('t1');
    assert.equal(checklist.view().open, false);
    checklist.setOpen(true);
    assert.equal(checklist.view().open, true);
    await settle();
    assert.equal((await platform.settings.get(CHECKLIST_SETTINGS_KEY)).autoShow, false);
  });

  it('Turnierende leert den Haken-Stand, ohne die Liste zu öffnen', async () => {
    const { checklist } = await setup();
    checklist.tournamentChanged('t1');
    checklist.setChecked('power', true);
    checklist.setOpen(false);
    checklist.tournamentChanged(null);
    assert.equal(checklist.view().done, 0);
    assert.equal(checklist.view().open, false);
  });

  it('ungültige gespeicherte Werte werden bereinigt', () => {
    assert.deepEqual(normalizeChecklistSetting({ tournamentId: 5, checked: ['power', 'x', 'power'], autoShow: 'nein' }),
      { tournamentId: null, checked: ['power'], autoShow: true });
    assert.deepEqual(normalizeChecklistSetting(null), { tournamentId: null, checked: [], autoShow: true });
  });
});
