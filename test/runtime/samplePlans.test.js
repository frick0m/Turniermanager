import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { validatePlan } from '../../web/core/plan.js';
import { createMemoryPlatform } from '../../web/platform/memory.js';
import { SAMPLE_PLANS, ensureSamplePlans } from '../../web/runtime/samplePlans.js';

const webRoot = new URL('../../web/', import.meta.url);
const fetchFromDisk = async (url) => {
  try {
    const text = await readFile(new URL(url, webRoot), 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
  } catch {
    return { ok: false, json: async () => null };
  }
};

describe('Mitgelieferter Beispielplan (8.1)', () => {
  it('ist fehlerfrei', async () => {
    for (const sample of SAMPLE_PLANS) {
      const plan = await (await fetchFromDisk(sample.url)).json();
      assert.deepEqual(validatePlan(plan).errors, [], sample.url);
    }
  });

  it('wird angelegt, wenn noch keine Pläne vorhanden sind', async () => {
    const platform = createMemoryPlatform();
    assert.equal(await ensureSamplePlans(platform, fetchFromDisk), true);
    assert.deepEqual(await platform.plans.list(), [{ id: 'beispiel', name: 'Beispielturnier' }]);
  });

  it('überschreibt vorhandene Pläne nie', async () => {
    const platform = createMemoryPlatform();
    await platform.plans.write('eigener', { name: 'Mein Turnier' });
    assert.equal(await ensureSamplePlans(platform, fetchFromDisk), false);
    assert.deepEqual(await platform.plans.list(), [{ id: 'eigener', name: 'Mein Turnier' }]);
  });
});
