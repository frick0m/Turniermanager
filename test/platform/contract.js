// Gemeinsamer Vertragstest der Plattformschnittstelle (Spezifikation 11.5 Nr. 11).
// Jede Implementierung ruft `defineContractTests` mit einer Fabrik auf, die
// eine frische Plattform und Steuerfunktionen für simulierte Benutzer- und
// Systemaktionen liefert.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  LifecycleEvent, PlatformError, PlatformErrorCode, UserFileKind, assertImplementsContract,
} from '../../web/platform/contract.js';

/**
 * @typedef {object} Controls
 * @property {(fileName:string, content?:string) => void} pickFile
 * @property {(name:string, tracks?:string[]) => void} pickMusicFolder
 * @property {() => void} makeMusicFolderUnavailable
 * @property {(event:string) => void} emitLifecycle
 * @property {() => void} emitAudioOutputChange
 */

async function assertPlatformError(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof PlatformError, `PlatformError erwartet, erhalten: ${error}`);
    assert.equal(error.code, code);
    return true;
  });
}

/**
 * @param {string} name
 * @param {() => { platform: object, controls: Controls }} createSubject
 * @param {object} [options]
 * @param {string[]} [options.skip] Titel von Tests, deren Funktion der Implementierung noch fehlt
 * @param {[string, string]} [options.lifecycle] Ereignisse der Plattform: Unterbrechung und Rückkehr
 */
export function defineContractTests(name, createSubject, {
  skip = [], lifecycle: [interrupted, resumed] = [LifecycleEvent.SUSPEND, LifecycleEvent.RESUME],
} = {}) {
  const contractTest = (title, fn) => it(title, { skip: skip.includes(title) && 'noch nicht umgesetzt' }, fn);

  describe(`Plattformvertrag: ${name}`, () => {
    contractTest('besitzt alle Themen und Methoden des Vertrags', () => {
      const { platform } = createSubject();
      assert.doesNotThrow(() => assertImplementsContract(platform));
    });

    describe('plans', () => {
      contractTest('speichert und liest Pläne als Kopie', async () => {
        const { platform } = createSubject();
        const plan = { formatVersion: 1, name: 'Testturnier', blocks: [{ id: 'a' }] };
        await platform.plans.write('test', plan);
        plan.name = 'verändert';

        const read = await platform.plans.read('test');
        assert.equal(read.name, 'Testturnier');
        read.blocks.push({ id: 'b' });
        assert.equal((await platform.plans.read('test')).blocks.length, 1);
      });

      contractTest('listet Pläne mit Namen, ersatzweise mit ID', async () => {
        const { platform } = createSubject();
        await platform.plans.write('mit-name', { name: 'Herbstturnier' });
        await platform.plans.write('ohne-name', { blocks: [] });
        const list = await platform.plans.list();
        assert.deepEqual(
          [...list].sort((a, b) => a.id.localeCompare(b.id)),
          [{ id: 'mit-name', name: 'Herbstturnier' }, { id: 'ohne-name', name: 'ohne-name' }],
        );
      });

      contractTest('überschreibt beim erneuten Schreiben', async () => {
        const { platform } = createSubject();
        await platform.plans.write('p', { name: 'alt' });
        await platform.plans.write('p', { name: 'neu' });
        assert.equal((await platform.plans.read('p')).name, 'neu');
        assert.equal((await platform.plans.list()).length, 1);
      });

      contractTest('lehnt eine leere ID ab', async () => {
        const { platform } = createSubject();
        await assertPlatformError(platform.plans.write('', {}), PlatformErrorCode.INVALID_ARGUMENT);
      });

      contractTest('meldet NOT_FOUND für fehlende Pläne', async () => {
        const { platform } = createSubject();
        await assertPlatformError(platform.plans.read('fehlt'), PlatformErrorCode.NOT_FOUND);
        await assertPlatformError(platform.plans.remove('fehlt'), PlatformErrorCode.NOT_FOUND);
        await assertPlatformError(platform.plans.exportFile('fehlt'), PlatformErrorCode.NOT_FOUND);
      });

      contractTest('löscht Pläne', async () => {
        const { platform } = createSubject();
        await platform.plans.write('p', { name: 'x' });
        await platform.plans.remove('p');
        assert.deepEqual(await platform.plans.list(), []);
      });

      contractTest('liefert beim Import den rohen Dateiinhalt oder cancelled', async () => {
        const { platform, controls } = createSubject();
        assert.deepEqual(await platform.plans.importFile(), { status: 'cancelled' });

        controls.pickFile('turnier.json', '{"name":"Import"}');
        assert.deepEqual(await platform.plans.importFile(), {
          status: 'ok', fileName: 'turnier.json', content: '{"name":"Import"}',
        });
      });

      contractTest('exportiert vorhandene Pläne', async () => {
        const { platform } = createSubject();
        await platform.plans.write('p', { name: 'x' });
        const result = await platform.plans.exportFile('p');
        assert.ok(['ok', 'cancelled'].includes(result.status));
      });
    });

    describe('runtime', () => {
      contractTest('liefert null ohne gespeicherten Zustand', async () => {
        const { platform } = createSubject();
        assert.equal(await platform.runtime.load(), null);
      });

      contractTest('speichert, lädt (als Kopie) und löscht den Zustand', async () => {
        const { platform } = createSubject();
        const snapshot = { schemaVersion: 1, nested: { value: 1 } };
        await platform.runtime.save(snapshot);
        snapshot.nested.value = 2;

        const loaded = await platform.runtime.load();
        assert.deepEqual(loaded, { schemaVersion: 1, nested: { value: 1 } });
        loaded.nested.value = 3;
        assert.equal((await platform.runtime.load()).nested.value, 1);

        await platform.runtime.clear();
        assert.equal(await platform.runtime.load(), null);
      });
    });

    describe('settings', () => {
      contractTest('liefert null für unbekannte Schlüssel', async () => {
        const { platform } = createSubject();
        assert.equal(await platform.settings.get('unbekannt'), null);
      });

      contractTest('speichert Werte als Kopie und liefert alle Einstellungen', async () => {
        const { platform } = createSubject();
        const value = { level: 0.8 };
        await platform.settings.set('signalVolume', value);
        await platform.settings.set('shuffle', true);
        value.level = 0.1;

        assert.deepEqual(await platform.settings.get('signalVolume'), { level: 0.8 });
        assert.deepEqual(await platform.settings.getAll(), { signalVolume: { level: 0.8 }, shuffle: true });
      });
    });

    describe('media', () => {
      contractTest('hat anfangs keinen Musikordner und keine Titel', async () => {
        const { platform } = createSubject();
        assert.equal(await platform.media.getMusicFolder(), null);
        assert.deepEqual(await platform.media.listTracks(), []);
        assert.deepEqual(await platform.media.chooseMusicFolder(), { status: 'cancelled' });
      });

      contractTest('listet die Titel des gewählten Ordners und liefert abspielbare URLs', async () => {
        const { platform, controls } = createSubject();
        controls.pickMusicFolder('Pausenmusik', ['a.mp3', 'b.mp3']);
        const chosen = await platform.media.chooseMusicFolder();
        assert.equal(chosen.status, 'ok');
        assert.equal(chosen.folder.name, 'Pausenmusik');
        assert.deepEqual(await platform.media.getMusicFolder(), chosen.folder);

        const tracks = await platform.media.listTracks();
        assert.deepEqual(tracks.map((t) => t.name), ['a.mp3', 'b.mp3']);
        assert.equal(typeof await platform.media.getTrackUrl(tracks[0].id), 'string');
        await assertPlatformError(platform.media.getTrackUrl('fehlt'), PlatformErrorCode.NOT_FOUND);
      });

      contractTest('meldet FOLDER_UNAVAILABLE, wenn der Ordner nicht mehr lesbar ist', async () => {
        const { platform, controls } = createSubject();
        controls.pickMusicFolder('USB', ['a.mp3']);
        await platform.media.chooseMusicFolder();
        controls.makeMusicFolderUnavailable();
        await assertPlatformError(platform.media.listTracks(), PlatformErrorCode.FOLDER_UNAVAILABLE);
      });

      contractTest('übernimmt eigene Dateien für Signal und Logo', async () => {
        const { platform, controls } = createSubject();
        await assertPlatformError(platform.media.importUserFile('video'), PlatformErrorCode.INVALID_ARGUMENT);
        assert.deepEqual(await platform.media.importUserFile(UserFileKind.SIGNAL), { status: 'cancelled' });

        controls.pickFile('hupe.wav');
        const result = await platform.media.importUserFile(UserFileKind.SIGNAL);
        assert.equal(result.status, 'ok');
        assert.equal(result.file.name, 'hupe.wav');
        assert.equal(typeof await platform.media.getUserFileUrl(result.file.id), 'string');
        await assertPlatformError(platform.media.getUserFileUrl('fehlt'), PlatformErrorCode.NOT_FOUND);
      });

      contractTest('exportiert und importiert Playlists als Text', async () => {
        const { platform, controls } = createSubject();
        await assertPlatformError(platform.media.exportPlaylist({}), PlatformErrorCode.INVALID_ARGUMENT);
        assert.ok(['ok', 'cancelled'].includes((await platform.media.exportPlaylist('[]')).status));

        assert.deepEqual(await platform.media.importPlaylist(), { status: 'cancelled' });
        controls.pickFile('playlist.json', '["a.mp3"]');
        assert.deepEqual(await platform.media.importPlaylist(), { status: 'ok', content: '["a.mp3"]' });
      });
    });

    describe('system', () => {
      contractTest('liefert Version und Plattformname', async () => {
        const { platform } = createSubject();
        const info = await platform.system.getInfo();
        assert.equal(typeof info.appVersion, 'string');
        assert.ok(['memory', 'electron', 'capacitor'].includes(info.platform));
      });

      contractTest('nimmt Fehlerprotokoll und Wachhalten an', async () => {
        const { platform } = createSubject();
        await platform.system.logError({ source: 'test', message: 'Testfehler' });
        await platform.system.setKeepAwake(true);
        await platform.system.setKeepAwake(false);
      });

      contractTest('öffnet den Protokollordner oder meldet, dass es keinen gibt', async () => {
        const { platform } = createSubject();
        const result = await platform.system.openLogFolder();
        assert.ok(['ok', 'unavailable'].includes(result.status), result.status);
      });

      contractTest('meldet Unterbrechung und Rückkehr bis zur Abmeldung', () => {
        const { platform, controls } = createSubject();
        const received = [];
        const unsubscribe = platform.system.onLifecycle((event) => received.push(event));
        controls.emitLifecycle(interrupted);
        controls.emitLifecycle(resumed);
        unsubscribe();
        controls.emitLifecycle(interrupted);
        assert.deepEqual(received, [interrupted, resumed]);
      });

      contractTest('meldet Wechsel des Audio-Ausgabegeräts bis zur Abmeldung', async () => {
        const { platform, controls } = createSubject();
        const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
        let count = 0;
        const unsubscribe = platform.system.onAudioOutputChange(() => { count += 1; });
        controls.emitAudioOutputChange();
        await settle();
        unsubscribe();
        controls.emitAudioOutputChange();
        await settle();
        assert.equal(count, 1);
      });
    });
  });
}
