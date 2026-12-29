import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createMemoryPlatform } from '../../web/platform/memory.js';
import { MUSIC_SETTINGS_KEY } from '../../web/core/playlist.js';
import { MusicStatus, createMusicController, trackLabel } from '../../web/runtime/musicController.js';

const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakePlayer() {
  const calls = [];
  let pendingStop = null;
  return {
    calls,
    failUrls: new Set(),
    positionMs: 0,
    durationMs: null,
    async start(url) {
      calls.push(['start', url]);
      if (this.failUrls.has(url)) throw new Error('nicht dekodierbar');
    },
    async resume() { calls.push(['resume']); },
    pause() { calls.push(['pause']); },
    stop({ fadeMs = 0 } = {}) {
      calls.push(['stop', fadeMs]);
      if (fadeMs === 0) return Promise.resolve();
      return new Promise((resolve) => { pendingStop = resolve; });
    },
    finishFade() { pendingStop?.(); pendingStop = null; },
    setVolume(volume) { calls.push(['volume', volume]); },
    restartTrack() { calls.push(['restart']); },
    started() { return calls.filter(([c]) => c === 'start').map(([, url]) => decodeURIComponent(url.split('/').pop())); },
  };
}

async function setup({ tracks = ['a.mp3', 'b.mp3', 'c.mp3'], playlist = tracks, settings = {}, readTags = null } = {}) {
  const platform = createMemoryPlatform();
  platform.simulate.pickMusicFolder('Musik', tracks);
  await platform.media.chooseMusicFolder();
  await platform.settings.set(MUSIC_SETTINGS_KEY, { tracks: playlist.map((name) => ({ name })), ...settings });
  const player = fakePlayer();
  const warnings = [];
  const music = createMusicController({ platform, player, onWarning: (message) => warnings.push(message), random: () => 0, readTags });
  await music.load();
  // Memory-URLs enthalten die Titel-ID; für die Prüfung auf Namen abbilden.
  const ids = new Map((await platform.media.listTracks()).map((t) => [t.id, t.name]));
  const names = () => player.calls.filter(([c]) => c === 'start').map(([, url]) => ids.get(decodeURIComponent(url.split('/').pop())));
  return { platform, player, music, warnings, names };
}

describe('Musiksteuerung (7)', () => {
  it('startet nur auf Knopfdruck und spielt danach die Playlist der Reihe nach', async () => {
    const { music, names, player } = await setup();
    assert.equal(music.view().status, MusicStatus.STOPPED);
    assert.deepEqual(player.calls.filter(([c]) => c === 'start'), [], 'kein automatischer Start beim Laden');
    assert.deepEqual(await music.play(), { ok: true });
    await music.handlePlayerEnded();
    await music.handlePlayerEnded();
    assert.deepEqual(names(), ['a.mp3', 'b.mp3', 'c.mp3']);
    await music.handlePlayerEnded();
    assert.equal(music.view().status, MusicStatus.STOPPED, 'ohne Wiederholen Ende nach dem letzten Titel');
  });

  it('nur in Pausenblöcken bzw. ohne Turnier: sonst Hinweis statt Start', async () => {
    const { music, names } = await setup();
    music.setAllowed(false);
    assert.equal((await music.play()).ok, false);
    assert.equal((await music.preview('a.mp3')).ok, false, 'auch Vorhören nicht');
    assert.deepEqual(names(), []);
  });

  it('Umschalten auf ein Spiel blendet aus und stoppt; der nächste Start setzt mit dem nächsten Titel fort', async () => {
    const { music, player, names } = await setup({ settings: { fadeMs: 1500 } });
    await music.play();
    music.setAllowed(false);
    assert.equal(music.view().status, MusicStatus.STOPPING);
    assert.deepEqual(player.calls.at(-1), ['stop', 1500]);
    player.finishFade();
    await settle();
    assert.equal(music.view().status, MusicStatus.STOPPED);
    await music.handlePlayerEnded();
    assert.deepEqual(names(), ['a.mp3'], 'nach dem Stopp kein automatisches Weiterspielen');
    music.setAllowed(true);
    assert.deepEqual(names(), ['a.mp3'], 'kein automatischer Start in der Pause');
    await music.play();
    assert.deepEqual(names(), ['a.mp3', 'b.mp3']);
  });

  it('Ausblenddauer 0 stoppt sofort', async () => {
    const { music, player } = await setup({ settings: { fadeMs: 0 } });
    await music.play();
    await music.stop();
    assert.deepEqual(player.calls.at(-1), ['stop', 0]);
    assert.equal(music.view().status, MusicStatus.STOPPED);
  });

  it('Pause und Weiter setzen denselben Titel fort', async () => {
    const { music, player, names } = await setup();
    await music.play();
    music.pause();
    assert.equal(music.view().status, MusicStatus.PAUSED);
    await music.play();
    assert.deepEqual(player.calls.at(-1), ['resume']);
    assert.deepEqual(names(), ['a.mp3']);
  });

  it('Position bleibt über einen Neustart erhalten (9)', async () => {
    const first = await setup();
    await first.music.play();
    await first.music.handlePlayerEnded();
    const saved = await first.platform.settings.get(MUSIC_SETTINGS_KEY);
    const second = await setup({ settings: { round: saved.round } });
    await second.music.play();
    assert.deepEqual(second.names(), ['c.mp3']);
  });

  it('fehlende und nicht abspielbare Titel werden gekennzeichnet und übersprungen (7.2)', async () => {
    const { music, player, names, warnings } = await setup({ tracks: ['a.mp3', 'c.mp3'], playlist: ['a.mp3', 'b.mp3', 'c.mp3'] });
    assert.equal(music.view().playlist[1].missing, true);
    player.failUrls.add('memory://music/track-1');
    await music.play();
    assert.deepEqual(names(), ['a.mp3', 'c.mp3']);
    assert.equal(music.view().playlist[0].failed, true);
    assert.match(warnings[0], /„a“ kann nicht abgespielt werden/);
  });

  it('Abspielfehler mitten im Titel springt zum nächsten', async () => {
    const { music, names } = await setup();
    await music.play();
    await music.handlePlayerError(new Error('weg'));
    assert.deepEqual(names(), ['a.mp3', 'b.mp3']);
  });

  it('Vorhören verändert die Position der Playlist nicht und endet nach dem Titel', async () => {
    const { music, names } = await setup();
    await music.preview('c.mp3');
    assert.equal(music.view().current.preview, true);
    await music.handlePlayerEnded();
    assert.equal(music.view().status, MusicStatus.STOPPED);
    await music.play();
    assert.deepEqual(names(), ['c.mp3', 'a.mp3']);
  });

  it('Playlist bearbeiten: hinzufügen (auch alle), entfernen, verschieben, Kennzeichnung', async () => {
    const { music } = await setup({ playlist: [] });
    music.addTracks(['b.mp3']);
    assert.deepEqual(music.view().folderTracks.map((t) => t.inPlaylist), [false, true, false]);
    music.addAllTracks();
    assert.deepEqual(music.view().playlist.map((t) => t.name), ['b.mp3', 'a.mp3', 'c.mp3']);
    music.moveTrack(2, 0);
    music.removeTrack(1);
    assert.deepEqual(music.view().playlist.map((t) => t.name), ['c.mp3', 'a.mp3']);
    music.clearPlaylist();
    assert.equal(music.view().summary.count, 0);
    assert.equal((await music.play()).ok, false, 'leere Playlist: Hinweis');
  });

  it('Import ordnet Titel dem Musikordner zu und meldet fehlende', async () => {
    const { music, platform } = await setup({ playlist: ['a.mp3'] });
    platform.simulate.pickFile('pl.json', JSON.stringify({ format: 'turniermanager-playlist', formatVersion: 1, tracks: ['c.mp3', 'x.mp3'] }));
    const parsed = await music.readImport();
    assert.deepEqual(parsed, { ok: true, names: ['c.mp3'], missing: ['x.mp3'] });
    assert.deepEqual(music.view().playlist.map((t) => t.name), ['a.mp3'], 'ersetzt erst nach Bestätigung');
    music.applyImport(parsed.names);
    assert.deepEqual(music.view().playlist.map((t) => t.name), ['c.mp3']);
    await music.exportPlaylist();
    assert.match(platform.simulate.exportedFiles[0].content, /"c\.mp3"/);
  });

  it('Import einer M3U-Datei ordnet Pfade über das Pfadende zu', async () => {
    const { music, platform } = await setup({ playlist: [] });
    platform.simulate.pickFile('liste.m3u', '#EXTM3U\r\nD:\\Musik\\B.MP3\r\nD:\\Musik\\fehlt.mp3\r\n');
    assert.deepEqual(await music.readImport(), { ok: true, names: ['b.mp3'], missing: ['D:\\Musik\\fehlt.mp3'] });
  });

  it('nicht lesbarer Musikordner: Meldung, keine Titel', async () => {
    const platform = createMemoryPlatform();
    platform.simulate.pickMusicFolder('USB', ['a.mp3']);
    await platform.media.chooseMusicFolder();
    platform.simulate.makeMusicFolderUnavailable();
    const warnings = [];
    const music = createMusicController({ platform, player: fakePlayer(), onWarning: (m) => warnings.push(m) });
    await music.load();
    assert.match(music.view().folderProblem, /nicht lesbar/);
    assert.equal(warnings.length, 1);
  });

  it('Lautstärke, Zufall und Wiederholen sind Geräteeinstellungen', async () => {
    const { music, platform, player } = await setup();
    music.setVolume(0.4);
    music.toggleShuffle();
    music.toggleRepeat();
    music.setFadeMs(3000);
    await settle();
    const saved = await platform.settings.get(MUSIC_SETTINGS_KEY);
    assert.deepEqual([saved.volume, saved.shuffle, saved.repeat, saved.fadeMs], [0.4, true, true, 3000]);
    assert.deepEqual(player.calls.filter(([c]) => c === 'volume').at(-1), ['volume', 0.4]);
    assert.ok(music.view().upcoming, 'bei Zufall wird der nächste Titel vorab gezogen und angezeigt');
  });

  it('Anzeigename ohne Dateiendung', () => {
    assert.equal(trackLabel('Pause/Hymne 1.mp3'), 'Pause/Hymne 1');
    assert.equal(trackLabel('ohne'), 'ohne');
  });

  it('Anzeigename aus den Tags: „Interpret – Titel“, nur Titel, sonst Dateiname', () => {
    assert.equal(trackLabel('01.mp3', { artist: 'Band', title: 'Lied' }), 'Band – Lied');
    assert.equal(trackLabel('01.mp3', { title: 'Lied' }), 'Lied');
    assert.equal(trackLabel('01.mp3', { artist: 'Band' }), '01', 'Interpret allein sagt nicht, welcher Titel es ist');
    assert.equal(trackLabel('01.mp3', {}), '01');
  });

  it('Tags werden im Hintergrund gelesen, gespeichert und in Playlist und Vorschau gezeigt', async () => {
    let reads = 0;
    const readTags = async () => { reads += 1; return { artist: 'Band', title: `Lied ${reads}` }; };
    const { music, platform } = await setup({ tracks: ['a.mp3', 'b.wav'], readTags });
    await settle();
    const view = music.view();
    assert.deepEqual(view.playlist.map((t) => t.label), ['Band – Lied 1', 'b'], 'nur MP3');
    assert.equal(view.playlist[0].name, 'a.mp3', 'Kennung bleibt der Dateiname');
    assert.equal(view.upcoming.label, 'Band – Lied 1');
    assert.equal(view.folderTracks[0].label, 'a', 'Ordnerliste zeigt Dateinamen');
    const saved = await platform.settings.get(MUSIC_SETTINGS_KEY);
    assert.deepEqual(saved.tracks[0].tags, { artist: 'Band', title: 'Lied 1' });
    assert.equal(reads, 1);
  });

  it('gespeicherte Tags und Dateien ohne Tag werden nicht erneut gelesen, „Neu einlesen“ schon', async () => {
    let reads = 0;
    const readTags = async () => { reads += 1; return { title: 'Neu' }; };
    const { music } = await setup({
      tracks: ['a.mp3', 'b.mp3'], readTags, settings: { tracks: [{ name: 'a.mp3', tags: { title: 'Alt' } }, { name: 'b.mp3', tags: {} }] },
    });
    await settle();
    assert.equal(reads, 0);
    assert.deepEqual(music.view().playlist.map((t) => t.label), ['Alt', 'b']);
    await music.reloadFolder();
    await settle();
    assert.equal(reads, 2);
    assert.deepEqual(music.view().playlist.map((t) => t.label), ['Neu', 'Neu']);
  });

  it('nicht lesbare Tags: Dateiname, keine Meldung, übrige Titel werden trotzdem gelesen', async () => {
    let reads = 0;
    const readTags = async () => { reads += 1; if (reads === 1) throw new Error('nicht lesbar'); return { title: 'Lied' }; };
    const { music, warnings } = await setup({ tracks: ['a.mp3', 'b.mp3'], readTags });
    await settle();
    assert.deepEqual(music.view().playlist.map((t) => t.label), ['a', 'Lied']);
    assert.deepEqual(warnings, []);
    assert.equal(reads, 2);
  });

  it('während des Lesens hinzugefügte Titel kommen auch an die Reihe', async () => {
    const { music } = await setup({ tracks: ['a.mp3', 'b.mp3'], playlist: ['a.mp3'], readTags: async () => ({ title: 'Lied' }) });
    music.addTracks(['b.mp3']);
    await settle();
    assert.deepEqual(music.view().playlist.map((t) => t.label), ['Lied', 'Lied']);
  });
});
