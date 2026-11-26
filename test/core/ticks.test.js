import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { GAP_THRESHOLD_MS, GapKind, classifyTickGap } from '../../web/core/ticks.js';

const at = (mono, wall) => ({ mono, wall });

describe('Takt-Lücken (11.5 Nr. 8)', () => {
  it('ohne vorherigen Takt gibt es keine Lücke', () => {
    assert.equal(classifyTickGap(null, at(0, 0)).kind, GapKind.NONE);
  });

  it('normaler Takt von 50 ms ist keine Lücke', () => {
    const gap = classifyTickGap(at(1000, 5000), at(1050, 5050));
    assert.deepEqual(gap, { kind: GapKind.NONE, monoDelta: 50, wallDelta: 50 });
  });

  it('kleine Abweichungen zwischen realer und monotoner Zeit sind normal', () => {
    assert.equal(classifyTickGap(at(0, 0), at(50, 50 + GAP_THRESHOLD_MS)).kind, GapKind.NONE);
  });

  it('monotone Zeit über 2 s zwischen zwei Takten gilt als Stillstand (Standby/Hintergrund)', () => {
    assert.equal(classifyTickGap(at(0, 0), at(GAP_THRESHOLD_MS + 1, GAP_THRESHOLD_MS + 1)).kind, GapKind.STALL);
    assert.equal(classifyTickGap(at(0, 0), at(GAP_THRESHOLD_MS, GAP_THRESHOLD_MS)).kind, GapKind.NONE);
  });

  it('Sprung der Systemuhr vorwärts oder rückwärts gilt als Uhrzeitsprung', () => {
    assert.equal(classifyTickGap(at(0, 0), at(50, 50 + 3_600_000)).kind, GapKind.WALL_JUMP);
    assert.equal(classifyTickGap(at(0, 3_600_000), at(50, 50)).kind, GapKind.WALL_JUMP);
  });

  it('Stillstand hat Vorrang vor Uhrzeitsprung', () => {
    assert.equal(classifyTickGap(at(0, 0), at(10_000, 100_000)).kind, GapKind.STALL);
  });
});
