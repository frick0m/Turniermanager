// Interpret und Titel aus den ID3-Tags einer MP3-Datei (Spezifikation 7.2).
//
// Reine Funktionen auf Bytes, ohne Datei- oder Netzwerkzugriff: unter Node testbar.
// Gelesen werden ID3v2.2, 2.3 und 2.4 am Dateianfang und ID3v1 in den letzten 128 Bytes.
// Die Bytes kommen aus fremden Dateien: Jede Länge wird geprüft, Unlesbares ergibt „kein Tag“.

/** Länge des Kopfs, aus dem sich die Größe des ID3v2-Tags ergibt. */
export const ID3V2_HEADER_BYTES = 10;
/** Länge eines ID3v1-Tags am Dateiende. */
export const ID3V1_BYTES = 128;
const ID3V1_FIELD_BYTES = 30;
const MAX_TEXT_LENGTH = 300;

const HeaderFlag = Object.freeze({ UNSYNCHRONISED: 0x80, EXTENDED: 0x40 });
/** Kennungen von Titel und Interpret je Hauptversion. */
const FRAME_FIELDS = Object.freeze({
  2: { TT2: 'title', TP1: 'artist' },
  3: { TIT2: 'title', TPE1: 'artist' },
  4: { TIT2: 'title', TPE1: 'artist' },
});
/** Zeichensatz-Kennung am Anfang eines Textfelds (Index = Kennung). */
const TEXT_ENCODINGS = Object.freeze(['windows-1252', 'utf-16le', 'utf-16be', 'utf-8']);
const UTF16_WITH_BOM = 1;

const ascii = (bytes, start, length) => String.fromCharCode(...bytes.subarray(start, start + length));

/** Ganzzahl mit 7 Nutzbits je Byte („synchsafe“). */
const synchsafe = (bytes, start) => bytes.subarray(start, start + 4).reduce((value, byte) => value * 128 + (byte & 0x7f), 0);
const bigEndian = (bytes, start, length) => bytes.subarray(start, start + length).reduce((value, byte) => value * 256 + byte, 0);

/** Text für die Anzeige: ohne Steuerzeichen, begrenzt; leer = null. */
export function cleanTagText(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
  return cleaned === '' ? null : cleaned;
}

/** Gesamtlänge des ID3v2-Tags einschließlich Kopf, 0 = kein Tag. */
export function id3v2Length(bytes) {
  if (bytes.length < ID3V2_HEADER_BYTES || ascii(bytes, 0, 3) !== 'ID3' || !FRAME_FIELDS[bytes[3]]) return 0;
  return ID3V2_HEADER_BYTES + synchsafe(bytes, 6);
}

/** Macht die Unsynchronisation rückgängig (FF 00 → FF). */
function resynchronise(bytes) {
  return bytes.filter((byte, index) => !(byte === 0 && index > 0 && bytes[index - 1] === 0xff));
}

function decodeText(bytes) {
  const encoding = bytes[0];
  let label = TEXT_ENCODINGS[encoding];
  if (!label) return null;
  let content = bytes.subarray(1);
  if (encoding === UTF16_WITH_BOM && content[0] === 0xfe && content[1] === 0xff) label = 'utf-16be';
  // Der TextDecoder entfernt ein BOM selbst. Mehrere Werte sind durch NUL getrennt.
  const values = new TextDecoder(label).decode(content).split('\0').map(cleanTagText).filter(Boolean);
  return values.length === 0 ? null : values;
}

/** Größe eines Frames; manche Programme schreiben sie in 2.4 fälschlich wie in 2.3. */
function frameSize(bytes, start, version) {
  if (version === 2) return bigEndian(bytes, start, 3);
  const isSynchsafe = bytes.subarray(start, start + 4).every((byte) => byte < 0x80);
  return version === 4 && isSynchsafe ? synchsafe(bytes, start) : bigEndian(bytes, start, 4);
}

/** Inhalt eines Frames ohne Zusatzangaben; null, wenn er gepackt oder verschlüsselt ist. */
function frameContent(content, version, flags) {
  if (version === 2) return content;
  if (version === 3) {
    if (flags & 0xc0) return null;
    return flags & 0x20 ? content.subarray(1) : content;
  }
  if (flags & 0x0c) return null;
  const extraBytes = (flags & 0x40 ? 1 : 0) + (flags & 0x01 ? 4 : 0);
  const rest = content.subarray(extraBytes);
  return flags & 0x02 ? resynchronise(rest) : rest;
}

/** Anfang der Frames hinter einem erweiterten Kopf. */
function framesStart(body, version, headerFlags) {
  if (version === 2 || !(headerFlags & HeaderFlag.EXTENDED)) return 0;
  return version === 3 ? 4 + bigEndian(body, 0, 4) : synchsafe(body, 0);
}

/**
 * Interpret und Titel aus dem Anfang der Datei. Reichen die Bytes nicht bis zum
 * Ende des Tags, zählt nur, was vollständig enthalten ist.
 * @param {Uint8Array} bytes
 * @returns {{ title?: string, artist?: string }}
 */
export function parseId3v2(bytes) {
  const length = id3v2Length(bytes);
  if (length === 0) return {};
  const version = bytes[3];
  const headerFlags = bytes[5];
  // In 2.2 steht dasselbe Bit für eine nie festgelegte Kompression.
  if (version === 2 && headerFlags & HeaderFlag.EXTENDED) return {};
  let body = bytes.subarray(ID3V2_HEADER_BYTES, length);
  if (version < 4 && headerFlags & HeaderFlag.UNSYNCHRONISED) body = resynchronise(body);

  const fields = FRAME_FIELDS[version];
  const idLength = version === 2 ? 3 : 4;
  const frameHeaderLength = version === 2 ? 6 : 10;
  const tags = {};
  let position = framesStart(body, version, headerFlags);
  while (position + frameHeaderLength <= body.length && body[position] !== 0) {
    const size = frameSize(body, position + idLength, version);
    const start = position + frameHeaderLength;
    if (start + size > body.length) break;
    const field = fields[ascii(body, position, idLength)];
    if (field && !tags[field] && size > 0) {
      const content = frameContent(body.subarray(start, start + size), version, version === 2 ? 0 : body[start - 1]);
      const values = content && content.length > 0 ? decodeText(content) : null;
      if (values) tags[field] = field === 'artist' ? values.join(', ') : values[0];
    }
    if (tags.title && tags.artist) break;
    position = start + size;
  }
  return tags;
}

/**
 * Interpret und Titel aus den letzten 128 Bytes (höchstens 30 Zeichen je Feld).
 * @param {Uint8Array} bytes
 * @returns {{ title?: string, artist?: string }}
 */
export function parseId3v1(bytes) {
  if (bytes.length !== ID3V1_BYTES || ascii(bytes, 0, 3) !== 'TAG') return {};
  const field = (start) => {
    const raw = new TextDecoder('windows-1252').decode(bytes.subarray(start, start + ID3V1_FIELD_BYTES));
    return cleanTagText(raw.split('\0')[0]);
  };
  const title = field(3);
  const artist = field(3 + ID3V1_FIELD_BYTES);
  return { ...(title && { title }), ...(artist && { artist }) };
}
