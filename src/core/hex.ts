/**
 * Hex grid maths, pure (no Phaser). Pointy-top hexagons in axial coordinates (q, r):
 * rows of cells run straight across the screen, which suits a portrait phone.
 *
 *   s = -q - r is the implied third cube coordinate.
 *   r grows downwards (screen rows), q grows to the right along a row.
 */

export interface Axial {
  q: number;
  r: number;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * The six neighbour directions, in the fixed order the rules use
 * (clockwise from east, on screen): E, SE, SW, W, NW, NE.
 */
export const DIRS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

export const neighbour = (a: Axial, d: number): Axial => ({ q: a.q + DIRS[d].q, r: a.r + DIRS[d].r });

/** Hex distance (number of steps). */
export const distance = (a: Axial, b: Axial): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

/** Every cell within `radius` of the centre, in reading order (top row first, left to right). */
export function cellsInRadius(radius: number): Axial[] {
  const out: Axial[] = [];
  for (let r = -radius; r <= radius; r++)
    for (let q = Math.max(-radius, -r - radius); q <= Math.min(radius, -r + radius); q++) out.push({ q, r });
  return out;
}

/** Number of cells in a hexagonal board of this radius: 3R(R+1) + 1. */
export const cellCount = (radius: number) => 3 * radius * (radius + 1) + 1;

/** Centre of a cell, for hexagons whose corner radius (centre to corner) is `size`. */
export const toPixel = (a: Axial, size: number): Point => ({
  x: size * Math.sqrt(3) * (a.q + a.r / 2),
  y: size * 1.5 * a.r,
});

/** The cell containing a point (inverse of toPixel, rounded to the nearest hex). */
export function fromPixel(p: Point, size: number): Axial {
  const q = ((Math.sqrt(3) / 3) * p.x - p.y / 3) / size;
  const r = ((2 / 3) * p.y) / size;
  return round(q, r);
}

/** Round fractional axial coordinates to the nearest cell. */
export function round(q: number, r: number): Axial {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // normalise -0 to 0 so cells compare cleanly
  return { q: rq + 0, r: rr + 0 };
}

/**
 * Corners of a pointy-top hexagon centred on (cx, cy), clockwise from the top corner
 * (screen coordinates: y grows downwards). `size` is the distance from centre to corner.
 */
export function hexCorners(cx: number, cy: number, size: number): Point[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return { x: cx + size * Math.cos(a), y: cy + size * Math.sin(a) };
  });
}
