import { describe, expect, it } from 'vitest';
import { compile, initialState, place, status } from '../src/core/engine';
import { solve } from '../src/core/solver';
import { BURST } from '../src/core/types';
import { LEVELS } from '../src/levels';

describe('levels', () => {
  it('have unique permanent ids basics-01 … basics-05, names and tips', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(['basics-01', 'basics-02', 'basics-03', 'basics-04', 'basics-05']);
    for (const l of LEVELS) {
      expect(l.name.length).toBeGreaterThan(2);
      expect(l.tip.length).toBeGreaterThan(10);
      expect(l.tip).not.toMatch(/\n/);
    }
  });

  // the exact pars, as proved by the solver
  const PARS: Record<string, number> = { 'basics-01': 7, 'basics-02': 11, 'basics-03': 5, 'basics-04': 8, 'basics-05': 11 };

  for (const level of LEVELS) {
    describe(level.id, () => {
      const c = compile(level);

      it('compiles', () => {
        expect(c.cells.length).toBeGreaterThan(0);
        expect(status(c, initialState(c))).toBe('playing');
      });

      it(`the solver proves par ${PARS[level.id]} and its solution wins`, () => {
        const r = solve(c, initialState(c), { maxNodes: 1_000_000 });
        expect(r.solvable).toBe(true);
        expect(r.moves.length).toBe(PARS[level.id]);
        expect(level.par).toBe(PARS[level.id]);
        let s = initialState(c);
        for (const m of r.moves) {
          expect(status(c, s)).toBe('playing');
          s = place(c, s, m).state;
        }
        expect(status(c, s)).toBe('won');
        expect(s.placed).toBe(level.par);
      });
    });
  }

  it('get gently harder: basics-01 uses 2 colours on radius 2, basics-05 radius 3 with blocked cells', () => {
    const colors = (i: number) => new Set([...LEVELS[i].queue.join(''), ...(LEVELS[i].start ?? []).map((s) => s[2]).join('')]).size;
    expect(LEVELS[0].radius).toBe(2);
    expect(colors(0)).toBe(2);
    expect(colors(1)).toBe(3);
    expect(LEVELS[2].start?.length).toBeGreaterThan(0);
    expect(Object.keys(LEVELS[3].goal.colors ?? {})).toEqual(['Y']);
    expect(colors(3)).toBe(4);
    expect(LEVELS[4].radius).toBe(3);
    expect(LEVELS[4].blocked?.length).toBeGreaterThan(0);
  });

  it("basics-05's junk colours can never burst", () => {
    const tiles = (ch: string) => [...LEVELS[4].queue.join(''), ...(LEVELS[4].start ?? []).map((s) => s[2]).join('')].filter((x) => x === ch).length;
    for (const ch of 'GBYP') expect(tiles(ch)).toBeLessThan(BURST);
  });
});
