import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  displayedSeconds, isValidGameDuration, isValidInterval, nearestSyncValue, parseClockInput,
} from '../../web/core/time.js';

describe('Aufrundung der Restzeit wie die Stadionuhr (5.1)', () => {
  it('springt genau bei X,000 s auf X', () => {
    assert.equal(displayedSeconds(23_000), 23);
    assert.equal(displayedSeconds(23_000.5), 24);
    assert.equal(displayedSeconds(22_999), 23);
    assert.equal(displayedSeconds(22_000.001), 23);
  });

  it('zeigt 00:00 erst beim Ablauf und nie negativ', () => {
    assert.equal(displayedSeconds(1), 1);
    assert.equal(displayedSeconds(0), 0);
    assert.equal(displayedSeconds(-500), 0);
  });

  it('verträgt minimale Gleitkomma-Abweichungen', () => {
    assert.equal(displayedSeconds(24_000 - (1000.1 - 1000.1)), 24);
    assert.equal(displayedSeconds(23_000 + 1e-9), 23);
  });
});

describe('Sync-Raster (5.3)', () => {
  it('rundet auf den nächstgelegenen 10-Sekunden-Wert', () => {
    assert.equal(nearestSyncValue(23 * 60_000 + 52_300), 23 * 60_000 + 50_000);
    assert.equal(nearestSyncValue(23 * 60_000 + 45_100), 23 * 60_000 + 50_000);
    assert.equal(nearestSyncValue(23 * 60_000 + 44_900), 23 * 60_000 + 40_000);
    assert.equal(nearestSyncValue(4_900), 0);
  });
});

describe('Zeitfeld-Eingabe', () => {
  it('liest MM:SS', () => {
    assert.equal(parseClockInput('17:30'), 17 * 60_000 + 30_000);
    assert.equal(parseClockInput(' 90:00 '), 90 * 60_000);
    assert.equal(parseClockInput('180:00'), 180 * 60_000);
    assert.equal(parseClockInput('0:05'), 5_000);
  });

  it('liest reine Ziffern: bis zwei als Minuten, sonst die letzten zwei als Sekunden', () => {
    assert.equal(parseClockInput('20'), 20 * 60_000);
    assert.equal(parseClockInput('1730'), 17 * 60_000 + 30_000);
    assert.equal(parseClockInput('130'), 1 * 60_000 + 30_000);
    assert.equal(parseClockInput('18000'), 180 * 60_000);
  });

  it('lehnt Unsinn ab', () => {
    for (const input of ['', 'abc', '17:60', '1790', '17:3', '-5', '1:2:3', '123456']) {
      assert.equal(parseClockInput(input), null, input);
    }
  });
});

describe('Grenzen (4.4, 5.4)', () => {
  it('Spieldauer 1:00 bis 180:00 in ganzen Sekunden', () => {
    assert.ok(isValidGameDuration(60_000));
    assert.ok(isValidGameDuration(180 * 60_000));
    assert.ok(isValidGameDuration(20 * 60_000 + 30_000));
    assert.ok(!isValidGameDuration(59_000));
    assert.ok(!isValidGameDuration(180 * 60_000 + 1000));
    assert.ok(!isValidGameDuration(60_500));
  });

  it('Reihenzeit 15 bis 300 Sekunden oder aus', () => {
    assert.ok(isValidInterval(null));
    assert.ok(isValidInterval(15));
    assert.ok(isValidInterval(300));
    assert.ok(!isValidInterval(14));
    assert.ok(!isValidInterval(301));
    assert.ok(!isValidInterval(60.5));
    assert.ok(!isValidInterval(undefined));
  });
});
