/**
 * The levels, in play order (src/core/sets.ts). Ids are permanent (saves are keyed by them).
 * Stacks are written bottom to top in colour letters (src/core/types.ts):
 *   O orange, S sky blue, G green, Y yellow, B blue, V vermillion, P purple.
 *
 * basics-01 … basics-05 were made by hand and live here. Every other level was made by
 * scripts/generate.ts and lives in levels.json. Every level is frozen in levels.lock.json:
 * tests/levels.test.ts fails if a shipped level, or its par, ever changes.
 */
import { ALL_IDS } from '../core/sets';
import type { LevelDef } from '../core/types';
import generated from './levels.json';

/** The hand-made levels (never change them: see CLAUDE.md). */
export const HAND: LevelDef[] = [
  {
    id: 'basics-01',
    name: 'First Stack',
    tip: 'Drop a stack next to the same colour: matching tops flow together. Ten in a row burst!',
    radius: 2,
    queue: ['OOO', 'SSS', 'OOOO', 'SS', 'OOO', 'SSSS', 'OO', 'SSS', 'OOOO', 'SS', 'OOO', 'SSSS', 'OOO', 'SSS', 'OO'],
    goal: { total: 20 },
    par: 7,
  },
  {
    id: 'basics-02',
    name: 'Chain Reaction',
    tip: 'When a stack gives its top away, the colour underneath can pull from its own neighbours.',
    radius: 2,
    queue: ['SOO', 'PPS', 'OOS', 'SSP', 'POO', 'OSS', 'PPO', 'SSO', 'OPP', 'SOO', 'PSS', 'OOP', 'SPP', 'OSS', 'PPO', 'SOO', 'PSS', 'OOP'],
    goal: { total: 30 },
    par: 11,
  },
  {
    id: 'basics-03',
    name: 'Old Towers',
    tip: 'Stacks already on the board count too. Dig down to the colours buried inside them.',
    radius: 2,
    start: [[-1, -1, 'PPPOO'], [1, -1, 'OOOSS'], [-2, 1, 'SSSPP'], [1, 1, 'PPSSS'], [0, 0, 'SSOOP']],
    queue: ['OOO', 'PPSS', 'SSO', 'OOPP', 'PPS', 'SOOO', 'PPSS', 'OOS', 'SSPP', 'OOP', 'SSS', 'PPP'],
    goal: { total: 40 },
    par: 5,
  },
  {
    id: 'basics-04',
    name: 'Yellow Fever',
    tip: 'Only yellow counts here. Keep the other colours out of its way.',
    radius: 2,
    start: [[0, 0, 'OSPY'], [-2, 2, 'YYPS'], [2, -2, 'SOYY']],
    queue: ['YYYO', 'SPP', 'OYYY', 'PSSY', 'YYS', 'OOPY', 'SYYY', 'PPO', 'OSYY', 'YYP', 'SOO', 'PYYY'],
    goal: { colors: { Y: 20 } },
    par: 8,
  },
  {
    id: 'basics-05',
    name: 'Tight Squeeze',
    tip: 'Some colours can never make ten. Herd them together, or they will fill the board.',
    radius: 3,
    // a stone rim and a stone pillar in the middle
    blocked: [
      [0, -3], [1, -3], [2, -3], [3, -3], [-1, -2], [3, -2], [-2, -1], [3, -1], [-3, 0], [0, 0],
      [3, 0], [-3, 1], [2, 1], [-3, 2], [1, 2], [-3, 3], [-2, 3], [-1, 3], [0, 3],
    ],
    // junk: green and blue have 6 tiles each, so they can never burst
    start: [[0, -2, 'GG'], [0, 2, 'BB'], [-2, 0, 'GG'], [2, 0, 'BB'], [2, -2, 'GG'], [-2, 2, 'BB']],
    // yellow and purple are clutter too (7 each)
    queue: ['YOOO', 'PSSS', 'OOYS', 'SSPO', 'YOOS', 'PSSO', 'YOO', 'PSS', 'YSOO', 'POSS', 'OOO', 'SSS', 'YOSS', 'POOS', 'OOS', 'SSO', 'YO', 'PS'],
    goal: { total: 30 },
    par: 11,
  },
];

/** Optimal solutions of the hand-made levels, [tray slot, q, r] per placement (kept apart so the levels above stay as shipped). */
const HAND_SOLUTIONS: Record<string, [number, number, number][]> = {
  'basics-01': [[0,0,-2],[2,1,-2],[1,0,-2],[1,2,-2],[0,1,-2],[2,0,-2],[1,1,-2]],
  'basics-02': [[0,0,-2],[1,1,-2],[2,2,-2],[0,0,-1],[1,1,-2],[2,1,-1],[0,2,-2],[1,1,-1],[2,1,-2],[2,0,-2],[1,1,-2]],
  'basics-03': [[1,-1,1],[2,1,0],[0,2,-1],[0,-1,0],[1,-1,0]],
  'basics-04': [[2,1,-1],[0,1,-2],[1,-1,0],[2,0,-1],[1,-2,1],[0,-1,1],[0,-1,0],[2,-2,1]],
  'basics-05': [[0,1,-2],[1,-1,-1],[2,0,-1],[1,1,-1],[0,1,0],[2,0,1],[1,2,-1],[0,-1,0],[2,-1,2],[2,1,1],[1,-1,1]],
};

const byId = new Map<string, LevelDef>();
for (const l of HAND) byId.set(l.id, { ...l, solution: HAND_SOLUTIONS[l.id] });
for (const l of generated as LevelDef[]) {
  if (byId.has(l.id)) throw new Error(`level ${l.id} is defined twice`);
  byId.set(l.id, l);
}

/** Every level that exists, in play order. */
export const LEVELS: LevelDef[] = ALL_IDS.flatMap((id) => byId.get(id) ?? []);

export const levelById = (id: string) => byId.get(id);
