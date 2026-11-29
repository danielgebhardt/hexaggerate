import { describe, expect, it } from 'vitest';
import { hexCorners } from '../src/core/hex';

describe('hexCorners', () => {
  const corners = hexCorners(10, 20, 5);

  it('gives six corners, all one radius from the centre', () => {
    expect(corners).toHaveLength(6);
    for (const p of corners) expect(Math.hypot(p.x - 10, p.y - 20)).toBeCloseTo(5);
  });

  it('is pointy-top, starting at the top corner', () => {
    expect(corners[0].x).toBeCloseTo(10);
    expect(corners[0].y).toBeCloseTo(15);
    expect(corners[3].y).toBeCloseTo(25);
  });

  it('is regular: every side is as long as the radius', () => {
    for (let i = 0; i < 6; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 6];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(5);
    }
  });
});
