// Nachbildung der Capacitor-Plugins für Tests des Android-Adapters. SQLite läuft
// echt (node:sqlite), mit den Eigenheiten des Android-Plugins, auf die sich
// capacitorDatabase.js einstellt. Das echte Plugin wird am Gerät geprüft.

import { DatabaseSync } from 'node:sqlite';

const coded = (message, code) => Object.assign(new Error(message), { code });

export function createFakeSqlite(file = ':memory:') {
  let db = null;
  let connected = false;
  const transaction = (wanted, action) => {
    if (!wanted) return action();
    db.exec('BEGIN');
    try {
      const result = action();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  return {
    async createConnection() {
      if (connected) throw new Error('CreateConnection: Connection turniermanager already exists');
      connected = true;
    },
    async open() { db = new DatabaseSync(file); },
    async closeConnection() {
      if (!connected) throw new Error('No available connection for database turniermanager');
      connected = false;
      db?.close();
      db = null;
    },
    async query({ statement, values }) { return { values: db.prepare(statement).all(...values) }; },
    async run({ statement, values, transaction: wanted }) {
      return { changes: transaction(wanted, () => db.prepare(statement).run(...values)) };
    },
    async execute({ statements, transaction: wanted }) {
      transaction(wanted, () => {
        for (const statement of statements.split(';\n')) {
          if (/journal_mode/i.test(statement)) throw new Error('Execute: Queries can be performed using query only');
          db.exec(statement);
        }
      });
      return { changes: { changes: 0 } };
    },
  };
}

/** `addListener`/`emit` wie bei einem Capacitor-Plugin. */
function createEmitter() {
  const listeners = new Map();
  return {
    emit(name) {
      for (const listener of listeners.get(name) ?? []) listener();
    },
    addListener(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
      return Promise.resolve({ remove: async () => listeners.get(name).delete(listener) });
    },
  };
}

export function createFakePlugins({ sqlite = createFakeSqlite() } = {}) {
  const plans = new Map();
  const userFiles = new Set();
  const filePicks = [];
  const folderPicks = [];
  let folder = null;
  const calls = [];
  const existing = (id) => {
    if (!plans.has(id)) throw coded('Plan nicht gefunden', 'NOT_FOUND');
    return plans.get(id);
  };
  return {
    calls,
    plans,
    pickFile: (fileName, content = '') => filePicks.push({ fileName, content }),
    pickMusicFolder: (name, tracks) => folderPicks.push({ name, tracks }),
    makeMusicFolderUnavailable() { folder.available = false; },
    CapacitorSQLite: sqlite,
    LocalFiles: {
      async listPlans() { return { plans: [...plans].map(([id, content]) => ({ id, content })) }; },
      async readPlan({ id }) { return { content: existing(id) }; },
      async writePlan({ id, content }) {
        if (!id) throw coded('Ungültige Plan-ID', 'INVALID_ARGUMENT');
        plans.set(id, content);
      },
      async removePlan({ id }) { existing(id); plans.delete(id); },
      async appendLog({ line }) { calls.push(['appendLog', line]); },
      async readLog() { return { content: 'Protokoll\n' }; },
    },
    LocalMedia: {
      async chooseMusicFolder() {
        const pick = folderPicks.shift();
        if (!pick) return { status: 'cancelled' };
        folder = { info: { id: `ordner-${pick.name}`, name: pick.name }, tracks: pick.tracks, available: true };
        return { status: 'ok', folder: { ...folder.info } };
      },
      // Capacitor lässt null-Werte weg.
      async getMusicFolder() { return folder ? { folder: { ...folder.info } } : {}; },
      async listTracks() {
        if (folder && !folder.available) throw coded('nicht lesbar', 'FOLDER_UNAVAILABLE');
        return { ids: [...(folder?.tracks ?? [])] };
      },
      async hasTrack({ id }) { return { found: Boolean(folder?.tracks.includes(id)) }; },
      async importUserFile({ kind }) {
        if (!['signal', 'logo'].includes(kind)) throw coded('Unbekannte Dateiart', 'INVALID_ARGUMENT');
        const pick = filePicks.shift();
        if (!pick) return { status: 'cancelled' };
        const id = `${kind}-${userFiles.size}.bin`;
        userFiles.add(id);
        return { status: 'ok', file: { id, name: pick.fileName } };
      },
      async hasUserFile({ id }) { return { found: userFiles.has(id) }; },
    },
    TextDocuments: {
      async openText() {
        const pick = filePicks.shift();
        return pick ? { status: 'ok', ...pick } : { status: 'cancelled' };
      },
      async saveText(options) { calls.push(['saveText', options]); return { status: 'ok' }; },
    },
    AudioOutput: createEmitter(),
    App: {
      async getInfo() { return { version: '1.2.3' }; },
      ...createEmitter(),
    },
    KeepAwake: {
      async keepAwake() { calls.push(['keepAwake']); },
      async allowSleep() { calls.push(['allowSleep']); },
    },
  };
}
