import { type Compiled, type State, cellIndex, compile, initialState } from '../src/core/engine';
import type { LevelDef } from '../src/core/types';

/** A small test level: radius 1 unless given, stacks as [q, r, 'letters']. */
export function mk(opts: Partial<LevelDef> & { queue?: string[] } = {}): { c: Compiled; s: State; at: (q: number, r: number) => number } {
  const level: LevelDef = {
    id: 'test',
    name: 'test',
    tip: '',
    radius: 1,
    queue: ['O'],
    goal: { total: 10 },
    par: 1,
    ...opts,
  };
  const c = compile(level);
  return { c, s: initialState(c), at: (q, r) => cellIndex(c, q, r) };
}
