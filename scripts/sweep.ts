/**
 * Explore the generator's parameter space: build a few candidates per spec variant and print
 * their full evaluation (no targets applied). For designing specs, not for making levels.
 *
 *   pnpm exec tsx scripts/sweep.ts <variant-name> [seeds]
 */
import { type Spec, build } from './lib/build';
import { evaluate } from './lib/evaluate';

const base: Spec = { id: 'sweep', name: 's', tip: 's', tier: 0, radius: 2, colors: 'OS', bursts: [1, 2], slack: [0, 4], goal: 'total', style: 'mono', size: [2, 4], par: [1, 99] };
const V: Record<string, Partial<Spec>> = {
  mono2: {},
  mono2h: { goalShare: 0.5 },
  mono2s: { goalShare: 0.65 },
  duo3h: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.5 },
  duo3s: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.65 },
  mixed3s: { colors: 'OSP', style: 'mixed', size: [2, 4], goalShare: 0.65 },
  duo3: { colors: 'OSP', style: 'duo', size: [2, 4] },
  mixed3: { colors: 'OSP', style: 'mixed', size: [2, 5] },
  duo3share: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.7 },
  start3: { colors: 'OSP', style: 'mixed', size: [2, 4], start: [3, 5] },
  color4: { colors: 'YOS', clutter: 'P', goal: 'Y', bursts: [2, 2], style: 'mixed', size: [2, 4] },
  tight3: { radius: 3, blocked: [16, 20], where: 'rim', pillar: true, colors: 'OS', clutter: 'GB', style: 'mixed', size: [2, 4] },
  tight3s: { radius: 3, blocked: [16, 20], where: 'rim', pillar: true, colors: 'OS', clutter: 'GBYP', clutterTiles: [5, 8], style: 'mixed', size: [2, 4], goalShare: 0.65 },
  crack2s: { colors: 'OSP', style: 'duo', size: [2, 4], blocked: [2, 4], cracked: { n: [4, 6], cracks: [1, 2] }, clutter: 'GB', clutterTiles: [5, 8], goalShare: 0.65 },
  crack3s: { radius: 3, blocked: [12, 14], where: 'rim', colors: 'OS', clutter: 'GBY', clutterTiles: [5, 8], style: 'mixed', size: [2, 4], cracked: { n: [6, 8], cracks: [1, 2], where: 'rim' }, goalShare: 0.65 },
  ice2s: { colors: 'OSP', style: 'duo', size: [2, 4], goal: 'O', bursts: [2, 3], frozen: { n: [2, 3], ice: [1, 2], size: [3, 5] }, goalShare: 0.7 },
  crackA: { colors: 'OS', style: 'duo', size: [2, 4], pillar: true, cracked: { n: [6, 8], cracks: [1, 1], where: 'rim', arcs: true }, blocked: [2, 4], where: 'rim', clutter: 'G', clutterTiles: [5, 8], goalShare: 0.65 },
  crackB: { radius: 3, blocked: [6, 8], where: 'rim', colors: 'OSP', clutter: 'GB', clutterTiles: [5, 8], style: 'duo', size: [2, 4], cracked: { n: [8, 10], cracks: [1, 2], where: 'rim', arcs: true }, goalShare: 0.6 },
  crackC: { colors: 'OSP', style: 'duo', size: [2, 4], cracked: { n: [6, 6], cracks: [1, 2], where: 'ring1', arcs: true }, clutter: 'G', clutterTiles: [5, 8], goalShare: 0.6 },
  crackD: { colors: 'OSP', style: 'duo', size: [2, 4], cracked: { n: [10, 12], cracks: [1, 1], where: 'rim', arcs: true }, clutter: 'GB', clutterTiles: [5, 8], goalShare: 0.6 },
  crackE: { radius: 3, blocked: [18, 18], where: 'rim', colors: 'OSP', style: 'duo', size: [2, 4], cracked: { n: [10, 12], cracks: [1, 1], where: 'ring2', arcs: true }, clutter: 'GB', clutterTiles: [5, 8], goalShare: 0.6 },
  crackF: { colors: 'OS', style: 'mixed', size: [2, 4], cracked: { n: [8, 10], cracks: [1, 2], where: 'rim', arcs: true }, clutter: 'GBY', clutterTiles: [5, 8], goalShare: 0.65 },
  iceA: { colors: 'OS', style: 'duo', size: [2, 4], frozen: { n: [2, 2], ice: [1, 1], size: [3, 5] }, goalShare: 0.6 },
  iceB: { colors: 'OSP', style: 'duo', size: [2, 4], frozen: { n: [2, 4], ice: [1, 2], size: [3, 5] }, goalShare: 0.6, blocked: [2, 4], where: 'rim' },
  iceC: { colors: 'YOS', style: 'mixed', size: [2, 4], goal: 'Y', bursts: [2, 2], frozen: { n: [2, 3], ice: [1, 2], size: [3, 5] }, goalShare: 1, clutter: 'P' },
  iceD: { colors: 'OSP', style: 'duo', size: [2, 4], frozen: { n: [2, 3], ice: [1, 2], size: [3, 5] }, cracked: { n: [6, 8], cracks: [1, 1], where: 'rim', arcs: true }, clutter: 'G', clutterTiles: [5, 8], goalShare: 0.6 },
  teachA: { colors: 'OS', style: 'mono', size: [2, 4], goalShare: 0.5, cracked: { n: [12, 12], cracks: [1, 1], where: 'rim', arcs: true } },
  teachB: { colors: 'OS', style: 'duo', size: [2, 4], goalShare: 0.5, cracked: { n: [12, 12], cracks: [1, 1], where: 'rim', arcs: true } },
  teachC: { colors: 'OS', style: 'mono', size: [2, 4], goalShare: 0.6, cracked: { n: [10, 12], cracks: [1, 1], where: 'rim', arcs: true } },
  teachD: { colors: 'OSP', style: 'mono', size: [2, 4], goalShare: 0.5, cracked: { n: [12, 12], cracks: [1, 1], where: 'rim', arcs: true } },
  teachE: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.45, cracked: { n: [12, 12], cracks: [1, 1], where: 'rim', arcs: true } },
  teachF: { colors: 'OSPG', style: 'mono', size: [2, 4], goalShare: 0.4, cracked: { n: [12, 12], cracks: [1, 1], where: 'rim', arcs: true } },
  fenceA: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, fences: { n: [1, 1], len: [3, 4] } },
  fenceB: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, fences: { n: [2, 2], len: [2, 3] } },
  fenceC: { colors: 'OSPG', style: 'mono', size: [2, 4], goalShare: 0.5, fences: { n: [2, 2], len: [3, 3] } },
  fenceD: { radius: 3, colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.5, blocked: [6, 8], where: 'rim', fences: { n: [2, 2], len: [3, 5] } },
  fenceE: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, blocked: [4, 6], where: 'rim', fences: { n: [1, 2], len: [2, 3] } },
  fenceF: { colors: 'OSPG', style: 'mono', size: [2, 4], goalShare: 0.65, fences: { n: [2, 2], len: [3, 3] }, clutter: 'B', clutterTiles: [5, 8] },
  fenceG: { colors: 'OS', style: 'duo', size: [2, 4], goalShare: 0.55, fences: { n: [2, 2], len: [3, 3] } },
  fenceH: { colors: 'OSP', style: 'mono', size: [2, 4], goalShare: 0.65, fences: { n: [2, 2], len: [3, 3] }, clutter: 'G', clutterTiles: [5, 8] },
  fenceT: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, blocked: [4, 6], where: 'rim', clutter: 'G', clutterTiles: [5, 8], fences: { n: [1, 2], len: [2, 3] } },
  fenceW: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, clutter: 'G', clutterTiles: [5, 8], cracked: { n: [8, 10], cracks: [1, 1], where: 'rim', arcs: true }, fences: { n: [1, 2], len: [2, 3] } },
  padT: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, blocked: [4, 6], where: 'rim', pads: { n: [2, 4] } },
  padR: { colors: 'OSPG', style: 'mono', size: [2, 4], goalShare: 0.5, cracked: { n: [12, 12], cracks: [1, 1], where: 'rim', arcs: true }, pads: { n: [2, 3] } },
  lockT: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, blocked: [2, 4], where: 'rim', locked: { n: [2, 3], pins: [1, 2], size: [3, 5] } },
  portalT: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, blocked: [4, 6], where: 'rim', portals: { n: [1, 2] } },
  moat: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, fences: { n: [1, 1], len: [6, 6], ring: 1 }, portals: { n: [1, 2] } },
  lockT1: { colors: 'OS', style: 'duo', size: [2, 4], goal: 'O', bursts: [2, 2], slack: [2, 4], goalShare: 1, locked: { n: [1, 1], pins: [1, 1], size: [4, 5] } },
  lockT2: { colors: 'OS', style: 'duo', size: [2, 4], goalShare: 0.55, locked: { n: [2, 2], pins: [1, 1], size: [4, 6] } },
  lockT3: { colors: 'OSP', style: 'mono', size: [2, 4], goalShare: 0.5, locked: { n: [1, 2], pins: [1, 1], size: [4, 6] } },
  padA: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, pads: { n: [2, 4] } },
  padB: { colors: 'OSPG', style: 'mono', size: [2, 4], goalShare: 0.5, pads: { n: [4, 6] } },
  padC: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, pads: { n: [6, 8] }, clutter: 'G', clutterTiles: [5, 8] },
  lockA: { colors: 'OS', style: 'duo', size: [2, 4], goalShare: 0.55, locked: { n: [2, 2], pins: [1, 1], size: [3, 5] } },
  lockB: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, locked: { n: [2, 3], pins: [1, 2], size: [3, 5] } },
  portalA: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, portals: { n: [1, 2] } },
  portalB: { colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.6, portals: { n: [2, 3] }, fences: { n: [2, 2], len: [2, 3] } },
  portalC: { radius: 3, colors: 'OSP', style: 'duo', size: [2, 4], goalShare: 0.5, blocked: [6, 8], where: 'inner', portals: { n: [2, 3] } },
  crack2: { colors: 'OSP', style: 'duo', size: [2, 4], blocked: [2, 4], cracked: { n: [4, 6], cracks: [1, 2] }, clutter: 'G' },
  crack3: { radius: 3, blocked: [12, 16], where: 'rim', colors: 'OS', clutter: 'GB', style: 'mixed', size: [2, 4], cracked: { n: [6, 8], cracks: [1, 2], where: 'inner' } },
  ice2: { colors: 'OSP', style: 'duo', size: [2, 4], goal: 'O', bursts: [2, 3], frozen: { n: [2, 3], ice: [1, 2], size: [3, 5] } },
  ice2b: { colors: 'OSP', style: 'mono', size: [2, 4], frozen: { n: [2, 3], ice: [1, 2], size: [3, 5] } },
};
const name = process.argv[2];
const seeds = Number(process.argv[3] ?? 8);
for (const vn of name ? [name] : Object.keys(V)) {
  const spec = { ...base, ...V[vn] } as Spec;
  for (let seed = 1; seed <= seeds; seed++) {
    const l = build(spec, seed * 7919 + 13);
    const e = evaluate(spec, l, { full: true, maxNodes: 250_000 });
    const au = e.audit ? ' audit ' + e.audit.map((a) => (a.matters ? a.why : 'NO')).join(',') : '';
    const use = ` un ${e.unlocked} pad ${e.padUse} por ${e.portalPours}`;
    console.log(
      `${vn.padEnd(10)} s${seed} q${String(e.stacks).padStart(2)} open ${e.open} goal ${JSON.stringify(l.goal)} h0 ${e.h0} par ${e.par ?? e.reject} nodes ${e.nodes} ${e.ms}ms | r ${e.random} g ${e.greedy} (full ${e.greedyFull} out ${e.greedyOut}) br ${e.broke} th ${e.thawed}${use}${au}`,
    );
  }
}
