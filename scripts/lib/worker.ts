/** Worker thread: build one candidate for a slot from a seed, and evaluate it. */
import { parentPort } from 'node:worker_threads';
import { build } from './build';
import { evaluate } from './evaluate';
import { SPECS } from './specs';

export interface Job {
  id: string;
  seed: number;
  maxNodes: number;
}

parentPort!.on('message', (job: Job) => {
  const spec = SPECS.find((s) => s.id === job.id)!;
  const t0 = Date.now();
  let msg;
  try {
    const level = build(spec, job.seed);
    const e = evaluate(spec, level, { maxNodes: spec.budget ?? job.maxNodes });
    msg = { job, ms: Date.now() - t0, level: e.ok ? { ...level, par: e.par, solution: e.solution } : null, eval: { ...e, solution: undefined } };
  } catch (err) {
    msg = { job, ms: Date.now() - t0, level: null, eval: { ok: false, reject: `error: ${(err as Error).message}` } };
  }
  parentPort!.postMessage(msg);
});
