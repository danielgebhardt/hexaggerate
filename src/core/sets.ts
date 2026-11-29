/**
 * The level sets, in play order. A level's permanent id is `${key}-${pos}` (pos is 1-based
 * within its set, two digits), and its display number is its place in this table, so
 * numbers never shift. Sets are append-only: a new set goes at the end, and a set's size
 * never changes once it has shipped.
 */
export interface SetDef {
  key: string;
  name: string;
  blurb: string;
  size: number;
  /** The obstacle this set introduces (its first level teaches it). */
  introduces?: 'cracked' | 'frozen';
}

export const SETS: SetDef[] = [
  { key: 'basics', name: 'Basics', blurb: 'Stack, pour and burst', size: 24 },
  { key: 'crack', name: 'Cracked Stone', blurb: 'Bursts break the stone and make room', size: 25, introduces: 'cracked' },
  { key: 'ice', name: 'Deep Freeze', blurb: 'Bursts thaw frozen stacks', size: 25, introduces: 'frozen' },
];

export const TOTAL_LEVELS = SETS.reduce((a, s) => a + s.size, 0);

/** Id of level `pos` (1-based) of set `set` (1-based). */
export const levelId = (set: number, pos: number) => `${SETS[set - 1].key}-${String(pos).padStart(2, '0')}`;

/** Global display number (1-based) of a level. */
export function levelNumber(set: number, pos: number): number {
  let n = 0;
  for (let s = 1; s < set; s++) n += SETS[s - 1].size;
  return n + pos;
}

/** Set and position of an id, or null if it isn't one of ours. */
export function parseId(id: string): { set: number; pos: number } | null {
  const m = /^([a-z]+)-(\d\d)$/.exec(id);
  if (!m) return null;
  const set = SETS.findIndex((s) => s.key === m[1]) + 1;
  const pos = Number(m[2]);
  return set && pos >= 1 && pos <= SETS[set - 1].size ? { set, pos } : null;
}

/** Every id, in play order. */
export const ALL_IDS: string[] = SETS.flatMap((s, k) => Array.from({ length: s.size }, (_, p) => levelId(k + 1, p + 1)));
