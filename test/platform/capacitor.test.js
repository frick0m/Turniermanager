// Vertragstest der Capacitor-Implementierung mit nachgebildeten Plugins. Die
// echten Plugins werden am Gerät geprüft (Doc/Android.md).

import { after, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createCapacitorPlatform } from '../../web/platform/capacitor.js';
import { LifecycleEvent, PlatformErrorCode } from '../../web/platform/contract.js';
import { DB_SCHEMA_VERSION } from '../../web/platform/dbSchema.js';
import { createFakePlugins, createFakeSqlite } from './capacitorFake.js';
import { defineContractTests } from './contract.js';

const root = mkdtempSync(path.join(tmpdir(), 'tm-cap-'));
after(() => rmSync(root, { recursive: true, force: true }));

function createSubject() {
  const plugins = createFakePlugins();
  const pluginEvents = { [LifecycleEvent.BACKGROUND]: 'pause', [LifecycleEvent.FOREGROUND]: 'resume' };
  return {
    plugins,
    platform: createCapacitorPlatform(plugins),
    controls: { emitLifecycle: (event) => plugins.emit(pluginEvents[event]) },
  };
}

defineContractTests('capacitor', createSubject, {
  lifecycle: [LifecycleEvent.BACKGROUND, LifecycleEvent.FOREGROUND],
  // Folgt mit Schritt 3 (Doc/Android.md): Dateidialoge, Musikordner, Audio-Ausgabegerät.
  skip: [
    'liefert beim Import den rohen Dateiinhalt oder cancelled',
    'exportiert vorhandene Pläne',
    'hat anfangs keinen Musikordner und keine Titel',
    'listet die Titel des gewählten Ordners und liefert abspielbare URLs',
    'meldet FOLDER_UNAVAILABLE, wenn der Ordner nicht mehr lesbar ist',
    'übernimmt eigene Dateien für Signal und Logo',
    'exportiert und importiert Playlists als Text',
    'meldet Wechsel des Audio-Ausgabegeräts bis zur Abmeldung',
  ],
});

const withCode = (code) => (error) => error.name === 'PlatformError' && error.code === code;

it('capacitor: Dateidialoge melden, dass sie noch fehlen, Musik ist leer', async () => {
  const { platform } = createSubject();
  await assert.rejects(platform.plans.importFile(), withCode(PlatformErrorCode.UNAVAILABLE));
  await assert.rejects(platform.media.chooseMusicFolder(), withCode(PlatformErrorCode.UNAVAILABLE));
  assert.equal(await platform.media.getMusicFolder(), null);
  assert.deepEqual(await platform.media.listTracks(), []);
});

it('capacitor: kaputte Plandatei steht mit ihrer ID in der Liste und ist UNREADABLE', async () => {
  const { platform, plugins } = createSubject();
  plugins.plans.set('kaputt', '{');
  assert.deepEqual(await platform.plans.list(), [{ id: 'kaputt', name: 'kaputt' }]);
  await assert.rejects(platform.plans.read('kaputt'), withCode(PlatformErrorCode.UNREADABLE));
});

it('capacitor: Protokollzeilen und Wachhalten gehen an die Plugins', async () => {
  const { platform, plugins } = createSubject();
  await platform.system.logError({ source: 'app', message: 'bereit', level: 'info', stack: 'x' });
  await platform.system.logError({ source: 'ui', message: 'kaputt', stack: 'zeile' });
  await platform.system.setKeepAwake(true);
  await platform.system.setKeepAwake(false);
  assert.deepEqual(plugins.calls, [
    ['appendLog', '[info] [app] bereit'], ['appendLog', '[error] [ui] kaputt | zeile'], ['keepAwake'], ['allowSleep'],
  ]);
});

it('capacitor: Stand und Einstellungen überdauern Neuladen der Seite und Neustart', async () => {
  const file = path.join(root, 'neustart.sqlite');
  const sqlite = createFakeSqlite(file);
  const first = createCapacitorPlatform(createFakePlugins({ sqlite }));
  await first.runtime.save({ savedAt: 1 });
  await first.runtime.save({ savedAt: 2 });
  await first.settings.set('signals', { volume: 0.5 });

  // Gleiche Verbindung noch offen (Seite neu geladen)
  const reloaded = createCapacitorPlatform(createFakePlugins({ sqlite }));
  assert.deepEqual(await reloaded.runtime.load(), { savedAt: 2 });
  await reloaded.runtime.clear();
  await sqlite.closeConnection();

  const restartedSqlite = createFakeSqlite(file);
  const restarted = createCapacitorPlatform(createFakePlugins({ sqlite: restartedSqlite }));
  assert.equal(await restarted.runtime.load(), null);
  assert.deepEqual(await restarted.settings.getAll(), { signals: { volume: 0.5 } });
  await restartedSqlite.closeConnection();

  const raw = new DatabaseSync(file);
  assert.equal(raw.prepare('PRAGMA user_version').get().user_version, DB_SCHEMA_VERSION);
  raw.close();
});

it('capacitor: Daten einer neueren Programmversion werden weder gelesen noch geschrieben', async () => {
  const file = path.join(root, 'neuer.sqlite');
  const raw = new DatabaseSync(file);
  raw.exec(`PRAGMA user_version = ${DB_SCHEMA_VERSION + 1}`);
  raw.close();
  const sqlite = createFakeSqlite(file);
  const platform = createCapacitorPlatform(createFakePlugins({ sqlite }));
  await assert.rejects(platform.runtime.load(), withCode(PlatformErrorCode.NEWER_VERSION));
  await assert.rejects(platform.runtime.save({}), withCode(PlatformErrorCode.NEWER_VERSION));
  await sqlite.closeConnection();
  const check = new DatabaseSync(file);
  assert.deepEqual(check.prepare('SELECT name FROM sqlite_master').all(), []);
  check.close();
});

it('capacitor: Datenbank lässt sich nicht öffnen → UNAVAILABLE, Pläne gehen weiter', async () => {
  const sqlite = { ...createFakeSqlite(), open: async () => { throw new Error('gesperrt'); } };
  const platform = createCapacitorPlatform(createFakePlugins({ sqlite }));
  await assert.rejects(platform.runtime.load(), withCode(PlatformErrorCode.UNAVAILABLE));
  await assert.rejects(platform.settings.get('x'), withCode(PlatformErrorCode.UNAVAILABLE));
  assert.deepEqual(await platform.plans.list(), []);
});
