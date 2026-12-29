// SQLite unter Android über das Capacitor-Plugin (Spezifikation 9, 11.5 Nr. 1,
// Nr. 10): gleiches Schema und gleiches Verhalten wie electron/database.js.
//
// Eigenheiten des Plugins:
// - `execute` lehnt Anweisungen ab, die einen Wert liefern (PRAGMA journal_mode);
//   Pragmas laufen deshalb über `query`.
// - `execute` trennt mehrere Anweisungen an „;“ mit Zeilenumbruch und führt sie
//   mit `transaction: true` ganz oder gar nicht aus.
// - Eine Verbindung überlebt das Neuladen der Seite und muss dann erst weg.

import { PlatformError, PlatformErrorCode } from './contract.js';
import {
  DB_MIGRATIONS, DB_PRAGMAS, DB_SCHEMA_VERSION, DB_SQL,
} from './dbSchema.js';

const CONNECTION = Object.freeze({ database: 'turniermanager', readonly: false });

/** @param {object} sqlite Plugin `CapacitorSQLite` */
export function createCapacitorDatabase(sqlite) {
  const query = async (statement, values = []) => (await sqlite.query({ ...CONNECTION, statement, values })).values;
  const execute = (statements) => sqlite.execute({
    ...CONNECTION, statements: `${statements.join(';\n')};`, transaction: true,
  });
  const run = (statement, values) => sqlite.run({
    ...CONNECTION, statement, values, transaction: true, returnMode: 'no',
  });

  /** @returns {Promise<boolean>} false, wenn die Daten von einer neueren Programmversion stammen */
  async function migrate() {
    const [{ user_version: version }] = await query(DB_SQL.userVersion);
    if (version > DB_SCHEMA_VERSION) return false;
    for (let from = version; from < DB_SCHEMA_VERSION; from += 1) {
      await execute([...DB_MIGRATIONS[from], DB_SQL.setUserVersion(from + 1)]);
    }
    return true;
  }

  async function connect() {
    const create = () => sqlite.createConnection({
      ...CONNECTION, encrypted: false, mode: 'no-encryption', version: DB_SCHEMA_VERSION,
    });
    try {
      await create();
    } catch {
      await sqlite.closeConnection({ ...CONNECTION });
      await create();
    }
  }

  async function open() {
    try {
      await connect();
      await sqlite.open({ ...CONNECTION });
      for (const pragma of DB_PRAGMAS) await query(pragma);
      return await migrate();
    } catch (error) {
      throw new PlatformError(PlatformErrorCode.UNAVAILABLE, `Datenbank nicht verfügbar: ${error.message}`);
    }
  }

  let opening = null;
  /** Öffnet die Datenbank beim ersten Zugriff und führt dann die Aktion aus. */
  async function access(what, action) {
    opening ??= open();
    if (!await opening) {
      throw new PlatformError(PlatformErrorCode.NEWER_VERSION,
        'Die gespeicherten Daten stammen von einer neueren Programmversion und werden nicht verändert.');
    }
    try {
      return await action();
    } catch (error) {
      throw new PlatformError(PlatformErrorCode.STORAGE_FAILED, `${what}: ${error.message}`);
    }
  }

  return {
    runtime: {
      load: () => access('Laufzeitstand lesen', async () => {
        const [row] = await query(DB_SQL.loadRuntime);
        return row ? JSON.parse(row.data) : null;
      }),
      save(snapshot) {
        const data = JSON.stringify(snapshot);
        return access('Laufzeitstand speichern', async () => { await run(DB_SQL.saveRuntime, [data, Date.now()]); });
      },
      clear: () => access('Laufzeitstand löschen', async () => { await execute([DB_SQL.clearRuntime]); }),
    },
    settings: {
      get: (key) => access('Einstellung lesen', async () => {
        const [row] = await query(DB_SQL.getSetting, [String(key)]);
        return row ? JSON.parse(row.value) : null;
      }),
      set(key, value) {
        const json = JSON.stringify(value);
        return access('Einstellung speichern', async () => { await run(DB_SQL.setSetting, [String(key), json]); });
      },
      getAll: () => access('Einstellungen lesen', async () => Object.fromEntries(
        (await query(DB_SQL.allSettings)).map((row) => [row.key, JSON.parse(row.value)]),
      )),
    },
  };
}
