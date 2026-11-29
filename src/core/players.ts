/**
 * Simulated players, to see how forgiving a level is (reported, never asserted):
 *
 *  - random: picks uniformly among all legal placements.
 *  - greedy: tries every placement and takes the one that clears the most tiles now,
 *            then the one that merges the most tiles, then a random one. No lookahead.
 *
 * Neither undoes, so a full board or an empty queue is a loss.
 */
import { type Compiled, type State, initialState, legalMoves, place, status } from './engine';
import { type Rng, mulberry32 } from './rng';
import type { Move } from './types';

export type PlayerKind = 'random' | 'greedy';

const pick = <T>(rng: Rng, a: T[]): T => a[Math.floor(rng() * a.length)];

export function playerMove(c: Compiled, s: State, kind: PlayerKind, rng: Rng): Move | null {
  const moves = legalMoves(c, s);
  if (!moves.length) return null;
  if (kind === 'random') return pick(rng, moves);
  let best: Move[] = [];
  let bestScore = -1;
  for (const m of moves) {
    const { events } = place(c, s, m);
    let score = 0;
    for (const e of events) score += e.type === 'burst' ? e.count * 1000 : e.type === 'pour' ? e.count : 0;
    if (score > bestScore) {
      bestScore = score;
      best = [m];
    } else if (score === bestScore) best.push(m);
  }
  return pick(rng, best);
}

/** Play one game; returns the moves made and whether it was won. */
export function playOnce(c: Compiled, kind: PlayerKind, rng: Rng): { won: boolean; moves: Move[] } {
  let s = initialState(c);
  const moves: Move[] = [];
  for (;;) {
    const st = status(c, s);
    if (st !== 'playing') return { won: st === 'won', moves };
    const m = playerMove(c, s, kind, rng)!;
    moves.push(m);
    s = place(c, s, m).state;
  }
}

/** Wins out of `runs` games, seeds 1..runs. */
export function winCount(c: Compiled, kind: PlayerKind, runs = 200): number {
  let ok = 0;
  for (let seed = 1; seed <= runs; seed++) if (playOnce(c, kind, mulberry32(seed)).won) ok++;
  return ok;
}
