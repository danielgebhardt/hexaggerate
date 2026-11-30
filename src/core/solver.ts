/**
 * Exact solver: the fewest placements that win a level.
 *
 * Iterative-deepening A* (IDA*). Every placement costs 1. The number of placements made is
 * a function of the state (queue position and used tray slots), so a transposition table
 * can simply remember, per state, the largest bound it has already failed under.
 *
 * Heuristic (admissible): no tile can be cleared unless it is on the board, and a colour
 * only clears in bursts of BURST or more. With k more placements, the stacks you can have
 * placed are limited by the fixed order they arrive in (the current tray in any order, then
 * the queue TRAY at a time): whole groups, plus part of the next one. For each k we try
 * every such choice (at most 3) and count, per colour, the tiles that would then have been
 * on the board. A colour with fewer than BURST can't clear anything more. h = the smallest k
 * with a choice that could cover every goal requirement (at least 1 while the goal isn't
 * met), or Infinity if even the whole queue can't.
 *
 * Frozen stacks: a stack under n layers of ice thaws only after n bursts next to it, and
 * before anything has thawed every burst is made of never-frozen tiles. So its tiles count
 * only if the never-frozen tiles (plus those of stacks that could thaw first) could make n
 * bursts (BURST tiles of one colour each); a locked stack needs n bursts of its key colour.
 * Where stacks are is still ignored.
 *
 * Pruning, all exact:
 *  - tray slots holding identical stacks are tried once;
 *  - in the last placement of an iteration, only placements that can set off a pour or a
 *    burst are simulated (nothing else can clear a tile);
 *  - states are hashed (Zobrist, 53 bits) into a transposition table.
 * A node budget makes the search give up (solvable: null) instead of hanging.
 */
import { type Compiled, type State, goalMet, initialState, legalMoves, place, remaining, status, top, topRun } from './engine';
import { mulberry32 } from './rng';
import { BURST, MAX_HOLD, type Move, TRAY } from './types';

export interface SolveOptions {
  /** Give up after expanding this many nodes (default 5,000,000). */
  maxNodes?: number;
  /** Don't look for solutions longer than this. */
  maxDepth?: number;
  /** Called after each IDA* iteration with its bound and the nodes it expanded. */
  onIteration?: (bound: number, nodes: number) => void;
}

export interface SolveResult {
  /** true = solved (moves is optimal), false = proven unsolvable, null = gave up (budget). */
  solvable: boolean | null;
  moves: Move[];
  /** Nodes expanded. */
  nodes: number;
}

/** Per-level tables for hashing and the heuristic. */
export interface SolverTables {
  /** Zobrist keys: [cell][height][colour], two 32-bit halves. */
  zCell: Uint32Array;
  zHeights: number;
  /** Per distinct stack (by text): a key for the tray multiset. */
  zStack: Map<string, [number, number]>;
  zNext: Uint32Array;
  zCleared: Uint32Array;
  /** Obstacle keys: [cell][count 1..MAX_HOLD], for cracks and for ice, two 32-bit halves. */
  zCrack: Uint32Array;
  zIce: Uint32Array;
  /** perColor[q][col]: tiles of colour col in queue stack q. */
  perColor: number[][];
  /** stackId[q]: the same id for queue stacks with the same contents. */
  stackId: number[];
  /** Cache for lowerBound, keyed by queue position and tray contents. */
  supply: Map<number, SupplyTable>;
  scratch: number[];
  avail: number[];
}

const MAX_H = 64;
const MAX_CLEARED = 512;

export function tables(c: Compiled): SolverTables {
  const rng = mulberry32(0x5eed);
  const r32 = () => (rng() * 4294967296) >>> 0;
  const zCell = new Uint32Array(c.cells.length * MAX_H * c.colors * 2).map(r32);
  const zStack = new Map<string, [number, number]>();
  for (const st of c.level.queue) if (!zStack.has(st)) zStack.set(st, [r32(), r32()]);
  const zNext = new Uint32Array((c.queue.length + 1) * 2).map(r32);
  const zCleared = new Uint32Array(c.colors * MAX_CLEARED * 2).map(r32);
  // drawn after the older tables, so levels without obstacles hash exactly as before
  const zCrack = new Uint32Array(c.cells.length * (MAX_HOLD + 1) * 2).map(r32);
  const zIce = new Uint32Array(c.cells.length * (MAX_HOLD + 1) * 2).map(r32);
  const perColor = c.queue.map((st) => {
    const a = Array(c.colors).fill(0);
    for (const x of st) a[x]++;
    return a;
  });
  const texts = [...new Set(c.level.queue)];
  const stackId = c.level.queue.map((st) => texts.indexOf(st));
  return { zCell, zHeights: MAX_H, zStack, zNext, zCleared, zCrack, zIce, perColor, stackId, supply: new Map(), scratch: Array(c.colors).fill(0), avail: Array(c.colors).fill(0) };
}

/** 53-bit transposition key: board (stacks, cracks, ice), queue position, tray contents (as a multiset), cleared counts. */
export function hashState(c: Compiled, t: SolverTables, s: State): number {
  let hi = 0;
  let lo = 0;
  const C = c.colors;
  for (let i = 0; i < s.stacks.length; i++) {
    const st = s.stacks[i];
    for (let h = 0; h < st.length && h < MAX_H; h++) {
      const k = ((i * MAX_H + h) * C + st[h]) * 2;
      hi ^= t.zCell[k];
      lo ^= t.zCell[k + 1];
    }
  }
  if (c.obstacles)
    for (let i = 0; i < s.stacks.length; i++) {
      if (s.cracks[i]) {
        const k = (i * (MAX_HOLD + 1) + s.cracks[i]) * 2;
        hi ^= t.zCrack[k];
        lo ^= t.zCrack[k + 1];
      }
      if (s.ice[i]) {
        const k = (i * (MAX_HOLD + 1) + s.ice[i]) * 2;
        hi ^= t.zIce[k];
        lo ^= t.zIce[k + 1];
      }
    }
  // tray: a sum, so the slot order doesn't matter
  let th = 0;
  let tl = 0;
  for (const q of s.tray) {
    if (q < 0) continue;
    const z = t.zStack.get(c.level.queue[q])!;
    th = (th + z[0]) >>> 0;
    tl = (tl + z[1]) >>> 0;
  }
  hi ^= th ^ t.zNext[s.next * 2];
  lo ^= tl ^ t.zNext[s.next * 2 + 1];
  for (let col = 0; col < C; col++) {
    const k = (col * MAX_CLEARED + Math.min(s.cleared[col], MAX_CLEARED - 1)) * 2;
    hi ^= t.zCleared[k];
    lo ^= t.zCleared[k + 1];
  }
  return (hi & 0x1fffff) * 4294967296 + (lo >>> 0);
}

interface SupplyTable {
  /**
   * options[k]: every way k more placements can be chosen, given the arrival order (the
   * current tray in any order, then whole groups of TRAY, then part of the next group), as
   * [tiles of colour 0, ..., tiles of colour C-1, total tiles]. At most 3 options per k.
   */
  options: number[][][];
}

/**
 * What k more placements can bring, which depends only on the tray's contents and the
 * queue position (cached per solve).
 */
function supply(c: Compiled, t: SolverTables, s: State): SupplyTable {
  // key: queue position plus the tray's stacks as a sorted multiset of stack ids
  const ids = s.tray.filter((q) => q >= 0).map((q) => t.stackId[q]).sort((a, b) => a - b);
  let key = s.next;
  for (const id of ids) key = key * 64 + id + 1;
  for (let k = ids.length; k < TRAY; k++) key *= 64;
  const hit = t.supply.get(key);
  if (hit) return hit;
  const C = c.colors;
  const groups: number[][] = [s.tray.filter((q) => q >= 0)];
  for (let k = s.next; k < c.queue.length; k += TRAY) {
    const g: number[] = [];
    for (let j = k; j < Math.min(k + TRAY, c.queue.length); j++) g.push(j);
    groups.push(g);
  }
  const vec = (qs: number[], base: number[]) => {
    const v = base.slice();
    for (const q of qs) {
      for (let col = 0; col < C; col++) v[col] += t.perColor[q][col];
      v[C] += c.queue[q].length;
    }
    return v;
  };
  const options: number[][][] = [[Array(C + 1).fill(0)]];
  let prefix = Array(C + 1).fill(0);
  for (const g of groups) {
    // part of this group: every subset of each size (at most 3 choose 1..2)
    for (let j = 1; j < g.length; j++) {
      const opts: number[][] = [];
      const pick = (from: number, chosen: number[]) => {
        if (chosen.length === j) {
          opts.push(vec(chosen, prefix));
          return;
        }
        for (let i = from; i < g.length; i++) pick(i + 1, [...chosen, g[i]]);
      };
      pick(0, []);
      options.push(opts);
    }
    if (g.length) {
      prefix = vec(g, prefix);
      options.push([prefix]);
    }
  }
  const table = { options };
  t.supply.set(key, table);
  return table;
}

/** Fewest more placements that could possibly meet the goal (see the file comment). */
export function lowerBound(c: Compiled, s: State, t: SolverTables = tables(c)): number {
  if (goalMet(c, s.cleared)) return 0;
  const rem = remaining(c, s.cleared);
  const C = c.colors;
  const { options } = supply(c, t, s);
  const board = t.scratch;
  board.fill(0);
  let boardTotal = 0;
  // frozen stacks, by ice: their tiles only count once enough bursts are possible to thaw them
  let frozen: { ice: number; key: number; tiles: number[]; total: number; on: boolean }[] | null = null;
  for (let i = 0; i < s.stacks.length; i++) {
    const st = s.stacks[i];
    if (s.ice[i]) {
      const tiles = Array(C).fill(0);
      for (let h = 0; h < st.length; h++) tiles[st[h]]++;
      (frozen ??= []).push({ ice: s.ice[i], key: c.key[i], tiles, total: st.length, on: false });
      continue;
    }
    boardTotal += st.length;
    for (let h = 0; h < st.length; h++) board[st[h]]++;
  }
  const avail = t.avail;
  for (let k = 1; k < options.length; k++) {
    for (const v of options[k]) {
      let total = boardTotal + v[C];
      for (let col = 0; col < C; col++) avail[col] = board[col] + v[col];
      if (frozen) {
        // Before the first stack thaws, every burst is made of tiles that were never frozen;
        // a stack with ice n needs n bursts next to it first (a locked one: n bursts of its
        // key colour); a thawed stack's tiles can then help thaw the next. So a stack can only
        // ever thaw if the tiles of the never-frozen and the earlier-thawed stacks could make
        // those bursts. Repeat until no more stacks can join (a fixpoint).
        for (const f of frozen) f.on = false;
        let bursts = 0;
        for (let col = 0; col < C; col++) bursts += Math.floor(avail[col] / BURST);
        for (let grew = true; grew; ) {
          grew = false;
          for (const f of frozen) {
            if (f.on) continue;
            const can = f.key < 0 ? bursts : Math.floor(avail[f.key] / BURST);
            if (f.ice > can) continue;
            f.on = grew = true;
            bursts = 0;
            for (let col = 0; col < C; col++) {
              avail[col] += f.tiles[col];
              bursts += Math.floor(avail[col] / BURST);
            }
            total += f.total;
          }
        }
      }
      let ok = true;
      let clearable = 0;
      for (let col = 0; col < C; col++) {
        // a colour clears only in bursts of BURST or more
        const can = avail[col] >= BURST ? avail[col] : 0;
        if (rem.colors[col] > 0 && can < rem.colors[col]) {
          ok = false;
          break;
        }
        clearable += can;
      }
      if (ok && Math.min(clearable, total) >= rem.total) return k;
    }
  }
  return Infinity;
}

/** Could placing `stack` on `cell` set off any event at all? (Frozen neighbours never pour.) */
function canReact(c: Compiled, s: State, stack: number[], cell: number): boolean {
  if (topRun(stack) >= BURST) return true;
  const col = top(stack);
  for (const n of c.nb[cell]) if (n >= 0 && !s.ice[n] && s.stacks[n].length && top(s.stacks[n]) === col) return true;
  return false;
}

/** Neighbours of `cell` holding any tile of the stack's top colour (a weak hint of future merges). */
function touching(c: Compiled, s: State, stack: number[], cell: number): number {
  const col = top(stack);
  let k = 0;
  for (const n of c.nb[cell]) if (n >= 0 && s.stacks[n].includes(col)) k++;
  return k;
}

class Budget extends Error {}

export function solve(c: Compiled, from: State = initialState(c), opts: SolveOptions = {}): SolveResult {
  const maxNodes = opts.maxNodes ?? 5_000_000;
  const maxDepth = opts.maxDepth ?? Infinity;
  const t = tables(c);
  let nodes = 0;
  if (goalMet(c, from.cleared)) return { solvable: true, moves: [], nodes };
  const failed = new Map<number, number>();
  const path: Move[] = [];

  /** Search for a win within `bound` more placements. Returns true, or the smallest f over the bound. */
  const dfs = (s: State, bound: number): number | true => {
    if (++nodes > maxNodes) throw new Budget();
    const key = hashState(c, t, s);
    const seen = failed.get(key);
    if (seen !== undefined && seen >= bound) return Infinity;
    let min = Infinity;
    const moves = legalMoves(c, s, true);
    if (bound === 1) {
      // last placement: only one that reacts can win
      for (const m of moves) {
        if (!canReact(c, s, c.queue[s.tray[m.slot]], m.cell)) continue;
        const n = place(c, s, m).state;
        if (goalMet(c, n.cleared)) {
          path.push(m);
          return true;
        }
      }
      // anything else needs at least one more placement
      min = 2;
    } else {
      const kids: { m: Move; s: State; h: number; score: number }[] = [];
      for (const m of moves) {
        const { state: n, events } = place(c, s, m);
        const st = status(c, n);
        if (st === 'won') {
          path.push(m);
          return true;
        }
        if (st === 'lost') continue;
        // most promising first: clears, then merges, then next to its own colour
        let score = 0;
        for (const e of events) score += e.type === 'burst' ? e.count * 100 : e.type === 'pour' ? e.count * 10 : 30;
        if (!events.length) score += touching(c, s, c.queue[s.tray[m.slot]], m.cell);
        kids.push({ m, s: n, h: lowerBound(c, n, t), score });
      }
      kids.sort((a, b) => a.h - b.h || b.score - a.score);
      for (const k of kids) {
        if (1 + k.h > bound) {
          min = Math.min(min, 1 + k.h);
          continue;
        }
        path.push(k.m);
        const r = dfs(k.s, bound - 1);
        if (r === true) return true;
        path.pop();
        min = Math.min(min, 1 + r);
      }
    }
    failed.set(key, bound);
    return min;
  };

  try {
    let bound = lowerBound(c, from, t);
    while (bound !== Infinity && bound <= maxDepth) {
      const before = nodes;
      const r = dfs(from, bound);
      opts.onIteration?.(bound, nodes - before);
      if (r === true) return { solvable: true, moves: path.slice(), nodes };
      bound = r;
    }
    return { solvable: false, moves: [], nodes };
  } catch (e) {
    if (e instanceof Budget) return { solvable: null, moves: [], nodes };
    throw e;
  }
}

/**
 * Brute force for tests: breadth-first over every legal move (no pruning, no symmetry, no
 * heuristic, no hashing). Returns the fewest placements to win, or null if no win exists.
 */
export function bruteForce(c: Compiled, maxStates = 2_000_000): number | null {
  let layer: State[] = [initialState(c)];
  if (goalMet(c, layer[0].cleared)) return 0;
  let count = 0;
  for (let depth = 1; layer.length; depth++) {
    const next: State[] = [];
    for (const s of layer)
      for (const m of legalMoves(c, s)) {
        const n = place(c, s, m).state;
        if (++count > maxStates) throw new Error('bruteForce: too many states');
        const st = status(c, n);
        if (st === 'won') return depth;
        if (st === 'playing') next.push(n);
      }
    layer = next;
  }
  return null;
}
