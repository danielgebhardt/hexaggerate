import { describe, expect, it } from 'vitest';
import { compile, initialState } from '../src/core/engine';
import { Session, starsFor } from '../src/core/session';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels';

describe('stars', () => {
  it('3 at or under par, 2 within par + 20% (at least +2), otherwise 1', () => {
    expect(starsFor(7, 7, false)).toBe(3);
    expect(starsFor(6, 7, false)).toBe(3);
    expect(starsFor(9, 7, false)).toBe(2); // +2 beats 20% of 7
    expect(starsFor(10, 7, false)).toBe(1);
    expect(starsFor(12, 10, false)).toBe(2);
    expect(starsFor(13, 10, false)).toBe(1);
    expect(starsFor(18, 15, false)).toBe(2); // 20% of 15 = 3
    expect(starsFor(19, 15, false)).toBe(1);
  });

  it('undo costs one star, never below 1', () => {
    expect(starsFor(7, 7, true)).toBe(2);
    expect(starsFor(9, 7, true)).toBe(1);
    expect(starsFor(30, 7, true)).toBe(1);
  });
});

describe('session', () => {
  const level = LEVELS[0];
  const c = compile(level);
  const solution = solve(c, initialState(c)).moves;

  it('plays the solution to a win at par with 3 stars', () => {
    const s = new Session(level);
    for (const m of solution) expect(s.play(m)).not.toBeNull();
    expect(s.status).toBe('won');
    expect(s.placements).toBe(level.par);
    expect(s.stars()).toBe(3);
    // no moves after the end
    expect(s.play({ slot: 0, cell: 0 })).toBeNull();
  });

  it('rejects an illegal placement without counting it', () => {
    const s = new Session(level);
    s.play(solution[0]);
    expect(s.play({ slot: solution[0].slot, cell: solution[0].cell })).toBeNull();
    expect(s.placements).toBe(1);
  });

  it('undo takes back one placement with its whole cascade, and costs a star', () => {
    const s = new Session(level);
    const states = [JSON.stringify(s.state)];
    for (const m of solution.slice(0, -1)) {
      s.play(m);
      states.push(JSON.stringify(s.state));
    }
    // the last-but-one placements include merges: undo them all, one at a time
    for (let k = states.length - 1; k > 0; k--) {
      const r = s.undo();
      expect(r).not.toBeNull();
      expect(JSON.stringify(s.state)).toBe(states[k - 1]);
    }
    expect(s.undo()).toBeNull();
    expect(s.usedUndo).toBe(true);
    for (const m of solution) s.play(m);
    expect(s.status).toBe('won');
    expect(s.stars()).toBe(2);
  });

  it('restart gives a clean attempt: initial board, no placements, undo forgiven', () => {
    const s = new Session(level);
    s.play(solution[0]);
    s.undo();
    s.play(solution[0]);
    s.restart();
    expect(s.placements).toBe(0);
    expect(s.usedUndo).toBe(false);
    expect(s.state).toEqual(initialState(c));
    for (const m of solution) s.play(m);
    expect(s.stars()).toBe(3);
  });

  it('the state before a placement is never changed by it (undo is safe)', () => {
    const s = new Session(level);
    const before = JSON.stringify(s.state);
    const first = s.state;
    s.play(solution[0]);
    expect(JSON.stringify(first)).toBe(before);
  });
});
