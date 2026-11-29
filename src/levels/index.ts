/**
 * The hand-made levels, in play order. Ids are permanent (saves are keyed by them).
 * Stacks are written bottom to top in colour letters (src/core/types.ts):
 *   O orange, S sky blue, G green, Y yellow, B blue, V vermillion, P purple.
 * `par` is proved by the solver; tests/levels.test.ts checks it.
 */
import type { LevelDef } from '../core/types';

export const LEVELS: LevelDef[] = [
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
    par: 0,
  },
  {
    id: 'basics-03',
    name: 'Old Towers',
    tip: 'Stacks already on the board count too. Dig down to the colours buried inside them.',
    radius: 2,
    start: [[-1, -1, 'PPPOO'], [1, -1, 'OOOSS'], [-2, 1, 'SSSPP'], [1, 1, 'PPSSS'], [0, 0, 'SSOOP']],
    queue: ['PP', 'OS', 'SSP', 'OOP', 'PS', 'SOO', 'PPO', 'SS', 'OOS', 'PSP', 'OO', 'SPP', 'POO', 'SS', 'OPP', 'SOS'],
    goal: { total: 40 },
    par: 0,
  },
  {
    id: 'basics-04',
    name: 'Yellow Fever',
    tip: 'Only yellow counts here. Keep the other colours out of its way.',
    radius: 2,
    start: [[0, 0, 'OSPY']],
    queue: ['YYO', 'SPP', 'OYYY', 'PSS', 'YYS', 'OOP', 'SYY', 'PPYY', 'OSS', 'YYP', 'SOO', 'PYYY', 'YOO', 'SSP', 'PYY', 'OPS', 'YYS', 'POYY', 'SYY', 'YPP'],
    goal: { colors: { Y: 20 } },
    par: 0,
  },
  {
    id: 'basics-05',
    name: 'Tight Squeeze',
    tip: 'Less room, fewer stacks: every cell counts, so plan where each colour will gather.',
    radius: 3,
    blocked: [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3], [3, -3], [-3, 3]],
    queue: ['OOS', 'SPP', 'POO', 'SSO', 'OPP', 'PSS', 'OOP', 'SSO', 'PPS', 'OSS', 'POO', 'SPP', 'OOS', 'PPO', 'SSP', 'OOP', 'SSO', 'PPS'],
    goal: { total: 30 },
    par: 0,
  },
];

export const levelById = (id: string) => LEVELS.find((l) => l.id === id);
