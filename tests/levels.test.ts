import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compile, initialState, place, status, storedMoves } from '../src/core/engine';
import { levelHash } from '../src/core/levelhash';
import { ALL_IDS, SETS, TOTAL_LEVELS, parseId } from '../src/core/sets';
import { solve } from '../src/core/solver';
import { BURST, type LevelDef } from '../src/core/types';
import { LEVELS, levelById } from '../src/levels';

const lock: Record<string, string> = JSON.parse(readFileSync(new URL('../src/levels/levels.lock.json', import.meta.url), 'utf8'));

// The five hand-made levels as they shipped (played on a phone by the owner): never change them.
const SHIPPED: Record<string, { hash: string; par: number }> = {
  'basics-01': { hash: '7616829884bfbede', par: 7 },
  'basics-02': { hash: '5175d1afa5ba4a17', par: 11 },
  'basics-03': { hash: '508a501454cb7f82', par: 5 },
  'basics-04': { hash: '4ba8d170295fe13a', par: 8 },
  'basics-05': { hash: '8eec5c7f0939515f', par: 11 },
};

const colorsOf = (id: string) => {
  const l = levelById(id)!;
  return new Set([
    ...l.queue.join(''),
    ...(l.start ?? []).map((s) => s[2]).join(''),
    ...(l.frozen ?? []).map((s) => s[2]).join(''),
    ...(l.locked ?? []).map((s) => s[2]).join(''),
  ]);
};

describe('levels', () => {
  it('the set table: 174 levels in 7 sets, ids → display numbers (append-only)', () => {
    expect(SETS.map((s) => [s.key, s.size])).toEqual([
      ['basics', 24],
      ['crack', 25],
      ['ice', 25],
      ['fence', 25],
      ['pad', 25],
      ['lock', 25],
      ['portal', 25],
    ]);
    expect(TOTAL_LEVELS).toBe(174);
    expect(ALL_IDS[0]).toBe('basics-01');
    expect(ALL_IDS[24]).toBe('crack-01');
    expect(ALL_IDS[49]).toBe('ice-01');
    expect(ALL_IDS[73]).toBe('ice-25');
    expect(ALL_IDS[74]).toBe('fence-01');
    expect(ALL_IDS[99]).toBe('pad-01');
    expect(ALL_IDS[124]).toBe('lock-01');
    expect(ALL_IDS[149]).toBe('portal-01');
    expect(ALL_IDS[173]).toBe('portal-25');
    expect(parseId('crack-07')).toEqual({ set: 2, pos: 7 });
    expect(parseId('basics-25')).toBeNull();
  });

  it('every level of the set table exists, in play order', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(ALL_IDS);
  });

  it('basics-01 … basics-05 are exactly as shipped (data and par)', () => {
    for (const [id, want] of Object.entries(SHIPPED)) {
      const l = levelById(id)!;
      expect(l, id).toBeTruthy();
      expect(levelHash(l), id).toBe(want.hash);
      expect(l.par, id).toBe(want.par);
      expect(lock[id], id).toBe(want.hash);
    }
  });

  it('every level is frozen, and the lock file has no strays', () => {
    for (const l of LEVELS) expect(lock[l.id], `${l.id} is not frozen`).toBeTruthy();
    for (const id of Object.keys(lock)) expect(levelById(id), `lock entry ${id} has no level`).toBeTruthy();
  });

  it('names and tips', () => {
    const names = new Set<string>();
    for (const l of LEVELS) {
      expect(l.name.length, l.id).toBeGreaterThan(2);
      expect(names.has(l.name), `${l.id}: name "${l.name}" is used twice`).toBe(false);
      names.add(l.name);
      expect(l.tip.length, l.id).toBeGreaterThan(10);
      expect(l.tip.length, l.id).toBeLessThan(110);
      expect(l.tip, l.id).not.toMatch(/\n/);
    }
  });

  it('obstacles by set: none in Basics, cracked stone from level 25, frozen stacks from level 50', () => {
    for (const l of LEVELS) {
      const set = parseId(l.id)!.set;
      const cracked = (l.cracked ?? []).length;
      const frozen = (l.frozen ?? []).length;
      if (set === 1) expect(cracked + frozen, l.id).toBe(0);
      if (set === 2) expect(frozen, l.id).toBe(0);
    }
    // every level of a set has the set's obstacle; the first level of a set has only that one
    const own: Record<number, keyof LevelDef> = { 2: 'cracked', 3: 'frozen', 4: 'fences', 5: 'pads', 6: 'locked', 7: 'portals' };
    const all = Object.values(own);
    for (const l of LEVELS) {
      const p = parseId(l.id)!;
      if (p.set < 2) continue;
      expect((l[own[p.set]] as unknown[] | undefined)?.length, `${l.id} has its set's obstacle`).toBeGreaterThan(0);
      if (p.pos === 1) for (const k of all) if (k !== own[p.set]) expect((l[k] as unknown[] | undefined) ?? [], `${l.id} teaches one thing`).toEqual([]);
    }
  });

  it('no two levels share a board and a queue', () => {
    const seen = new Map<string, string>();
    for (const l of LEVELS) {
      const k = JSON.stringify([l.radius, l.blocked ?? [], l.cracked ?? [], l.queue]);
      expect(seen.get(k), `${l.id} copies ${seen.get(k)}`).toBeUndefined();
      seen.set(k, l.id);
    }
  });

  for (const level of LEVELS) {
    describe(level.id, () => {
      const c = compile(level);

      it(`compiles, its hash matches the lock, and its stored solution wins in exactly par ${level.par}`, () => {
        expect(status(c, initialState(c))).toBe('playing');
        expect(levelHash(level)).toBe(lock[level.id]);
        expect(level.solution, 'stored solution').toBeTruthy();
        const moves = storedMoves(c, level.solution!);
        expect(moves.length).toBe(level.par);
        let s = initialState(c);
        for (const m of moves) {
          expect(status(c, s)).toBe('playing');
          s = place(c, s, m).state;
        }
        expect(status(c, s)).toBe('won');
      });

      it('the goal needs colours that can burst', () => {
        for (const [ch, n] of Object.entries(level.goal.colors ?? {})) {
          expect(colorsOf(level.id).has(ch), `${ch}`).toBe(true);
          expect(n).toBeGreaterThanOrEqual(BURST);
        }
      });
    });
  }

  // The solver re-proves every par (about 6 s in all; npm run levels:verify does the same with a bigger budget).
  for (const level of LEVELS)
    it(`the solver re-proves ${level.id}'s par ${level.par}`, () => {
      const c = compile(level);
      const r = solve(c, initialState(c), { maxNodes: 1_000_000 });
      expect(r.solvable).toBe(true);
      expect(r.moves.length).toBe(level.par);
    });

  it("basics-05's junk colours can never burst", () => {
    const l = levelById('basics-05')!;
    const tiles = (ch: string) => [...l.queue.join(''), ...(l.start ?? []).map((s) => s[2]).join('')].filter((x) => x === ch).length;
    for (const ch of 'GBYP') expect(tiles(ch)).toBeLessThan(BURST);
  });
});
