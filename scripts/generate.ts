/**
 * Level factory: makes the levels of scripts/lib/specs.ts.
 *
 *   pnpm exec tsx scripts/generate.ts                                   # every unfrozen slot
 *   pnpm exec tsx scripts/generate.ts --only '^crack-'                  # slots whose id matches
 *   pnpm exec tsx scripts/generate.ts --tries 120 --want 4              # seeds per slot, stop a slot at 4 keepers
 *   pnpm exec tsx scripts/generate.ts --threads 2                       # worker threads (default 2: shared CPU)
 *   pnpm exec tsx scripts/generate.ts --select                          # only choose from the candidates so far
 *   pnpm exec tsx scripts/generate.ts --select --pick ice-01=832252348  # choose this keeper for a slot
 *
 * For each slot it builds candidates from the slot's spec, one seed each, in worker threads
 * (round-robin over the slots), and keeps a candidate only if
 *   - the bots' wins out of 200 fit the slot's difficulty tier (scripts/lib/evaluate.ts),
 *   - the solver proves par within a small node budget (about a second), in the spec's range,
 *   - every obstacle matters (src/core/audit.ts).
 * Then it chooses, per slot in play order, the keeper closest to the tier's target that is
 * not a near-copy of a level chosen before it, and writes src/levels/levels.json.
 *
 * Resumable: every evaluated candidate is appended to scripts/out/<id>.jsonl, and a rerun
 * skips the seeds already tried (so after an interruption, just run it again).
 * Frozen levels (src/levels/levels.lock.json) are never touched.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { fnv1a } from '../src/core/rng';
import { ALL_IDS } from '../src/core/sets';
import type { LevelDef } from '../src/core/types';
import type { Eval } from './lib/evaluate';
import { tierTarget, unusedObstacle } from './lib/evaluate';
import { similarity } from './lib/similar';
import { SPECS, type Spec } from './lib/specs';
import type { Job } from './lib/worker';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const outDir = join(here, 'out');
const levelsFile = join(root, 'src/levels/levels.json');
const lockFile = join(root, 'src/levels/levels.lock.json');

interface Record_ {
  seed: number;
  ms: number;
  eval: Eval;
  level: LevelDef | null;
}

function arg(k: string): string | undefined {
  const a = process.argv.slice(2);
  const i = a.indexOf(k);
  return i >= 0 ? a[i + 1] : undefined;
}
const flag = (k: string) => process.argv.includes(k);

const readJson = <T>(f: string, d: T): T => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
const logFile = (id: string) => join(outDir, `${id}.jsonl`);

/** A keeper: passed every check (including ones added after it was logged). */
const usable = (spec: Spec, r: Record_) => r.eval.ok && !!r.level && !unusedObstacle(spec, r.eval);

function records(id: string): Record_[] {
  if (!existsSync(logFile(id))) return [];
  return readFileSync(logFile(id), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/** The k-th seed of a slot (stable across runs). */
const seedFor = (id: string, k: number) => (parseInt(fnv1a(id), 16) % 1_000_000) * 1000 + k;

async function generate(slots: Spec[], tries: number, want: number, threads: number, maxNodes: number) {
  const done = new Map(slots.map((s) => [s.id, new Set(records(s.id).map((r) => r.seed))]));
  const kept = new Map(slots.map((s) => [s.id, records(s.id).filter((r) => usable(s, r)).length]));
  const jobs: Job[] = [];
  for (let k = 0; k < tries; k++)
    for (const s of slots) {
      const seed = seedFor(s.id, k);
      if (!done.get(s.id)!.has(seed)) jobs.push({ id: s.id, seed, maxNodes });
    }
  const open = jobs.filter((j) => kept.get(j.id)! < want);
  console.log(`${open.length} candidates to try on ${threads} threads (${slots.length} slots, want ${want} each)`);
  let next = 0;
  let finished = 0;
  const t0 = Date.now();
  await new Promise<void>((resolve) => {
    let running = 0;
    const take = (): Job | null => {
      while (next < open.length) {
        const j = open[next++];
        if (kept.get(j.id)! < want) return j;
      }
      return null;
    };
    const spawn = () => {
      const w = new Worker(new URL('./lib/worker.ts', import.meta.url));
      running++;
      const feed = () => {
        const j = take();
        if (!j) {
          void w.terminate();
          if (--running === 0) resolve();
          return;
        }
        w.postMessage(j);
      };
      w.on('message', (msg: { job: Job; ms: number; level: LevelDef | null; eval: Eval }) => {
        const rec: Record_ = { seed: msg.job.seed, ms: msg.ms, eval: msg.eval, level: msg.level };
        appendFileSync(logFile(msg.job.id), JSON.stringify(rec) + '\n');
        if (msg.eval.ok) kept.set(msg.job.id, kept.get(msg.job.id)! + 1);
        finished++;
        const e = msg.eval;
        console.log(
          `${msg.job.id} ${msg.job.seed} ${(msg.ms / 1000).toFixed(1)}s ` +
            (e.ok
              ? `KEEP par ${e.par} nodes ${e.nodes} r ${e.random} g ${e.greedy} [${kept.get(msg.job.id)}/${want}]`
              : `- ${e.reject}${e.greedy !== undefined ? ` (r ${e.random} g ${e.greedy})` : ''}`),
        );
        if (finished % 50 === 0) {
          const left = slots.filter((s) => kept.get(s.id)! < want).map((s) => `${s.id}:${kept.get(s.id)}`);
          console.log(`--- ${finished} done in ${((Date.now() - t0) / 60000).toFixed(1)} min; slots short: ${left.join(' ') || 'none'}`);
        }
        feed();
      });
      w.on('error', (err) => {
        console.error('worker error', err);
        if (--running === 0) resolve();
      });
      feed();
    };
    for (let i = 0; i < Math.max(1, threads); i++) spawn();
  });
}

/** How far a keeper is from what its slot wants (smaller is better). */
function score(spec: Spec, e: Eval): number {
  const t = tierTarget(spec.tier);
  let s = Math.abs(e.greedy! - t.greedy) / 40 + Math.abs(Math.log((e.random! + 1) / (t.random + 1)));
  s += (e.nodes! / 250_000) * 0.5;
  // obstacles that change par are the strongest kind of mattering
  s -= 0.3 * (e.audit ?? []).filter((a) => a.why === 'par').length;
  return s;
}

function select(slots: Spec[], hand: LevelDef[], current: LevelDef[], picks: Map<string, number>) {
  // levels not being chosen now stay as they are, and new ones must differ from them
  const mine = new Set(slots.map((s) => s.id));
  const chosen: LevelDef[] = [...hand, ...current.filter((l) => !mine.has(l.id))];
  const out = new Map(current.filter((l) => !mine.has(l.id)).map((l) => [l.id, l]));
  for (const id of ALL_IDS) {
    const spec = slots.find((s) => s.id === id);
    if (!spec) continue;
    const cands = records(id)
      .filter((r) => usable(spec, r))
      .map((r) => ({ r, s: score(spec, r.eval) }))
      .sort((a, b) => a.s - b.s);
    const pick = picks.get(id);
    const best = pick !== undefined ? cands.find(({ r }) => r.seed === pick) : cands.find(({ r }) => chosen.every((l) => similarity(l, r.level!) < 0.75));
    if (pick !== undefined && !best) throw new Error(`${id}: no keeper with seed ${pick}`);
    if (!best) {
      console.log(`${id}: no keeper yet (${records(id).length} tried)`);
      const prev = current.find((l) => l.id === id);
      if (prev) out.set(id, prev);
      continue;
    }
    const lvl: LevelDef = { ...best.r.level!, id, name: spec.name, tip: spec.tip };
    chosen.push(lvl);
    out.set(id, lvl);
    const e = best.r.eval;
    console.log(
      `${id} tier ${spec.tier}: par ${e.par} (h0 ${e.h0}) nodes ${e.nodes} ${e.ms}ms | random ${e.random} greedy ${e.greedy} ` +
        `(full ${e.greedyFull}, out ${e.greedyOut}) | broke ${e.broke} thawed ${e.thawed} | ${cands.length} keepers of ${records(id).length}`,
    );
  }
  return ALL_IDS.flatMap((id) => out.get(id) ?? []);
}

/** One level per line, for readable diffs. */
const formatLevels = (levels: LevelDef[]) => '[\n' + levels.map((l) => '  ' + JSON.stringify(l)).join(',\n') + '\n]\n';

async function main() {
  mkdirSync(outDir, { recursive: true });
  const lock: Record<string, string> = readJson(lockFile, {});
  const only = arg('--only') ? new RegExp(arg('--only')!) : null;
  const slots = SPECS.filter((s) => (!only || only.test(s.id)) && !lock[s.id]);
  const frozen = SPECS.filter((s) => (!only || only.test(s.id)) && lock[s.id]).map((s) => s.id);
  if (frozen.length) console.log(`frozen, not touched: ${frozen.join(' ')}`);
  if (!flag('--select'))
    await generate(slots, Number(arg('--tries') ?? 150), Number(arg('--want') ?? 4), Number(arg('--threads') ?? 2), Number(arg('--budget') ?? 250_000));
  const { HAND } = await import('../src/levels');
  const current: LevelDef[] = readJson(levelsFile, []);
  const picks = new Map(
    process.argv
      .flatMap((a, i) => (process.argv[i - 1] === '--pick' ? [a] : []))
      .map((a) => a.split('=') as [string, string])
      .map(([id, seed]) => [id, Number(seed)] as [string, number]),
  );
  const levels = select(slots, HAND, current, picks);
  writeFileSync(levelsFile, formatLevels(levels));
  console.log(`wrote ${levels.length} levels to src/levels/levels.json`);
}

void main();
