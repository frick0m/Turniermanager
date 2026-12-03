// M3U-Import: Einträge lesen und Titeln des Musikordners zuordnen (Spezifikation 7.2).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createTrackMatcher, m3uEntries } from '../../web/core/m3u.js';

const FOLDER = ['Pause/Titel 1.mp3', 'Pause/Hymne.ogg', 'Einlauf.mp3', 'A/doppelt.mp3', 'B/doppelt.mp3', 'x.mp3', 'Pause/x.mp3', 'Ärger/Öl.mp3'];

describe('M3U-Einträge', () => {
  it('übergeht Kommentare, #EXTINF, Leerzeilen und Web-Adressen; file:// bleibt', () => {
    const content = [
      '#EXTM3U',
      '#EXTINF:183,Band – Titel 1',
      'D:\\Musik\\Pause\\Titel 1.mp3',
      '',
      '   ',
      'http://radio.example/stream.mp3',
      '#EXTINF:-1,Hymne',
      '  Pause/Hymne.ogg  ',
      'file:///D:/Musik/Einlauf.mp3',
    ].join('\r\n');
    assert.deepEqual(m3uEntries(content), ['D:\\Musik\\Pause\\Titel 1.mp3', 'Pause/Hymne.ogg', 'file:///D:/Musik/Einlauf.mp3']);
  });

  it('liest auch Dateien mit LF oder CR als Zeilenende', () => {
    assert.deepEqual(m3uEntries('a.mp3\nb.mp3\rc.mp3'), ['a.mp3', 'b.mp3', 'c.mp3']);
  });
});

describe('Zuordnung zum Musikordner', () => {
  const match = createTrackMatcher(FOLDER);

  it('über das Pfadende, egal wo der Ordner liegt (Windows, Unix, relativ)', () => {
    assert.equal(match('D:\\Musik\\Pause\\Titel 1.mp3'), 'Pause/Titel 1.mp3');
    assert.equal(match('/home/zeitnehmer/Musik/Pause/Hymne.ogg'), 'Pause/Hymne.ogg');
    assert.equal(match('..\\Pause\\Titel 1.mp3'), 'Pause/Titel 1.mp3');
    assert.equal(match('./Einlauf.mp3'), 'Einlauf.mp3');
  });

  it('file://-Adressen werden dekodiert', () => {
    assert.equal(match('file:///D:/Musik/Pause/Titel%201.mp3'), 'Pause/Titel 1.mp3');
    assert.equal(match('file:///D:/Musik/%C3%84rger/%C3%96l.mp3'), 'Ärger/Öl.mp3');
  });

  it('ohne Rücksicht auf Groß- und Kleinschreibung und Unicode-Form der Umlaute', () => {
    assert.equal(match('D:\\MUSIK\\pause\\titel 1.MP3'), 'Pause/Titel 1.mp3');
    assert.equal(match('Ärger/Öl.mp3'.normalize('NFD')), 'Ärger/Öl.mp3');
  });

  it('das längste passende Pfadende gewinnt', () => {
    assert.equal(match('D:\\Musik\\Pause\\x.mp3'), 'Pause/x.mp3');
    assert.equal(match('D:\\Musik\\x.mp3'), 'x.mp3');
  });

  it('sonst über den Dateinamen, wenn er im Musikordner nur einmal vorkommt', () => {
    assert.equal(match('Titel 1.mp3'), 'Pause/Titel 1.mp3', 'M3U lag im Unterordner');
    assert.equal(match('E:\\Andere\\Ordnung\\Hymne.ogg'), 'Pause/Hymne.ogg');
    assert.equal(match('C:\\Irgendwo\\doppelt.mp3'), null, 'mehrdeutig: nicht raten');
    assert.equal(match('C:\\Irgendwo\\B\\doppelt.mp3'), 'B/doppelt.mp3');
  });

  it('nicht vorhandene Titel und leere Pfade ergeben null', () => {
    assert.equal(match('D:\\Musik\\fehlt.mp3'), null);
    assert.equal(match('\\'), null);
  });
});
