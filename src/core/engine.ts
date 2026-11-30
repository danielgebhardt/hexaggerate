/**
 * The rules, pure TypeScript (no Phaser).
 *
 * compile() turns a LevelDef into board geometry; State is one position in a level;
 * place() makes a move and returns the new state plus the events the scene animates.
 * States are never mutated in place: place() returns a new one, so undo is just
 * keeping the old state.
 */
import { type Axial, DIRS, cellsInRadius } from './hex';
import { BURST, COLOR_LETTERS, type GameEvent, type LevelDef, MAX_HOLD, type Move, TRAY } from './types';

export interface Compiled {
  level: LevelDef;
  /** Every cell of the board area (blocked ones included), in reading order. */
  cells: Axial[];
  /** blocked[i]: cell i is plain stone and can never hold a stack. (Cracked stone is not blocked here: see State.cracks.) */
  blocked: boolean[];
  /** Cracks on each cell at the start (cracked stone), 0 = none. */
  cracks0: number[];
  /** Ice on each cell at the start (frozen stacks), 0 = none. */
  ice0: number[];
  /** The level has cracked stone, frozen or locked stacks (anything with a count in State). */
  obstacles: boolean;
  /** key[i]: the colour id whose bursts take pins off the locked stack on cell i; -1: any burst (ice). */
  key: number[];
  /** pad[i]: colour id of the colour pad on cell i (only a stack with that top colour goes there), or -1. */
  pad: number[];
  /** portal[i]: the cell linked to cell i by a portal, or -1. */
  portal: number[];
  /** Fenced edges, as pairs of cell indexes (for drawing; nb already leaves them out). */
  fences: [number, number][];
  /** nb[i][d]: index of the neighbour of cell i in direction d (DIRS order), or -1. */
  nb: number[][];
  /** The queue, as colour ids bottom to top. */
  queue: number[][];
  /** Goal: total tiles, and tiles needed per colour id (0 = no requirement). */
  goalTotal: number;
  goalColors: number[];
  /** Number of colour ids in use (max id + 1), for per-colour counters. */
  colors: number;
}

export interface State {
  /** stacks[i]: colour ids bottom to top; [] is an empty (or blocked) cell. */
  stacks: number[][];
  /** Index of the next queue stack still to be dealt. */
  next: number;
  /** Queue index in each tray slot, or -1 if the slot has been used. */
  tray: number[];
  /** Tiles cleared (burst) so far, per colour id. */
  cleared: number[];
  /** Placements made. */
  placed: number;
  /** cracks[i] > 0: cell i is cracked stone with that many cracks left (it holds no stack). */
  cracks: number[];
  /** ice[i] > 0: the stack on cell i is frozen under that many layers of ice. */
  ice: number[];
}

/** The parts of a State that resolve() changes. */
export type Board = Pick<State, 'stacks' | 'cleared' | 'cracks' | 'ice'>;

export type Status = 'playing' | 'won' | 'lost';

const colorId = (ch: string): number => {
  const i = COLOR_LETTERS.indexOf(ch);
  if (i < 0) throw new Error(`unknown colour letter '${ch}'`);
  return i;
};

/** "OOS" → [0, 0, 1] (bottom to top). */
export const parseStack = (s: string): number[] => [...s].map(colorId);
export const formatStack = (s: number[]): string => s.map((c) => COLOR_LETTERS[c]).join('');

export const cellKey = (q: number, r: number) => `${q},${r}`;

export function compile(level: LevelDef): Compiled {
  const cells = cellsInRadius(level.radius);
  const index = new Map(cells.map((a, i) => [cellKey(a.q, a.r), i]));
  const at = (q: number, r: number, what: string) => {
    const i = index.get(cellKey(q, r));
    if (i === undefined) throw new Error(`${level.id}: ${what} cell ${q},${r} is outside the board`);
    return i;
  };
  const blocked = cells.map(() => false);
  for (const [q, r] of level.blocked ?? []) blocked[at(q, r, 'blocked')] = true;
  const nb = cells.map((a) => DIRS.map((d) => index.get(cellKey(a.q + d.q, a.r + d.r)) ?? -1));
  // fences: the two cells stop being neighbours
  const fences: [number, number][] = [];
  for (const [q1, r1, q2, r2] of level.fences ?? []) {
    const i = at(q1, r1, 'fence');
    const j = at(q2, r2, 'fence');
    const d = nb[i].indexOf(j);
    if (d < 0) throw new Error(`${level.id}: fence between ${q1},${r1} and ${q2},${r2}, which aren't neighbours`);
    if (fences.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) throw new Error(`${level.id}: two fences on one edge`);
    nb[i][d] = -1;
    nb[j][nb[j].indexOf(i)] = -1;
    fences.push([i, j]);
  }
  // portals: the two cells are neighbours as well (a 7th neighbour, after the six directions)
  const portal = cells.map(() => -1);
  for (const [q1, r1, q2, r2] of level.portals ?? []) {
    const i = at(q1, r1, 'portal');
    const j = at(q2, r2, 'portal');
    if (i === j || DIRS.some((d) => cells[i].q + d.q === cells[j].q && cells[i].r + d.r === cells[j].r))
      throw new Error(`${level.id}: portal ends ${q1},${r1} and ${q2},${r2} must be apart`);
    if (portal[i] >= 0 || portal[j] >= 0) throw new Error(`${level.id}: two portals on one cell`);
    if (blocked[i] || blocked[j]) throw new Error(`${level.id}: portal on stone at ${q1},${r1} or ${q2},${r2}`);
    portal[i] = j;
    portal[j] = i;
    nb[i].push(j);
    nb[j].push(i);
  }
  const queue = level.queue.map(parseStack);
  for (const [k, st] of queue.entries()) if (!st.length) throw new Error(`${level.id}: queue stack ${k} is empty`);
  let max = 0;
  for (const st of queue) for (const c of st) max = Math.max(max, c);
  for (const [, , st] of [...(level.start ?? []), ...(level.frozen ?? []), ...(level.locked ?? [])]) for (const c of parseStack(st)) max = Math.max(max, c);
  for (const [, , , k] of level.locked ?? []) max = Math.max(max, colorId(k));
  for (const [, , k] of level.pads ?? []) max = Math.max(max, colorId(k));
  const goalColors: number[] = [];
  for (const [ch, n] of Object.entries(level.goal.colors ?? {})) {
    const id = colorId(ch);
    goalColors[id] = n ?? 0;
    max = Math.max(max, id);
  }
  const colors = max + 1;
  for (let i = 0; i < colors; i++) goalColors[i] ??= 0;
  const goalTotal = level.goal.total ?? 0;
  if (!goalTotal && !goalColors.some((n) => n > 0)) throw new Error(`${level.id}: no goal`);
  const cracks0 = cells.map(() => 0);
  const ice0 = cells.map(() => 0);
  const taken = new Set<number>();
  const claim = (q: number, r: number, what: string) => {
    const i = at(q, r, what);
    if (blocked[i]) throw new Error(`${level.id}: ${what} on blocked cell ${q},${r}`);
    if (taken.has(i)) throw new Error(`${level.id}: two things on cell ${q},${r}`);
    taken.add(i);
    return i;
  };
  const count = (n: number, what: string, q: number, r: number) => {
    if (!Number.isInteger(n) || n < 1 || n > MAX_HOLD) throw new Error(`${level.id}: ${what} at ${q},${r} must be 1–${MAX_HOLD}, not ${n}`);
    return n;
  };
  // validate start stacks and obstacles
  for (const [q, r, st] of level.start ?? []) {
    claim(q, r, 'start stack');
    if (!st.length) throw new Error(`${level.id}: empty start stack at ${q},${r}`);
  }
  for (const [q, r, n] of level.cracked ?? []) cracks0[claim(q, r, 'cracked stone')] = count(n, 'cracks', q, r);
  for (const [q, r, st, n] of level.frozen ?? []) {
    ice0[claim(q, r, 'frozen stack')] = count(n, 'ice', q, r);
    if (!st.length) throw new Error(`${level.id}: empty frozen stack at ${q},${r}`);
  }
  const key = cells.map(() => -1);
  for (const [q, r, st, k, n] of level.locked ?? []) {
    const i = claim(q, r, 'locked stack');
    ice0[i] = count(n, 'pins', q, r);
    key[i] = colorId(k);
    if (!st.length) throw new Error(`${level.id}: empty locked stack at ${q},${r}`);
  }
  const pad = cells.map(() => -1);
  for (const [q, r, k] of level.pads ?? []) pad[claim(q, r, 'colour pad')] = colorId(k);
  const obstacles = cracks0.some((n) => n > 0) || ice0.some((n) => n > 0);
  return { level, cells, blocked, cracks0, ice0, obstacles, key, pad, portal, fences, nb, queue, goalTotal, goalColors, colors };
}

export function initialState(c: Compiled): State {
  const stacks: number[][] = c.cells.map(() => []);
  for (const [q, r, st] of [...(c.level.start ?? []), ...(c.level.frozen ?? []), ...(c.level.locked ?? [])]) {
    const i = c.cells.findIndex((a) => a.q === q && a.r === r);
    stacks[i] = parseStack(st);
  }
  const s: State = {
    stacks,
    next: 0,
    tray: Array(TRAY).fill(-1),
    cleared: Array(c.colors).fill(0),
    placed: 0,
    cracks: c.cracks0.slice(),
    ice: c.ice0.slice(),
  };
  deal(c, s);
  return s;
}

/** When every tray slot is used, deal the next TRAY stacks (fewer at the end of the queue). */
function deal(c: Compiled, s: State) {
  if (s.tray.some((t) => t >= 0)) return;
  for (let k = 0; k < TRAY; k++) s.tray[k] = s.next < c.queue.length ? s.next++ : -1;
}

/** The queue indexes of the tray that will be dealt after the current one (the preview). */
export function nextTray(c: Compiled, s: State): number[] {
  const out: number[] = [];
  for (let k = s.next; k < Math.min(s.next + TRAY, c.queue.length); k++) out.push(k);
  return out;
}

export const top = (st: number[]) => st[st.length - 1];

/** Length of the longest unbroken run of the top colour. */
export function topRun(st: number[]): number {
  const n = st.length;
  if (!n) return 0;
  const c = st[n - 1];
  let k = 1;
  while (k < n && st[n - 1 - k] === c) k++;
  return k;
}

/** Number of colour runs in a stack ("OOSO" has 3). */
export function runs(st: number[]): number {
  let k = 0;
  for (let i = 0; i < st.length; i++) if (i === 0 || st[i] !== st[i - 1]) k++;
  return k;
}

export const totalRuns = (stacks: number[][]) => stacks.reduce((a, st) => a + runs(st), 0);

/**
 * Resolve the board after a stack lands on `placed`. Mutates the board (stacks, cleared,
 * cracks, ice) and returns the events in order. This is the one place the rules of a
 * cascade live:
 *
 *   1. worklist = [placed]
 *   2. take the first cell X off the worklist; skip it if it is empty or frozen (or locked);
 *      c = X's top colour
 *   3. for each neighbour N of X (DIRS order, then its portal partner; fenced edges don't count)
 *      that is not frozen and whose top colour is c:
 *      move N's whole top run onto X (a pour), and add N to the end of the worklist unless
 *      it's already there
 *   4. if X's top run is now BURST or more, remove it (a burst) and count it. Then, for each
 *      neighbour N of X (DIRS order):
 *        - cracked stone loses one crack (a crack event); at 0 it breaks: an empty cell
 *        - a frozen stack loses one layer of ice (a thaw event); at 0 it thaws
 *        - a locked stack loses one pin (a thaw event) only if c is its key colour; at 0 it
 *          unlocks (thaws)
 *      then add X to the end of the worklist again, and after it every stack that just
 *      thawed (DIRS order), so a thawed stack pulls its matching neighbours straight away
 *   5. repeat until the worklist is empty
 *
 * Termination: let P = runs on the board (frozen stacks included) + cracks + ice. A pour
 * joins two runs into one, a burst removes a run, a crack or thaw event removes one crack
 * or layer of ice: every event lowers P by exactly 1, so resolve always ends, after at
 * most P events.
 */
// Worklist buffers for resolve, reused across calls (resolve never re-enters itself).
let work = new Int32Array(64);
let queued = new Uint8Array(64);

export function resolve(c: Compiled, b: Board, placed: number): GameEvent[] {
  const { stacks, cleared, cracks, ice } = b;
  const events: GameEvent[] = [];
  // the worklist is a ring buffer: a cell is on it at most once at a time, so n slots suffice
  const n = c.cells.length;
  if (work.length < n) {
    work = new Int32Array(n);
    queued = new Uint8Array(n);
  }
  queued.fill(0, 0, n);
  let head = 0;
  let size = 1;
  work[0] = placed;
  queued[placed] = 1;
  while (size) {
    const x = work[head];
    head = head + 1 === n ? 0 : head + 1;
    size--;
    queued[x] = 0;
    const sx = stacks[x];
    if (!sx.length || ice[x]) continue;
    const color = sx[sx.length - 1];
    const nb = c.nb[x];
    for (let d = 0; d < nb.length; d++) {
      const nn = nb[d];
      if (nn < 0 || ice[nn]) continue;
      const sn = stacks[nn];
      if (!sn.length || sn[sn.length - 1] !== color) continue;
      const count = topRun(sn);
      sn.length -= count;
      for (let k = 0; k < count; k++) sx.push(color);
      events.push({ type: 'pour', from: nn, to: x, color, count });
      if (!queued[nn]) {
        queued[nn] = 1;
        work[(head + size++) % n] = nn;
      }
    }
    const run = topRun(sx);
    if (run >= BURST) {
      sx.length -= run;
      cleared[color] += run;
      events.push({ type: 'burst', cell: x, color, count: run });
      let thawed = 0;
      if (c.obstacles)
        for (let d = 0; d < nb.length; d++) {
          const nn = nb[d];
          if (nn < 0) continue;
          if (cracks[nn]) events.push({ type: 'crack', cell: nn, by: x, left: --cracks[nn] });
          else if (ice[nn] && (c.key[nn] < 0 || c.key[nn] === color)) {
            events.push({ type: 'thaw', cell: nn, by: x, left: --ice[nn] });
            if (!ice[nn]) thawed |= 1 << d;
          }
        }
      if (!queued[x]) {
        queued[x] = 1;
        work[(head + size++) % n] = x;
      }
      // a thawed stack can't be on the worklist yet (frozen stacks never are)
      for (let d = 0; thawed; d++, thawed >>= 1)
        if (thawed & 1) {
          queued[nb[d]] = 1;
          work[(head + size++) % n] = nb[d];
        }
    }
  }
  return events;
}

/** Replay one event on a copy of the board (what the scene does, one event at a time). */
export function applyEvent(b: Pick<Board, 'stacks' | 'cracks' | 'ice'>, e: GameEvent) {
  if (e.type === 'pour') {
    b.stacks[e.from].length -= e.count;
    for (let k = 0; k < e.count; k++) b.stacks[e.to].push(e.color);
  } else if (e.type === 'burst') b.stacks[e.cell].length -= e.count;
  else if (e.type === 'crack') b.cracks[e.cell] = e.left;
  else b.ice[e.cell] = e.left;
}

export function cloneState(s: State): State {
  return {
    stacks: s.stacks.map((st) => st.slice()),
    next: s.next,
    tray: s.tray.slice(),
    cleared: s.cleared.slice(),
    placed: s.placed,
    cracks: s.cracks.slice(),
    ice: s.ice.slice(),
  };
}

/** A stack can be placed on cell i: not stone (plain or cracked) and nothing on it. */
export const isOpen = (c: Compiled, s: Pick<State, 'stacks' | 'cracks'>, i: number) => !c.blocked[i] && !s.cracks[i] && !s.stacks[i].length;

/** This stack may go on open cell i: no colour pad there, or the pad is the stack's top colour. */
export const fitsPad = (c: Compiled, stack: number[], i: number) => c.pad[i] < 0 || c.pad[i] === stack[stack.length - 1];

/** The potential that every cascade event lowers by exactly 1 (see resolve). */
export const potential = (b: Pick<Board, 'stacks' | 'cracks' | 'ice'>) =>
  totalRuns(b.stacks) + b.cracks.reduce((a, x) => a + x, 0) + b.ice.reduce((a, x) => a + x, 0);

/** Why a move is illegal, or null if it's fine. */
export function checkMove(c: Compiled, s: State, m: Move): string | null {
  if (m.slot < 0 || m.slot >= TRAY || s.tray[m.slot] < 0) return 'no stack in that tray slot';
  if (m.cell < 0 || m.cell >= c.cells.length) return 'no such cell';
  if (c.blocked[m.cell]) return 'cell is blocked';
  if (s.cracks[m.cell]) return 'cell is cracked stone';
  if (s.stacks[m.cell].length) return 'cell is taken';
  if (!fitsPad(c, c.queue[s.tray[m.slot]], m.cell)) return 'the colour pad takes only its own colour';
  if (status(c, s) !== 'playing') return 'level is over';
  return null;
}

export interface PlaceResult {
  state: State;
  events: GameEvent[];
}

/** Place a tray stack on an empty cell and resolve. Throws on an illegal move. */
export function place(c: Compiled, s: State, m: Move): PlaceResult {
  const why = checkMove(c, s, m);
  if (why) throw new Error(`illegal move ${JSON.stringify(m)}: ${why}`);
  const n = cloneState(s);
  n.stacks[m.cell] = c.queue[s.tray[m.slot]].slice();
  n.tray[m.slot] = -1;
  n.placed++;
  const events = resolve(c, n, m.cell);
  deal(c, n);
  return { state: n, events };
}

export function goalMet(c: Compiled, cleared: number[]): boolean {
  let total = 0;
  for (let i = 0; i < cleared.length; i++) {
    total += cleared[i];
    if (cleared[i] < c.goalColors[i]) return false;
  }
  return total >= c.goalTotal;
}

export const hasEmptyCell = (c: Compiled, s: State) => s.stacks.some((_, i) => isOpen(c, s, i));

/** Some tray stack can be placed somewhere (an open cell, and its pad, if any, fits). */
export function canPlace(c: Compiled, s: State): boolean {
  for (let i = 0; i < c.cells.length; i++) {
    if (!isOpen(c, s, i)) continue;
    if (c.pad[i] < 0) return true;
    for (const t of s.tray) if (t >= 0 && fitsPad(c, c.queue[t], i)) return true;
  }
  return false;
}

/**
 * Won as soon as the goal is met (win beats lose). Lost when the tray has stacks but none of
 * them can be placed (no empty cell left, or only colour pads they don't fit), or when the
 * queue and tray are used up before the goal is met.
 */
export function status(c: Compiled, s: State): Status {
  if (goalMet(c, s.cleared)) return 'won';
  if (!s.tray.some((t) => t >= 0)) return 'lost';
  if (!canPlace(c, s)) return 'lost';
  return 'playing';
}

/**
 * Legal moves. With `distinct`, tray slots holding identical stacks are tried once
 * (the lowest slot), since they lead to identical states.
 */
export function legalMoves(c: Compiled, s: State, distinct = false): Move[] {
  if (status(c, s) !== 'playing') return [];
  const slots: number[] = [];
  const seen: string[] = [];
  for (let k = 0; k < TRAY; k++) {
    const t = s.tray[k];
    if (t < 0) continue;
    if (distinct) {
      const key = c.level.queue[t];
      if (seen.includes(key)) continue;
      seen.push(key);
    }
    slots.push(k);
  }
  const out: Move[] = [];
  for (const slot of slots) {
    const st = c.queue[s.tray[slot]];
    for (let cell = 0; cell < c.cells.length; cell++) if (isOpen(c, s, cell) && fitsPad(c, st, cell)) out.push({ slot, cell });
  }
  return out;
}

/** Index of cell (q, r), or -1. */
export const cellIndex = (c: Compiled, q: number, r: number) => c.cells.findIndex((a) => a.q === q && a.r === r);

/** Tiles still needed for the goal: total, and per colour id. */
export function remaining(c: Compiled, cleared: number[]): { total: number; colors: number[] } {
  const sum = cleared.reduce((a, b) => a + b, 0);
  return { total: Math.max(0, c.goalTotal - sum), colors: c.goalColors.map((n, i) => Math.max(0, n - (cleared[i] ?? 0))) };
}

/** A stored solution ([slot, q, r] per placement) as moves. */
export function storedMoves(c: Compiled, sol: [number, number, number][]): Move[] {
  return sol.map(([slot, q, r]) => {
    const cell = cellIndex(c, q, r);
    if (cell < 0) throw new Error(`${c.level.id}: solution cell ${q},${r} is outside the board`);
    return { slot, cell };
  });
}

/** Moves in the stored form ([slot, q, r] per placement). */
export const toStored = (c: Compiled, moves: Move[]): [number, number, number][] => moves.map((m) => [m.slot, c.cells[m.cell].q, c.cells[m.cell].r]);
