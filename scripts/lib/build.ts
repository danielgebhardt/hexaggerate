/**
 * Builds a candidate level from a spec and a seed (deterministic: same spec and seed, same
 * level). The spec says what kind of level a slot wants; the seed fills in the details.
 */
import { type Axial, DIRS, cellsInRadius, distance } from '../../src/core/hex';
import { type Rng, mulberry32 } from '../../src/core/rng';
import type { LevelDef } from '../../src/core/types';

type Range = [number, number];
type Where = 'rim' | 'inner' | 'any' | 'ring1' | 'ring2';

export interface Spec {
  /** Permanent id, name and one-line tip of the level this spec makes. */
  id: string;
  name: string;
  tip: string;
  /** Difficulty tier 0 (tutorial) … 5 (hardest): bot win targets, see TIERS. */
  tier: number;
  radius: 2 | 3;
  /** Plain stone: how many cells, and where (pairs mirrored through the centre). */
  blocked?: Range;
  where?: Where;
  /** The centre cell is stone. */
  pillar?: boolean;
  /** Colours that can burst, and how many bursts' worth (10 tiles each) of each. */
  colors: string;
  bursts: Range;
  /** Extra tiles per burstable colour beyond its bursts (under 10). */
  slack: Range;
  /** Clutter: colours with fewer than 10 tiles in the whole level (they can never burst). */
  clutter?: string;
  clutterTiles?: Range;
  /** 'total', or the colour letters the goal asks for. */
  goal: string;
  /** Goal size as a fraction of the tiles that could burst (rounded down to tens). */
  goalShare?: number;
  /** Queue stacks: one colour each, two runs, or 1–3 runs. Tiles per stack. */
  style: 'mono' | 'duo' | 'mixed';
  size: Range;
  /** Old towers on the board at the start (tiles each). */
  start?: Range;
  startSize?: Range;
  /** Cracked stone: how many, cracks each, and where. */
  cracked?: { n: Range; cracks: Range; where?: Where; arcs?: boolean; single?: boolean };
  /** Frozen stacks: how many, ice each, tiles each, and the share of goal colour inside. */
  frozen?: { n: Range; ice: Range; size: Range };
  /**
   * Fence lines: arcs along the boundary between ring d and ring d + 1 (d = 1 or 2), `len`
   * ring-d cells long, n lines (mirrored through the centre when n is 2).
   */
  fences?: { n: Range; len: Range; ring?: number };
  /** Colour pads on free cells, in the goal colour(s) or any burstable colour. */
  pads?: { n: Range; goalColor?: boolean };
  /** Locked stacks: how many, pins each, tiles each; the key is a burstable colour. */
  locked?: { n: Range; pins: Range; size: Range };
  /** Portals: pairs of mirrored cells (a and -a) at least 2 from the centre. */
  portals?: { n: Range };
  /** Accepted par. */
  par: Range;
  /** A teaching level: the solution must break a stone / thaw a stack before its last placement. */
  teach?: boolean;
  /** Solver node budget for proving par (default 250k, about a second). */
  budget?: number;
}

const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng() * a.length)];
const int = (rng: Rng, [lo, hi]: Range) => lo + Math.floor(rng() * (hi - lo + 1));
const key = (a: Axial) => `${a.q},${a.r}`;

function shuffle<T>(rng: Rng, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ORIGIN = { q: 0, r: 0 };

function cellsWhere(radius: number, where: Where): Axial[] {
  const all = cellsInRadius(radius);
  const d = (a: Axial) => distance(a, ORIGIN);
  switch (where) {
    case 'rim':
      return all.filter((a) => d(a) === radius);
    case 'inner':
      return all.filter((a) => d(a) < radius && d(a) > 0);
    case 'ring1':
      return all.filter((a) => d(a) === 1);
    case 'ring2':
      return all.filter((a) => d(a) === 2);
    default:
      return all.filter((a) => d(a) > 0);
  }
}

/**
 * Take `n` cells from `from` that are still free, in mirrored pairs (a and -a) where possible,
 * so boards look designed.
 */
function takeCells(rng: Rng, from: Axial[], n: number, used: Set<string>): Axial[] {
  const out: Axial[] = [];
  const pool = shuffle(rng, from.filter((a) => !used.has(key(a))));
  for (const a of pool) {
    if (out.length >= n) break;
    if (used.has(key(a))) continue;
    const m = { q: -a.q, r: -a.r };
    const pair = out.length + 2 <= n && !used.has(key(m)) && key(m) !== key(a);
    used.add(key(a));
    out.push(a);
    if (pair) {
      used.add(key(m));
      out.push(m);
    }
  }
  return out;
}

/** The cells at distance d from the centre, walking round the ring (d >= 1). */
export function ring(d: number): Axial[] {
  const out: Axial[] = [];
  let a = { q: DIRS[4].q * d, r: DIRS[4].r * d };
  for (let side = 0; side < 6; side++)
    for (let j = 0; j < d; j++) {
      out.push(a);
      a = { q: a.q + DIRS[side].q, r: a.r + DIRS[side].r };
    }
  return out;
}

/**
 * Two mirrored arcs of n cells in all (n/2 each, contiguous) on ring d, or one arc of n with
 * `single`: cracked walls. Cells
 * already used are skipped (the arcs may then be broken up).
 */
function takeArcs(rng: Rng, d: number, n: number, used: Set<string>, single = false): Axial[] {
  const rg = ring(d);
  const half = single ? n : Math.max(1, Math.round(n / 2));
  const k0 = Math.floor(rng() * rg.length);
  const out: Axial[] = [];
  for (let j = 0; j < half && out.length < n; j++) {
    const a = rg[(k0 + j) % rg.length];
    for (const b of single ? [a] : [a, { q: -a.q + 0, r: -a.r + 0 }]) {
      if (out.length >= n || used.has(key(b))) continue;
      used.add(key(b));
      out.push(b);
    }
  }
  return out;
}

/** A tile pool: colour letter → tiles left. */
type Pool = Map<string, number>;

const left = (p: Pool) => [...p.values()].reduce((a, b) => a + b, 0);

/** Draw a colour from the pool, weighted by tiles left, not `avoid`. */
function draw(rng: Rng, p: Pool, avoid: string | null, prefer?: string): string | null {
  const opts = [...p.entries()].filter(([ch, n]) => n > 0 && ch !== avoid);
  if (!opts.length) return null;
  if (prefer && opts.some(([ch]) => ch === prefer) && rng() < 0.6) return prefer;
  let t = rng() * opts.reduce((a, [, n]) => a + n, 0);
  for (const [ch, n] of opts) {
    t -= n;
    if (t < 0) return ch;
  }
  return opts[opts.length - 1][0];
}

/** One stack of about `size` tiles with `runs` colour runs, taken from the pool. */
function makeStack(rng: Rng, p: Pool, size: number, runs: number, prefer?: string): string {
  let st = '';
  let last: string | null = null;
  runs = Math.max(1, Math.min(runs, size));
  for (let k = 0; k < runs; k++) {
    const ch = draw(rng, p, last, k === runs - 1 ? prefer : undefined);
    if (!ch) break;
    const want = k === runs - 1 ? size - st.length : Math.max(1, Math.round((size - st.length) / (runs - k)) + int(rng, [-1, 0]));
    const n = Math.max(1, Math.min(want, p.get(ch)!));
    st += ch.repeat(n);
    p.set(ch, p.get(ch)! - n);
    last = ch;
  }
  return st;
}

export function build(spec: Spec, seed: number): LevelDef {
  const rng = mulberry32(seed);
  const R = spec.radius;
  const used = new Set<string>();
  const blocked: [number, number][] = [];
  if (spec.pillar) {
    blocked.push([0, 0]);
    used.add('0,0');
  }
  if (spec.blocked) for (const a of takeCells(rng, cellsWhere(R, spec.where ?? 'rim'), int(rng, spec.blocked), used)) blocked.push([a.q, a.r]);
  const cracked: [number, number, number][] = [];
  if (spec.cracked) {
    const n = int(rng, spec.cracked.n);
    const w = spec.cracked.where ?? 'any';
    const cells = spec.cracked.arcs ? takeArcs(rng, w === 'ring1' ? 1 : w === 'ring2' ? 2 : R, n, used, spec.cracked.single) : takeCells(rng, cellsWhere(R, w), n, used);
    // the first (and its mirror) gets the most cracks, so the tip's promise holds
    cells.forEach((a, k) => cracked.push([a.q, a.r, k < 2 ? spec.cracked!.cracks[1] : int(rng, spec.cracked!.cracks)]));
  }

  // tiles: each burstable colour gets its bursts' worth plus a little slack
  const pool: Pool = new Map();
  let burstable = 0;
  const perColor: Record<string, number> = {};
  for (const ch of spec.colors) {
    const n = 10 * int(rng, spec.bursts) + int(rng, spec.slack);
    pool.set(ch, n);
    perColor[ch] = n;
    burstable += n - (n % 10);
  }
  for (const ch of spec.clutter ?? '') pool.set(ch, int(rng, spec.clutterTiles ?? [4, 9]));
  const goalColors = spec.goal === 'total' ? '' : spec.goal;

  // frozen stacks: mostly goal (or burstable) colours inside, so thawing them is worth it
  const frozen: [number, number, string, number][] = [];
  if (spec.frozen) {
    const cells = takeCells(rng, cellsWhere(R, 'any'), int(rng, spec.frozen.n), used);
    for (const a of cells) {
      const size = int(rng, spec.frozen.size);
      const runs = size >= 4 && rng() < 0.5 ? 2 : 1;
      const st = makeStack(rng, pool, size, runs, goalColors ? pick(rng, [...goalColors]) : pick(rng, [...spec.colors]));
      if (st) frozen.push([a.q, a.r, st, frozen.length ? int(rng, spec.frozen.ice) : spec.frozen.ice[1]]);
    }
  }
  // locked stacks: like frozen ones, keyed to a burstable colour
  const locked: [number, number, string, string, number][] = [];
  if (spec.locked) {
    const cells = takeCells(rng, cellsWhere(R, 'any'), int(rng, spec.locked.n), used);
    for (const a of cells) {
      const size = int(rng, spec.locked.size);
      const st = makeStack(rng, pool, size, size >= 4 && rng() < 0.5 ? 2 : 1, goalColors ? pick(rng, [...goalColors]) : pick(rng, [...spec.colors]));
      // the key is a colour not in the stack (its own tiles can't help open it), if there is one
      const keys = [...spec.colors].filter((ch) => !st.includes(ch));
      if (st) locked.push([a.q, a.r, st, pick(rng, keys.length ? keys : [...spec.colors]), locked.length ? int(rng, spec.locked.pins) : spec.locked.pins[1]]);
    }
  }
  // old towers
  const start: [number, number, string][] = [];
  if (spec.start) {
    const cells = takeCells(rng, cellsWhere(R, 'any'), int(rng, spec.start), used);
    for (const a of cells) {
      const st = makeStack(rng, pool, int(rng, spec.startSize ?? [3, 6]), int(rng, [2, 3]));
      if (st) start.push([a.q, a.r, st]);
    }
  }
  // colour pads on cells still free
  const pads: [number, number, string][] = [];
  if (spec.pads)
    for (const a of takeCells(rng, cellsWhere(R, 'any'), int(rng, spec.pads.n), used))
      pads.push([a.q, a.r, pick(rng, [...(spec.pads.goalColor && goalColors ? goalColors : spec.colors)])]);
  // portals: mirrored pairs, anywhere but stone (cracked stone too: the audit turns it into plain stone)
  const portals: [number, number, number, number][] = [];
  if (spec.portals) {
    const stone = new Set([...blocked, ...cracked].map(([q, r]) => `${q},${r}`));
    const ends = shuffle(rng, cellsInRadius(R).filter((a) => distance(a, ORIGIN) >= 2 && !stone.has(key(a)) && !stone.has(`${-a.q + 0},${-a.r + 0}`)));
    const taken = new Set<string>();
    for (const a of ends) {
      if (portals.length >= int(rng, spec.portals.n)) break;
      const b = { q: -a.q + 0, r: -a.r + 0 };
      if (taken.has(key(a)) || taken.has(key(b))) continue;
      taken.add(key(a));
      taken.add(key(b));
      portals.push([a.q, a.r, b.q, b.r]);
    }
  }
  // fence lines: arcs between ring d and ring d + 1 (edges next to stone are left out)
  const fences: [number, number, number, number][] = [];
  if (spec.fences) {
    const stone = new Set(blocked.map(([q, r]) => `${q},${r}`));
    const d = Math.min(spec.fences.ring ?? (R === 3 ? int(rng, [1, 2]) : 1), R - 1);
    const rg = ring(d);
    const lines = int(rng, spec.fences.n);
    const len = int(rng, spec.fences.len);
    const k0 = Math.floor(rng() * rg.length);
    const seen = new Set<string>();
    for (let line = 0; line < lines; line++) {
      // the second line is the first one mirrored through the centre
      const flip = line % 2 ? -1 : 1;
      const start = line < 2 ? k0 : Math.floor(rng() * rg.length);
      for (let j = 0; j < len; j++) {
        const c0 = rg[(start + j) % rg.length];
        const a = { q: flip * c0.q + 0, r: flip * c0.r + 0 };
        for (const dir of DIRS) {
          const b = { q: a.q + dir.q, r: a.r + dir.r };
          if (distance(b, ORIGIN) !== d + 1 || stone.has(key(a)) || stone.has(key(b))) continue;
          const id = [key(a), key(b)].sort().join('|');
          if (seen.has(id)) continue;
          seen.add(id);
          fences.push([a.q, a.r, b.q, b.r]);
        }
      }
    }
  }
  // the queue takes every tile left
  const queue: string[] = [];
  while (left(pool) > 0) {
    const size = int(rng, spec.size);
    const runs = spec.style === 'mono' ? 1 : spec.style === 'duo' ? 2 : int(rng, [1, 3]);
    const st = makeStack(rng, pool, size, runs);
    if (!st) break;
    queue.push(st);
  }
  // a stack that would burst on its own as it lands would be odd: there are none (size < 10)

  const share = spec.goalShare ?? 1;
  const goal: LevelDef['goal'] = {};
  if (!goalColors) goal.total = Math.max(10, Math.floor((burstable * share) / 10) * 10);
  else {
    goal.colors = {};
    for (const ch of goalColors) {
      const can = perColor[ch] - (perColor[ch] % 10);
      (goal.colors as Record<string, number>)[ch] = Math.max(10, Math.floor((can * share) / 10) * 10);
    }
  }
  const level: LevelDef = { id: spec.id, name: spec.name, tip: spec.tip, radius: R, queue, goal, par: 0 };
  if (blocked.length) level.blocked = blocked.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  if (start.length) level.start = start;
  if (cracked.length) level.cracked = cracked.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  if (frozen.length) level.frozen = frozen;
  if (fences.length) level.fences = fences;
  if (pads.length) level.pads = pads;
  if (locked.length) level.locked = locked;
  if (portals.length) level.portals = portals;
  return level;
}

/** Every cracked stone has a neighbour that can ever hold a stack (else it could never crack). */
export function crackable(l: LevelDef): boolean {
  const stone = new Set((l.blocked ?? []).map(([q, r]) => `${q},${r}`));
  const inBoard = (q: number, r: number) => distance({ q, r }, ORIGIN) <= l.radius;
  return (l.cracked ?? []).every(([q, r]) => DIRS.some((d) => inBoard(q + d.q, r + d.r) && !stone.has(`${q + d.q},${r + d.r}`)));
}
