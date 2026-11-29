import { describe, expect, it } from 'vitest';
import { DIRS, cellCount, cellsInRadius, distance, fromPixel, hexCorners, neighbour, round, toPixel } from '../src/core/hex';

describe('hex maths (pointy-top, axial)', () => {
  it('a board of radius R has 3R(R+1)+1 cells, all within R', () => {
    for (let R = 0; R <= 4; R++) {
      const cells = cellsInRadius(R);
      expect(cells).toHaveLength(cellCount(R));
      expect(new Set(cells.map((a) => `${a.q},${a.r}`)).size).toBe(cells.length);
      for (const a of cells) expect(distance(a, { q: 0, r: 0 })).toBeLessThanOrEqual(R);
    }
    expect(cellCount(2)).toBe(19);
    expect(cellCount(3)).toBe(37);
  });

  it('cells come in reading order: top row first, left to right', () => {
    const px = cellsInRadius(2).map((a) => toPixel(a, 10));
    for (let i = 1; i < px.length; i++) expect(px[i].y > px[i - 1].y || (px[i].y === px[i - 1].y && px[i].x > px[i - 1].x)).toBe(true);
  });

  it('the six directions are the unit neighbours, clockwise on screen from east', () => {
    const o = { q: 0, r: 0 };
    const angles = DIRS.map((_, d) => {
      const p = toPixel(neighbour(o, d), 1);
      expect(distance(o, neighbour(o, d))).toBe(1);
      return Math.atan2(p.y, p.x);
    });
    expect(angles[0]).toBeCloseTo(0);
    // screen y grows downwards, so clockwise = increasing angle
    for (let d = 1; d < 6; d++) expect(((angles[d] - angles[0] + 2 * Math.PI) % (2 * Math.PI)) * (3 / Math.PI)).toBeCloseTo(d);
  });

  it('neighbouring centres are sqrt(3) * size apart', () => {
    const o = toPixel({ q: 0, r: 0 }, 10);
    for (let d = 0; d < 6; d++) {
      const p = toPixel(neighbour({ q: 0, r: 0 }, d), 10);
      expect(Math.hypot(p.x - o.x, p.y - o.y)).toBeCloseTo(10 * Math.sqrt(3));
    }
  });

  it('fromPixel inverts toPixel, also off-centre inside the cell', () => {
    for (const a of cellsInRadius(3)) {
      const p = toPixel(a, 20);
      expect(fromPixel(p, 20)).toEqual(a);
      for (const c of hexCorners(p.x, p.y, 20 * 0.8)) expect(fromPixel(c, 20)).toEqual(a);
    }
  });

  it('round picks the nearest cell', () => {
    expect(round(0.1, -0.05)).toEqual({ q: 0, r: 0 });
    expect(round(0.9, 0.05)).toEqual({ q: 1, r: 0 });
  });

  it('hexCorners: regular, pointy-top, clockwise from the top', () => {
    const cs = hexCorners(10, 20, 5);
    expect(cs).toHaveLength(6);
    expect(cs[0].x).toBeCloseTo(10);
    expect(cs[0].y).toBeCloseTo(15);
    expect(cs[1].x).toBeGreaterThan(10);
    for (let i = 0; i < 6; i++) {
      const a = cs[i];
      const b = cs[(i + 1) % 6];
      expect(Math.hypot(a.x - 10, a.y - 20)).toBeCloseTo(5);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(5);
    }
  });
});
