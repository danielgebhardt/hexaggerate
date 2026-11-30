/**
 * Procedural drawing: tiles, stacks, board cells and icons are all drawn with Phaser
 * Graphics. No image files.
 *
 * A tile is a hexagonal prism seen from slightly above: a pointy-top hexagon squashed
 * vertically by TILT for the top face, with the side showing below it. Tiles in a stack sit
 * TILE_STEP of a tile radius above each other.
 */
import type Phaser from 'phaser';
import { hexCorners } from '../core/hex';
import { type Glyph, TILE_COLORS, UI, mix } from './palette';

type G = Phaser.GameObjects.Graphics;

/** Vertical squash of the board (how far we look down on it: 1 = straight down). */
export const TILT = 0.78;
/** A tile's height, in tile radii (the vertical offset between stacked tiles). */
export const TILE_STEP = 0.2;
/** Stacks taller than this are drawn compressed to this height, with a count. */
export const MAX_DRAWN = 12;

/** Squashed pointy-top hexagon corners. */
export function hexPoints(cx: number, cy: number, r: number): Phaser.Math.Vector2[] {
  return hexCorners(0, 0, r).map((p) => ({ x: cx + p.x, y: cy + p.y * TILT })) as unknown as Phaser.Math.Vector2[];
}

/** One prism tile with its top face centred at (cx, cy). */
export function drawTile(g: G, color: number, cx: number, cy: number, r: number, step = TILE_STEP, glyph = false) {
  const c = TILE_COLORS[color];
  const h = r * step;
  // side: the hexagon shifted down by the tile height, under the top face
  g.fillStyle(c.dark, 1);
  g.fillPoints(hexPoints(cx, cy + h + r * 0.02, r), true);
  g.fillStyle(c.base, 1);
  g.fillPoints(hexPoints(cx, cy + h * 0.8, r), true);
  // top face, with a soft highlight
  g.fillStyle(c.light, 1);
  g.fillPoints(hexPoints(cx, cy, r), true);
  g.fillStyle(mix(c.light, 0xffffff, 0.35), 0.5);
  g.fillPoints(hexPoints(cx - r * 0.06, cy - r * 0.05 * TILT, r * 0.62), true);
  g.fillStyle(c.light, 1);
  g.fillPoints(hexPoints(cx, cy + r * 0.02, r * 0.58), true);
  if (glyph) drawGlyph(g, c.glyph, cx, cy, r * 0.34, mix(c.dark, 0x000000, 0.35), 0.8);
}

/** Vertical spacing between tiles of a stack of n (compressed above MAX_DRAWN). */
export const stackStep = (n: number, r: number) => r * TILE_STEP * (n > MAX_DRAWN ? MAX_DRAWN / n : 1);

/** Where the top face of tile i (0 = bottom) of a stack of n sits, relative to the cell centre. */
export const tileY = (i: number, n: number, r: number) => -i * stackStep(n, r);

/**
 * A stack of tiles (bottom to top) standing on (cx, cy). The top tile shows its colour's
 * symbol; stacks taller than MAX_DRAWN are compressed and labelled by the caller.
 */
export function drawStack(g: G, stack: number[], cx: number, cy: number, r: number) {
  const n = stack.length;
  const step = stackStep(n, r);
  for (let i = 0; i < n; i++) drawTile(g, stack[i], cx, cy - i * step, r, step / r + 0.02, i === n - 1);
}

/** An empty board cell: a shallow socket. */
export function drawCell(g: G, cx: number, cy: number, r: number, hot = 0) {
  g.fillStyle(UI.cellEdge, 1);
  g.fillPoints(hexPoints(cx, cy + r * 0.06, r * 0.96), true);
  g.fillStyle(hot ? mix(UI.cell, UI.cellHot, hot) : UI.cell, 1);
  g.fillPoints(hexPoints(cx, cy, r * 0.92), true);
  g.fillStyle(0x000000, 0.18);
  g.fillPoints(hexPoints(cx, cy - r * 0.04, r * 0.8), true);
}

/** A blocked cell: a stone pillar a little taller than one tile. */
export function drawStone(g: G, cx: number, cy: number, r: number) {
  const h = r * 0.5;
  g.fillStyle(UI.stoneDark, 1);
  g.fillPoints(hexPoints(cx, cy + r * 0.04, r * 0.96), true);
  g.fillStyle(UI.stone, 1);
  g.fillPoints(hexPoints(cx, cy - h * 0.15, r * 0.96), true);
  g.fillStyle(UI.stoneLight, 1);
  g.fillPoints(hexPoints(cx, cy - h, r * 0.96), true);
  // a few chips so it reads as rock, not as a grey tile
  g.fillStyle(UI.stone, 1);
  g.fillCircle(cx - r * 0.3, cy - h - r * 0.08, r * 0.09);
  g.fillCircle(cx + r * 0.22, cy - h + r * 0.12, r * 0.07);
  g.fillCircle(cx + r * 0.05, cy - h - r * 0.25, r * 0.05);
}

/**
 * Cracked stone: a stone pillar, lower and sandier than plain stone, with one dark crack
 * line across its top per crack left (so it reads without colour).
 */
export function drawCrackedStone(g: G, cx: number, cy: number, r: number, cracks: number) {
  const h = r * 0.42;
  g.fillStyle(UI.crackDark, 1);
  g.fillPoints(hexPoints(cx, cy + r * 0.04, r * 0.94), true);
  g.fillStyle(UI.crack, 1);
  g.fillPoints(hexPoints(cx, cy - h * 0.15, r * 0.94), true);
  g.fillStyle(UI.crackLight, 1);
  g.fillPoints(hexPoints(cx, cy - h, r * 0.94), true);
  const top = cy - h;
  // crack lines: zigzags from the rim towards the middle, in fixed places
  const paths = CRACKS.slice(0, Math.max(0, Math.min(cracks, CRACKS.length)));
  for (const path of paths) {
    const pts = path.map(([x, y]) => ({ x: cx + x * r, y: top + y * r * TILT }));
    g.lineStyle(Math.max(2, r * 0.09), UI.crackLine, 1);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.strokePath();
    // a lighter edge beside the crack, so it looks cut into the stone
    g.lineStyle(Math.max(1, r * 0.04), UI.crackGlint, 0.8);
    g.beginPath();
    g.moveTo(pts[0].x + r * 0.05, pts[0].y + r * 0.04);
    for (const p of pts.slice(1)) g.lineTo(p.x + r * 0.05, p.y + r * 0.04);
    g.strokePath();
  }
}

/** Crack lines on a cracked stone's top face (unit hexagon coordinates), up to 3. */
const CRACKS: [number, number][][] = [
  [[-0.78, -0.2], [-0.42, -0.04], [-0.3, -0.3], [0.04, -0.12]],
  [[0.72, 0.3], [0.36, 0.18], [0.3, 0.46], [-0.02, 0.3]],
  [[0.12, -0.86], [0.2, -0.5], [0.44, -0.42], [0.5, -0.12]],
];

/**
 * The ice shell round a frozen stack of n tiles standing on (cx, cy): a translucent hexagonal
 * prism a little bigger than the stack, with one bright outline per layer of ice (the
 * scene adds the count as text).
 */
export function drawIce(g: G, cx: number, cy: number, r: number, n: number, layers: number, alpha = 1) {
  const R = r * 1.12;
  const step = stackStep(n, r);
  const topY = cy - Math.max(0, n - 1) * step - r * 0.16;
  const baseY = cy + r * TILE_STEP + r * 0.06;
  const top = hexPoints(cx, topY, R);
  const base = hexPoints(cx, baseY, R);
  // sides: the band between the top face and the base, the half facing us (corners 1..5,
  // clockwise from the top corner)
  g.fillStyle(UI.ice, 0.26 * alpha);
  const front = [top[1], top[2], top[3], top[4], top[5], base[5], base[4], base[3], base[2], base[1]];
  g.fillPoints(front as unknown as Phaser.Math.Vector2[], true);
  g.fillStyle(UI.iceLight, 0.34 * alpha);
  g.fillPoints(top, true);
  // vertical edges
  g.lineStyle(Math.max(1.5, r * 0.05), UI.iceEdge, 0.75 * alpha);
  for (const k of [1, 2, 3, 4, 5]) g.lineBetween(top[k].x, top[k].y, base[k].x, base[k].y);
  // one outline per layer of ice, nested on the top face
  for (let k = 0; k < layers; k++) {
    g.lineStyle(Math.max(1.5, r * 0.06), UI.iceEdge, (0.95 - k * 0.15) * alpha);
    g.strokePoints(hexPoints(cx, topY, R * (1 - k * 0.14)), true);
  }
  g.strokePoints(base.slice(1, 6), false);
  // frosty streaks
  g.lineStyle(Math.max(1, r * 0.04), 0xffffff, 0.55 * alpha);
  g.lineBetween(cx - R * 0.55, baseY - (baseY - topY) * 0.25, cx - R * 0.35, baseY - (baseY - topY) * 0.7);
  g.lineBetween(cx + R * 0.45, baseY - (baseY - topY) * 0.2, cx + R * 0.6, baseY - (baseY - topY) * 0.5);
}

/** Where the ice count sits on a frozen stack of n tiles (relative to the cell centre). */
export const iceBadge = (n: number, r: number) => ({ x: r * 0.78, y: -Math.max(0, n - 1) * stackStep(n, r) - r * 0.62 });

/** Hex corners shared by a cell and its neighbour in direction d (DIRS order): indexes into hexCorners. */
export const EDGE_CORNERS: [number, number][] = [
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 0],
  [0, 1],
];

/**
 * A fence on the edge from (x1, y1) to (x2, y2) (board-plane points, already tilted): two posts
 * and two rails, standing `h` high. A shape, so it reads without colour.
 */
export function drawFence(g: G, x1: number, y1: number, x2: number, y2: number, h: number) {
  // pull the ends in a little so neighbouring fences don't overlap at the corners
  const ix = (x2 - x1) * 0.08;
  const iy = (y2 - y1) * 0.08;
  const ax = x1 + ix;
  const ay = y1 + iy;
  const bx = x2 - ix;
  const by = y2 - iy;
  const w = Math.max(2, h * 0.22);
  // shadow on the board
  g.lineStyle(w * 1.6, 0x000000, 0.3);
  g.lineBetween(ax, ay + w * 0.5, bx, by + w * 0.5);
  for (const [k, lift] of [
    [0, 0.35],
    [1, 0.8],
  ] as [number, number][]) {
    g.lineStyle(w * (k ? 1.15 : 1), UI.fenceDark, 1);
    g.lineBetween(ax, ay - h * lift + w * 0.3, bx, by - h * lift + w * 0.3);
    g.lineStyle(w * 0.75, UI.fence, 1);
    g.lineBetween(ax, ay - h * lift, bx, by - h * lift);
  }
  for (const [x, y] of [
    [ax, ay],
    [bx, by],
    [(ax + bx) / 2, (ay + by) / 2],
  ]) {
    g.fillStyle(UI.fenceDark, 1);
    g.fillRect(x - w * 0.75, y - h, w * 1.5, h + w * 0.4);
    g.fillStyle(UI.fenceLight, 1);
    g.fillRect(x - w * 0.5, y - h - w * 0.4, w, h);
  }
}

/** A colour pad: the socket tinted with its colour, its symbol, and a bright rim (drawn on the board). */
export function drawPad(g: G, cx: number, cy: number, r: number, color: number) {
  const c = TILE_COLORS[color];
  g.fillStyle(c.dark, 0.9);
  g.fillPoints(hexPoints(cx, cy, r * 0.84), true);
  g.fillStyle(c.base, 0.75);
  g.fillPoints(hexPoints(cx, cy - r * 0.03, r * 0.72), true);
  g.lineStyle(Math.max(2, r * 0.07), c.light, 1);
  g.strokePoints(hexPoints(cx, cy, r * 0.8), true);
  drawGlyph(g, c.glyph, cx, cy, r * 0.3, mix(c.dark, 0x000000, 0.4), 0.85);
}

/** A portal: a swirl of rings in the socket (drawn on the board; the scene adds its number). */
export function drawPortal(g: G, cx: number, cy: number, r: number) {
  g.fillStyle(UI.portalDark, 1);
  g.fillPoints(hexPoints(cx, cy, r * 0.84), true);
  for (let k = 0; k < 4; k++) {
    const rr = r * (0.72 - k * 0.15);
    g.lineStyle(Math.max(1.5, r * 0.06), k % 2 ? UI.portal : UI.portalLight, 0.95 - k * 0.12);
    g.strokeEllipse(cx + k * r * 0.03, cy - k * r * 0.02, rr * 1.7, rr * 1.7 * TILT);
  }
}

/**
 * The lock on a locked stack of n tiles standing on (cx, cy): two chains round the stack and a
 * padlock in front, its body the key colour with the key colour's symbol (the scene adds the
 * pin count).
 */
export function drawLock(g: G, cx: number, cy: number, r: number, n: number, key: number, alpha = 1) {
  const step = stackStep(n, r);
  const topY = cy - Math.max(0, n - 1) * step;
  const midY = (topY + cy) / 2 + r * 0.1;
  const w = Math.max(2, r * 0.09);
  // chains: links along two slanted bands across the front of the stack
  for (const [y0, y1] of [
    [topY + r * 0.15, cy + r * 0.25],
    [cy + r * 0.25, topY + r * 0.15],
  ]) {
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const x = cx - r * 0.95 + t * r * 1.9;
      const y = y0 + (y1 - y0) * t;
      g.lineStyle(w, UI.chainDark, alpha);
      g.strokeEllipse(x, y, r * 0.3, r * 0.2);
      g.lineStyle(w * 0.5, UI.chain, alpha);
      g.strokeEllipse(x, y - w * 0.2, r * 0.26, r * 0.16);
    }
  }
  // the padlock: shackle and body
  const c = TILE_COLORS[key];
  const bw = r * 0.78;
  const bh = r * 0.62;
  const bx = cx - bw / 2;
  const by = midY - bh * 0.2;
  g.lineStyle(w * 1.6, UI.chainDark, alpha);
  g.beginPath();
  g.arc(cx, by, bw * 0.3, Math.PI, 0);
  g.strokePath();
  g.lineStyle(w * 0.8, UI.chain, alpha);
  g.beginPath();
  g.arc(cx, by, bw * 0.3, Math.PI, 0);
  g.strokePath();
  g.fillStyle(UI.chainDark, alpha);
  g.fillRoundedRect(bx - w * 0.6, by - w * 0.4, bw + w * 1.2, bh + w * 1.2, r * 0.12);
  g.fillStyle(c.light, alpha);
  g.fillRoundedRect(bx, by, bw, bh, r * 0.1);
  drawFlatGlyph(g, c.glyph, cx, by + bh * 0.5, bh * 0.3, mix(c.dark, 0x000000, 0.35));
}

/** Where the pin count sits on a locked stack of n tiles (relative to the cell centre). */
export const lockBadge = (n: number, r: number) => ({ x: r * 0.62, y: (-Math.max(0, n - 1) * stackStep(n, r)) / 2 + r * 0.55 });

export function drawGlyph(g: G, kind: Glyph, cx: number, cy: number, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha);
  const sy = TILT; // symbols lie on the tilted top face
  switch (kind) {
    case 'circle':
      g.fillEllipse(cx, cy, r * 1.6, r * 1.6 * sy);
      break;
    case 'square':
      g.fillRect(cx - r * 0.75, cy - r * 0.75 * sy, r * 1.5, r * 1.5 * sy);
      break;
    case 'triangle':
      g.fillTriangle(cx, cy - r * 0.95 * sy, cx + r * 0.95, cy + r * 0.7 * sy, cx - r * 0.95, cy + r * 0.7 * sy);
      break;
    case 'diamond':
      g.fillTriangle(cx, cy - r * sy, cx + r * 0.8, cy, cx - r * 0.8, cy);
      g.fillTriangle(cx, cy + r * sy, cx + r * 0.8, cy, cx - r * 0.8, cy);
      break;
    case 'cross': {
      const t = r * 0.34;
      g.fillRect(cx - r * 0.9, cy - t * sy, r * 1.8, t * 2 * sy);
      g.fillRect(cx - t, cy - r * 0.9 * sy, t * 2, r * 1.8 * sy);
      break;
    }
    case 'star': {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 ? r * 0.45 : r * 1.05;
        pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad * sy });
      }
      g.fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
      break;
    }
    case 'ring':
      g.lineStyle(r * 0.42, color, alpha);
      g.strokeEllipse(cx, cy, r * 1.5, r * 1.5 * sy);
      break;
  }
}

/** A flat colour chip with its symbol (HUD goal chips, legend). */
export function drawChip(g: G, color: number, cx: number, cy: number, r: number) {
  const c = TILE_COLORS[color];
  g.fillStyle(c.dark, 1);
  g.fillPoints(hexCorners(cx, cy + r * 0.12, r) as unknown as Phaser.Math.Vector2[], true);
  g.fillStyle(c.light, 1);
  g.fillPoints(hexCorners(cx, cy, r) as unknown as Phaser.Math.Vector2[], true);
  drawFlatGlyph(g, c.glyph, cx, cy, r * 0.42, mix(c.dark, 0x000000, 0.35));
}

/** Glyph without the tilt (for flat chips). */
function drawFlatGlyph(g: G, kind: Glyph, cx: number, cy: number, r: number, color: number) {
  g.fillStyle(color, 0.85);
  switch (kind) {
    case 'circle':
      g.fillCircle(cx, cy, r * 0.8);
      break;
    case 'square':
      g.fillRect(cx - r * 0.7, cy - r * 0.7, r * 1.4, r * 1.4);
      break;
    case 'triangle':
      g.fillTriangle(cx, cy - r * 0.9, cx + r * 0.9, cy + r * 0.7, cx - r * 0.9, cy + r * 0.7);
      break;
    case 'diamond':
      g.fillTriangle(cx, cy - r, cx + r * 0.75, cy, cx - r * 0.75, cy);
      g.fillTriangle(cx, cy + r, cx + r * 0.75, cy, cx - r * 0.75, cy);
      break;
    case 'cross': {
      const t = r * 0.32;
      g.fillRect(cx - r * 0.85, cy - t, r * 1.7, t * 2);
      g.fillRect(cx - t, cy - r * 0.85, t * 2, r * 1.7);
      break;
    }
    case 'star':
      drawStarShape(g, cx, cy, r, r * 0.45);
      break;
    case 'ring':
      g.lineStyle(r * 0.4, color, 0.85);
      g.strokeCircle(cx, cy, r * 0.7);
      break;
  }
}

export function drawStarShape(g: G, cx: number, cy: number, ro: number, ri: number) {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? ri : ro;
    pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
  }
  g.fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
}


export type IconName =
  | 'undo'
  | 'restart'
  | 'hint'
  | 'back'
  | 'next'
  | 'grid'
  | 'sound'
  | 'mute'
  | 'buzz'
  | 'nobuzz'
  | 'lock'
  | 'play'
  | 'home';

/** Simple line icons centred at (cx, cy) within a box of size s. */
export function drawIcon(g: G, name: IconName, cx: number, cy: number, s: number, color: number) {
  const lw = Math.max(2, s * 0.11);
  g.lineStyle(lw, color, 1);
  g.fillStyle(color, 1);
  const r = s * 0.32;
  const arc = (a0: number, a1: number, rad = r, anticlockwise = false) => {
    g.beginPath();
    g.arc(cx, cy, rad, a0, a1, anticlockwise);
    g.strokePath();
  };
  switch (name) {
    case 'undo': {
      arc(Math.PI * 1.05, Math.PI * 2.35);
      const ax = cx + Math.cos(Math.PI * 1.05) * r;
      const ay = cy + Math.sin(Math.PI * 1.05) * r;
      g.fillTriangle(ax - s * 0.17, ay - s * 0.02, ax + s * 0.13, ay - s * 0.05, ax - s * 0.03, ay + s * 0.2);
      break;
    }
    case 'restart': {
      arc(Math.PI * 1.7, Math.PI * 3.35);
      const ax = cx + Math.cos(Math.PI * 1.7) * r;
      const ay = cy + Math.sin(Math.PI * 1.7) * r;
      g.fillTriangle(ax - s * 0.14, ay - s * 0.14, ax + s * 0.16, ay - s * 0.02, ax - s * 0.06, ay + s * 0.15);
      break;
    }
    case 'hint': {
      // light bulb
      g.strokeCircle(cx, cy - s * 0.08, s * 0.24);
      g.fillRect(cx - s * 0.12, cy + s * 0.18, s * 0.24, s * 0.07);
      g.fillRect(cx - s * 0.09, cy + s * 0.29, s * 0.18, s * 0.06);
      g.lineBetween(cx, cy - s * 0.2, cx, cy + s * 0.02);
      break;
    }
    case 'back':
      g.lineBetween(cx + s * 0.18, cy - s * 0.28, cx - s * 0.12, cy);
      g.lineBetween(cx - s * 0.12, cy, cx + s * 0.18, cy + s * 0.28);
      break;
    case 'next':
      g.lineBetween(cx - s * 0.12, cy - s * 0.28, cx + s * 0.18, cy);
      g.lineBetween(cx + s * 0.18, cy, cx - s * 0.12, cy + s * 0.28);
      break;
    case 'play':
      g.fillTriangle(cx - s * 0.2, cy - s * 0.3, cx + s * 0.3, cy, cx - s * 0.2, cy + s * 0.3);
      break;
    case 'grid':
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++)
          g.fillRoundedRect(cx - s * 0.3 + i * s * 0.33, cy - s * 0.3 + j * s * 0.33, s * 0.27, s * 0.27, s * 0.06);
      break;
    case 'sound':
    case 'mute': {
      g.fillRect(cx - s * 0.32, cy - s * 0.1, s * 0.14, s * 0.2);
      g.fillTriangle(cx - s * 0.2, cy - s * 0.1, cx + s * 0.02, cy - s * 0.3, cx + s * 0.02, cy + s * 0.3);
      g.fillTriangle(cx - s * 0.2, cy + s * 0.1, cx + s * 0.02, cy + s * 0.3, cx - s * 0.2, cy - s * 0.1);
      if (name === 'sound') {
        g.beginPath();
        g.arc(cx + s * 0.05, cy, s * 0.17, -0.8, 0.8);
        g.strokePath();
        g.beginPath();
        g.arc(cx + s * 0.05, cy, s * 0.3, -0.8, 0.8);
        g.strokePath();
      } else {
        g.lineBetween(cx + s * 0.1, cy - s * 0.12, cx + s * 0.32, cy + s * 0.12);
        g.lineBetween(cx + s * 0.32, cy - s * 0.12, cx + s * 0.1, cy + s * 0.12);
      }
      break;
    }
    case 'buzz':
    case 'nobuzz': {
      g.strokeRoundedRect(cx - s * 0.13, cy - s * 0.26, s * 0.26, s * 0.52, s * 0.06);
      if (name === 'buzz') {
        g.lineBetween(cx - s * 0.26, cy - s * 0.12, cx - s * 0.26, cy + s * 0.12);
        g.lineBetween(cx + s * 0.26, cy - s * 0.12, cx + s * 0.26, cy + s * 0.12);
        g.lineBetween(cx - s * 0.36, cy - s * 0.06, cx - s * 0.36, cy + s * 0.06);
        g.lineBetween(cx + s * 0.36, cy - s * 0.06, cx + s * 0.36, cy + s * 0.06);
      } else g.lineBetween(cx - s * 0.3, cy + s * 0.3, cx + s * 0.3, cy - s * 0.3);
      break;
    }
    case 'home':
      g.fillTriangle(cx - s * 0.32, cy - s * 0.02, cx, cy - s * 0.32, cx + s * 0.32, cy - s * 0.02);
      g.fillRect(cx - s * 0.22, cy - s * 0.04, s * 0.44, s * 0.32);
      break;
    case 'lock':
      g.fillRoundedRect(cx - s * 0.22, cy - s * 0.04, s * 0.44, s * 0.34, s * 0.06);
      g.beginPath();
      g.arc(cx, cy - s * 0.06, s * 0.15, Math.PI, 0);
      g.strokePath();
      g.lineBetween(cx - s * 0.15, cy - s * 0.06, cx - s * 0.15, cy - s * 0.02);
      g.lineBetween(cx + s * 0.15, cy - s * 0.06, cx + s * 0.15, cy - s * 0.02);
      break;
  }
}

/** Gold star (filled) or empty slot. */
export function drawStar(g: G, cx: number, cy: number, r: number, filled: boolean) {
  if (filled) {
    g.fillStyle(0xb07a00, 1);
    drawStarShape(g, cx, cy + r * 0.08, r, r * 0.48);
    g.fillStyle(UI.accent, 1);
    drawStarShape(g, cx, cy, r, r * 0.48);
    g.fillStyle(0xfff1b8, 0.8);
    drawStarShape(g, cx - r * 0.12, cy - r * 0.14, r * 0.38, r * 0.18);
  } else {
    g.fillStyle(0x000000, 0.3);
    drawStarShape(g, cx, cy + r * 0.06, r, r * 0.48);
    g.fillStyle(0x50557f, 1);
    drawStarShape(g, cx, cy, r, r * 0.48);
  }
}

