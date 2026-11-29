import { describe, expect, it } from 'vitest';
import { compile, initialState, place, status } from '../src/core/engine';
import { cellsInRadius } from '../src/core/hex';
import { mulberry32 } from '../src/core/rng';
import { bruteForce, hashState, lowerBound, solve, tables } from '../src/core/solver';
import type { LevelDef } from '../src/core/types';
import { mk } from './helpers';

/** A random tiny level (radius 1, 7 cells) that brute force can search completely. */
function tiny(seed: number): LevelDef {
  const rng = mulberry32(seed);
  const colors = rng() < 0.5 ? 'OS' : 'OSG';
  const stack = (max: number) => Array.from({ length: 1 + Math.floor(rng() * max) }, () => colors[Math.floor(rng() * colors.length)]).join('');
  const cells = cellsInRadius(1);
  const blocked: [number, number][] = [];
  const start: [number, number, string][] = [];
  for (const a of cells) {
    const x = rng();
    if (x < 0.1) blocked.push([a.q, a.r]);
    else if (x < 0.35) start.push([a.q, a.r, stack(5)]);
  }
  const queue = Array.from({ length: 4 + Math.floor(rng() * 3) }, () => stack(5));
  const goal = rng() < 0.6 ? { total: 10 } : { colors: { O: 10 } };
  return { id: `tiny-${seed}`, name: 't', tip: '', radius: 1, blocked, start, queue, goal, par: 0 };
}

describe('solver', () => {
  it('agrees with brute force on random tiny boards', () => {
    let solvable = 0;
    let unsolvable = 0;
    let deep = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const c = compile(tiny(seed));
      const want = bruteForce(c);
      const r = solve(c, initialState(c), { maxNodes: 1_000_000 });
      expect(r.solvable, `seed ${seed}`).not.toBeNull();
      if (want === null) {
        expect(r.solvable, `seed ${seed}`).toBe(false);
        unsolvable++;
        continue;
      }
      expect(r.solvable, `seed ${seed}`).toBe(true);
      expect(r.moves.length, `seed ${seed}`).toBe(want);
      // the solution replays to a win
      let s = initialState(c);
      for (const m of r.moves) s = place(c, s, m).state;
      expect(status(c, s)).toBe('won');
      solvable++;
      if (want >= 4) deep++;
    }
    // the sample must exercise both outcomes, and multi-move wins
    expect(solvable).toBeGreaterThan(40);
    expect(unsolvable).toBeGreaterThan(20);
    expect(deep).toBeGreaterThan(30);
  });

  it('the lower bound never exceeds the true distance (admissible)', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const c = compile(tiny(seed));
      const want = bruteForce(c);
      const h = lowerBound(c, initialState(c));
      if (want === null) continue;
      expect(h, `seed ${seed}`).toBeLessThanOrEqual(want);
    }
  });

  it('gives up cleanly when the node budget runs out', () => {
    const c = compile(tiny(3));
    const r = solve(c, initialState(c), { maxNodes: 1 });
    expect(r.solvable === null || r.nodes <= 1).toBe(true);
  });

  it('an impossible goal is proven unsolvable without searching', () => {
    const { c, s } = mk({ queue: ['O', 'S'], goal: { colors: { G: 10 } } });
    const r = solve(c, s);
    expect(r).toMatchObject({ solvable: false, moves: [] });
    expect(r.nodes).toBe(0);
  });

  it('hashes ignore the order of tray slots but not their contents', () => {
    const a = mk({ queue: ['OS', 'G', 'O'] });
    const b = mk({ queue: ['G', 'O', 'OS'] });
    const ta = tables(a.c);
    const tb = tables(b.c);
    // same multiset of stacks in the tray, same (empty) board, same queue position
    expect(hashState(a.c, ta, a.s)).not.toBe(0);
    expect(hashState(b.c, tb, b.s)).toBe(hashState(b.c, tb, { ...b.s, tray: [b.s.tray[2], b.s.tray[0], b.s.tray[1]] }));
    const moved = place(a.c, a.s, { slot: 1, cell: 3 }).state;
    expect(hashState(a.c, ta, moved)).not.toBe(hashState(a.c, ta, a.s));
  });
});
