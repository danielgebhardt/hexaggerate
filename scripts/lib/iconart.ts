/**
 * The app icon as shapes, plus a tiny rasteriser and PNG encoder, so no image files are
 * committed (the web app's icons are drawn at build time by scripts/lib/webapp.ts).
 *
 * The icon is a stack of hexagonal prism tiles on the background colour, in a 100x100
 * viewport centred on (50, 50).
 */
import { deflateSync } from 'node:zlib';

/** A filled pointy-top hexagon: centre (x, y), corner radius r, in viewport units. */
export interface Hex {
  x: number;
  y: number;
  r: number;
  fill: string;
}

export const BG = '#151a33';

/** One prism tile: the darker side shows below the lighter top face. */
const tile = (x: number, y: number, r: number, top: string, side: string): Hex[] => [
  { x, y: y + r * 0.28, r, fill: side },
  { x, y, r, fill: top },
];

// a stack of four tiles (orange, orange, sky, sky), bottom first; the highest is drawn last
const R = 26;
const STEP = 9;
export const fg: Hex[] = [
  ...tile(50, 50 + STEP * 1.5, R, '#e69f00', '#9c6b00'),
  ...tile(50, 50 + STEP * 0.5, R, '#e69f00', '#9c6b00'),
  ...tile(50, 50 - STEP * 0.5, R, '#56b4e9', '#2f7aa6'),
  ...tile(50, 50 - STEP * 1.5, R, '#8fd0f5', '#2f7aa6'),
];

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Signed distance from (px, py) to a pointy-top hexagon of corner radius r at the origin. */
function sdHex(px: number, py: number, r: number): number {
  // Inigo Quilez's exact hexagon distance (flat edges on x for pointy-top: swap axes)
  const kx = -0.866025404;
  const ky = 0.5;
  const kz = 0.577350269;
  const apothem = (r * Math.sqrt(3)) / 2;
  let x = Math.abs(py);
  let y = Math.abs(px);
  const d = 2 * Math.min(kx * x + ky * y, 0);
  x -= d * kx;
  y -= d * ky;
  x -= Math.min(Math.max(x, -kz * apothem), kz * apothem);
  y -= apothem;
  return Math.hypot(x, y) * Math.sign(y);
}

/** Rasterise hexagons to RGBA. Viewport unit u maps to pixel (u - 50) * scale + size / 2. */
export function raster(shapes: Hex[], size: number, scale: number, bg?: string): Uint8Array {
  const px = new Float32Array(size * size * 4); // premultiplied
  if (bg) {
    const [r, g, b] = rgb(bg);
    for (let i = 0; i < size * size; i++) px.set([r, g, b, 255], i * 4);
  }
  for (const s of shapes) {
    const [r, g, b] = rgb(s.fill);
    const cx = (s.x - 50) * scale + size / 2;
    const cy = (s.y - 50) * scale + size / 2;
    const rad = s.r * scale;
    for (let y = Math.max(0, Math.floor(cy - rad) - 1); y < Math.min(size, Math.ceil(cy + rad) + 1); y++) {
      for (let x = Math.max(0, Math.floor(cx - rad) - 1); x < Math.min(size, Math.ceil(cx + rad) + 1); x++) {
        const d = sdHex(x + 0.5 - cx, y + 0.5 - cy, rad);
        const a = Math.min(1, Math.max(0, 0.5 - d));
        if (a <= 0) continue;
        const i = (y * size + x) * 4;
        px[i] = r * a + px[i] * (1 - a);
        px[i + 1] = g * a + px[i + 1] * (1 - a);
        px[i + 2] = b * a + px[i + 2] * (1 - a);
        px[i + 3] = 255 * a + px[i + 3] * (1 - a);
      }
    }
  }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const a = px[i * 4 + 3];
    for (let k = 0; k < 3; k++) out[i * 4 + k] = a > 0 ? Math.round((px[i * 4 + k] * 255) / a) : 0;
    out[i * 4 + 3] = Math.round(a);
  }
  return out;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** PNG from RGBA; `opaque` drops the alpha channel (iOS app icons must have none). */
export function png(rgba: Uint8Array, size: number, opaque: boolean): Buffer {
  const ch = opaque ? 3 : 4;
  const raw = Buffer.alloc(size * (size * ch + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * ch + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) for (let k = 0; k < ch; k++) raw[row + 1 + x * ch + k] = rgba[(y * size + x) * 4 + k];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = opaque ? 2 : 6; // RGB / RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

/**
 * Opaque square icon with the artwork (about 60 units tall) filling `fill` of the side.
 * 0.8 suits app icons; 0.6 keeps it inside the circular safe zone of a "maskable" icon.
 */
export const squareIcon = (size: number, fill = 0.8) => png(raster(fg, size, (size * fill) / 66, BG), size, true);
