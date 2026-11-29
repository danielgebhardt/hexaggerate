/** Pure hexagon geometry, no Phaser (easy to test). */

export interface Point {
  x: number;
  y: number;
}

/**
 * Corners of a regular pointy-top hexagon centred on (cx, cy), clockwise from the top corner
 * (screen coordinates: y grows downwards). `radius` is the distance from the centre to a corner.
 */
export function hexCorners(cx: number, cy: number, radius: number): Point[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  });
}
