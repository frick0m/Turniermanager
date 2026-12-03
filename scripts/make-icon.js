// Erzeugt das neutrale App-Symbol (Spezifikation 10.2): eine Stoppuhr mit
// ablaufender Restzeit, ohne Vereinsbezug. Eine Geometrie, zwei Ausgaben:
//   web/assets/icon.svg  (Fenster, Oberfläche)
//   web/assets/icon.png  (512 × 512 px: Windows-Build ≥ 256, später Android 512)
// Ohne Fremdpakete: PNG über node:zlib, Kantenglättung per Überabtastung.
// Aufruf: node scripts/make-icon.js

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZE = 512;
const SUPERSAMPLING = 4;
const COLORS = Object.freeze({
  background: '#1d3557',
  ring: '#f2f4f7',
  face: '#111418',
  remaining: '#1f9d55',
  hand: '#f2f4f7',
});

const CENTER = { x: 256, y: 292 };
const FACE_OUTER = 176;
const FACE_INNER = 146;
const SECTOR_RADIUS = 128;
/** Restzeit-Sektor von 12 Uhr im Uhrzeigersinn (Grad). */
const SECTOR_DEGREES = 120;
const HAND_LENGTH = 116;
const HAND_WIDTH = 20;
const HUB_RADIUS = 20;

const rad = (deg) => (deg * Math.PI) / 180;
// Winkel in Bildschirmkoordinaten: 0° = 12 Uhr, im Uhrzeigersinn.
const pointAt = (deg, radius) => ({
  x: CENTER.x + Math.sin(rad(deg)) * radius,
  y: CENTER.y - Math.cos(rad(deg)) * radius,
});
const handEnd = pointAt(SECTOR_DEGREES, HAND_LENGTH);

/** Formen von unten nach oben; `inside(x, y)` für das PNG, `svg` für die Vektorfassung. */
const SHAPES = [
  {
    color: COLORS.background,
    inside: (x, y) => insideRoundRect(x, y, 0, 0, SIZE, SIZE, 104),
    svg: `<rect width="${SIZE}" height="${SIZE}" rx="104"/>`,
  },
  {
    color: COLORS.ring,
    inside: (x, y) => insideRoundRect(x, y, 212, 56, 88, 40, 12),
    svg: '<rect x="212" y="56" width="88" height="40" rx="12"/>',
  },
  {
    color: COLORS.ring,
    inside: (x, y) => insideRoundRect(x, y, 242, 86, 28, 44, 0),
    svg: '<rect x="242" y="86" width="28" height="44"/>',
  },
  {
    color: COLORS.ring,
    inside: (x, y) => Math.hypot(x - CENTER.x, y - CENTER.y) <= FACE_OUTER,
    svg: `<circle cx="${CENTER.x}" cy="${CENTER.y}" r="${FACE_OUTER}"/>`,
  },
  {
    color: COLORS.face,
    inside: (x, y) => Math.hypot(x - CENTER.x, y - CENTER.y) <= FACE_INNER,
    svg: `<circle cx="${CENTER.x}" cy="${CENTER.y}" r="${FACE_INNER}"/>`,
  },
  {
    color: COLORS.remaining,
    inside: (x, y) => {
      const dx = x - CENTER.x;
      const dy = y - CENTER.y;
      if (Math.hypot(dx, dy) > SECTOR_RADIUS) return false;
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const clockwise = angle < 0 ? angle + 360 : angle;
      return clockwise <= SECTOR_DEGREES;
    },
    svg: (() => {
      const end = pointAt(SECTOR_DEGREES, SECTOR_RADIUS);
      const large = SECTOR_DEGREES > 180 ? 1 : 0;
      return `<path d="M${CENTER.x} ${CENTER.y}V${CENTER.y - SECTOR_RADIUS}A${SECTOR_RADIUS} ${SECTOR_RADIUS} 0 ${large} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}Z"/>`;
    })(),
  },
  {
    color: COLORS.hand,
    inside: (x, y) => distanceToSegment(x, y, CENTER, handEnd) <= HAND_WIDTH / 2,
    svg: `<line x1="${CENTER.x}" y1="${CENTER.y}" x2="${handEnd.x.toFixed(2)}" y2="${handEnd.y.toFixed(2)}" stroke="${COLORS.hand}" stroke-width="${HAND_WIDTH}" stroke-linecap="round"/>`,
  },
  {
    color: COLORS.hand,
    inside: (x, y) => Math.hypot(x - CENTER.x, y - CENTER.y) <= HUB_RADIUS,
    svg: `<circle cx="${CENTER.x}" cy="${CENTER.y}" r="${HUB_RADIUS}"/>`,
  },
];

function insideRoundRect(x, y, left, top, width, height, radius) {
  const cx = Math.min(Math.max(x, left + radius), left + width - radius);
  const cy = Math.min(Math.max(y, top + radius), top + height - radius);
  return x >= left && x <= left + width && y >= top && y <= top + height && Math.hypot(x - cx, y - cy) <= radius;
}

function distanceToSegment(x, y, a, b) {
  const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / lengthSquared));
  return Math.hypot(x - (a.x + t * (b.x - a.x)), y - (a.y + t * (b.y - a.y)));
}

const rgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));

function renderPixels() {
  const pixels = Buffer.alloc(SIZE * SIZE * 4);
  const samples = SUPERSAMPLING * SUPERSAMPLING;
  const parsed = SHAPES.map((shape) => ({ ...shape, rgb: rgb(shape.color) }));
  for (let pixelY = 0; pixelY < SIZE; pixelY += 1) {
    for (let pixelX = 0; pixelX < SIZE; pixelX += 1) {
      const sum = [0, 0, 0];
      let covered = 0;
      for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
        const x = pixelX + ((sampleIndex % SUPERSAMPLING) + 0.5) / SUPERSAMPLING;
        const y = pixelY + (Math.floor(sampleIndex / SUPERSAMPLING) + 0.5) / SUPERSAMPLING;
        const top = parsed.findLast((shape) => shape.inside(x, y));
        if (!top) continue;
        covered += 1;
        for (let channel = 0; channel < 3; channel += 1) sum[channel] += top.rgb[channel];
      }
      const offset = (pixelY * SIZE + pixelX) * 4;
      for (let channel = 0; channel < 3; channel += 1) pixels[offset + channel] = covered ? Math.round(sum[channel] / covered) : 0;
      pixels[offset + 3] = Math.round((covered / samples) * 255);
    }
  }
  return pixels;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // Bit je Kanal
  header[9] = 6; // RGBA
  const rowLength = SIZE * 4;
  const raw = Buffer.alloc((rowLength + 1) * SIZE);
  for (let row = 0; row < SIZE; row += 1) {
    raw[row * (rowLength + 1)] = 0; // kein Filter
    pixels.copy(raw, row * (rowLength + 1) + 1, row * rowLength, (row + 1) * rowLength);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function svgSource() {
  const body = SHAPES.map((shape) => (shape.svg.includes('stroke=') ? shape.svg : shape.svg.replace(/^<(\w+)/, `<$1 fill="${shape.color}"`)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">\n  ${body.join('\n  ')}\n</svg>\n`;
}

const target = new URL('../web/assets/', import.meta.url);
writeFileSync(new URL('icon.svg', target), svgSource());
writeFileSync(new URL('icon.png', target), encodePng(renderPixels()));
console.log('web/assets/icon.svg und web/assets/icon.png geschrieben.');
