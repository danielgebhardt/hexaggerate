import { describe, expect, it } from 'vitest';
import {
  applyEvent,
  cloneState,
  compile,
  formatStack,
  initialState,
  legalMoves,
  nextTray,
  parseStack,
  place,
  resolve,
  runs,
  status,
  topRun,
  totalRuns,
} from '../src/core/engine';
import { cellsInRadius } from '../src/core/hex';
import { mulberry32 } from '../src/core/rng';
import type { LevelDef } from '../src/core/types';
import { mk } from './helpers';

const fmt = (stacks: number[][]) => stacks.map(formatStack);

describe('stacks', () => {
  it('top run is the unbroken run of the top colour', () => {
    expect(topRun(parseStack('OSSS'))).toBe(3);
    expect(topRun(parseStack('SOS'))).toBe(1);
    expect(topRun([])).toBe(0);
    expect(runs(parseStack('OOSOO'))).toBe(3);
  });
});

// Radius-1 board, cells in reading order:
//        (0,-1) (1,-1)
//   (-1,0) (0,0) (1,0)
//       (-1,1) (0,1)
// Neighbour order from the centre: E (1,0), SE (0,1), SW (-1,1), W (-1,0), NW (0,-1), NE (1,-1).
describe('resolve: hand-worked examples', () => {
  it('pours every matching neighbour onto the placed stack, in direction order', () => {
    const { c, s, at } = mk({ start: [[1, 0, 'SOO'], [-1, 0, 'O'], [0, 1, 'G']], queue: ['GO'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 2 },
      { type: 'pour', from: at(-1, 0), to: at(0, 0), color: 0, count: 1 },
    ]);
    expect(formatStack(state.stacks[at(0, 0)])).toBe('GOOOO');
    expect(formatStack(state.stacks[at(1, 0)])).toBe('S');
    expect(state.stacks[at(-1, 0)]).toEqual([]);
    expect(formatStack(state.stacks[at(0, 1)])).toBe('G'); // different top colour: untouched
  });

  it('multi-step cascade: a neighbour that gave tiles away pulls from its own neighbours', () => {
    // NE (1,-1) holds S under O; its west neighbour (0,-1) holds S; (1,0) holds G under S.
    const { c, s, at } = mk({ start: [[1, -1, 'SO'], [0, -1, 'S'], [1, 0, 'GS']], queue: ['O'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      // the placed O pulls NE's O
      { type: 'pour', from: at(1, -1), to: at(0, 0), color: 0, count: 1 },
      // NE is now S on top: it pulls S from SE (1,0) and W (0,-1), in direction order
      { type: 'pour', from: at(1, 0), to: at(1, -1), color: 1, count: 1 },
      { type: 'pour', from: at(0, -1), to: at(1, -1), color: 1, count: 1 },
    ]);
    expect(formatStack(state.stacks[at(1, -1)])).toBe('SSS');
    expect(formatStack(state.stacks[at(1, 0)])).toBe('G');
    expect(formatStack(state.stacks[at(0, 0)])).toBe('OO');
  });

  it('a burst uncovers a new top colour that pours again', () => {
    const { c, s, at } = mk({ start: [[1, 0, 'OOOO'], [-1, 0, 'GS']], queue: ['SOOOOOO'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 4 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      // the centre is S on top now: it pulls the S from the west neighbour
      { type: 'pour', from: at(-1, 0), to: at(0, 0), color: 1, count: 1 },
    ]);
    expect(formatStack(state.stacks[at(0, 0)])).toBe('SS');
    expect(formatStack(state.stacks[at(-1, 0)])).toBe('G');
    expect(state.cleared[0]).toBe(10);
  });

  it('a run longer than 10 bursts whole, and two bursts can chain', () => {
    const { c, s, at } = mk({ start: [[1, 0, 'SSSSSOOOOOO'], [-1, 0, 'SSSSS']], queue: ['OOOOOO'], goal: { total: 30 } });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 6 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 12 },
      // (1,0) now has S on top; it's next on the worklist and pulls nothing (the centre is empty)
      // then the centre (re-added after its burst) is empty: skipped. (1,0)'s S run is 5.
    ]);
    expect(fmt(state.stacks)[at(1, 0)]).toBe('SSSSS');
    expect(state.cleared).toEqual([12, 0]);
  });

  it('pours ignore blocked and empty cells', () => {
    const { c, s, at } = mk({ blocked: [[1, 0]], start: [[0, 1, 'O']], queue: ['O'] });
    const { events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([{ type: 'pour', from: at(0, 1), to: at(0, 0), color: 0, count: 1 }]);
    expect(legalMoves(c, s).some((m) => m.cell === at(1, 0))).toBe(false);
  });
});

/** Random board for the property tests. */
function randomBoard(seed: number) {
  const rng = mulberry32(seed);
  const radius = 2;
  const colors = 'OSG';
  const stack = (max: number) => Array.from({ length: 1 + Math.floor(rng() * max) }, () => colors[Math.floor(rng() * colors.length)]).join('');
  const start: [number, number, string][] = [];
  const cells = cellsInRadius(radius);
  const free: [number, number][] = [];
  for (const a of cells) {
    if (rng() < 0.65) start.push([a.q, a.r, stack(9)]);
    else free.push([a.q, a.r]);
  }
  if (!free.length) start.pop();
  const level: LevelDef = { id: 'p', name: 'p', tip: '', radius, start, queue: [stack(12)], goal: { total: 999 }, par: 1 };
  return { level, free };
}

describe('resolve: properties', () => {
  it('every event lowers the total number of runs (so resolve always ends)', () => {
    let events = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const { level } = randomBoard(seed);
      const c = compile(level);
      const s = initialState(c);
      for (const m of legalMoves(c, s)) {
        const { state, events: ev } = place(c, s, m);
        const board = s.stacks.map((st) => st.slice());
        board[m.cell] = c.queue[0].slice();
        let r = totalRuns(board);
        for (const e of ev) {
          applyEvent(board, e);
          const now = totalRuns(board);
          expect(now).toBeLessThan(r);
          r = now;
          events++;
        }
        // replaying the events gives exactly the engine's result
        expect(board).toEqual(state.stacks);
      }
    }
    expect(events).toBeGreaterThan(1000);
  });

  it('is deterministic', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { level, free } = randomBoard(seed);
      const c = compile(level);
      const s = initialState(c);
      const cell = c.cells.findIndex((a) => a.q === free[0][0] && a.r === free[0][1]);
      const a = place(c, s, { slot: 0, cell });
      const b = place(c, cloneState(s), { slot: 0, cell });
      expect(b).toEqual(a);
      // and resolve on a fresh copy agrees
      const board = s.stacks.map((st) => st.slice());
      board[cell] = c.queue[0].slice();
      const cleared = s.cleared.slice();
      expect(resolve(c, board, cleared, cell)).toEqual(a.events);
    }
  });
});

describe('tray, goals, win and loss', () => {
  it('deals 3, then the next 3 only when all 3 are used, then the rest', () => {
    const { c, s, at } = mk({ radius: 2, queue: ['O', 'S', 'G', 'O', 'S', 'G', 'O'], goal: { total: 50 } });
    expect(s.tray).toEqual([0, 1, 2]);
    expect(nextTray(c, s)).toEqual([3, 4, 5]);
    let t = place(c, s, { slot: 1, cell: at(-2, 0) }).state;
    expect(t.tray).toEqual([0, -1, 2]);
    expect(legalMoves(c, t).some((m) => m.slot === 1)).toBe(false);
    t = place(c, t, { slot: 0, cell: at(0, -2) }).state;
    t = place(c, t, { slot: 2, cell: at(2, -2) }).state;
    expect(t.tray).toEqual([3, 4, 5]);
    expect(nextTray(c, t)).toEqual([6]);
    t = place(c, t, { slot: 0, cell: at(0, 0) }).state;
    t = place(c, t, { slot: 1, cell: at(0, 2) }).state;
    t = place(c, t, { slot: 2, cell: at(-2, 2) }).state;
    expect(t.tray).toEqual([6, -1, -1]);
    expect(t.placed).toBe(6);
  });

  it('identical tray stacks count once with distinct=true', () => {
    const { c, s } = mk({ queue: ['OS', 'G', 'OS'] });
    expect(legalMoves(c, s).length).toBe(21);
    expect(legalMoves(c, s, true).length).toBe(14);
  });

  it('wins as soon as the goal is met, even on a full board', () => {
    // every cell full after the placement, but it bursts 10: won, not lost
    const { c, s, at } = mk({
      start: [[0, -1, 'S'], [1, -1, 'G'], [-1, 0, 'S'], [1, 0, 'OOOOO'], [-1, 1, 'G'], [0, 1, 'S']],
      queue: ['OOOOO', 'G'],
      goal: { total: 10 },
    });
    const { state } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(status(c, state)).toBe('won');
  });

  it('colour goals need every listed colour', () => {
    const { c, s, at } = mk({ start: [[1, 0, 'OOOOO']], queue: ['OOOOO', 'S'], goal: { colors: { O: 10, S: 1 } } });
    const { state } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(state.cleared[0]).toBe(10);
    expect(status(c, state)).toBe('playing');
  });

  it('loses when no empty cell is left for the tray', () => {
    const { c, s, at } = mk({ start: [[0, -1, 'S'], [1, -1, 'G'], [-1, 0, 'S'], [1, 0, 'G'], [-1, 1, 'G'], [0, 1, 'S']], queue: ['O', 'O'] });
    const { state } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(status(c, state)).toBe('lost');
    expect(legalMoves(c, state)).toEqual([]);
  });

  it('loses when the queue and tray run out before the goal', () => {
    const { c, s, at } = mk({ queue: ['O'] });
    const { state } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(status(c, state)).toBe('lost');
  });

  it('rejects illegal moves', () => {
    const { c, s, at } = mk({ start: [[0, 0, 'O']], blocked: [[1, 0]], queue: ['S'] });
    expect(() => place(c, s, { slot: 0, cell: at(0, 0) })).toThrow(/taken/);
    expect(() => place(c, s, { slot: 0, cell: at(1, 0) })).toThrow(/blocked/);
    expect(() => place(c, s, { slot: 1, cell: at(0, 1) })).toThrow(/tray/);
  });

  it('compile rejects broken levels', () => {
    expect(() => mk({ start: [[5, 5, 'O']] })).toThrow(/outside/);
    expect(() => mk({ queue: ['X'] })).toThrow(/colour/);
    expect(() => mk({ goal: {} })).toThrow(/goal/);
  });
});
