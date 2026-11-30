/**
 * Level report: for each level, the solver's par (and how hard it worked), the stored par,
 * how often a random and a greedy placer win out of 200 seeds, how greedy loses, what the
 * solution does with obstacles, and the obstacle audit (src/core/audit.ts).
 *
 *   npm run levels                 # every level
 *   npm run levels -- basics-05    # some levels (ids or regexes)
 *   npm run levels -- --board      # also print the solution, move by move
 *   npm run levels -- --md         # a markdown table instead (for pull requests)
 */
import { auditLevel } from '../src/core/audit';
import { compile, formatStack, initialState, place, status } from '../src/core/engine';
import { playOnce, winCount } from '../src/core/players';
import { mulberry32 } from '../src/core/rng';
import { parseId, levelNumber } from '../src/core/sets';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels';

const args = process.argv.slice(2);
const board = args.includes('--board');
const md = args.includes('--md');
const pats = args.filter((a) => !a.startsWith('--')).map((a) => new RegExp(a));
const todo = pats.length ? LEVELS.filter((l) => pats.some((p) => p.test(l.id))) : LEVELS;

if (md) {
  console.log('| # | id | name | par | solver nodes / time | random | greedy | greedy loses by | obstacles (audit) |');
  console.log('|---|---|---|---|---|---|---|---|---|');
}
for (const level of todo) {
  const c = compile(level);
  const t0 = performance.now();
  const r = solve(c, initialState(c), { maxNodes: 5_000_000 });
  const ms = performance.now() - t0;
  const par = r.solvable ? r.moves.length : r.solvable === false ? 'unsolvable' : 'gave up';
  const random = winCount(c, 'random');
  const greedy = winCount(c, 'greedy');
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
  let broke = 0;
  let thawed = 0;
  if (r.solvable) {
    let st = initialState(c);
    for (const m of r.moves) {
      const res = place(c, st, m);
      longest = Math.max(longest, res.events.length);
      for (const e of res.events) if ((e.type === 'crack' || e.type === 'thaw') && !e.left) e.type === 'crack' ? broke++ : thawed++;
      st = res.state;
    }
  }
  const audit = typeof par === 'number' ? auditLevel(level, { par, random, greedy }, 1_000_000) : [];
  const cracked = level.cracked?.length ?? 0;
  const frozen = level.frozen?.length ?? 0;
  const extra = [
    level.fences?.length ? `${level.fences.length} fence edges` : '',
    level.pads?.length ? `${level.pads.length} pads` : '',
    level.locked?.length ? `${level.locked.length} locked` : '',
    level.portals?.length ? `${level.portals.length} portals` : '',
  ].filter(Boolean);
  const p = parseId(level.id);
  const num = p ? levelNumber(p.set, p.pos) : 0;
  const label: Record<string, string> = { cracked: 'wall', frozen: 'ice', fence: 'fence', pad: 'pad', locked: 'lock', portal: 'portal' };
  const auditText = audit.map((a) => `${label[a.kind]} ${a.matters ? '✓' : '✗'}${a.why}`).join(', ');
  const parts = [cracked ? `${cracked} cracked (broke ${broke})` : '', frozen ? `${frozen} frozen (thawed ${thawed})` : '', ...extra].filter(Boolean);
  const obstacles = parts.length ? `${parts.join(', ')}: ${auditText}` : '–';
  const losses = greedy === 200 ? '–' : `${full} full, ${out} out of stacks`;
  if (md) {
    console.log(`| ${num} | ${level.id} | ${level.name} | ${par}${par === level.par ? '' : ` (stored ${level.par}!)`} | ${r.nodes} / ${(ms / 1000).toFixed(2)}s | ${random} | ${greedy} | ${losses} | ${obstacles} |`);
    continue;
  }
  const open = c.cells.filter((_, i) => !c.blocked[i]).length;
  console.log(
    `${num} ${level.id} "${level.name}": par ${par} (stored ${level.par}${par === level.par ? '' : ' MISMATCH'}), ` +
      `${r.nodes} nodes ${(ms / 1000).toFixed(2)}s | ${open} cells, queue ${level.queue.length} stacks | random ${random}/200, greedy ${greedy}/200`,
  );
  console.log(`  greedy losses: ${full} board full, ${out} queue used up | longest cascade in the solution: ${longest} events | obstacles: ${obstacles}`);
  for (const a of audit) console.log(`    audit ${a.obstacle}: without it par ${a.par === undefined ? '?' : a.par ?? 'unsolvable'}, random ${a.random}, greedy ${a.greedy} -> ${a.matters ? 'matters (' + a.why + ')' : 'DOES NOT MATTER'}`);
  if (board && r.solvable) {
    let s = initialState(c);
    for (const m of r.moves) {
      const stack = level.queue[s.tray[m.slot]];
      const a = c.cells[m.cell];
      const res = place(c, s, m);
      s = res.state;
      const ev = res.events.filter((e) => e.type !== 'pour').map((e) => (e.type === 'burst' ? `burst ${e.count}` : `${e.type}${e.left ? '' : '!'}`));
      console.log(`  ${stack} -> (${a.q},${a.r})${ev.length ? ' ' + ev.join(', ') : ''}`);
    }
    console.log(`  ${status(c, s)}; board: ${s.stacks.map((st, i) => (st.length ? `(${c.cells[i].q},${c.cells[i].r})${formatStack(st)}` : '')).filter(Boolean).join(' ')}`);
  }
}
