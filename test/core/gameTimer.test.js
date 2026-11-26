import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as timer from '../../web/core/gameTimer.js';

const { TimerStatus } = timer;
const MIN = 60_000;

describe('Spieluhr (4.8, 4.11, 5.1–5.3)', () => {
  it('neuer Timer: stopped, Restzeit = Spieldauer', () => {
    const t = timer.createTimer(24 * MIN);
    assert.equal(t.status, TimerStatus.STOPPED);
    assert.equal(timer.remainingAt(t, 999_999), 24 * MIN);
  });

  it('Restzeit wird aus Anker abgeleitet; Pause hält sie fest; Weiter setzt fort', () => {
    let t = timer.start(timer.createTimer(24 * MIN), 1000);
    assert.equal(timer.remainingAt(t, 1000 + 10_000), 24 * MIN - 10_000);

    t = timer.pause(t, 1000 + 10_000);
    assert.equal(t.status, TimerStatus.PAUSED);
    assert.equal(timer.remainingAt(t, 1_000_000), 24 * MIN - 10_000);

    t = timer.resume(t, 50_000);
    assert.equal(timer.remainingAt(t, 55_000), 24 * MIN - 15_000);
    assert.equal(timer.elapsedAt(t, 55_000), 15_000);
  });

  it('Start nur aus stopped mit Restzeit > 0; Weiter nur aus paused mit Restzeit > 0', () => {
    const zero = timer.setRemaining(timer.createTimer(MIN), 0, 0);
    assert.equal(timer.start(zero, 0), zero);
    const running = timer.start(timer.createTimer(MIN), 0);
    assert.equal(timer.start(running, 10), running);
    assert.equal(timer.resume(running, 10), running);
    assert.equal(timer.pause(timer.createTimer(MIN), 10).status, TimerStatus.STOPPED);
  });

  it('erreicht 00:00 → finished, läuft nicht negativ, aktive Laufzeit exakt', () => {
    const running = timer.start(timer.createTimer(MIN), 0);
    assert.equal(timer.advance(running, 59_999).reachedZero, false);
    const { timer: done, reachedZero } = timer.advance(running, 60_040);
    assert.equal(reachedZero, true);
    assert.equal(done.status, TimerStatus.FINISHED);
    assert.equal(done.remainingMs, 0);
    assert.equal(done.elapsedMs, MIN);
    assert.equal(timer.remainingAt(running, 70_000), 0);
  });

  describe('Zeitkorrektur (5.2)', () => {
    it('relativ, begrenzt bei 00:00, in allen Status', () => {
      const stopped = timer.adjustBy(timer.createTimer(MIN), -90_000, 0);
      assert.equal(stopped.status, TimerStatus.STOPPED);
      assert.equal(stopped.remainingMs, 0);

      const plus = timer.adjustBy(timer.createTimer(MIN), 30_000, 0);
      assert.equal(plus.remainingMs, 90_000);
    });

    it('stopped bleibt stopped, auch bei 00:00', () => {
      const t = timer.setRemaining(timer.createTimer(MIN), 0, 0);
      assert.equal(t.status, TimerStatus.STOPPED);
    });

    it('bei laufendem Timer gilt der Wert ab dem Zeitpunkt der Korrektur', () => {
      let t = timer.start(timer.createTimer(24 * MIN), 0);
      t = timer.setRemaining(t, 17 * MIN + 30_000, 5000);
      assert.equal(t.status, TimerStatus.RUNNING);
      assert.equal(timer.remainingAt(t, 5000), 17 * MIN + 30_000);
      assert.equal(timer.remainingAt(t, 6000), 17 * MIN + 29_000);
      assert.equal(timer.elapsedAt(t, 6000), 6000);
    });

    it('running oder paused auf 00:00 → finished', () => {
      const running = timer.start(timer.createTimer(MIN), 0);
      const fromRunning = timer.setRemaining(running, 0, 10_000);
      assert.equal(fromRunning.status, TimerStatus.FINISHED);
      assert.equal(fromRunning.remainingMs, 0);
      assert.equal(fromRunning.elapsedMs, 10_000);

      const paused = timer.pause(running, 10_000);
      assert.equal(timer.adjustBy(paused, -MIN, 20_000).status, TimerStatus.FINISHED);
    });

    it('finished auf einen positiven Wert → paused', () => {
      const done = timer.advance(timer.start(timer.createTimer(MIN), 0), 61_000).timer;
      const corrected = timer.adjustBy(done, 10_000, 70_000);
      assert.equal(corrected.status, TimerStatus.PAUSED);
      assert.equal(corrected.remainingMs, 10_000);
      assert.equal(timer.setRemaining(done, 0, 70_000).status, TimerStatus.FINISHED);
    });

    it('Obergrenze 180:00', () => {
      assert.equal(timer.adjustBy(timer.createTimer(180 * MIN), 30_000, 0).remainingMs, 180 * MIN);
    });
  });

  describe('Sync (5.3)', () => {
    it('nur bei laufendem Timer; setzt exakt auf den nächsten 10-Sekunden-Wert', () => {
      const stopped = timer.createTimer(24 * MIN);
      assert.equal(timer.sync(stopped, 0).timer, stopped);

      const running = timer.start(timer.createTimer(24 * MIN), 0);
      // Nach 7,7 s zeigt das Tool 23:52,3; die Tafel springt gerade auf 23:50.
      const { timer: synced, reachedZero } = timer.sync(running, 7_700);
      assert.equal(reachedZero, false);
      assert.equal(timer.remainingAt(synced, 7_700), 23 * MIN + 50_000);
      assert.equal(synced.status, TimerStatus.RUNNING);
    });

    it('Sync auf 00:00 → finished und gilt als Erreichen von 00:00', () => {
      const running = timer.start(timer.createTimer(MIN), 0);
      const { timer: synced, reachedZero } = timer.sync(running, 56_000);
      assert.equal(reachedZero, true);
      assert.equal(synced.status, TimerStatus.FINISHED);
    });
  });

  it('Weitermachen übernimmt Restzeit und Laufzeit: paused bzw. finished bei 00:00', () => {
    const paused = timer.pause(timer.start(timer.createTimer(MIN), 0), 20_000);
    assert.deepEqual(timer.continueFrom(paused), { status: TimerStatus.PAUSED, remainingMs: 40_000, elapsedMs: 20_000, anchorMono: null });
    const done = timer.advance(timer.start(timer.createTimer(MIN), 0), 60_000).timer;
    assert.equal(timer.continueFrom(done).status, TimerStatus.FINISHED);
  });
});
