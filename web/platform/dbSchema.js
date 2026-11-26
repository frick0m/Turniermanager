// Datenbankschema für Laufzeitdaten und Geräteeinstellungen (Spezifikation 9,
// 11.5 Nr. 1, Nr. 10). Für alle Plattformen identisch: Electron (node:sqlite)
// und später Android (Capacitor-SQLite) verwenden genau diese Anweisungen.
//
// SQLite dient als Dokumentspeicher: eine Zeile mit dem gesamten Laufzeit-
// zustand als JSON und eine Schlüssel/Wert-Tabelle für Geräteeinstellungen.
// Die Schemaversion steht in `PRAGMA user_version`.

export const DB_SCHEMA_VERSION = 1;

/** Einstellungen beim Öffnen: robust gegen Abstürze, ohne unnötig langsames Schreiben. */
export const DB_PRAGMAS = Object.freeze([
  'PRAGMA journal_mode = WAL',
  'PRAGMA synchronous = NORMAL',
]);

/**
 * Migrationen: Eintrag i hebt das Schema von Version i auf i + 1.
 * Neue Versionen werden nur angehängt, bestehende nie geändert.
 */
export const DB_MIGRATIONS = Object.freeze([
  Object.freeze([
    `CREATE TABLE IF NOT EXISTS runtime_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      saved_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS device_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
  ]),
]);

export const DB_SQL = Object.freeze({
  userVersion: 'PRAGMA user_version',
  setUserVersion: (version) => `PRAGMA user_version = ${Number(version)}`,
  loadRuntime: 'SELECT data FROM runtime_state WHERE id = 1',
  saveRuntime: `INSERT INTO runtime_state (id, data, saved_at) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, saved_at = excluded.saved_at`,
  clearRuntime: 'DELETE FROM runtime_state',
  getSetting: 'SELECT value FROM device_settings WHERE key = ?',
  setSetting: `INSERT INTO device_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  allSettings: 'SELECT key, value FROM device_settings',
});
