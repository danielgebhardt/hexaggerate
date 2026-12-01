/**
 * Plays levels like a person would: Pixel 7 viewport, each level's stored solution placed
 * with real touch drags (CDP touch events from the tray to the cell). After every drag the
 * drawn board must match the rules (stacks, cracked stone, ice), and the level must end in
 * a win at par with 3 stars, saved.
 *
 *   pnpm exec tsx e2e/play.ts                   # the sample (below; builds first)
 *   pnpm exec tsx e2e/play.ts --all             # all levels (pnpm e2e:all)
 *   pnpm exec tsx e2e/play.ts basics-02 ice-01  # some levels
 *   pnpm exec tsx e2e/play.ts --shots           # also save screenshots to e2e/shots/
 *
 * The sample: the first level of each set, every level that introduces something, and every
 * fifth level.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { compile, storedMoves } from '../src/core/engine';
import { parseId } from '../src/core/sets';
import { LEVELS } from '../src/levels';
import { dragTo, drawnMatches, idle, info, openLevel, root, start } from './lib';

/** Levels that bring in something new (a rule, a kind of goal, an obstacle or a thicker one). */
const INTRODUCES = [
  ...['basics-01', 'basics-02', 'basics-03', 'basics-04', 'basics-05', 'basics-16'],
  ...['crack-01', 'crack-03', 'ice-01', 'ice-03', 'ice-13'],
  ...['fence-01', 'fence-07', 'pad-01', 'lock-01', 'lock-03', 'portal-01', 'portal-07'],
];

const SAMPLE = LEVELS.filter((l, i) => INTRODUCES.includes(l.id) || parseId(l.id)?.pos === 1 || (i + 1) % 5 === 0);

const args = process.argv.slice(2);
const shots = args.includes('--shots');
const only = args.filter((a) => !a.startsWith('--'));
const todo = only.length ? LEVELS.filter((l) => only.includes(l.id)) : args.includes('--all') ? LEVELS : SAMPLE;
const shotsDir = join(root, 'e2e/shots');
if (shots) mkdirSync(shotsDir, { recursive: true });

async function main() {
  const { browser, ctx, server, url } = await start({ shots });
  let failures = 0;
  const t00 = Date.now();
  console.log(`playing ${todo.length} level(s): ${todo.map((l) => l.id).join(' ')}`);
  for (const level of todo) {
    const c = compile(level);
    const solution = storedMoves(c, level.solution ?? []);
    const { page, cdp, errors } = await openLevel(ctx, url, level.id);
    const t0 = Date.now();
    try {
      if (solution.length !== level.par) throw new Error(`stored solution has ${solution.length} moves, par is ${level.par}`);
      if (shots) await page.screenshot({ path: join(shotsDir, `${level.id}-start.png`) });
      for (const [k, m] of solution.entries()) {
        const now = await dragTo(page, cdp, m.slot, m.cell);
        if (now.placements !== k + 1) throw new Error(`placement ${k + 1} (slot ${m.slot} → cell ${m.cell}) not registered: ${now.placements} placements`);
        if (!drawnMatches(now)) throw new Error(`after placement ${k + 1} the drawn board differs from the rules`);
        if (shots && k === Math.floor(solution.length / 2)) await page.screenshot({ path: join(shotsDir, `${level.id}-mid.png`) });
      }
      await page.waitForFunction(() => (window as any).__hex.play.info().overlay === 'win', null, { timeout: 8000 });
      const end = await idle(page);
      if (end.status !== 'won') throw new Error(`status ${end.status}`);
      if (end.placements !== level.par) throw new Error(`took ${end.placements}, par ${level.par}`);
      if (end.stars !== 3) throw new Error(`${end.stars} stars`);
      // what's drawn must match the rules exactly once the animations are done
      if (!drawnMatches(end)) throw new Error('the drawn board differs from the rules');
      await page.waitForTimeout(900);
      if (shots) await page.screenshot({ path: join(shotsDir, `${level.id}-win.png`) });
      // the win is saved
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('CapacitorStorage.hexaggerate.save.v1') ?? 'null'));
      if (saved?.levels?.[level.id]?.stars !== 3) throw new Error(`win not saved: ${JSON.stringify(saved)}`);
      if (errors.length) throw new Error('page errors: ' + errors.join('; '));
      console.log(`✓ ${level.id} (#${end.index}): won in ${end.placements} drags (par ${level.par}), 3 stars, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (e) {
      failures++;
      console.log(`✗ ${level.id}: ${(e as Error).message}`);
      mkdirSync(shotsDir, { recursive: true });
      await page.screenshot({ path: join(shotsDir, `FAIL-${level.id}.png`) });
      console.log('  ' + JSON.stringify(await info(page).catch(() => null)));
    }
    await page.close();
  }
  await browser.close();
  await server.close();
  console.log(`${todo.length - failures}/${todo.length} levels won in ${((Date.now() - t00) / 60000).toFixed(1)} min`);
  process.exit(failures ? 1 : 0);
}

main();
