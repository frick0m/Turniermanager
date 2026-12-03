import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as pl from '../../web/core/playlist.js';

const all = () => true;
const NAMES = ['a.mp3', 'b.mp3', 'c.mp3', 'd.mp3'];

function playlist(names = NAMES, options = {}) {
  return { ...pl.addTracks(pl.defaultMusicSettings(), names), ...options };
}

/** Zufall aus einer festen Folge von Werten in [0, 1). */
function sequence(...values) {
  let index = 0;
  return () => values[index++ % values.length];
}

/** Spielt n Titel nacheinander und liefert die Namen. */
function playMany(settings, count, random = Math.random, available = all) {
  const names = [];
  let current = settings;
  for (let i = 0; i < count; i += 1) {
    const result = pl.advance(current, available, random);
    if (!result.name) break;
    names.push(result.name);
    current = result.settings;
  }
  return { names, settings: current };
}

describe('Playlist bearbeiten (7.2)', () => {
  it('fügt Titel hinzu und übergeht bereits enthaltene', () => {
    let settings = pl.addTracks(pl.defaultMusicSettings(), ['a.mp3', 'b.mp3']);
    settings = pl.addTracks(settings, ['b.mp3', 'c.mp3']);
    assert.deepEqual(pl.trackNames(settings), ['a.mp3', 'b.mp3', 'c.mp3']);
    assert.ok(pl.containsTrack(settings, 'c.mp3'));
  });

  it('entfernt, verschiebt und leert', () => {
    let settings = playlist();
    settings = pl.moveTrack(settings, 0, 2);
    assert.deepEqual(pl.trackNames(settings), ['b.mp3', 'c.mp3', 'a.mp3', 'd.mp3']);
    settings = pl.removeTrack(settings, 1);
    assert.deepEqual(pl.trackNames(settings), ['b.mp3', 'a.mp3', 'd.mp3']);
    assert.equal(pl.moveTrack(settings, 0, 5), settings, 'ungültiges Ziel ändert nichts');
    assert.deepEqual(pl.clearTracks(settings).tracks, []);
  });

  it('zeigt Anzahl, Gesamtdauer und noch nicht gespielte Titel', () => {
    let settings = playlist();
    settings = pl.setTrackDuration(settings, 'a.mp3', 120_000);
    settings = pl.setTrackDuration(settings, 'b.mp3', 60_000);
    settings = pl.advance(settings, all, Math.random).settings;
    assert.deepEqual(pl.playlistSummary(settings), { count: 4, durationMs: 180_000, unknownDurations: 2, unplayed: 3 });
  });

  it('normalisiert gespeicherte Daten und verwirft Unbekanntes', () => {
    const settings = pl.normalizeMusicSettings({
      tracks: [{ name: 'a.mp3', durationMs: 1000 }, { name: 'a.mp3' }, { name: '' }, 'x', { name: 'b.mp3', durationMs: -5 }],
      shuffle: true, repeat: 'ja', volume: 7, fadeMs: -1, fremd: 1,
      round: { current: 'zz.mp3', played: ['b.mp3', 'zz.mp3'], upcoming: 'a.mp3' },
    });
    assert.deepEqual(settings, {
      tracks: [{ name: 'a.mp3', durationMs: 1000 }, { name: 'b.mp3' }],
      shuffle: true, repeat: false, volume: 1, fadeMs: 0,
      round: { current: null, played: ['b.mp3'], upcoming: 'a.mp3' },
    });
    assert.deepEqual(pl.normalizeMusicSettings(null), pl.defaultMusicSettings());
  });
});

describe('Wiedergabefolge (7.3)', () => {
  it('spielt der Reihe nach und endet ohne „Wiederholen“ nach dem letzten Titel', () => {
    const { names, settings } = playMany(playlist(), 10);
    assert.deepEqual(names, NAMES);
    assert.equal(pl.upcomingTrack(settings, all), null);
  });

  it('„Wiederholen“ beginnt am Ende von vorn', () => {
    const { names } = playMany(playlist(NAMES, { repeat: true }), 6);
    assert.deepEqual(names, [...NAMES, 'a.mp3', 'b.mp3']);
  });

  it('Fortsetzen: der nächste Start beginnt mit dem Titel nach dem zuletzt gespielten', () => {
    const first = playMany(playlist(), 2);
    // Gespeicherte Einstellung über einen Neustart hinweg
    const restored = pl.normalizeMusicSettings(JSON.parse(JSON.stringify(first.settings)));
    assert.equal(pl.advance(restored, all, Math.random).name, 'c.mp3');
  });

  it('ein manueller Start am Ende ohne „Wiederholen“ beginnt eine neue Runde', () => {
    const { settings } = playMany(playlist(), 4);
    assert.equal(pl.advance(settings, all, Math.random).name, null);
    const restarted = pl.advance(settings, all, Math.random, { startAgain: true });
    assert.equal(restarted.name, 'a.mp3');
    assert.deepEqual(restarted.settings.round.played, ['a.mp3']);
  });

  it('fehlende Titel werden übersprungen (7.2)', () => {
    const available = (name) => name !== 'b.mp3';
    const { names } = playMany(playlist(), 10, Math.random, available);
    assert.deepEqual(names, ['a.mp3', 'c.mp3', 'd.mp3']);
  });

  it('„Von vorn beginnen“ setzt die Position zurück', () => {
    const { settings } = playMany(playlist(), 3);
    assert.equal(pl.advance(pl.resetRound(settings), all, Math.random).name, 'a.mp3');
  });

  it('Zufall: jeder Titel genau einmal, bevor sich einer wiederholt', () => {
    for (let run = 0; run < 20; run += 1) {
      const { names } = playMany(playlist(NAMES, { shuffle: true }), 10);
      assert.equal(names.length, 4, 'ohne Wiederholen endet die Runde');
      assert.deepEqual([...names].sort(), NAMES);
    }
  });

  it('Zufall mit Wiederholen: neu gemischt, der letzte Titel nicht direkt noch einmal', () => {
    for (let run = 0; run < 20; run += 1) {
      const { names } = playMany(playlist(NAMES, { shuffle: true, repeat: true }), 8);
      assert.deepEqual([...names.slice(0, 4)].sort(), NAMES);
      assert.deepEqual([...names.slice(4)].sort(), NAMES);
      assert.notEqual(names[4], names[3]);
    }
  });

  it('Zufall: der angezeigte nächste Titel ist der, der als nächster läuft', () => {
    let settings = playlist(NAMES, { shuffle: true, repeat: true });
    for (let i = 0; i < 12; i += 1) {
      const shown = pl.upcomingTrack(settings, all);
      const result = pl.advance(settings, all, Math.random);
      if (i > 0) assert.equal(result.name, shown, `Schritt ${i}`);
      settings = result.settings;
    }
  });

  it('Zufall: gespielte Titel bleiben über einen Neustart gespielt', () => {
    const first = playMany(playlist(NAMES, { shuffle: true }), 2);
    const restored = pl.normalizeMusicSettings(JSON.parse(JSON.stringify(first.settings)));
    const rest = playMany(restored, 10);
    assert.deepEqual([...first.names, ...rest.names].sort(), NAMES);
  });

  it('ensureUpcoming zieht neu, wenn der gemerkte Titel entfernt wurde', () => {
    let settings = pl.advance(playlist(NAMES, { shuffle: true }), all, sequence(0, 0)).settings;
    const upcoming = settings.round.upcoming;
    settings = pl.removeTrack(settings, pl.trackNames(settings).indexOf(upcoming));
    assert.equal(settings.round.upcoming, null);
    settings = pl.ensureUpcoming(settings, all, sequence(0));
    assert.ok(settings.round.upcoming && settings.round.upcoming !== upcoming);
    assert.equal(pl.upcomingTrack(settings, all), settings.round.upcoming);
  });

  it('„Vorheriger Titel“ geht in der Runde zurück, sonst beginnt der aktuelle von vorn', () => {
    const { settings } = playMany(playlist(), 3);
    const back = pl.previous(settings, all, Math.random);
    assert.equal(back.name, 'b.mp3');
    assert.equal(pl.advance(back.settings, all, Math.random).name, 'c.mp3');
    const single = playMany(playlist(), 1).settings;
    assert.equal(pl.previous(single, all, Math.random).name, 'a.mp3');
  });
});

describe('Export und Import (7.2)', () => {
  it('exportiert Titel relativ zum Musikordner und importiert sie wieder', () => {
    const content = pl.exportPlaylist(playlist(['Pause/a.mp3', 'b.mp3']));
    assert.deepEqual(JSON.parse(content), { format: 'turniermanager-playlist', formatVersion: 1, tracks: ['Pause/a.mp3', 'b.mp3'] });
    const parsed = pl.parsePlaylistImport(content, ['Pause/a.mp3', 'c.mp3']);
    assert.deepEqual(parsed, { ok: true, names: ['Pause/a.mp3'], missing: ['b.mp3'] });
    const replaced = pl.replaceTracks(playMany(playlist(), 2).settings, parsed.names);
    assert.deepEqual(pl.trackNames(replaced), ['Pause/a.mp3']);
    assert.deepEqual(replaced.round.played, []);
  });

  it('lehnt fremde, kaputte und neuere Dateien verständlich ab', () => {
    assert.equal(pl.parsePlaylistImport('{', NAMES).ok, false);
    assert.equal(pl.parsePlaylistImport('["a.mp3"]', NAMES).ok, false);
    const newer = JSON.stringify({ format: 'turniermanager-playlist', formatVersion: 2, tracks: [] });
    assert.match(pl.parsePlaylistImport(newer, NAMES).error, /neueren Programmversion/);
  });

  it('importiert M3U anderer Programme: Reihenfolge der Datei, ohne Doppelte, fehlende wie geschrieben', () => {
    const content = [
      '#EXTM3U',
      '#EXTINF:120,Titel c',
      'D:\\Musik\\c.mp3',
      'D:\\Musik\\fehlt.mp3',
      'A.MP3',
      'D:\\Musik\\c.mp3',
      'D:\\Musik\\fehlt.mp3',
    ].join('\r\n');
    assert.deepEqual(pl.parsePlaylistImport(content, NAMES), { ok: true, names: ['c.mp3', 'a.mp3'], missing: ['D:\\Musik\\fehlt.mp3'] });
  });

  it('M3U ohne Titel wird verständlich abgelehnt', () => {
    assert.deepEqual(pl.parsePlaylistImport('#EXTM3U\r\n#EXTINF:1,x\r\n', NAMES), { ok: false, error: 'Die Datei enthält keine Titel.' });
    assert.equal(pl.parsePlaylistImport('', NAMES).ok, false);
  });
});
