/**
 * The rules, pure TypeScript (no Phaser).
 *
 * compile() turns a LevelDef into board geometry; State is one position in a level;
 * place() makes a move and returns the new state plus the events the scene animates.
 * States are never mutated in place: place() returns a new one, so undo is just
 * keeping the old state.
 */
import { type Axial, DIRS, cellsInRadius } from './hex';
import { BURST, COLOR_LETTERS, type GameEvent, type LevelDef, type Move, TRAY } from './types';

export interface Compiled {
  level: LevelDef;
  /** Every cell of the board area (blocked ones included), in reading order. */
  cells: Axial[];
  /** blocked[i]: cell i can never hold a stack. */
  blocked: boolean[];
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
}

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
  const queue = level.queue.map(parseStack);
  for (const [k, st] of queue.entries()) if (!st.length) throw new Error(`${level.id}: queue stack ${k} is empty`);
  let max = 0;
  for (const st of queue) for (const c of st) max = Math.max(max, c);
  for (const [, , st] of level.start ?? []) for (const c of parseStack(st)) max = Math.max(max, c);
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
  const c: Compiled = { level, cells, blocked, nb, queue, goalTotal, goalColors, colors };
  // validate start stacks
  for (const [q, r, st] of level.start ?? []) {
    const i = at(q, r, 'start');
    if (blocked[i]) throw new Error(`${level.id}: start stack on blocked cell ${q},${r}`);
    if (!st.length) throw new Error(`${level.id}: empty start stack at ${q},${r}`);
  }
  return c;
}

export function initialState(c: Compiled): State {
  const stacks: number[][] = c.cells.map(() => []);
  for (const [q, r, st] of c.level.start ?? []) {
    const i = c.cells.findIndex((a) => a.q === q && a.r === r);
    stacks[i] = parseStack(st);
  }
  const s: State = { stacks, next: 0, tray: Array(TRAY).fill(-1), cleared: Array(c.colors).fill(0), placed: 0 };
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
 * Resolve the board after a stack lands on `placed`. Mutates `stacks` and `cleared`,
 * returns the events in order. This is the one place the merge rule lives:
 *
 *   1. worklist = [placed]
 *   2. take the first cell X off the worklist; skip it if empty; c = X's top colour
 *   3. for each neighbour N of X (DIRS order) whose top colour is c: move N's whole top run
 *      onto X (a pour), and add N to the end of the worklist unless it's already there
 *   4. if X's top run is now BURST or more, remove it (a burst), count it, and add X to the
 *      end of the worklist again
 *   5. repeat until the worklist is empty
 *
 * Every pour joins two runs into one and every burst removes one, so the total number of
 * runs on the board strictly falls with each event: resolve always ends.
 */
// Worklist buffers for resolve, reused across calls (resolve never re-enters itself).
let work = new Int32Array(64);
let queued = new Uint8Array(64);

export function resolve(c: Compiled, stacks: number[][], cleared: number[], placed: number): GameEvent[] {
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
    if (!sx.length) continue;
    const color = sx[sx.length - 1];
    const nb = c.nb[x];
    for (let d = 0; d < nb.length; d++) {
      const nn = nb[d];
      if (nn < 0) continue;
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
      if (!queued[x]) {
        queued[x] = 1;
        work[(head + size++) % n] = x;
      }
    }
  }
  return events;
}

/** Replay events on a copy of the stacks (what the scene does, one event at a time). */
export function applyEvent(stacks: number[][], e: GameEvent) {
  if (e.type === 'pour') {
    stacks[e.from].length -= e.count;
    for (let k = 0; k < e.count; k++) stacks[e.to].push(e.color);
  } else stacks[e.cell].length -= e.count;
}

export function cloneState(s: State): State {
  return { stacks: s.stacks.map((st) => st.slice()), next: s.next, tray: s.tray.slice(), cleared: s.cleared.slice(), placed: s.placed };
}

/** Why a move is illegal, or null if it's fine. */
export function checkMove(c: Compiled, s: State, m: Move): string | null {
  if (m.slot < 0 || m.slot >= TRAY || s.tray[m.slot] < 0) return 'no stack in that tray slot';
  if (m.cell < 0 || m.cell >= c.cells.length) return 'no such cell';
  if (c.blocked[m.cell]) return 'cell is blocked';
  if (s.stacks[m.cell].length) return 'cell is taken';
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
  const events = resolve(c, n.stacks, n.cleared, m.cell);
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

export const hasEmptyCell = (c: Compiled, s: State) => s.stacks.some((st, i) => !st.length && !c.blocked[i]);

/**
 * Won as soon as the goal is met (win beats lose). Lost when the tray has stacks but no
 * empty cell is left, or when the queue and tray are used up before the goal is met.
 */
export function status(c: Compiled, s: State): Status {
  if (goalMet(c, s.cleared)) return 'won';
  if (!s.tray.some((t) => t >= 0)) return 'lost';
  if (!hasEmptyCell(c, s)) return 'lost';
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
  for (const slot of slots) for (let cell = 0; cell < c.cells.length; cell++) if (!c.blocked[cell] && !s.stacks[cell].length) out.push({ slot, cell });
  return out;
}

/** Index of cell (q, r), or -1. */
export const cellIndex = (c: Compiled, q: number, r: number) => c.cells.findIndex((a) => a.q === q && a.r === r);

/** Tiles still needed for the goal: total, and per colour id. */
export function remaining(c: Compiled, cleared: number[]): { total: number; colors: number[] } {
  const sum = cleared.reduce((a, b) => a + b, 0);
  return { total: Math.max(0, c.goalTotal - sum), colors: c.goalColors.map((n, i) => Math.max(0, n - (cleared[i] ?? 0))) };
}
