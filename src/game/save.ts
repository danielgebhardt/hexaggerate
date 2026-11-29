/** Saved progress and settings (Capacitor Preferences; localStorage on the web). */
import { parseId } from '../core/sets';
import { LEVELS } from '../levels';
import { setHaptics, storeGet, storeSet } from './platform';

export interface LevelProgress {
  stars: number;
  /** Fewest placements in a win. */
  best: number;
}

export interface SaveData {
  version: 1;
  /** Keyed by permanent level id (e.g. "basics-03"). */
  levels: Record<string, LevelProgress>;
  sound: boolean;
  haptics: boolean;
  /** Levels whose tip card has been shown (ids). */
  tipsSeen: string[];
}

export const SAVE_KEY = 'hexaggerate.save.v1';

const fresh = (): SaveData => ({ version: 1, levels: {}, sound: true, haptics: true, tipsSeen: [] });
let data: SaveData = fresh();

export async function loadSave(): Promise<SaveData> {
  try {
    const raw = await storeGet(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d?.version === 1) data = { ...fresh(), ...d };
    }
  } catch {
    /* corrupt save: start fresh */
  }
  setHaptics(data.haptics);
  return data;
}

export const save = () => data;

export function persist() {
  void storeSet(SAVE_KEY, JSON.stringify(data));
}

/** Record a win; keeps the best stars and the fewest placements. Returns true if it improved. */
export function recordClear(id: string, stars: number, placements: number): boolean {
  const old = data.levels[id];
  const improved = !old || stars > old.stars || placements < old.best;
  data.levels[id] = { stars: Math.max(old?.stars ?? 0, stars), best: Math.min(old?.best ?? Infinity, placements) };
  persist();
  return improved;
}

/** A level opens once the one before it is cleared (the first is always open). */
export function isUnlocked(id: string, progress = data.levels): boolean {
  const i = LEVELS.findIndex((l) => l.id === id);
  if (i < 0) return false;
  return i === 0 || !!progress[LEVELS[i - 1].id] || !!progress[id];
}

export const totalStars = () => Object.values(data.levels).reduce((a, l) => a + l.stars, 0);

/** The levels of set `set` (1-based), in order. */
export const setLevels = (set: number) => LEVELS.filter((l) => parseId(l.id)?.set === set);

export const clearedCount = (set: number) => setLevels(set).filter((l) => data.levels[l.id]).length;

export const setStars = (set: number) => setLevels(set).reduce((a, l) => a + (data.levels[l.id]?.stars ?? 0), 0);

/** A set opens with its first level (when the last level of the set before it is cleared). */
export const isSetOpen = (set: number) => {
  const first = setLevels(set)[0];
  return !!first && isUnlocked(first.id);
};

export function markTipSeen(id: string) {
  if (data.tipsSeen.includes(id)) return;
  data.tipsSeen.push(id);
  persist();
}
