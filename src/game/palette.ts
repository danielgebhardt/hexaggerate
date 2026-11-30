/**
 * Tile colours, by colour id (the order of COLOR_LETTERS in src/core/types.ts).
 * Hues follow the Okabe–Ito colour-blind-safe set, lifted a little for a dark background,
 * and every colour also has its own symbol so it never relies on hue alone.
 */
export type Glyph = 'circle' | 'square' | 'triangle' | 'star' | 'diamond' | 'cross' | 'ring';

export interface TileColor {
  name: string;
  /** Side of the prism. */
  base: number;
  /** Top face (lighter). */
  light: number;
  /** Shadow under the side. */
  dark: number;
  glyph: Glyph;
}

export const TILE_COLORS: TileColor[] = [
  { name: 'orange', base: 0xe69f00, light: 0xffc44d, dark: 0x8f6200, glyph: 'circle' }, // O
  { name: 'sky blue', base: 0x3fa3dd, light: 0x8fd0f5, dark: 0x1f6a96, glyph: 'square' }, // S
  { name: 'green', base: 0x0f9e76, light: 0x4fd3a9, dark: 0x06644a, glyph: 'triangle' }, // G
  { name: 'yellow', base: 0xd9cc2b, light: 0xfaf17a, dark: 0x8c8312, glyph: 'star' }, // Y
  { name: 'blue', base: 0x1f66b8, light: 0x5a9ae6, dark: 0x0f3f78, glyph: 'diamond' }, // B
  { name: 'vermillion', base: 0xd55e00, light: 0xff9447, dark: 0x8a3c00, glyph: 'cross' }, // V
  { name: 'purple', base: 0xb8689a, light: 0xe8a5cf, dark: 0x7a3d63, glyph: 'ring' }, // P
];

export const UI = {
  bg: 0x151a33,
  bgTop: 0x222a52,
  frame: 0x2a3160,
  frameLight: 0x3b4480,
  frameDark: 0x0d1024,
  cell: 0x323b70,
  cellEdge: 0x161b3a,
  cellHot: 0x6f7bd6,
  stone: 0x5d6280,
  stoneLight: 0x8a8fae,
  stoneDark: 0x383b52,
  /** Cracked stone: warmer and lighter than plain stone, dark crack lines. */
  crack: 0x8a7a68,
  crackLight: 0xb8a68e,
  crackDark: 0x4e4438,
  crackLine: 0x2a221b,
  crackGlint: 0xe2d4bd,
  /** Ice: translucent pale cyan shell with bright edges. */
  ice: 0x9fdcff,
  iceLight: 0xd8f3ff,
  iceEdge: 0xf2fbff,
  /** Fences: warm wood. */
  fence: 0xc08a4e,
  fenceLight: 0xe3b27a,
  fenceDark: 0x5e3d1c,
  /** Portals: a violet swirl. */
  portal: 0xa883ff,
  portalLight: 0xe2d4ff,
  portalDark: 0x2b1d55,
  /** Locks: steel chains. */
  chain: 0xd7dbe8,
  chainDark: 0x4b5068,
  text: 0xf4f1ea,
  textDim: 0x9aa0c4,
  accent: 0xffc93d,
  good: 0x46c48a,
  bad: 0xf0476a,
  button: 0x2f355f,
  buttonLight: 0x434a80,
};

export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}
