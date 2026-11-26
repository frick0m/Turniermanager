import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createUserFileStore } from '../../electron/userFiles.js';
import { isUserFileRequest, mimeTypeFor, resolveUserFilePath } from '../../electron/app-protocol.js';

const roots = [];
after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });

function setup() {
  const root = mkdtempSync(path.join(tmpdir(), 'tm-files-'));
  roots.push(root);
  const picks = [];
  const store = createUserFileStore(path.join(root, 'dateien'), {
    showOpenDialog: async () => picks.shift() ?? { canceled: true, filePaths: [] },
  }, () => 'abc123');
  return { root, picks, store };
}

describe('Eigene Dateien (5.8, 10.2)', () => {
  it('kopiert die gewählte Datei ins App-Datenverzeichnis', async () => {
    const { root, picks, store } = setup();
    const original = path.join(root, 'Hallen Hupe.WAV');
    writeFileSync(original, 'RIFF-daten');
    picks.push({ canceled: false, filePaths: [original] });

    const result = await store.importUserFile('signal');
    assert.deepEqual(result, { status: 'ok', file: { id: 'signal-abc123.wav', name: 'Hallen Hupe.WAV' } });
    rmSync(original);
    assert.equal(readFileSync(path.join(root, 'dateien', 'signal-abc123.wav'), 'utf8'), 'RIFF-daten', 'Kopie bleibt nach Löschen des Originals');
    assert.equal(await store.getUserFileUrl('signal-abc123.wav'), 'app://local/user-files/signal-abc123.wav');
  });

  it('Abbruch, unbekannte Art und fremde IDs', async () => {
    const { store } = setup();
    assert.deepEqual(await store.importUserFile('logo'), { status: 'cancelled' });
    await assert.rejects(store.importUserFile('video'), (e) => e.code === 'INVALID_ARGUMENT');
    await assert.rejects(store.getUserFileUrl('../geheim.txt'), (e) => e.code === 'NOT_FOUND');
  });
});

describe('Protokoll app:// für eigene Dateien', () => {
  const root = path.resolve('/daten/dateien');

  it('liefert nur Dateien direkt im Ordner der eigenen Dateien', () => {
    assert.equal(resolveUserFilePath(root, 'app://local/user-files/signal-abc.wav'), path.join(root, 'signal-abc.wav'));
    for (const url of [
      'app://local/user-files/../x.wav',
      'app://local/user-files/%2e%2e%2fx.wav',
      'app://local/user-files/unter/x.wav',
      'app://local/user-files/..',
      'app://local/user-files/',
      'app://fremd/user-files/a.wav',
      'app://local/index.html',
    ]) {
      const resolved = resolveUserFilePath(root, url);
      assert.ok(resolved === null || path.dirname(resolved) === root, url);
    }
    assert.equal(resolveUserFilePath(root, 'app://local/user-files/%2e%2e%2fx.wav'), null);
  });

  it('erkennt Anfragen nach eigenen Dateien und liefert Audio-MIME-Typen', () => {
    assert.equal(isUserFileRequest('app://local/user-files/a.wav'), true);
    assert.equal(isUserFileRequest('app://local/ui/app.js'), false);
    assert.equal(mimeTypeFor('a.mp3'), 'audio/mpeg');
    assert.equal(mimeTypeFor('a.wav'), 'audio/wav');
  });
});
