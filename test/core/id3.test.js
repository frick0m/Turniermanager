// Interpret und Titel aus ID3-Tags (Spezifikation 7.2).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { id3v2Length, parseId3v1, parseId3v2 } from '../../web/core/id3.js';
import { v1Tag, v2Tag } from './id3Fixtures.js';

const latin1 = (text) => Buffer.concat([Buffer.from([0]), Buffer.from(text, 'latin1')]);
const utf8 = (text) => Buffer.concat([Buffer.from([3]), Buffer.from(text, 'utf8')]);
const utf16le = (text) => Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
const utf16be = (text, bom) => Buffer.concat([Buffer.from(bom ? [1, 0xfe, 0xff] : [2]), Buffer.from(text, 'utf16le').swap16()]);

const both = { artist: 'Die Ärzte', title: 'Süßer Titel' };

describe('ID3v2', () => {
  it('Versionen 2.2, 2.3 und 2.4', () => {
    assert.deepEqual(parseId3v2(v2Tag(2, [['TP1', latin1(both.artist)], ['TT2', latin1(both.title)]])), both);
    assert.deepEqual(parseId3v2(v2Tag(3, [['TIT2', latin1(both.title)], ['TPE1', latin1(both.artist)]])), both);
    assert.deepEqual(parseId3v2(v2Tag(4, [['TIT2', utf8(both.title)], ['TPE1', utf8(both.artist)]])), both);
  });

  it('alle Zeichensätze, auch mit abschließendem NUL', () => {
    for (const encode of [latin1, utf8, utf16le, (t) => utf16be(t, true), (t) => utf16be(t, false)]) {
      assert.deepEqual(parseId3v2(v2Tag(4, [['TIT2', encode(`${both.title}\0`)]])), { title: both.title });
    }
  });

  it('mehrere Interpreten werden aufgezählt', () => {
    assert.deepEqual(parseId3v2(v2Tag(4, [['TPE1', utf8('A\0B')]])), { artist: 'A, B' });
  });

  it('andere Frames davor (z. B. Bild) werden übersprungen, auch große', () => {
    const picture = Buffer.alloc(300, 0x41);
    for (const version of [3, 4]) {
      assert.deepEqual(parseId3v2(v2Tag(version, [['APIC', picture], ['TIT2', latin1('Lied')]])), { title: 'Lied' });
    }
  });

  it('2.4 mit fälschlich normaler Größenangabe', () => {
    const tag = v2Tag(4, [['APIC', Buffer.alloc(200, 0x41)], ['TIT2', latin1('Lied')]], { plainSizes: true });
    assert.deepEqual(parseId3v2(tag), { title: 'Lied' });
  });

  it('Unsynchronisation wird rückgängig gemacht', () => {
    // UTF-16-BOM FF FE steht unsynchronisiert als FF 00 FE in der Datei.
    assert.deepEqual(parseId3v2(v2Tag(3, [['TIT2', utf16le('Lied')]], { unsynchronised: true })), { title: 'Lied' });
  });

  it('erweiterter Kopf wird übersprungen', () => {
    assert.deepEqual(parseId3v2(v2Tag(3, [['TIT2', latin1('Lied')]], { extended: Buffer.from([0, 0, 0, 6, 0, 0, 0, 0, 0, 0]) })), { title: 'Lied' });
    assert.deepEqual(parseId3v2(v2Tag(4, [['TIT2', latin1('Lied')]], { extended: Buffer.from([0, 0, 0, 6, 1, 0]) })), { title: 'Lied' });
  });

  it('abgeschnittene Daten: nur vollständig enthaltene Angaben', () => {
    const tag = v2Tag(3, [['TIT2', latin1('Lied')], ['TPE1', latin1('Band')]]);
    assert.deepEqual(parseId3v2(tag.subarray(0, tag.length - 2)), { title: 'Lied' });
    assert.equal(id3v2Length(tag.subarray(0, 12)), tag.length, 'Länge steht schon im Kopf');
  });

  it('kaputte oder fremde Daten ergeben kein Tag und werfen nicht', () => {
    assert.deepEqual(parseId3v2(new Uint8Array(0)), {});
    assert.deepEqual(parseId3v2(Buffer.from('RIFF irgendetwas')), {});
    assert.deepEqual(parseId3v2(v2Tag(3, [['TIT2', Buffer.from([9, 65, 66])]])), {}, 'unbekannter Zeichensatz');
    assert.deepEqual(parseId3v2(v2Tag(3, [['TIT2', Buffer.from([0])]])), {}, 'leerer Text');
    const tag = v2Tag(3, [['TIT2', latin1('Lied')], ['TPE1', latin1('Band')]]);
    for (let index = 0; index < tag.length; index += 1) {
      for (const value of [0x00, 0x7f, 0xff]) {
        const broken = Buffer.from(tag);
        broken[index] = value;
        assert.doesNotThrow(() => parseId3v2(broken));
      }
    }
  });

  it('Steuerzeichen entfallen, sehr lange Texte werden gekürzt', () => {
    assert.deepEqual(parseId3v2(v2Tag(3, [['TIT2', latin1('Zeile 1\r\nZeile 2')]])), { title: 'Zeile 1 Zeile 2' });
    assert.equal(parseId3v2(v2Tag(3, [['TIT2', latin1('x'.repeat(5000))]])).title.length, 300);
  });
});

describe('ID3v1', () => {
  it('liest Titel und Interpret, leere Felder entfallen', () => {
    assert.deepEqual(parseId3v1(v1Tag(both)), both);
    assert.deepEqual(parseId3v1(v1Tag({ title: 'Lied   ', artist: '' })), { title: 'Lied' });
  });

  it('ohne Kennung oder mit falscher Länge: kein Tag', () => {
    assert.deepEqual(parseId3v1(new Uint8Array(128)), {});
    assert.deepEqual(parseId3v1(v1Tag(both).subarray(1)), {});
  });
});
