import { describe, expect, it } from 'vitest';
import { compile, initialState, place, status } from '../src/core/engine';
import { cellsInRadius } from '../src/core/hex';
import { mulberry32 } from '../src/core/rng';
import { bruteForce, hashState, lowerBound, solve, tables } from '../src/core/solver';
import type { LevelDef } from '../src/core/types';
import { mk } from './helpers';

/**
 * A random tiny level (radius 1, 7 cells) that brute force can search completely. With
 * `obstacles`, some cells are cracked stone or frozen stacks instead.
 */
function tiny(seed: number, obstacles: boolean | 'new' = false): LevelDef {
  const rng = mulberry32(seed);
  const colors = rng() < 0.5 ? 'OS' : 'OSG';
  const stack = (max: number) => Array.from({ length: 1 + Math.floor(rng() * max) }, () => colors[Math.floor(rng() * colors.length)]).join('');
  const cells = cellsInRadius(1);
  const blocked: [number, number][] = [];
  const start: [number, number, string][] = [];
  const cracked: [number, number, number][] = [];
  const frozen: [number, number, string, number][] = [];
  const locked: [number, number, string, string, number][] = [];
  const pads: [number, number, string][] = [];
  const fences: [number, number, number, number][] = [];
  const portals: [number, number, number, number][] = [];
  const pick = () => colors[Math.floor(rng() * colors.length)];
  if (obstacles === 'new') {
    // the set-4..7 obstacles: locked stacks, colour pads, fences and a portal (and some ice)
    for (const a of cells) {
      const x = rng();
      if (x < 0.08) blocked.push([a.q, a.r]);
      else if (x < 0.3) start.push([a.q, a.r, stack(5)]);
      else if (x < 0.45) locked.push([a.q, a.r, stack(5), pick(), 1]);
      else if (x < 0.52) frozen.push([a.q, a.r, stack(5), 1]);
      else if (x < 0.65) pads.push([a.q, a.r, pick()]);
    }
    for (const [q1, r1, q2, r2] of [[0, 0, 1, 0], [0, 0, 0, 1], [-1, 0, 0, 0], [0, -1, 1, -1]] as [number, number, number, number][])
      if (rng() < 0.3) fences.push([q1, r1, q2, r2]);
    const ends = cells.filter((a) => a.q || a.r);
    const a = ends[Math.floor(rng() * ends.length)];
    const stone = (q: number, r: number) => blocked.some((b) => b[0] === q && b[1] === r);
    if (rng() < 0.6 && !stone(a.q, a.r) && !stone(-a.q + 0, -a.r + 0)) portals.push([a.q, a.r, -a.q + 0, -a.r + 0]);
  } else
    for (const a of cells) {
      const x = rng();
      if (x < 0.1) blocked.push([a.q, a.r]);
      else if (x < 0.35) start.push([a.q, a.r, stack(5)]);
      else if (obstacles && x < 0.5) cracked.push([a.q, a.r, 1 + Math.floor(rng() * 2)]);
      else if (obstacles && x < 0.62) frozen.push([a.q, a.r, stack(5), 1 + Math.floor(rng() * 2)]);
    }
  const queue = Array.from({ length: 4 + Math.floor(rng() * 3) }, () => stack(5));
  const goal = rng() < 0.6 ? { total: obstacles ? 10 + 10 * Math.floor(rng() * 2) : 10 } : { colors: { O: 10 } };
  return { id: `tiny-${seed}`, name: 't', tip: '', radius: 1, blocked, start, cracked, frozen, locked, pads, fences, portals, queue, goal, par: 0 };
}

/** Events of each kind when the moves are replayed. */
function eventKinds(c: ReturnType<typeof compile>, moves: { slot: number; cell: number }[]) {
  const k = { crack: 0, thaw: 0, broke: 0, thawed: 0 };
  let s = initialState(c);
  for (const m of moves) {
    const r = place(c, s, m);
    for (const e of r.events)
      if (e.type === 'crack' || e.type === 'thaw') {
        k[e.type]++;
        if (!e.left) k[e.type === 'crack' ? 'broke' : 'thawed']++;
      }
    s = r.state;
  }
  return k;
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

  it('agrees with brute force on tiny boards with cracked stone and frozen stacks', () => {
    let solvable = 0;
    let unsolvable = 0;
    const used = { crack: 0, thaw: 0, broke: 0, thawed: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      const level = tiny(seed + 10_000, true);
      const c = compile(level);
      const want = bruteForce(c);
      const r = solve(c, initialState(c), { maxNodes: 1_000_000 });
      expect(r.solvable, `seed ${seed}`).not.toBeNull();
      // admissible from the start
      if (want !== null) expect(lowerBound(c, initialState(c)), `seed ${seed}`).toBeLessThanOrEqual(want);
      if (want === null) {
        expect(r.solvable, `seed ${seed}`).toBe(false);
        unsolvable++;
        continue;
      }
      expect(r.solvable, `seed ${seed}`).toBe(true);
      expect(r.moves.length, `seed ${seed}`).toBe(want);
      // admissible all along an optimal path: h never exceeds the placements still to go
      let s = initialState(c);
      for (const [k, m] of r.moves.entries()) {
        expect(lowerBound(c, s), `seed ${seed} step ${k}`).toBeLessThanOrEqual(want - k);
        s = place(c, s, m).state;
      }
      expect(status(c, s)).toBe('won');
      solvable++;
      const k = eventKinds(c, r.moves);
      for (const key of Object.keys(used) as (keyof typeof used)[]) if (k[key]) used[key]++;
    }
    expect(solvable).toBeGreaterThan(40);
    expect(unsolvable).toBeGreaterThan(20);
    // optimal solutions that break stones and thaw stacks on the way
    for (const [key, n] of Object.entries(used)) expect(n, key).toBeGreaterThan(5);
  });

  it('agrees with brute force on tiny boards with locked stacks, colour pads, fences and portals', () => {
    let solvable = 0;
    let unsolvable = 0;
    const used = { crack: 0, thaw: 0, broke: 0, thawed: 0 };
    let portalWins = 0;
    let padLevels = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const level = tiny(seed + 20_000, 'new');
      const c = compile(level);
      const want = bruteForce(c);
      const r = solve(c, initialState(c), { maxNodes: 1_000_000 });
      expect(r.solvable, `seed ${seed}`).not.toBeNull();
      // admissible from the start
      if (want !== null) expect(lowerBound(c, initialState(c)), `seed ${seed}`).toBeLessThanOrEqual(want);
      if (want === null) {
        expect(r.solvable, `seed ${seed}`).toBe(false);
        unsolvable++;
        continue;
      }
      expect(r.solvable, `seed ${seed}`).toBe(true);
      expect(r.moves.length, `seed ${seed}`).toBe(want);
      // admissible all along an optimal path: h never exceeds the placements still to go
      let s = initialState(c);
      for (const [k, m] of r.moves.entries()) {
        expect(lowerBound(c, s), `seed ${seed} step ${k}`).toBeLessThanOrEqual(want - k);
        s = place(c, s, m).state;
      }
      expect(status(c, s)).toBe('won');
      solvable++;
      const k = eventKinds(c, r.moves);
      for (const key of Object.keys(used) as (keyof typeof used)[]) if (k[key]) used[key]++;
      if (level.portals!.length) portalWins++;
      if (level.pads!.length) padLevels++;
    }
    expect(solvable).toBeGreaterThan(40);
    expect(unsolvable).toBeGreaterThan(20);
    // optimal solutions that unlock stacks on the way, on boards with portals and pads
    expect(used.thawed, 'unlocked').toBeGreaterThan(5);
    expect(portalWins).toBeGreaterThan(10);
    expect(padLevels).toBeGreaterThan(10);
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

  it('hashes include cracks and ice', () => {
    const a = mk({ cracked: [[1, 0, 2]], frozen: [[-1, 0, 'O', 2]], queue: ['OS', 'G'] });
    const t = tables(a.c);
    const h = hashState(a.c, t, a.s);
    const fewerCracks = { ...a.s, cracks: a.s.cracks.map((n) => (n ? n - 1 : 0)) };
    const lessIce = { ...a.s, ice: a.s.ice.map((n) => (n ? n - 1 : 0)) };
    const noIce = { ...a.s, ice: a.s.ice.map(() => 0) };
    const hs = [h, hashState(a.c, t, fewerCracks), hashState(a.c, t, lessIce), hashState(a.c, t, noIce)];
    expect(new Set(hs).size).toBe(4);
  });
});
