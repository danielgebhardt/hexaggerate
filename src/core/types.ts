/**
 * Plain data types shared by the rules engine, the solver, the levels and the scenes.
 * Everything here is JSON-serialisable.
 */

/**
 * Tile colours, by letter. A stack is written as a string of these letters, bottom to top
 * ("OOS" = two orange tiles with a sky-blue one on top). Colour ids are the letters' indexes.
 */
export const COLOR_LETTERS = 'OSGYBVP';
export type ColorLetter = 'O' | 'S' | 'G' | 'Y' | 'B' | 'V' | 'P';

/** Tiles of one colour that make a run burst. */
export const BURST = 10;

/** Tray slots. */
export const TRAY = 3;

export interface LevelGoal {
  /** Clear at least this many tiles in total (any colours). */
  total?: number;
  /** Clear at least this many tiles of each listed colour. */
  colors?: Partial<Record<ColorLetter, number>>;
}

export interface LevelDef {
  /** Permanent id (saves are keyed by it): never change it once shipped. */
  id: string;
  name: string;
  /** One-line tip shown when the level opens. */
  tip: string;
  /** Board: every cell within this hex distance of the centre... */
  radius: number;
  /** ...except these [q, r] cells. */
  blocked?: [number, number][];
  /** Stacks already on the board at the start: [q, r, stack]. */
  start?: [number, number, string][];
  /**
   * Cracked stone (obstacle A): [q, r, cracks 1–3]. Blocked until bursts on neighbouring
   * cells have taken every crack off; then it breaks and is an empty cell.
   */
  cracked?: [number, number, number][];
  /**
   * Frozen stacks (obstacle B): [q, r, stack, ice 1–3]. Neither gives nor receives tiles
   * until bursts on neighbouring cells have taken all its ice off; then it thaws and joins in.
   */
  frozen?: [number, number, string, number][];
  /**
   * Fences (set 4): [q1, r1, q2, r2], on the edge between two neighbouring cells. Those two
   * cells are not neighbours: nothing pours across, and a burst doesn't reach across.
   */
  fences?: [number, number, number, number][];
  /** Colour pads (set 5): [q, r, colour letter]. Only a stack whose top colour matches can be placed there. */
  pads?: [number, number, string][];
  /**
   * Locked stacks (set 6): [q, r, stack, key colour letter, pins 1–3]. Like a frozen stack, but
   * only a burst of the key colour beside it takes a pin off.
   */
  locked?: [number, number, string, string, number][];
  /** Portals (set 7): [q1, r1, q2, r2]: two cells that are neighbours of each other as well. */
  portals?: [number, number, number, number][];
  /** The fixed queue of stacks, dealt into the tray 3 at a time. */
  queue: string[];
  goal: LevelGoal;
  /** Fewest placements to win, as proved by the solver (tests check it). */
  par: number;
  /** An optimal solution, stored with the level: [tray slot, q, r] per placement (tests replay it). */
  solution?: [number, number, number][];
}

/** Most cracks a stone, ice layers a frozen stack, or pins a lock can have. */
export const MAX_HOLD = 3;

/** A placement: tray slot onto board cell (cell index in Compiled.cells). */
export interface Move {
  slot: number;
  cell: number;
}

/** Tiles move from `from`'s top run onto `to` (cell indexes). */
export interface PourEvent {
  type: 'pour';
  from: number;
  to: number;
  color: number;
  count: number;
}

/** The top run of `cell` bursts. */
export interface BurstEvent {
  type: 'burst';
  cell: number;
  color: number;
  count: number;
}

/** A burst on `by` takes a crack off the cracked stone on `cell`; `left` = 0: it breaks (now an empty cell). */
export interface CrackEvent {
  type: 'crack';
  cell: number;
  by: number;
  left: number;
}

/**
 * A burst on `by` takes a layer of ice (or, on a locked stack, a pin) off the stack on `cell`;
 * `left` = 0: it thaws (unlocks) and joins in.
 */
export interface ThawEvent {
  type: 'thaw';
  cell: number;
  by: number;
  left: number;
}

export type GameEvent = PourEvent | BurstEvent | CrackEvent | ThawEvent;
