/**
 * Evaluates a candidate level: bots, exact par, obstacle audit, and what the solution does.
 * Cheapest checks first, so a candidate that misses its slot's targets costs little.
 */
import { type AuditEntry, auditLevel, listObstacles } from '../../src/core/audit';
import { compile, initialState, place, toStored } from '../../src/core/engine';
import { playOnce, winCount } from '../../src/core/players';
import { mulberry32 } from '../../src/core/rng';
import { lowerBound, solve } from '../../src/core/solver';
import type { LevelDef } from '../../src/core/types';
import { type Spec, crackable } from './build';

type Range = [number, number];

/**
 * Bot wins out of 200 per difficulty tier. The owner's verdict on basics-01 … 05 (random /
 * greedy: 114/200, 11/200, 9/167, 3/101, 9/36) is the scale: tier 0 is basics-01, tier 5
 * about basics-05.
 */
export const TIERS: { greedy: Range; random: Range }[] = [
  { greedy: [190, 200], random: [50, 200] },
  { greedy: [175, 200], random: [10, 100] },
  { greedy: [140, 196], random: [4, 50] },
  { greedy: [95, 165], random: [1, 30] },
  { greedy: [55, 125], random: [1, 20] },
  { greedy: [20, 80], random: [0, 15] },
];

/** The middle of a tier, for ranking candidates. */
export const tierTarget = (t: number) => ({
  greedy: (TIERS[t].greedy[0] + TIERS[t].greedy[1]) / 2,
  random: Math.sqrt(TIERS[t].random[0] * TIERS[t].random[1]),
});

export interface Eval {
  ok: boolean;
  /** Why it was rejected (first failed check). */
  reject?: string;
  random?: number;
  greedy?: number;
  h0?: number;
  par?: number;
  nodes?: number;
  ms?: number;
  solution?: [number, number, number][];
  audit?: AuditEntry[];
  /** Greedy losses: board full / queue used up. */
  greedyFull?: number;
  greedyOut?: number;
  /** In the solution: longest cascade, stones broken, stacks thawed, cracks and thaws. */
  longest?: number;
  broke?: number;
  thawed?: number;
  hits?: number;
  /** In the solution: locked stacks opened, placements on colour pads, pours through portals. */
  unlocked?: number;
  padUse?: number;
  portalPours?: number;
  /** The first placement (1-based) that uses an obstacle: breaks, thaws, unlocks, lands on a pad, pours through a portal. */
  firstFree?: number;
  /** Open cells at the start, queue stacks. */
  open?: number;
  stacks?: number;
}

const within = (x: number, [lo, hi]: Range) => x >= lo && x <= hi;

export function evaluate(spec: Spec, level: LevelDef, opts: { maxNodes?: number; full?: boolean } = {}): Eval {
  const e: Eval = { ok: false };
  let c;
  try {
    c = compile(level);
  } catch (err) {
    return { ...e, reject: `compile: ${(err as Error).message}` };
  }
  if (!crackable(level)) return { ...e, reject: 'a cracked stone can never crack' };
  // tips promise the thickest stone and ice of the spec's range: it must be there
  if (spec.cracked && !(level.cracked ?? []).some(([, , n]) => n === spec.cracked!.cracks[1])) return { ...e, reject: 'no stone with the most cracks' };
  if (spec.frozen && !(level.frozen ?? []).some(([, , , n]) => n === spec.frozen!.ice[1])) return { ...e, reject: 'no stack with the most ice' };
  if (spec.locked && !(level.locked ?? []).some(([, , , , n]) => n === spec.locked!.pins[1])) return { ...e, reject: 'no lock with the most pins' };
  const s0 = initialState(c);
  e.open = c.cells.filter((_, i) => !c.blocked[i] && !s0.cracks[i] && !s0.stacks[i].length).length;
  e.stacks = level.queue.length;
  e.h0 = lowerBound(c, s0);
  if (e.h0 === Infinity) return { ...e, reject: 'goal out of reach' };
  e.random = winCount(c, 'random');
  e.greedy = winCount(c, 'greedy');
  const tier = TIERS[spec.tier];
  if (!opts.full && !within(e.greedy, tier.greedy)) return { ...e, reject: `greedy ${e.greedy}` };
  // On the big board (radius 3) random play scatters stacks over 37 cells and almost never
  // wins, whatever the level: there only greedy measures difficulty, and random just has a cap.
  const randomRange: Range = spec.radius === 3 ? [0, tier.random[1]] : tier.random;
  if (!opts.full && !within(e.random, randomRange)) return { ...e, reject: `random ${e.random}` };
  const t0 = performance.now();
  const r = solve(c, s0, { maxNodes: opts.maxNodes ?? 250_000 });
  e.ms = Math.round(performance.now() - t0);
  e.nodes = r.nodes;
  if (r.solvable !== true) return { ...e, reject: r.solvable === null ? 'solver gave up' : 'unsolvable' };
  e.par = r.moves.length;
  e.solution = toStored(c, r.moves);
  // what the solution does
  let s = s0;
  e.longest = e.broke = e.thawed = e.hits = e.unlocked = e.padUse = e.portalPours = 0;
  for (const [k, m] of r.moves.entries()) {
    const res = place(c, s, m);
    e.longest = Math.max(e.longest, res.events.length);
    if (c.pad[m.cell] >= 0) {
      e.padUse++;
      e.firstFree ??= k + 1;
    }
    for (const ev of res.events) {
      if (ev.type === 'pour' && c.portal[ev.to] === ev.from) {
        e.portalPours++;
        e.firstFree ??= k + 1;
      }
      if (ev.type === 'crack' || ev.type === 'thaw') {
        e.hits++;
        if (!ev.left) {
          if (ev.type === 'crack') e.broke++;
          else if (c.key[ev.cell] >= 0) e.unlocked++;
          else e.thawed++;
          e.firstFree ??= k + 1;
        }
      }
    }
    s = res.state;
  }
  // how greedy loses
  e.greedyFull = e.greedyOut = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const g = playOnce(c, 'greedy', mulberry32(seed));
    if (g.won) continue;
    let st = s0;
    for (const m of g.moves) st = place(c, st, m).state;
    if (st.tray.some((q) => q >= 0)) e.greedyFull++;
    else e.greedyOut++;
  }
  if (!opts.full && !within(e.par, spec.par)) return { ...e, reject: `par ${e.par}` };
  const unused = unusedObstacle(spec, e);
  if (!opts.full && unused) return { ...e, reject: unused };
  if (listObstacles(level).length) {
    e.audit = auditLevel({ ...level, par: e.par }, { par: e.par, random: e.random, greedy: e.greedy }, opts.maxNodes ?? 250_000, !opts.full);
    const bad = e.audit.find((a) => !a.matters);
    if (bad && !opts.full) return { ...e, reject: `${bad.obstacle} doesn't matter` };
  }
  e.ok = true;
  return e;
}

/**
 * The solution must use the slot's obstacle: break a stone (cracked-stone levels), thaw a
 * stack (frozen), open a lock (locked), place a stack on a pad (pads), pour through a portal
 * (portals). Otherwise, for a player who finds par, the obstacle is decoration. Fences have
 * no such check: they only take things away (the audit covers them). Null if it's used.
 */
export function unusedObstacle(spec: Spec, e: Eval): string | null {
  // in later sets cracked stone is mixed in, and the set's own obstacle is the theme: the wall
  // must still matter (audit), but the solution needn't break it
  const later = spec.frozen || spec.fences || spec.pads || spec.locked || spec.portals;
  if (spec.cracked && !later && !e.broke) return 'the solution breaks no stone';
  if (spec.frozen && !spec.locked && !e.thawed) return 'the solution thaws no stack';
  if (spec.locked && !e.unlocked) return 'the solution opens no lock';
  if (spec.pads && !e.padUse) return 'the solution uses no pad';
  if (spec.portals && !e.portalPours) return 'nothing pours through a portal';
  // a teaching level shows what happens next: the player keeps playing after the first one
  if (spec.teach && (e.firstFree === undefined || e.firstFree >= e.par!)) return 'the obstacle only opens on the winning placement';
  return null;
}
