/**
 * UI flows with real touches on a Pixel 7 viewport:
 *  - undo takes back a placement (cascade and all) and costs a star; restart clears that
 *  - a stack dropped where it can't go snaps back, and nothing is placed
 *  - tap a tray stack, then a cell, also places it
 *  - a loss (the board fills up) shows the lose panel, whose undo button takes it back
 *
 *   npx tsx e2e/flows.ts
 */
import { compile, hasEmptyCell, initialState, place } from '../src/core/engine';
import { playOnce } from '../src/core/players';
import { mulberry32 } from '../src/core/rng';
import { solve } from '../src/core/solver';
import type { Move } from '../src/core/types';
import { LEVELS } from '../src/levels';
import { type Info, check, dragTo, idle, info, openLevel, start, tap, tapButton } from './lib';

/** A seeded random game on this level that ends with the board full (the shortest found). */
function fullBoardLoss(levelIndex: number): Move[] {
  const c = compile(LEVELS[levelIndex]);
  let best: Move[] | null = null;
  for (let seed = 1; seed <= 3000; seed++) {
    const g = playOnce(c, 'random', mulberry32(seed));
    if (g.won || (best && g.moves.length >= best.length)) continue;
    let s = initialState(c);
    for (const m of g.moves) s = place(c, s, m).state;
    if (!hasEmptyCell(c, s)) best = g.moves;
  }
  if (!best) throw new Error('no full-board loss found');
  return best;
}

const same = (i: Info) => JSON.stringify(i.shown) === JSON.stringify(i.stacks);

async function main() {
  const { browser, ctx, server, url } = await start();
  let ok = true;
  try {
    // --- undo and restart (level 1)
    {
      const level = LEVELS[0];
      const c = compile(level);
      const sol = solve(c, initialState(c)).moves;
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      const before = await info(page);
      let i = await dragTo(page, cdp, sol[0].slot, sol[0].cell);
      const afterOne = i.stacks;
      i = await dragTo(page, cdp, sol[1].slot, sol[1].cell);
      check(i.placements === 2, 'two drags place two stacks');
      await tapButton(page, cdp, i.buttons.undo);
      i = await idle(page);
      check(i.placements === 1 && JSON.stringify(i.stacks) === JSON.stringify(afterOne), 'undo takes back exactly the last placement');
      check(i.usedUndo && same(i), 'undo is recorded and the board is redrawn to match');
      // finish at par: undo still costs a star
      for (const m of sol.slice(1)) i = await dragTo(page, cdp, m.slot, m.cell);
      await page.waitForFunction(() => (window as any).__hex.play.info().overlay === 'win', null, { timeout: 8000 });
      i = await info(page);
      check(i.status === 'won' && i.placements === level.par && i.stars === 2, 'a win at par after an undo gets 2 stars');
      await tapButton(page, cdp, i.panel.retry);
      i = await idle(page);
      check(i.placements === 0 && !i.usedUndo && i.overlay === null, 'retry from the win panel restarts cleanly');
      check(JSON.stringify(i.stacks) === JSON.stringify(before.stacks) && same(i), 'restart restores the starting board');
      i = await dragTo(page, cdp, sol[0].slot, sol[0].cell);
      await tapButton(page, cdp, i.buttons.restart);
      i = await idle(page);
      check(i.placements === 0 && JSON.stringify(i.tray) === JSON.stringify(before.tray), 'the restart button also restarts, tray and all');
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
    // --- invalid drop, tap to place, and a loss (level 5)
    {
      const level = LEVELS[4];
      const c = compile(level);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      // drop onto a stone pillar and onto a junk stack: both snap back
      const stone = c.blocked.findIndex((b) => b);
      const taken = initialState(c).stacks.findIndex((st) => st.length > 0);
      for (const [cell, what] of [
        [stone, 'a stone pillar'],
        [taken, 'a taken cell'],
      ] as const) {
        const i = await dragTo(page, cdp, 0, cell);
        check(i.placements === 0 && i.tray[0] === 0, `a stack dropped on ${what} snaps back to the tray`);
      }
      // play a losing game by tapping: a tray stack, then a cell
      const moves = fullBoardLoss(4);
      for (const [k, m] of moves.entries()) {
        await idle(page);
        const [sx, sy] = await page.evaluate((s) => (window as any).__hex.play.slotPoint(s), m.slot);
        await tap(page, cdp, sx, sy);
        const sel = await info(page);
        if (sel.selected !== m.slot) throw new Error(`tap did not select slot ${m.slot} (selected ${sel.selected})`);
        const [cx, cy] = await page.evaluate((cell) => (window as any).__hex.play.cellPoint(cell), m.cell);
        await tap(page, cdp, cx, cy);
        const now = await idle(page);
        if (now.placements !== k + 1) throw new Error(`tap-placement ${k + 1} not registered`);
      }
      check(true, `${moves.length} stacks placed by tapping`);
      await page.waitForFunction(() => (window as any).__hex.play.info().overlay === 'lose', null, { timeout: 8000 });
      let i = await info(page);
      check(i.status === 'lost' && i.stacks.every((st, k) => st.length > 0 || c.blocked[k]), 'filling the board loses, and the lose panel shows');
      await page.waitForTimeout(400);
      await tapButton(page, cdp, i.panel.undo);
      i = await idle(page);
      check(i.status === 'playing' && i.overlay === null && i.placements === moves.length - 1, "the lose panel's undo takes the last placement back");
      // a drag onto the cell that was just freed works again
      const free = i.stacks.findIndex((st, k) => !st.length && !c.blocked[k]);
      const slot = i.tray.findIndex((t) => t >= 0);
      i = await dragTo(page, cdp, slot, free);
      check(i.placements === moves.length, 'play continues after undoing a loss');
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
  } catch (e) {
    ok = false;
    console.log('✗ ' + (e as Error).message);
  }
  await browser.close();
  await server.close();
  process.exit(ok ? 0 : 1);
}

main();
