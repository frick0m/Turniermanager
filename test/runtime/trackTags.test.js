// Lesen der ID3-Tags über Teilbereiche der Datei (Spezifikation 7.2).

import { it } from 'node:test';
import assert from 'node:assert/strict';
import { canHaveTags, readTrackTags } from '../../web/runtime/trackTags.js';
import { v1Tag, v2Tag } from '../core/id3Fixtures.js';

const text = (value) => Buffer.from(`\0${value}`, 'latin1');
const KIB = 1024;

/** Server mit Range-Unterstützung; merkt sich, wie viel gelesen wurde. */
function fakeServer(file) {
  const reads = [];
  const fetchFn = async (url, { headers }) => {
    const [, first, last] = /^bytes=(\d+)-(\d+)$/.exec(headers.Range);
    const end = Math.min(Number(last), file.length - 1);
    reads.push(end - Number(first) + 1);
    return new Response(file.subarray(Number(first), end + 1), {
      status: 206, headers: { 'content-range': `bytes ${first}-${end}/${file.length}` },
    });
  };
  return { fetchFn, reads };
}

it('üblicher Tag am Anfang: ein Lesevorgang von höchstens 64 KB', async () => {
  const file = Buffer.concat([v2Tag(3, [['TIT2', text('Lied')], ['TPE1', text('Band')]]), Buffer.alloc(500 * KIB)]);
  const { fetchFn, reads } = fakeServer(file);
  assert.deepEqual(await readTrackTags('x', fetchFn), { title: 'Lied', artist: 'Band' });
  assert.deepEqual(reads, [64 * KIB]);
});

it('Texte hinter einem großen Bild: der Tag wird ganz gelesen, nicht die Datei', async () => {
  const tag = v2Tag(3, [['APIC', Buffer.alloc(200 * KIB, 1)], ['TIT2', text('Lied')], ['TPE1', text('Band')]]);
  const { fetchFn, reads } = fakeServer(Buffer.concat([tag, Buffer.alloc(500 * KIB)]));
  assert.deepEqual(await readTrackTags('x', fetchFn), { title: 'Lied', artist: 'Band' });
  assert.deepEqual(reads, [64 * KIB, tag.length]);
});

it('ohne Titel am Anfang zählt der ID3v1-Tag am Dateiende', async () => {
  const file = Buffer.concat([Buffer.alloc(100 * KIB), v1Tag({ title: 'Alt', artist: 'Band' })]);
  const { fetchFn, reads } = fakeServer(file);
  assert.deepEqual(await readTrackTags('x', fetchFn), { title: 'Alt', artist: 'Band' });
  assert.deepEqual(reads, [64 * KIB, 128]);
});

it('ohne Tags: leeres Ergebnis, auch bei sehr kleinen Dateien', async () => {
  assert.deepEqual(await readTrackTags('x', fakeServer(Buffer.alloc(300 * KIB)).fetchFn), {});
  assert.deepEqual(await readTrackTags('x', fakeServer(Buffer.alloc(20)).fetchFn), {});
});

it('Antwort ohne Teilbereich wird nicht gelesen, sondern abgelehnt', async () => {
  await assert.rejects(readTrackTags('x', async () => new Response('ganze Datei', { status: 200 })), /Status 200/);
});

it('nur MP3-Dateien', () => {
  assert.ok(canHaveTags('Pause/Lied.MP3'));
  assert.ok(!canHaveTags('Lied.m4a'));
});
