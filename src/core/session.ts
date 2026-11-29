/**
 * A play session for one level: current state, history for undo, placement count, and the
 * star rules.
 *
 * Stars:
 *   at or under par            3
 *   within par + 20% (min +2)  2
 *   otherwise                  1
 *   then -1 if undo was used (never below 1).
 * Restarting gives a clean attempt (the undo flag is cleared).
 */
import { type Compiled, type State, compile, initialState, place, status } from './engine';
import type { GameEvent, LevelDef, Move } from './types';

export interface MoveRecord {
  move: Move;
  before: State;
  events: GameEvent[];
}

export function starsFor(placements: number, par: number, usedUndo: boolean): number {
  let s = placements <= par ? 3 : placements <= par + Math.max(2, Math.ceil(par * 0.2)) ? 2 : 1;
  if (usedUndo) s--;
  return Math.max(1, s);
}

export class Session {
  readonly level: LevelDef;
  readonly c: Compiled;
  state: State;
  history: MoveRecord[] = [];
  usedUndo = false;

  constructor(level: LevelDef) {
    this.level = level;
    this.c = compile(level);
    this.state = initialState(this.c);
  }

  get placements() {
    return this.history.length;
  }

  get status() {
    return status(this.c, this.state);
  }

  /** Place a tray stack. Returns the events to animate, or null if the move is illegal. */
  play(m: Move): GameEvent[] | null {
    let r;
    try {
      r = place(this.c, this.state, m);
    } catch {
      return null;
    }
    this.history.push({ move: m, before: this.state, events: r.events });
    this.state = r.state;
    return r.events;
  }

  /** Take back the last placement, cascade and all. */
  undo(): MoveRecord | null {
    const r = this.history.pop();
    if (!r) return null;
    this.usedUndo = true;
    this.state = r.before;
    return r;
  }

  restart() {
    this.history = [];
    this.usedUndo = false;
    this.state = initialState(this.c);
  }

  stars(): number {
    return starsFor(this.placements, this.level.par, this.usedUndo);
  }
}
