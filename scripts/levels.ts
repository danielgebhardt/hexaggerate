/**
 * Level report: for each level, the solver's par (and how hard it worked), the stored par,
 * and how often a random and a greedy placer win out of 200 seeds.
 *
 *   npm run levels                 # every level
 *   npm run levels -- basics-05    # some levels (ids or regexes)
 *   npm run levels -- --board      # also print the board and the solution
 */
import { compile, formatStack, initialState, place, status } from '../src/core/engine';
import { playOnce, winCount } from '../src/core/players';
import { mulberry32 } from '../src/core/rng';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels';

const args = process.argv.slice(2);
const board = args.includes('--board');
const pats = args.filter((a) => !a.startsWith('--')).map((a) => new RegExp(a));
const todo = pats.length ? LEVELS.filter((l) => pats.some((p) => p.test(l.id))) : LEVELS;

for (const level of todo) {
  const c = compile(level);
  const t0 = performance.now();
  const r = solve(c, initialState(c), { maxNodes: 5_000_000 });
  const ms = performance.now() - t0;
  const par = r.solvable ? r.moves.length : r.solvable === false ? 'unsolvable' : 'gave up';
  const tiles: Record<string, number> = {};
  for (const st of level.queue) for (const ch of st) tiles[ch] = (tiles[ch] ?? 0) + 1;
  const open = c.cells.filter((_, i) => !c.blocked[i]).length;
  console.log(
    `${level.id} "${level.name}": par ${par} (stored ${level.par}${par === level.par ? '' : ' MISMATCH'}), ` +
      `${r.nodes} nodes ${(ms / 1000).toFixed(2)}s | ${open} open cells, queue ${level.queue.length} stacks ${JSON.stringify(tiles)} | ` +
      `random ${winCount(c, 'random')}/200, greedy ${winCount(c, 'greedy')}/200`,
  );
  // how the greedy bot loses, and the longest cascade (events from one placement) in the solution
  let full = 0;
  let out = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const g = playOnce(c, 'greedy', mulberry32(seed));
    if (g.won) continue;
    let st = initialState(c);
    for (const m of g.moves) st = place(c, st, m).state;
    if (st.tray.some((q) => q >= 0)) full++;
    else out++;
  }
  let longest = 0;
  if (r.solvable) {
    let st = initialState(c);
    for (const m of r.moves) {
      const res = place(c, st, m);
      longest = Math.max(longest, res.events.length);
      st = res.state;
    }
  }
  console.log(`  greedy losses: ${full} board full, ${out} queue used up | longest cascade in the solution: ${longest} events`);
  if (board && r.solvable) {
    let s = initialState(c);
    for (const m of r.moves) {
      const stack = level.queue[s.tray[m.slot]];
      const a = c.cells[m.cell];
      const res = place(c, s, m);
      s = res.state;
      const bursts = res.events.filter((e) => e.type === 'burst').map((e) => `${e.count}`);
      console.log(`  ${stack} -> (${a.q},${a.r})${bursts.length ? ' burst ' + bursts.join('+') : ''}`);
    }
    console.log(`  ${status(c, s)}; board: ${s.stacks.map((st, i) => (st.length ? `(${c.cells[i].q},${c.cells[i].r})${formatStack(st)}` : '')).filter(Boolean).join(' ')}`);
  }
}
