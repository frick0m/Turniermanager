import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { DatabaseStatus, openDatabase } from '../../electron/database.js';
import { DB_SCHEMA_VERSION } from '../../web/platform/dbSchema.js';

const roots = [];
const open = [];
after(() => {
  for (const db of open) db.close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function tempFile() {
  const root = mkdtempSync(path.join(tmpdir(), 'tm-db-'));
  roots.push(root);
  return path.join(root, 'turniermanager.sqlite');
}

async function openTracked(file, options) {
  const db = await openDatabase(file, options);
  open.push(db);
  return db;
}

describe('SQLite-Datenbank (9, 11.5 Nr. 1, Nr. 10)', () => {
  it('legt das gemeinsame Schema an: Version, WAL, Tabellen', async () => {
    const file = tempFile();
    const db = await openTracked(file);
    assert.equal(db.status, DatabaseStatus.OK);
    const raw = new DatabaseSync(file);
    assert.equal(raw.prepare('PRAGMA user_version').get().user_version, DB_SCHEMA_VERSION);
    assert.equal(raw.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
    assert.deepEqual(tables, ['device_settings', 'runtime_state']);
    raw.close();
  });

  it('Laufzeitstand und Einstellungen überdauern das Schließen', async () => {
    const file = tempFile();
    const first = await openDatabase(file);
    await first.runtime.save({ schemaVersion: 1, savedAt: 5, tournament: { name: 'x' } });
    await first.settings.set('signals', { volume: 0.5 });
    first.close();

    const second = await openTracked(file);
    assert.deepEqual(await second.runtime.load(), { schemaVersion: 1, savedAt: 5, tournament: { name: 'x' } });
    assert.deepEqual(await second.settings.get('signals'), { volume: 0.5 });
    await second.runtime.clear();
    assert.equal(await second.runtime.load(), null);
    assert.deepEqual(await second.settings.getAll(), { signals: { volume: 0.5 } }, 'Einstellungen bleiben beim Löschen des Turniers');
  });

  it('neuere Programmversion: weder lesen noch schreiben, Daten bleiben unverändert', async () => {
    const file = tempFile();
    const seeded = await openDatabase(file);
    await seeded.runtime.save({ schemaVersion: 1, savedAt: 1, tournament: { name: 'alt' } });
    seeded.close();
    const raw = new DatabaseSync(file);
    raw.exec(`PRAGMA user_version = ${DB_SCHEMA_VERSION + 1}`);
    raw.close();

    const db = await openTracked(file);
    assert.equal(db.status, DatabaseStatus.NEWER_VERSION);
    await assert.rejects(db.runtime.save({ x: 1 }), (e) => e.code === 'NEWER_VERSION');
    await assert.rejects(db.runtime.load(), (e) => e.code === 'NEWER_VERSION');
    await assert.rejects(db.settings.set('a', 1), (e) => e.code === 'NEWER_VERSION');
    db.close();
    open.pop();

    const check = new DatabaseSync(file);
    assert.equal(JSON.parse(check.prepare('SELECT data FROM runtime_state').get().data).tournament.name, 'alt');
    check.close();
  });

  it('ohne node:sqlite: Meldung, nichts wird geschrieben (12)', async () => {
    const db = await openDatabase(tempFile(), { loadSqlite: () => Promise.reject(new Error('No such built-in module')) });
    assert.equal(db.status, DatabaseStatus.UNAVAILABLE);
    assert.match(db.reason, /node:sqlite/);
    await assert.rejects(db.runtime.save({}), (e) => e.code === 'UNAVAILABLE');
    await assert.rejects(db.settings.get('a'), (e) => e.code === 'UNAVAILABLE');
  });
});
