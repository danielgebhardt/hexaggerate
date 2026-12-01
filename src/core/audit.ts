/**
 * Obstacle audit: an obstacle only earns its place if the level is different without it.
 * Each obstacle is neutralised in turn and the level is re-solved and re-played by the bots:
 *
 *  - cracked stone  -> plain stone (it never breaks); stones on neighbouring cells form one
 *                     obstacle (a cracked wall) and are neutralised together
 *  - frozen stack   -> a plain stack (no ice: it takes part from the start)
 *  - fence line     -> removed (fences joined end to end form one line)
 *  - colour pad     -> removed (any stack may go there)
 *  - locked stack   -> a plain stack (no lock)
 *  - portal         -> removed (its two cells are no longer linked)
 *
 * Verdict: the obstacle matters if neutralising it changes par (or makes the level
 * unsolvable), or changes the greedy bot's wins by at least GREEDY_DELTA out of 200, or the
 * random bot's by at least RANDOM_DELTA. A variant whose par the solver can't prove within
 * the budget counts as unchanged par.
 */
import { compile } from './engine';
import { distance } from './hex';
import { winCount } from './players';
import { solve } from './solver';
import type { LevelDef } from './types';

export const GREEDY_DELTA = 10;
export const RANDOM_DELTA = 8;

export interface Obstacle {
  name: string;
  kind: 'cracked' | 'frozen' | 'fence' | 'pad' | 'locked' | 'portal';
  variant: LevelDef;
}

const clone = (l: LevelDef): LevelDef => JSON.parse(JSON.stringify(l));

/** Groups of cracked stone on neighbouring cells (a cracked wall is one obstacle), as indexes into l.cracked. */
export function crackedGroups(l: LevelDef): number[][] {
  const cr = l.cracked ?? [];
  const seen = new Set<number>();
  const out: number[][] = [];
  for (let i = 0; i < cr.length; i++) {
    if (seen.has(i)) continue;
    const group = [i];
    seen.add(i);
    for (let k = 0; k < group.length; k++) {
      const [q, r] = cr[group[k]];
      for (let j = 0; j < cr.length; j++)
        if (!seen.has(j) && distance({ q, r }, { q: cr[j][0], r: cr[j][1] }) === 1) {
          seen.add(j);
          group.push(j);
        }
    }
    out.push(group.sort((a, b) => a - b));
  }
  return out;
}

/**
 * The corners of the edge between neighbouring cells a and b: each corner is shared with one
 * of the two cells that neighbour both (named by the sorted three cells).
 */
function edgeCorners(q1: number, r1: number, q2: number, r2: number): string[] {
  const out: string[] = [];
  for (const d of [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]) {
    const q = q1 + d[0];
    const r = r1 + d[1];
    if (distance({ q, r }, { q: q2, r: r2 }) === 1) out.push([`${q1},${r1}`, `${q2},${r2}`, `${q},${r}`].sort().join('|'));
  }
  return out;
}

/** Fences joined end to end (sharing a corner) form one fence line: indexes into l.fences. */
export function fenceLines(l: LevelDef): number[][] {
  const fs = (l.fences ?? []).map(([q1, r1, q2, r2]) => edgeCorners(q1, r1, q2, r2));
  const seen = new Set<number>();
  const out: number[][] = [];
  for (let i = 0; i < fs.length; i++) {
    if (seen.has(i)) continue;
    const line = [i];
    seen.add(i);
    for (let k = 0; k < line.length; k++)
      for (let j = 0; j < fs.length; j++)
        if (!seen.has(j) && fs[j].some((x) => fs[line[k]].includes(x))) {
          seen.add(j);
          line.push(j);
        }
    out.push(line.sort((a, b) => a - b));
  }
  return out;
}

export function listObstacles(l: LevelDef): Obstacle[] {
  const out: Obstacle[] = [];
  for (const g of crackedGroups(l)) {
    const v = clone(l);
    v.cracked = v.cracked!.filter((_, j) => !g.includes(j));
    v.blocked = [...(v.blocked ?? []), ...g.map((j) => [l.cracked![j][0], l.cracked![j][1]] as [number, number])];
    const name = g.map((j) => `${l.cracked![j][0]},${l.cracked![j][1]}(${l.cracked![j][2]})`).join(' ');
    out.push({ name: `cracked ${name}`, kind: 'cracked', variant: v });
  }
  for (const g of fenceLines(l)) {
    const v = clone(l);
    v.fences = v.fences!.filter((_, j) => !g.includes(j));
    out.push({ name: `fence ${g.map((j) => l.fences![j].join(',')).join(' ')}`, kind: 'fence', variant: v });
  }
  (l.pads ?? []).forEach(([q, r, k], i) => {
    const v = clone(l);
    v.pads = v.pads!.filter((_, j) => j !== i);
    out.push({ name: `pad ${q},${r} ${k}`, kind: 'pad', variant: v });
  });
  (l.locked ?? []).forEach(([q, r, st, k, n], i) => {
    const v = clone(l);
    v.locked = v.locked!.filter((_, j) => j !== i);
    v.start = [...(v.start ?? []), [q, r, st]];
    out.push({ name: `locked ${q},${r} ${st} key ${k} (${n})`, kind: 'locked', variant: v });
  });
  (l.portals ?? []).forEach((p, i) => {
    const v = clone(l);
    v.portals = v.portals!.filter((_, j) => j !== i);
    out.push({ name: `portal ${p.join(',')}`, kind: 'portal', variant: v });
  });
  (l.frozen ?? []).forEach(([q, r, st, n], i) => {
    const v = clone(l);
    v.frozen = v.frozen!.filter((_, j) => j !== i);
    v.start = [...(v.start ?? []), [q, r, st]];
    out.push({ name: `frozen ${q},${r} ${st} (${n})`, kind: 'frozen', variant: v });
  });
  return out;
}

export interface AuditEntry {
  obstacle: string;
  kind: Obstacle['kind'];
  /** Par without it: a number, null = unsolvable, undefined = the solver gave up. */
  par: number | null | undefined;
  random: number;
  greedy: number;
  matters: boolean;
  /** What changed: 'par', 'greedy', 'random' (the first that did), or ''. */
  why: string;
}

export interface Baseline {
  par: number;
  random: number;
  greedy: number;
}

export function auditLevel(l: LevelDef, base: Baseline, maxNodes = 300_000, stopOnFail = false): AuditEntry[] {
  const out: AuditEntry[] = [];
  for (const o of listObstacles(l)) {
    const c = compile(o.variant);
    const r = solve(c, undefined, { maxNodes });
    const par = r.solvable === null ? undefined : r.solvable ? r.moves.length : null;
    const random = winCount(c, 'random');
    const greedy = winCount(c, 'greedy');
    let why = '';
    if (par !== undefined && par !== base.par) why = 'par';
    else if (Math.abs(greedy - base.greedy) >= GREEDY_DELTA) why = 'greedy';
    else if (Math.abs(random - base.random) >= RANDOM_DELTA) why = 'random';
    out.push({ obstacle: o.name, kind: o.kind, par, random, greedy, matters: !!why, why });
    if (stopOnFail && !why) break;
  }
  return out;
}
