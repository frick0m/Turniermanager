// Liest Interpret und Titel einer MP3-Datei (Spezifikation 7.2) über ihre Adresse.
// Es werden nur Teile der Datei geladen: der Anfang und – ohne Titel dort – die
// letzten 128 Bytes. Bilder im Tag liegen meist hinter den Texten und bleiben ungelesen.

import { ID3V1_BYTES, id3v2Length, parseId3v1, parseId3v2 } from '../core/id3.js';

/** So viel wird zuerst gelesen; das reicht für die Texte fast aller Dateien. */
const FIRST_READ_BYTES = 64 * 1024;
/** Obergrenze, wenn die Texte weiter hinten im Tag stehen (z. B. hinter dem Coverbild). */
const MAX_TAG_BYTES = 2 * 1024 * 1024;

/** Nur MP3-Dateien tragen ID3-Tags in dieser Form. */
export const canHaveTags = (name) => /\.mp3$/i.test(name);

/** Teilbereich laden. Ohne Antwort 206 wird nichts gelesen, sonst käme die ganze Datei. */
async function readRange(fetchFn, url, start, end) {
  const response = await fetchFn(url, { headers: { Range: `bytes=${start}-${end}` } });
  if (response.status !== 206) {
    await response.body?.cancel();
    throw new Error(`Teilbereich nicht lesbar (Status ${response.status})`);
  }
  const total = Number(/\/(\d+)$/.exec(response.headers.get('content-range') ?? '')?.[1] ?? 0);
  return { bytes: new Uint8Array(await response.arrayBuffer()), total };
}

/**
 * @param {string} url Adresse aus `media.getTrackUrl`
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<{ title?: string, artist?: string }>} leer = kein Tag; wirft, wenn die Datei nicht lesbar ist
 */
export async function readTrackTags(url, fetchFn = (...args) => fetch(...args)) {
  const { bytes, total } = await readRange(fetchFn, url, 0, FIRST_READ_BYTES - 1);
  let tags = parseId3v2(bytes);
  const tagLength = Math.min(id3v2Length(bytes), MAX_TAG_BYTES);
  if (!(tags.title && tags.artist) && tagLength > bytes.length) {
    tags = parseId3v2((await readRange(fetchFn, url, 0, tagLength - 1)).bytes);
  }
  if (tags.title || total < ID3V1_BYTES) return tags;
  return { ...parseId3v1((await readRange(fetchFn, url, total - ID3V1_BYTES, total - 1)).bytes), ...tags };
}
