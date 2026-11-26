// Plandatei-Ablage des Hauptprozesses gegen echte Dateien in einem temporären
// Ordner – einmal über den gemeinsamen Vertragstest (über die Electron-
// Implementierung und eine nachgebildete Brücke), dazu eigene Fälle.

import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createPlanStore } from '../../electron/planStore.js';
import { openDatabase } from '../../electron/database.js';
import { createElectronPlatform } from '../../web/platform/electron.js';
import { createMemoryPlatform } from '../../web/platform/memory.js';
import { defineContractTests } from '../platform/contract.js';
import { createFakeBridge } from '../platform/bridgeFake.js';

const roots = [];
// Erst Datenbanken schließen, dann aufräumen: Windows sperrt offene Dateien.
after(async () => {
  for (const stores of openStores) await stores.close();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function createStore() {
  const root = mkdtempSync(path.join(tmpdir(), 'tm-plans-'));
  roots.push(root);
  const openQueue = [];
  const exported = [];
  const store = createPlanStore(path.join(root, 'turnierplaene'), {
    showOpenDialog: async () => openQueue.shift() ?? { canceled: true, filePaths: [] },
    showSaveDialog: async ({ defaultPath }) => {
      const filePath = path.join(root, `export-${defaultPath}`);
      exported.push(filePath);
      return { canceled: false, filePath };
    },
  });
  return {
    root,
    store,
    exported,
    pickFile(name, content = '') {
      const dir = path.join(root, 'import');
      mkdirSync(dir, { recursive: true });
      const file = path.join(dir, name);
      writeFileSync(file, content);
      openQueue.push({ canceled: false, filePaths: [file] });
    },
  };
}

/** Laufzeitdaten und Einstellungen aus einer echten SQLite-Datenbank (verzögert geöffnet). */
function sqliteStores(root) {
  const db = openDatabase(path.join(root, 'turniermanager.sqlite'));
  const lazy = (topic, method) => async (...args) => (await db)[topic][method](...args);
  return {
    runtime: { load: lazy('runtime', 'load'), save: lazy('runtime', 'save'), clear: lazy('runtime', 'clear') },
    settings: { get: lazy('settings', 'get'), set: lazy('settings', 'set'), getAll: lazy('settings', 'getAll') },
    close: async () => (await db).close(),
  };
}

const openStores = [];

defineContractTests('electron mit Plandateien und SQLite', () => {
  const files = createStore();
  const interim = createMemoryPlatform({ platformName: 'electron' });
  const stores = sqliteStores(files.root);
  openStores.push(stores);
  const bridge = createFakeBridge(files.store, interim.media, stores);
  const mediaDevices = new EventTarget();
  return {
    platform: createElectronPlatform(bridge, { interim, mediaDevices }),
    controls: {
      pickFile: (name, content) => {
        files.pickFile(name, content);
        interim.simulate.pickFile(name, content);
      },
      pickMusicFolder: (name, tracks) => interim.simulate.pickMusicFolder(name, tracks),
      makeMusicFolderUnavailable: () => interim.simulate.makeMusicFolderUnavailable(),
      emitLifecycle: (event) => bridge.emitLifecycle(event),
      emitAudioOutputChange: () => mediaDevices.dispatchEvent(new Event('devicechange')),
    },
  };
});

describe('Plandatei-Ablage (8.1)', () => {
  it('speichert lesbares JSON unter <ID>.json, ohne Reste temporärer Dateien', async () => {
    const { root, store } = createStore();
    await store.write('Herbstturnier', { name: 'Herbstturnier', blocks: [] });
    const dir = path.join(root, 'turnierplaene');
    assert.deepEqual(readdirSync(dir), ['Herbstturnier.json']);
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'Herbstturnier.json'), 'utf8')).name, 'Herbstturnier');
  });

  it('Umlaute und Leerzeichen in IDs sind erlaubt, Pfadzeichen nicht', async () => {
    const { store } = createStore();
    await store.write('Pokal Süd (2)', { name: 'Pokal Süd' });
    assert.equal((await store.read('Pokal Süd (2)')).name, 'Pokal Süd');
    for (const id of ['../x', 'a/b', 'a\\b', '', 'C:', 'x.', '..']) {
      await assert.rejects(store.write(id, {}), (e) => e.code === 'INVALID_ARGUMENT', id);
    }
  });

  it('eine kaputte Datei erscheint in der Liste und meldet UNREADABLE beim Lesen', async () => {
    const { root, store } = createStore();
    await store.list();
    writeFileSync(path.join(root, 'turnierplaene', 'kaputt.json'), '{ nicht json');
    assert.deepEqual(await store.list(), [{ id: 'kaputt', name: 'kaputt' }]);
    await assert.rejects(store.read('kaputt'), (e) => e.code === 'UNREADABLE');
  });

  it('Export schreibt den Plan an den gewählten Ort', async () => {
    const { store, exported } = createStore();
    await store.write('cup', { name: 'Cup' });
    assert.deepEqual(await store.exportFile('cup'), { status: 'ok' });
    assert.equal(JSON.parse(readFileSync(exported[0], 'utf8')).name, 'Cup');
  });
});
