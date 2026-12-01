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
  potential,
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

// Same radius-1 board as above.
describe('resolve: cracked stone', () => {
  it('a burst takes one crack off each neighbouring stone; at 0 it breaks into an empty cell', () => {
    const { c, s, at } = mk({ cracked: [[-1, 0, 1], [1, -1, 2]], start: [[1, 0, 'OOOOO']], queue: ['OOOOO', 'S'], goal: { total: 20 } });
    expect(legalMoves(c, s).some((m) => m.cell === at(-1, 0))).toBe(false);
    expect(() => place(c, s, { slot: 0, cell: at(1, -1) })).toThrow(/cracked/);
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 5 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      // neighbours in direction order: W (-1,0) breaks, NE (1,-1) keeps one crack
      { type: 'crack', cell: at(-1, 0), by: at(0, 0), left: 0 },
      { type: 'crack', cell: at(1, -1), by: at(0, 0), left: 1 },
    ]);
    expect(state.cracks[at(-1, 0)]).toBe(0);
    expect(state.cracks[at(1, -1)]).toBe(1);
    // the broken stone is an empty cell now; the other is still stone
    const cells = legalMoves(c, state).map((m) => m.cell);
    expect(cells).toContain(at(-1, 0));
    expect(cells).not.toContain(at(1, -1));
  });

  it('only a burst cracks stone: pours next to it do nothing, and plain stone never cracks', () => {
    const { c, s, at } = mk({ cracked: [[0, -1, 1]], blocked: [[1, -1]], start: [[1, 0, 'OOO']], queue: ['O'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([{ type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 3 }]);
    expect(state.cracks[at(0, -1)]).toBe(1);
  });

  it('cracked stone is not an empty cell: a board of stacks and cracked stone is full (lost)', () => {
    const { c, s, at } = mk({
      cracked: [[0, -1, 1], [1, -1, 3]],
      start: [[-1, 0, 'S'], [1, 0, 'G'], [-1, 1, 'G'], [0, 1, 'S']],
      queue: ['O', 'O'],
    });
    expect(status(c, s)).toBe('playing');
    const { state } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(status(c, state)).toBe('lost');
  });

  it('a stone breaking mid-cascade opens a cell that the same cascade leaves empty', () => {
    // centre bursts O (cracks W), uncovers S, which pulls the S from SW: the broken W stays empty
    const { c, s, at } = mk({ cracked: [[-1, 0, 1]], start: [[1, 0, 'OOOO'], [-1, 1, 'SS']], queue: ['SOOOOOO'], goal: { total: 30 } });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 4 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      { type: 'crack', cell: at(-1, 0), by: at(0, 0), left: 0 },
      { type: 'pour', from: at(-1, 1), to: at(0, 0), color: 1, count: 2 },
    ]);
    expect(formatStack(state.stacks[at(0, 0)])).toBe('SSS');
    expect(state.stacks[at(-1, 0)]).toEqual([]);
    expect(state.cracks[at(-1, 0)]).toBe(0);
  });
});

describe('resolve: frozen stacks', () => {
  it('a frozen stack neither gives nor receives tiles', () => {
    // E is frozen O under ice: the placed O pulls only from W
    const { c, s, at } = mk({ frozen: [[1, 0, 'OO', 2]], start: [[-1, 0, 'O']], queue: ['O'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([{ type: 'pour', from: at(-1, 0), to: at(0, 0), color: 0, count: 1 }]);
    expect(formatStack(state.stacks[at(1, 0)])).toBe('OO');
    // its cell is taken
    expect(() => place(c, state, { slot: 0, cell: at(1, 0) })).toThrow();
  });

  it('each neighbouring burst takes one layer of ice off; at 0 it thaws and pulls straight away', () => {
    // NW (0,-1) is SS frozen under 1 layer; its E neighbour (1,-1) holds 8 S.
    // The centre bursts O: the ice breaks, the thawed SS pulls the 8 S, bursts too, and that
    // burst cracks the stone at (-1,0), a neighbour of (0,-1).
    const { c, s, at } = mk({
      frozen: [[0, -1, 'SS', 1]],
      cracked: [[-1, 0, 1]],
      start: [[1, 0, 'OOOOO'], [1, -1, 'GSSSSSSSS']],
      queue: ['OOOOO'],
      goal: { total: 20 },
    });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 5 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      // the centre's neighbours in direction order: W (-1,0) is stone, NW (0,-1) is ice
      { type: 'crack', cell: at(-1, 0), by: at(0, 0), left: 0 },
      { type: 'thaw', cell: at(0, -1), by: at(0, 0), left: 0 },
      // worklist now: (1,0) [empty], the centre [empty], then the thawed (0,-1)
      { type: 'pour', from: at(1, -1), to: at(0, -1), color: 1, count: 8 },
      { type: 'burst', cell: at(0, -1), color: 1, count: 10 },
    ]);
    expect(status(c, state)).toBe('won');
    expect(state.ice[at(0, -1)]).toBe(0);
    expect(formatStack(state.stacks[at(1, -1)])).toBe('G');
  });

  it('two layers of ice need two bursts; until then the stack stays frozen', () => {
    const { c, s, at } = mk({
      frozen: [[0, -1, 'O', 2]],
      start: [[1, 0, 'OOOOO'], [-1, 0, 'OOOOO']],
      queue: ['OOOOO', 'OOOOOOOOOO', 'S'],
      goal: { total: 30 },
    });
    let r = place(c, s, { slot: 0, cell: at(0, 0) });
    // the centre pulls from E and W (frozen NW is skipped), bursts 15, ice 2 -> 1
    expect(r.events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 5 },
      { type: 'pour', from: at(-1, 0), to: at(0, 0), color: 0, count: 5 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 15 },
      { type: 'thaw', cell: at(0, -1), by: at(0, 0), left: 1 },
    ]);
    expect(r.state.ice[at(0, -1)]).toBe(1);
    // a 10-run bursts where it lands (the empty centre): the last layer goes, and the
    // thawed O joins in (nothing next to it matches)
    r = place(c, r.state, { slot: 1, cell: at(0, 0) });
    expect(r.events).toEqual([
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      { type: 'thaw', cell: at(0, -1), by: at(0, 0), left: 0 },
    ]);
    expect(r.state.ice[at(0, -1)]).toBe(0);
    expect(status(c, r.state)).toBe('playing');
  });
});

// Same radius-1 board. Fences, colour pads, locked stacks and portals.
describe('resolve: fences', () => {
  it('nothing pours across a fence', () => {
    const { c, s, at } = mk({ fences: [[0, 0, 1, 0]], start: [[1, 0, 'OO'], [-1, 0, 'O']], queue: ['OOO'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([{ type: 'pour', from: at(-1, 0), to: at(0, 0), color: 0, count: 1 }]);
    expect(formatStack(state.stacks[at(1, 0)])).toBe('OO');
  });

  it('a burst does not reach across a fence', () => {
    const { c, s, at } = mk({ fences: [[0, 0, 0, 1]], cracked: [[0, 1, 1], [-1, 1, 1]], start: [[1, 0, 'OOOOO']], queue: ['OOOOO', 'S'] });
    const { events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 5 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      // SE (0,1) is behind the fence: only SW (-1,1) cracks
      { type: 'crack', cell: at(-1, 1), by: at(0, 0), left: 0 },
    ]);
  });

  it('a fence must be between neighbours', () => {
    expect(() => mk({ fences: [[-1, 0, 1, 0]] })).toThrow(/neighbours/);
  });
});

describe('colour pads', () => {
  it('only a stack whose top colour matches the pad can go there', () => {
    const { c, s, at } = mk({ pads: [[1, 0, 'S']], queue: ['O', 'OS', 'G'] });
    const cells = (slot: number) => legalMoves(c, s).filter((m) => m.slot === slot).map((m) => m.cell);
    expect(cells(0)).not.toContain(at(1, 0));
    expect(cells(1)).toContain(at(1, 0));
    expect(() => place(c, s, { slot: 0, cell: at(1, 0) })).toThrow(/pad/);
    const { state } = place(c, s, { slot: 1, cell: at(1, 0) });
    expect(formatStack(state.stacks[at(1, 0)])).toBe('OS');
  });

  it('a board whose only empty cell is a pad the tray stacks do not fit is lost', () => {
    const { c, s, at } = mk({
      pads: [[1, 0, 'S']],
      start: [[0, -1, 'S'], [1, -1, 'G'], [-1, 0, 'S'], [-1, 1, 'G'], [0, 1, 'S']],
      queue: ['O', 'O', 'G'],
    });
    expect(status(c, s)).toBe('playing');
    const { state } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(state.stacks.filter((st, i) => !st.length && !c.blocked[i]).length).toBe(1);
    expect(status(c, state)).toBe('lost');
  });
});

describe('locked stacks and portals', () => {
  it('a lock only loses pins to bursts of its key colour', () => {
    const { c, s, at } = mk({ locked: [[0, -1, 'O', 'S', 1]], start: [[1, 0, 'OOOOO']], queue: ['OOOOO', 'G'] });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events.map((e) => e.type)).toEqual(['pour', 'burst']);
    expect(state.ice[at(0, -1)]).toBe(1);
  });

  it('a lock opens mid-cascade, then pulls through a portal and bursts', () => {
    // (0,-1) is SS locked with key orange; a portal links it with (0,1)
    const { c, s, at } = mk({
      locked: [[0, -1, 'SS', 'O', 1]],
      portals: [[0, -1, 0, 1]],
      start: [[1, 0, 'OOOOO'], [1, -1, 'GSSSS'], [0, 1, 'SSSS'], [-1, 0, 'G']],
      queue: ['OOOOO', 'G'],
      goal: { total: 30 },
    });
    const { state, events } = place(c, s, { slot: 0, cell: at(0, 0) });
    expect(events).toEqual([
      { type: 'pour', from: at(1, 0), to: at(0, 0), color: 0, count: 5 },
      { type: 'burst', cell: at(0, 0), color: 0, count: 10 },
      { type: 'thaw', cell: at(0, -1), by: at(0, 0), left: 0 },
      // the unlocked SS pulls from its E neighbour, then (after the six directions) through the portal
      { type: 'pour', from: at(1, -1), to: at(0, -1), color: 1, count: 4 },
      { type: 'pour', from: at(0, 1), to: at(0, -1), color: 1, count: 4 },
      { type: 'burst', cell: at(0, -1), color: 1, count: 10 },
    ]);
    expect(state.cleared).toEqual([10, 10, 0]);
    expect(status(c, state)).toBe('playing');
  });

  it('portal ends are neighbours of each other: a placed stack pulls through one', () => {
    const { c, s, at } = mk({ portals: [[-1, 0, 1, 0]], start: [[1, 0, 'SOO']], queue: ['O'] });
    const { events } = place(c, s, { slot: 0, cell: at(-1, 0) });
    expect(events).toEqual([{ type: 'pour', from: at(1, 0), to: at(-1, 0), color: 0, count: 2 }]);
    expect(() => mk({ portals: [[0, 0, 1, 0]] })).toThrow(/apart/);
  });
});

/** Random board for the property tests; with `obstacles`, also cracked stone and frozen stacks. */
function randomBoard(seed: number, obstacles = false) {
  const rng = mulberry32(seed);
  const radius = 2;
  const colors = 'OSG';
  const stack = (max: number) => Array.from({ length: 1 + Math.floor(rng() * max) }, () => colors[Math.floor(rng() * colors.length)]).join('');
  const start: [number, number, string][] = [];
  const cracked: [number, number, number][] = [];
  const frozen: [number, number, string, number][] = [];
  const locked: [number, number, string, string, number][] = [];
  const pads: [number, number, string][] = [];
  const fences: [number, number, number, number][] = [];
  const portals: [number, number, number, number][] = [];
  const cells = cellsInRadius(radius);
  const free: [number, number][] = [];
  const pick = () => colors[Math.floor(rng() * colors.length)];
  for (const a of cells) {
    const x = rng();
    if (obstacles && x < 0.12) cracked.push([a.q, a.r, 1 + Math.floor(rng() * 3)]);
    else if (obstacles && x < 0.22) frozen.push([a.q, a.r, stack(9), 1 + Math.floor(rng() * 3)]);
    else if (obstacles && x < 0.32) locked.push([a.q, a.r, stack(9), pick(), rng() < 0.7 ? 1 : 2]);
    else if (x < 0.65) start.push([a.q, a.r, stack(9)]);
    else if (obstacles && x < 0.72) pads.push([a.q, a.r, pick()]);
    else free.push([a.q, a.r]);
  }
  if (!free.length) {
    const a = start.pop()!;
    free.push([a[0], a[1]]);
  }
  if (obstacles) {
    // a few fences on random edges, and one portal between mirrored cells
    for (let k = 0; k < 4; k++) {
      const a = cells[Math.floor(rng() * cells.length)];
      const d = [[1, 0], [0, 1], [-1, 1]][Math.floor(rng() * 3)];
      const b = { q: a.q + d[0], r: a.r + d[1] };
      if (Math.max(Math.abs(b.q), Math.abs(b.r), Math.abs(b.q + b.r)) > radius) continue;
      if (fences.some((f) => f[0] === a.q && f[1] === a.r && f[2] === b.q && f[3] === b.r)) continue;
      fences.push([a.q, a.r, b.q, b.r]);
    }
    const a = cells.filter((x) => Math.max(Math.abs(x.q), Math.abs(x.r), Math.abs(x.q + x.r)) === 2)[Math.floor(rng() * 12)];
    portals.push([a.q, a.r, -a.q + 0, -a.r + 0]);
  }
  const level: LevelDef = { id: 'p', name: 'p', tip: '', radius, start, cracked, frozen, locked, pads, fences, portals, queue: [stack(12)], goal: { total: 999 }, par: 1 };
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
        const board = { stacks: s.stacks.map((st) => st.slice()), cracks: s.cracks.slice(), ice: s.ice.slice() };
        board.stacks[m.cell] = c.queue[0].slice();
        let r = totalRuns(board.stacks);
        for (const e of ev) {
          applyEvent(board, e);
          const now = totalRuns(board.stacks);
          expect(now).toBeLessThan(r);
          r = now;
          events++;
        }
        // replaying the events gives exactly the engine's result
        expect(board.stacks).toEqual(state.stacks);
      }
    }
    expect(events).toBeGreaterThan(1000);
  });

  it('with obstacles, every event lowers runs + cracks + ice by exactly 1 (so resolve always ends)', () => {
    const kinds = { pour: 0, burst: 0, crack: 0, thaw: 0, broke: 0, thawed: 0, portal: 0, unlocked: 0 };
    for (let seed = 1; seed <= 2000; seed++) {
      const { level } = randomBoard(seed, true);
      const c = compile(level);
      const s = initialState(c);
      for (const m of legalMoves(c, s)) {
        // colour pads: only the matching top colour may go there
        if (c.pad[m.cell] >= 0) expect(c.pad[m.cell]).toBe(c.queue[0][c.queue[0].length - 1]);
        const { state, events: ev } = place(c, s, m);
        const board = { stacks: s.stacks.map((st) => st.slice()), cracks: s.cracks.slice(), ice: s.ice.slice() };
        board.stacks[m.cell] = c.queue[0].slice();
        let p = potential(board);
        let burstColor = -1;
        for (const e of ev) {
          // pours only between neighbours: never across a fence; portal partners count
          if (e.type === 'pour') expect(c.nb[e.to]).toContain(e.from);
          if (e.type === 'pour' && c.portal[e.to] === e.from) kinds.portal++;
          if (e.type === 'burst') burstColor = e.color;
          // a lock only loses pins to bursts of its key colour
          if (e.type === 'thaw' && c.key[e.cell] >= 0) {
            expect(burstColor).toBe(c.key[e.cell]);
            if (!e.left) kinds.unlocked++;
          }
          // a frozen stack never pours, receives or bursts; cracked stone holds nothing
          if (e.type === 'pour') expect(board.ice[e.from] + board.ice[e.to]).toBe(0);
          if (e.type === 'burst') expect(board.ice[e.cell]).toBe(0);
          applyEvent(board, e);
          const now = potential(board);
          expect(now).toBe(p - 1);
          p = now;
          kinds[e.type]++;
          if (e.type === 'crack' && !e.left) kinds.broke++;
          if (e.type === 'thaw' && !e.left) kinds.thawed++;
        }
        expect(board).toEqual({ stacks: state.stacks, cracks: state.cracks, ice: state.ice });
        for (let i = 0; i < c.cells.length; i++) if (state.cracks[i]) expect(state.stacks[i]).toEqual([]);
      }
    }
    // the sample must exercise every kind of event, and stones breaking and stacks thawing
    for (const [k, n] of Object.entries(kinds)) expect(n, k).toBeGreaterThan(10);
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
      const board = cloneState(s);
      board.stacks[cell] = c.queue[0].slice();
      expect(resolve(c, board, cell)).toEqual(a.events);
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
