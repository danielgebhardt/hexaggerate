import { fnv1a } from './rng';
import type { LevelDef } from './types';

/**
 * Fingerprint of everything that defines how a level plays, and its par (not its name,
 * tip or stored solution). Optional obstacle fields only count when present, so levels
 * from before obstacles existed hash the same as ever.
 */
export function levelHash(l: LevelDef): string {
  const core = {
    radius: l.radius,
    blocked: l.blocked ?? [],
    start: l.start ?? [],
    ...(l.cracked?.length ? { cracked: l.cracked } : {}),
    ...(l.frozen?.length ? { frozen: l.frozen } : {}),
    ...(l.fences?.length ? { fences: l.fences } : {}),
    ...(l.pads?.length ? { pads: l.pads } : {}),
    ...(l.locked?.length ? { locked: l.locked } : {}),
    ...(l.portals?.length ? { portals: l.portals } : {}),
    queue: l.queue,
    goal: { total: l.goal.total ?? 0, colors: Object.entries(l.goal.colors ?? {}).sort() },
    par: l.par,
  };
  const s = JSON.stringify(core);
  // two independent 32-bit hashes for a 64-bit fingerprint
  return fnv1a(s) + fnv1a(s.split('').reverse().join(''));
}
