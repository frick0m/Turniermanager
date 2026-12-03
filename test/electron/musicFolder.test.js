// Musikordner des Hauptprozesses gegen echte Dateien (Spezifikation 7.1, 11.2).

import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  MAX_PLAYLIST_FILE_BYTES, PLAYLIST_IMPORT_FILTER, createMusicFolderStore, openTrackResponse, parseRangeHeader, trackSegments,
} from '../../electron/musicFolder.js';
import { isMusicRequest, musicTrackIdFromUrl } from '../../electron/app-protocol.js';

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function setup(files = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'tm-music-'));
  roots.push(root);
  const folder = path.join(root, 'Musik');
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(folder, ...name.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  mkdirSync(folder, { recursive: true });
  const openQueue = [];
  const store = createMusicFolderStore(path.join(root, 'musikordner.json'), {
    showOpenDialog: async () => openQueue.shift() ?? { canceled: true, filePaths: [] },
    showSaveDialog: async () => ({ canceled: false, filePath: path.join(root, 'export.json') }),
  });
  return {
    root, folder, store, openQueue,
    async choose() {
      openQueue.push({ canceled: false, filePaths: [folder] });
      return store.chooseMusicFolder();
    },
  };
}

describe('Musikordner (7.1)', () => {
  it('listet Audiodateien auch in Unterordnern, sortiert, ohne andere Dateien', async () => {
    const { store, choose } = setup({
      'Titel 10.mp3': 'x', 'Titel 2.mp3': 'x', 'Pause/Hymne.ogg': 'x', 'cover.jpg': 'x', '.versteckt.mp3': 'x', 'notiz.txt': 'x',
    });
    await choose();
    assert.deepEqual((await store.listTracks()).map((t) => t.id), ['Pause/Hymne.ogg', 'Titel 2.mp3', 'Titel 10.mp3']);
  });

  it('merkt sich den Ordner über einen Neustart (neue Ablage, gleiche Datei)', async () => {
    const { root, choose } = setup({ 'a.mp3': 'x' });
    const chosen = await choose();
    const again = createMusicFolderStore(path.join(root, 'musikordner.json'), { showOpenDialog: async () => ({}), showSaveDialog: async () => ({}) });
    assert.deepEqual(await again.getMusicFolder(), chosen.folder);
    assert.equal(chosen.folder.name, 'Musik');
    assert.equal((await again.listTracks()).length, 1);
  });

  it('liefert URLs nur für vorhandene Audiodateien im Ordner', async () => {
    const { store, choose } = setup({ 'Pause/Hymne 1.mp3': 'x' });
    await choose();
    assert.equal(await store.getTrackUrl('Pause/Hymne 1.mp3'), 'app://local/music/Pause/Hymne%201.mp3');
    for (const bad of ['../geheim.mp3', 'Pause/../../x.mp3', 'C:/x.mp3', '/etc/x.mp3', 'Pause\\Hymne 1.mp3', 'notiz.txt', 'fehlt.mp3', '']) {
      await assert.rejects(store.getTrackUrl(bad), (error) => error.code === 'NOT_FOUND', bad);
    }
  });

  it('folgt keiner Verknüpfung aus dem Ordner heraus', async (t) => {
    const { root, folder, store, choose } = setup({});
    writeFileSync(path.join(root, 'draussen.mp3'), 'x');
    try {
      symlinkSync(path.join(root, 'draussen.mp3'), path.join(folder, 'link.mp3'));
    } catch {
      t.skip('Verknüpfungen sind hier nicht erlaubt (Windows ohne Entwicklermodus)');
      return;
    }
    await choose();
    assert.deepEqual(await store.listTracks(), []);
    assert.equal(await store.trackPath('link.mp3'), null);
  });

  it('meldet FOLDER_UNAVAILABLE, wenn der Ordner fehlt', async () => {
    const { folder, store, choose } = setup({ 'a.mp3': 'x' });
    await choose();
    rmSync(folder, { recursive: true });
    await assert.rejects(store.listTracks(), (error) => error.code === 'FOLDER_UNAVAILABLE');
  });

  it('Playlist-Import lehnt zu große Dateien ab', async () => {
    const { root, store, openQueue } = setup({});
    const big = path.join(root, 'gross.json');
    writeFileSync(big, 'x'.repeat(MAX_PLAYLIST_FILE_BYTES + 1));
    openQueue.push({ canceled: false, filePaths: [big] });
    await assert.rejects(store.importPlaylist(), (error) => error.code === 'INVALID_ARGUMENT');
  });

  it('Playlist-Import bietet auch M3U an und liest UTF-8 (mit BOM) und Windows-1252', async () => {
    assert.deepEqual(PLAYLIST_IMPORT_FILTER[0].extensions, ['json', 'm3u', 'm3u8']);
    const { root, store, openQueue } = setup({});
    const utf8 = path.join(root, 'liste.m3u8');
    writeFileSync(utf8, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('#EXTM3U\r\nÄrger.mp3\r\n', 'utf8')]));
    const legacy = path.join(root, 'alt.m3u');
    writeFileSync(legacy, Buffer.from([...Buffer.from('Gr'), 0xfc, ...Buffer.from('n.mp3\r\n')])); // „Grün.mp3“ in Windows-1252
    openQueue.push({ canceled: false, filePaths: [utf8] }, { canceled: false, filePaths: [legacy] });
    assert.deepEqual(await store.importPlaylist(), { status: 'ok', content: '#EXTM3U\r\nÄrger.mp3\r\n' });
    assert.deepEqual(await store.importPlaylist(), { status: 'ok', content: 'Grün.mp3\r\n' });
  });

  it('prüft Titel-IDs streng', () => {
    assert.deepEqual(trackSegments('a/b.MP3'), ['a', 'b.MP3']);
    for (const bad of ['a//b.mp3', './a.mp3', 'a/..', 'a.exe', 'a\0.mp3', null]) assert.equal(trackSegments(bad), null);
  });
});

describe('Auslieferung über app:// (11.2)', () => {
  it('erkennt Musik-URLs und dekodiert Pfadteile', () => {
    assert.equal(isMusicRequest('app://local/music/a.mp3'), true);
    assert.equal(isMusicRequest('app://local/ui/app.js'), false);
    assert.equal(musicTrackIdFromUrl('app://local/music/Pause/Hymne%201.mp3'), 'Pause/Hymne 1.mp3');
    assert.equal(musicTrackIdFromUrl('app://fremd/music/a.mp3'), null);
  });

  it('wertet Range-Header aus', () => {
    assert.equal(parseRangeHeader(null, 100), null);
    assert.deepEqual(parseRangeHeader('bytes=0-9', 100), { start: 0, end: 9 });
    assert.deepEqual(parseRangeHeader('bytes=90-', 100), { start: 90, end: 99 });
    assert.deepEqual(parseRangeHeader('bytes=-10', 100), { start: 90, end: 99 });
    assert.deepEqual(parseRangeHeader('bytes=50-500', 100), { start: 50, end: 99 });
    for (const bad of ['bytes=100-', 'bytes=5-2', 'bytes=-', 'items=0-1', 'bytes=0-1,4-5']) assert.equal(parseRangeHeader(bad, 100), 'invalid', bad);
  });

  it('liefert Teilbereiche mit 206 und Content-Range', async () => {
    const { folder } = setup({ 'a.mp3': '0123456789' });
    const file = path.join(folder, 'a.mp3');
    const part = await openTrackResponse(file, 'bytes=2-5', 'audio/mpeg');
    assert.equal(part.status, 206);
    assert.equal(part.headers['content-range'], 'bytes 2-5/10');
    assert.equal(part.headers['content-length'], '4');
    const chunks = [];
    for await (const chunk of part.stream) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString(), '2345');
    const whole = await openTrackResponse(file, null, 'audio/mpeg');
    assert.equal(whole.status, 200);
    assert.equal(whole.headers['accept-ranges'], 'bytes');
    whole.stream.destroy();
    assert.equal((await openTrackResponse(file, 'bytes=20-', 'audio/mpeg')).status, 416);
  });
});
