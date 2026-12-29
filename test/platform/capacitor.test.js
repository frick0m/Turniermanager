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
    controls: {
      pickFile: plugins.pickFile,
      pickMusicFolder: plugins.pickMusicFolder,
      makeMusicFolderUnavailable: plugins.makeMusicFolderUnavailable,
      emitLifecycle: (event) => plugins.App.emit(pluginEvents[event]),
      emitAudioOutputChange: () => plugins.AudioOutput.emit('change'),
    },
  };
}

defineContractTests('capacitor', createSubject, {
  lifecycle: [LifecycleEvent.BACKGROUND, LifecycleEvent.FOREGROUND],
});

const withCode = (code) => (error) => error.name === 'PlatformError' && error.code === code;

it('capacitor: Titel sind natürlich sortiert, Adressen kodiert und unter dem eigenen Ursprung', async () => {
  const { platform, plugins } = createSubject();
  plugins.pickMusicFolder('Musik', ['Titel 10.mp3', 'Pause/Ä #1?.ogg', 'titel 2.mp3']);
  await platform.media.chooseMusicFolder();
  const ids = (await platform.media.listTracks()).map((track) => track.id);
  assert.deepEqual(ids, ['Pause/Ä #1?.ogg', 'titel 2.mp3', 'Titel 10.mp3']);
  assert.equal(await platform.media.getTrackUrl(ids[0]), '/_music/Pause/%C3%84%20%231%3F.ogg');
});

it('capacitor: Exporte schlagen passende Dateinamen vor', async () => {
  const { platform, plugins } = createSubject();
  await platform.plans.write('Herbst', { name: 'Herbst' });
  await platform.plans.exportFile('Herbst');
  await platform.media.exportPlaylist('[]');
  await platform.system.exportLog();
  assert.deepEqual(plugins.calls.map(([, options]) => options.fileName), ['Herbst.json', 'playlist.json', 'turniermanager-log.txt']);
  assert.deepEqual(JSON.parse(plugins.calls[0][1].content), { name: 'Herbst' });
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
