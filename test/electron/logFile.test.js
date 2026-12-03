import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createLogFile } from '../../electron/logFile.js';
import { PlatformErrorCode } from '../../web/platform/contract.js';

const roots = [];
after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });

describe('Technisches Protokoll (11.5 Nr. 16)', () => {
  it('schreibt Zeilen mit Zeitstempel, mehrzeilige Meldungen in einer Zeile', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tm-log-'));
    roots.push(root);
    const log = createLogFile(path.join(root, 'logs'), { now: () => new Date('2026-11-26T20:00:00Z') });
    log.append('[info] [signal] erste');
    await log.append('[error] [ui] zwei\nZeilen');
    assert.equal(readFileSync(log.path, 'utf8'),
      '2026-11-26T20:00:00.000Z [info] [signal] erste\n2026-11-26T20:00:00.000Z [error] [ui] zwei ⏎ Zeilen\n');
  });

  it('rotiert ab der Höchstgröße auf zwei Dateien', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tm-log-'));
    roots.push(root);
    const log = createLogFile(root, { maxBytes: 100 });
    for (let i = 0; i < 10; i += 1) log.append(`Zeile ${i} ${'x'.repeat(30)}`);
    await log.append('letzte');
    assert.ok(existsSync(`${log.path}.1`));
    assert.ok(readFileSync(log.path, 'utf8').length < 200);
    assert.match(readFileSync(log.path, 'utf8'), /letzte/);
  });

  it('schreibt Diagnose-Einträge mit Stufe und Quelle', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tm-log-'));
    roots.push(root);
    const log = createLogFile(root, { now: () => new Date('2026-12-03T20:00:00Z') });
    await log.info('app', 'Start');
    assert.equal(readFileSync(log.path, 'utf8'), '2026-12-03T20:00:00.000Z [info] [app] Start\n');
  });

  it('öffnet nur den eigenen Ordner und legt ihn bei Bedarf an', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tm-log-'));
    roots.push(root);
    const directory = path.join(root, 'logs');
    const log = createLogFile(directory);
    const opened = [];
    const result = await log.openFolder(async (folder) => { opened.push(folder); return ''; });
    assert.deepEqual(result, { status: 'ok' });
    assert.deepEqual(opened, [directory]);
    assert.ok(existsSync(directory));
  });

  it('meldet einen Ordner, der sich nicht öffnen lässt', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tm-log-'));
    roots.push(root);
    const log = createLogFile(root);
    await assert.rejects(log.openFolder(async () => 'Kein Dateimanager'), (error) => {
      assert.equal(error.name, 'PlatformError');
      assert.equal(error.code, PlatformErrorCode.FOLDER_UNAVAILABLE);
      assert.equal(error.message, 'Kein Dateimanager');
      return true;
    });
  });
});
