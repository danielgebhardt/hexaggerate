import { describe, expect, it } from 'vitest';
import { ALL_IDS } from '../src/core/sets';
import { isUnlocked } from '../src/game/save';

describe('unlocking', () => {
  const won = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { stars: 3, best: 5 }]));

  it('the first level is open, the next opens once the one before it is cleared', () => {
    expect(isUnlocked('basics-01', {})).toBe(true);
    expect(isUnlocked('basics-02', {})).toBe(false);
    expect(isUnlocked('basics-02', won('basics-01'))).toBe(true);
    expect(isUnlocked('basics-03', won('basics-01'))).toBe(false);
  });

  it('across sets: level 25 (crack-01) opens when level 24 is cleared, level 50 when 49 is', () => {
    expect(isUnlocked('crack-01', won('basics-23'))).toBe(false);
    expect(isUnlocked('crack-01', won('basics-24'))).toBe(true);
    expect(isUnlocked('ice-01', won('crack-24'))).toBe(false);
    expect(isUnlocked('ice-01', won('crack-25'))).toBe(true);
  });

  it('a cleared level stays open, and unknown ids never are', () => {
    expect(isUnlocked('ice-10', won('ice-10'))).toBe(true);
    expect(isUnlocked('nope-01', won(...ALL_IDS))).toBe(false);
  });
});
