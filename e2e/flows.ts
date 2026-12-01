/**
 * UI flows with real touches on a Pixel 7 viewport:
 *  - undo takes back a placement (cascade and all) and costs a star; restart clears that
 *  - a stack dropped where it can't go snaps back, and nothing is placed
 *  - tap a tray stack, then a cell, also places it
 *  - a loss (the board fills up) shows the lose panel, whose undo button takes it back
 *  - cracked stone: a stack dropped on it snaps back; a burst beside it breaks it, and the
 *    broken cell takes a stack; undo puts the stone back
 *  - frozen stacks: a stack dropped on one snaps back; a burst beside it thaws it; undo
 *    across the thaw freezes it again
 *  - fences: a matching stack across a fence doesn't pour
 *  - colour pads: a stack of another colour dropped on a pad snaps back; its own colour lands
 *  - padlocks: a key-colour burst opens a lock; undo locks it again
 *  - portals: tiles pour through a portal, and the board is drawn as the rules say
 *
 *   pnpm exec tsx e2e/flows.ts
 */
import { type State, compile, fitsPad, hasEmptyCell, initialState, legalMoves, place, storedMoves, top } from '../src/core/engine';
import { playOnce } from '../src/core/players';
import { mulberry32 } from '../src/core/rng';
import type { GameEvent, LevelDef, Move } from '../src/core/types';
import { LEVELS, levelById } from '../src/levels';
import { type Info, check, dragTo, drawnMatches, idle, info, openLevel, start, tap, tapButton } from './lib';

/** The stored solution up to and including the first placement with an event `want` picks out. */
function upTo(level: LevelDef, want: (e: GameEvent) => boolean): { moves: Move[]; event: GameEvent } {
  const c = compile(level);
  // (throws if the solution never does that)
  const sol = storedMoves(c, level.solution!);
  let s = initialState(c);
  for (const [k, m] of sol.entries()) {
    const r = place(c, s, m);
    const e = r.events.find(want);
    if (e) return { moves: sol.slice(0, k + 1), event: e };
    s = r.state;
  }
  throw new Error(`${level.id}: the solution never does that`);
}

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
      const sol = storedMoves(c, level.solution!);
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
    // --- cracked stone (the first level of set 2)
    {
      const level = levelById('crack-01')!;
      const c = compile(level);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      const stone = initialState(c).cracks.findIndex((n) => n > 0);
      let i = await dragTo(page, cdp, 0, stone);
      check(i.placements === 0 && i.cracks[stone] > 0, 'a stack dropped on cracked stone snaps back');
      const { moves, event } = upTo(level, (e) => e.type === 'crack' && e.left === 0);
      const cell = (event as { cell: number }).cell;
      for (const m of moves.slice(0, -1)) i = await dragTo(page, cdp, m.slot, m.cell);
      const before = i;
      const last = moves[moves.length - 1];
      i = await dragTo(page, cdp, last.slot, last.cell);
      check(i.cracks[cell] === 0 && i.shownCracks[cell] === 0 && i.stacks[cell] === '', `a burst beside the stone breaks it (cell ${cell}), drawn as an empty cell`);
      check(drawnMatches(i), 'the board is drawn as the rules say after the stone breaks');
      await tapButton(page, cdp, i.buttons.undo);
      i = await idle(page);
      check(i.cracks[cell] === before.cracks[cell] && JSON.stringify(i.stacks) === JSON.stringify(before.stacks) && drawnMatches(i), 'undo puts the cracked stone back');
      i = await dragTo(page, cdp, last.slot, last.cell);
      if (i.status === 'playing') {
        const slot = i.tray.findIndex((t) => t >= 0);
        const n = i.placements;
        i = await dragTo(page, cdp, slot, cell);
        check(i.placements === n + 1 && i.stacks[cell] !== '' && drawnMatches(i), 'a stack can be placed where the stone was');
      }
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
    // --- frozen stacks: the first ice level whose solution thaws a stack before its last
    // placement (in the first few levels the thaw is part of the winning cascade)
    {
      const level = LEVELS.find((l) => l.frozen?.length && upTo(l, (e) => e.type === 'thaw' && e.left === 0).moves.length < l.par)!;
      console.log(`  (frozen-stack flow on ${level.id})`);
      const c = compile(level);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      const frozen = initialState(c).ice.findIndex((n) => n > 0);
      let i = await dragTo(page, cdp, 0, frozen);
      check(i.placements === 0 && i.ice[frozen] > 0, 'a stack dropped on a frozen stack snaps back');
      const { moves, event } = upTo(level, (e) => e.type === 'thaw' && e.left === 0);
      const cell = (event as { cell: number }).cell;
      for (const m of moves.slice(0, -1)) i = await dragTo(page, cdp, m.slot, m.cell);
      const before = i;
      check(before.ice[cell] > 0 && before.shownIce[cell] === before.ice[cell], `the stack on cell ${cell} is frozen (ice ${before.ice[cell]}) and drawn so`);
      const last = moves[moves.length - 1];
      i = await dragTo(page, cdp, last.slot, last.cell);
      check(i.ice[cell] === 0 && i.shownIce[cell] === 0 && drawnMatches(i), 'a burst beside it thaws the stack, and it is drawn without ice');
      await tapButton(page, cdp, i.buttons.undo);
      i = await idle(page);
      check(
        i.ice[cell] === before.ice[cell] && JSON.stringify(i.stacks) === JSON.stringify(before.stacks) && JSON.stringify(i.cleared) === JSON.stringify(before.cleared),
        'undo across the thaw freezes the stack again, board and goal as before',
      );
      check(drawnMatches(i) && i.usedUndo, 'and the frozen stack is drawn again');
      // the same placement thaws it again
      i = await dragTo(page, cdp, last.slot, last.cell);
      check(i.ice[cell] === 0 && drawnMatches(i), 'replaying the placement thaws it again');
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
    // --- fences: the first fence level with a placement (along its solution) next to a
    // matching stack across a fence
    {
      let found = null as { k: number; m: Move; across: number } | null;
      let level: LevelDef | undefined;
      let sol: Move[] = [];
      for (const l of LEVELS.filter((x) => x.fences?.length)) {
        const c = compile(l);
        sol = storedMoves(c, l.solution!);
        let s: State = initialState(c);
        for (const [k, m] of sol.entries()) {
          for (const lm of legalMoves(c, s)) {
            const col = top(c.queue[s.tray[lm.slot]]);
            for (const [i, j] of c.fences) {
              const other = i === lm.cell ? j : j === lm.cell ? i : -1;
              if (other >= 0 && s.stacks[other].length && top(s.stacks[other]) === col && !s.ice[other]) found ??= { k, m: lm, across: other };
            }
          }
          if (found) break;
          s = place(c, s, m).state;
        }
        if (found) {
          level = l;
          break;
        }
      }
      if (!found || !level) throw new Error('no fence level has a placement next to a matching stack across a fence');
      console.log(`  (fence flow on ${level.id})`);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      let i: Info | null = null;
      for (const m of sol.slice(0, found.k)) i = await dragTo(page, cdp, m.slot, m.cell);
      const before = (i ?? (await info(page))).stacks[found.across];
      i = await dragTo(page, cdp, found.m.slot, found.m.cell);
      check(i.stacks[found.across] === before && drawnMatches(i), `a matching stack across a fence (cell ${found.across}) does not pour`);
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
    // --- colour pads: a stack of another colour bounces off a pad; its own colour lands
    {
      const level = levelById('pad-01')!;
      const c = compile(level);
      const sol = storedMoves(c, level.solution!);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      let s: State = initialState(c);
      let i = await info(page);
      let tested = false;
      let landed = false;
      for (const [k, m] of sol.entries()) {
        if (!tested) {
          const pad = c.pad.findIndex((k, cell) => k >= 0 && !s.stacks[cell].length);
          const slot = s.tray.findIndex((t) => t >= 0 && !fitsPad(c, c.queue[t], pad));
          if (pad >= 0 && slot >= 0) {
            const n = i.placements;
            i = await dragTo(page, cdp, slot, pad);
            check(i.placements === n && i.stacks[pad] === '', 'a stack of another colour dropped on a pad snaps back');
            tested = true;
          }
        }
        i = await dragTo(page, cdp, m.slot, m.cell);
        if (c.pad[m.cell] >= 0 && !landed) {
          check(i.placements === k + 1, 'a stack of the pad’s colour lands on it');
          landed = true;
        }
        s = place(c, s, m).state;
      }
      if (!tested) throw new Error('pad-01: never a stack that doesn’t fit a free pad');
      await page.waitForFunction(() => (window as any).__hex.play.info().overlay === 'win', null, { timeout: 8000 });
      check(true, 'pad-01 won with its stored solution');
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
    // --- padlocks: the first lock level whose solution opens a lock before its last placement
    {
      const level = LEVELS.find((l) => l.locked?.length && upTo(l, (e) => e.type === 'thaw' && e.left === 0).moves.length < l.par)!;
      console.log(`  (padlock flow on ${level.id})`);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      const { moves, event } = upTo(level, (e) => e.type === 'thaw' && e.left === 0);
      const cell = (event as { cell: number }).cell;
      let i = await info(page);
      for (const m of moves.slice(0, -1)) i = await dragTo(page, cdp, m.slot, m.cell);
      const before = i;
      const last = moves[moves.length - 1];
      i = await dragTo(page, cdp, last.slot, last.cell);
      check(before.ice[cell] > 0 && i.ice[cell] === 0 && drawnMatches(i), `a key-colour burst opens the lock on cell ${cell}`);
      await tapButton(page, cdp, i.buttons.undo);
      i = await idle(page);
      check(i.ice[cell] === before.ice[cell] && JSON.stringify(i.stacks) === JSON.stringify(before.stacks) && drawnMatches(i), 'undo locks it again');
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      await page.close();
    }
    // --- portals: tiles pour through a portal
    {
      const level = levelById('portal-01')!;
      const c = compile(level);
      const { page, cdp, errors } = await openLevel(ctx, url, level.id);
      const { moves, event } = upTo(level, (e) => e.type === 'pour' && c.portal[e.to] === e.from);
      const pe = event as { from: number; to: number; count: number };
      let i = await info(page);
      for (const m of moves.slice(0, -1)) i = await dragTo(page, cdp, m.slot, m.cell);
      const last = moves[moves.length - 1];
      i = await dragTo(page, cdp, last.slot, last.cell);
      check(drawnMatches(i), `tiles poured through the portal (cell ${pe.from} → ${pe.to}), and the board is drawn as the rules say`);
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
