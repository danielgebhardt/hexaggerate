/**
 * How alike two levels are, 0 (nothing shared) to 1 (the same): half the board layout (which
 * cells are stone, cracked stone, frozen or old towers, and which are free), half the
 * queue (as a multiset of stacks) and goal. Levels on different board sizes share nothing.
 */
import type { LevelDef } from '../../src/core/types';

const jaccard = <T>(a: T[], b: T[]): number => {
  const count = (xs: T[]) => {
    const m = new Map<T, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  const ma = count(a);
  const mb = count(b);
  let inter = 0;
  let union = 0;
  for (const k of new Set([...ma.keys(), ...mb.keys()])) {
    inter += Math.min(ma.get(k) ?? 0, mb.get(k) ?? 0);
    union += Math.max(ma.get(k) ?? 0, mb.get(k) ?? 0);
  }
  return union ? inter / union : 1;
};

const layout = (l: LevelDef) => [
  ...(l.blocked ?? []).map(([q, r]) => `#${q},${r}`),
  ...(l.cracked ?? []).map(([q, r]) => `x${q},${r}`),
  ...(l.frozen ?? []).map(([q, r]) => `*${q},${r}`),
  ...(l.start ?? []).map(([q, r]) => `t${q},${r}`),
];

export function similarity(a: LevelDef, b: LevelDef): number {
  if (a.radius !== b.radius) return 0;
  const board = jaccard(layout(a), layout(b));
  const goal = JSON.stringify(a.goal) === JSON.stringify(b.goal) ? 1 : 0;
  const queue = jaccard(a.queue, b.queue);
  return 0.5 * board + 0.35 * queue + 0.15 * goal;
}
