// SQLite-Anbindung des Hauptprozesses über das eingebaute `node:sqlite`
// (Spezifikation 9, 11.5 Nr. 1, Nr. 2, Nr. 10, 12). Bewusst ohne Electron-Import:
// unter Node testbar.
//
// - Beim Start wird geprüft, ob `node:sqlite` verfügbar ist. Wenn nicht, werden
//   keine Laufzeitdaten geschrieben; jeder Zugriff meldet UNAVAILABLE.
// - Trifft diese Programmversion auf eine Datenbank mit neuerer Schemaversion,
//   schreibt sie nicht und liest keine Laufzeitdaten (NEWER_VERSION).
// - Schreibfehler werden gemeldet; vorhandene Daten werden nie stillschweigend
//   überschrieben (Transaktionen, WAL).

import { PlatformError, PlatformErrorCode } from '../web/platform/contract.js';
import {
  DB_MIGRATIONS, DB_PRAGMAS, DB_SCHEMA_VERSION, DB_SQL,
} from '../web/platform/dbSchema.js';

export const DATABASE_FILE = 'turniermanager.sqlite';

export const DatabaseStatus = Object.freeze({
  OK: 'ok',
  UNAVAILABLE: 'unavailable',
  NEWER_VERSION: 'newerVersion',
});

function migrate(db) {
  const version = db.prepare(DB_SQL.userVersion).get().user_version;
  if (version > DB_SCHEMA_VERSION) return DatabaseStatus.NEWER_VERSION;
  for (let from = version; from < DB_SCHEMA_VERSION; from += 1) {
    db.exec('BEGIN');
    try {
      for (const statement of DB_MIGRATIONS[from]) db.exec(statement);
      db.exec(DB_SQL.setUserVersion(from + 1));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return DatabaseStatus.OK;
}

function unavailableStores(reason) {
  const fail = async () => {
    throw new PlatformError(PlatformErrorCode.UNAVAILABLE, `Datenbank nicht verfügbar: ${reason}`);
  };
  return {
    status: DatabaseStatus.UNAVAILABLE,
    reason,
    runtime: { load: fail, save: fail, clear: fail },
    settings: { get: fail, set: fail, getAll: fail },
    close() {},
  };
}

/**
 * Öffnet bzw. legt die Datenbank an.
 * @param {string} file Pfad der Datenbankdatei
 * @param {{ loadSqlite?: () => Promise<{ DatabaseSync: Function }> }} [options] für Tests
 */
export async function openDatabase(file, { loadSqlite = () => import('node:sqlite') } = {}) {
  let sqlite;
  try {
    sqlite = await loadSqlite();
  } catch (error) {
    return unavailableStores(`node:sqlite fehlt (${error.message})`);
  }

  let db;
  let status;
  try {
    db = new sqlite.DatabaseSync(file);
    for (const pragma of DB_PRAGMAS) db.exec(pragma);
    status = migrate(db);
  } catch (error) {
    try { db?.close(); } catch { /* bereits geschlossen */ }
    return unavailableStores(error.message);
  }

  const newer = status === DatabaseStatus.NEWER_VERSION;
  const refuseIfNewer = () => {
    if (newer) {
      throw new PlatformError(PlatformErrorCode.NEWER_VERSION,
        'Die gespeicherten Daten stammen von einer neueren Programmversion und werden nicht verändert.');
    }
  };
  const guard = (what, fn) => {
    try {
      return fn();
    } catch (error) {
      if (error instanceof PlatformError) throw error;
      throw new PlatformError(PlatformErrorCode.STORAGE_FAILED, `${what}: ${error.message}`);
    }
  };

  let closed = false;
  const statements = newer ? null : {
    loadRuntime: db.prepare(DB_SQL.loadRuntime),
    saveRuntime: db.prepare(DB_SQL.saveRuntime),
    clearRuntime: db.prepare(DB_SQL.clearRuntime),
    getSetting: db.prepare(DB_SQL.getSetting),
    setSetting: db.prepare(DB_SQL.setSetting),
    allSettings: db.prepare(DB_SQL.allSettings),
  };

  return {
    status,
    reason: newer ? 'neuere Schemaversion' : null,
    runtime: {
      async load() {
        refuseIfNewer();
        return guard('Laufzeitstand lesen', () => {
          const row = statements.loadRuntime.get();
          return row ? JSON.parse(row.data) : null;
        });
      },
      async save(snapshot) {
        refuseIfNewer();
        guard('Laufzeitstand speichern', () => {
          statements.saveRuntime.run(JSON.stringify(snapshot), Date.now());
        });
      },
      async clear() {
        refuseIfNewer();
        guard('Laufzeitstand löschen', () => statements.clearRuntime.run());
      },
    },
    settings: {
      async get(key) {
        refuseIfNewer();
        return guard('Einstellung lesen', () => {
          const row = statements.getSetting.get(String(key));
          return row ? JSON.parse(row.value) : null;
        });
      },
      async set(key, value) {
        refuseIfNewer();
        guard('Einstellung speichern', () => statements.setSetting.run(String(key), JSON.stringify(value)));
      },
      async getAll() {
        refuseIfNewer();
        return guard('Einstellungen lesen', () => Object.fromEntries(
          statements.allSettings.all().map((row) => [row.key, JSON.parse(row.value)]),
        ));
      },
    },
    close() {
      if (closed) return;
      closed = true;
      db.close();
    },
  };
}
