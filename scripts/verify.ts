/**
 * Re-prove every level's par with the solver, and replay every stored solution.
 * Slower than npm test (which replays the solutions and checks the frozen hashes, but
 * re-proves only the hand-made five). Exits 1 on any mismatch.
 *
 *   npm run levels:verify               # every level
 *   npm run levels:verify -- '^ice-'    # some levels (regex on ids)
 */
import { compile, initialState, place, status, storedMoves } from '../src/core/engine';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels';

const pat = process.argv[2] ? new RegExp(process.argv[2]) : null;
let bad = 0;
let total = 0;
let slowest = { id: '', ms: 0, nodes: 0 };
for (const level of LEVELS) {
  if (pat && !pat.test(level.id)) continue;
  const c = compile(level);
  const t0 = performance.now();
  const r = solve(c, initialState(c), { maxNodes: 5_000_000 });
  const ms = performance.now() - t0;
  total += ms;
  if (ms > slowest.ms) slowest = { id: level.id, ms, nodes: r.nodes };
  let s = initialState(c);
  for (const m of storedMoves(c, level.solution ?? [])) s = place(c, s, m).state;
  const replay = status(c, s) === 'won' && s.placed === level.par;
  const proved = r.solvable === true && r.moves.length === level.par;
  if (!proved || !replay) bad++;
  console.log(
    `${proved && replay ? '✓' : '✗'} ${level.id}: par ${level.par}, solver ${r.solvable ? r.moves.length : r.solvable === false ? 'unsolvable' : 'gave up'} ` +
      `(${r.nodes} nodes, ${(ms / 1000).toFixed(2)}s), stored solution ${replay ? 'wins at par' : 'FAILS'}`,
  );
}
console.log(`\n${bad ? `${bad} level(s) FAILED` : 'every par re-proved and every stored solution wins at par'}; solver ${(total / 1000).toFixed(1)}s in all, slowest ${slowest.id} (${slowest.nodes} nodes, ${(slowest.ms / 1000).toFixed(2)}s)`);
process.exit(bad ? 1 : 0);
