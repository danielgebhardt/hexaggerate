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
  /** The fixed queue of stacks, dealt into the tray 3 at a time. */
  queue: string[];
  goal: LevelGoal;
  /** Fewest placements to win, as proved by the solver (tests check it). */
  par: number;
}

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

export type GameEvent = PourEvent | BurstEvent;
