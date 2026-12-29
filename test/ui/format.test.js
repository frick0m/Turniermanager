import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { parsePlanDate, parseTimeInput } from '../../web/ui/format.js';

describe('Datums- und Uhrzeiteingabe im Editor (8.3)', () => {
  it('liest das Datum mit Punkten und nur aus Ziffern', () => {
    for (const input of ['29.12.2026', '29122026', '291226', ' 29122026 ', '2026-12-29']) {
      assert.equal(parsePlanDate(input), '2026-12-29', input);
    }
    assert.equal(parsePlanDate('1.2.2027'), '2027-02-01');
    assert.equal(parsePlanDate('01022027'), '2027-02-01');
    assert.equal(parsePlanDate('29022028'), '2028-02-29', 'Schaltjahr');
  });

  it('lehnt unmögliche und mehrdeutige Daten ab', () => {
    for (const input of ['31022026', '29022027', '29120026', '00122026', '29132026', '2912', '2912026', '20261229', '29.122026', '', 'abc']) {
      assert.equal(parsePlanDate(input), null, input);
    }
  });

  it('liest die Uhrzeit mit und ohne Doppelpunkt', () => {
    assert.equal(parseTimeInput('17:30'), '17:30');
    assert.equal(parseTimeInput('1730'), '17:30');
    assert.equal(parseTimeInput('930'), '09:30');
    for (const input of ['2460', '2400', '17', '']) assert.equal(parseTimeInput(input), null, input);
  });
});
