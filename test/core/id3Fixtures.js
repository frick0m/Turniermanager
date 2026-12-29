// Baut ID3-Tags für Tests.

const synchsafe = (value) => Buffer.from([21, 14, 7, 0].map((shift) => (value >> shift) & 0x7f));

function sizeBytes(version, size, plainSizes) {
  if (version === 2) return Buffer.from([size >> 16, (size >> 8) & 0xff, size & 0xff]);
  if (version === 4 && !plainSizes) return synchsafe(size);
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(size);
  return bytes;
}

/**
 * @param {2|3|4} version
 * @param {[string, Buffer][]} frames Kennung und Inhalt (bei Texten mit Zeichensatz-Byte)
 */
export function v2Tag(version, frames, { plainSizes = false, unsynchronised = false, extended = null } = {}) {
  const parts = frames.map(([id, content]) => Buffer.concat([
    Buffer.from(id, 'latin1'), sizeBytes(version, content.length, plainSizes), Buffer.alloc(version === 2 ? 0 : 2), content,
  ]));
  let body = Buffer.concat([...(extended ? [extended] : []), ...parts]);
  if (unsynchronised) body = Buffer.from([...body].flatMap((byte) => (byte === 0xff ? [0xff, 0x00] : [byte])));
  const flags = (unsynchronised ? 0x80 : 0) | (extended ? 0x40 : 0);
  return Buffer.concat([Buffer.from('ID3'), Buffer.from([version, 0, flags]), synchsafe(body.length), body]);
}

export function v1Tag({ title, artist }) {
  const tag = Buffer.alloc(128);
  tag.write('TAG', 0, 'latin1');
  tag.write(title, 3, 30, 'latin1');
  tag.write(artist, 33, 30, 'latin1');
  return tag;
}
