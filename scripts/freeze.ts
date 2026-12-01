/**
 * Freeze levels: pin a hash of every level that isn't frozen yet in src/levels/levels.lock.json.
 * Existing pins are never changed. tests/levels.test.ts fails if a frozen level (or its par)
 * is edited, and scripts/generate.ts never touches a frozen id.
 *
 *   pnpm exec tsx scripts/freeze.ts            # every unfrozen level
 *   pnpm exec tsx scripts/freeze.ts '^crack-'  # only ids matching
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { levelHash } from '../src/core/levelhash';
import { ALL_IDS } from '../src/core/sets';
import { LEVELS } from '../src/levels';

const lockFile = new URL('../src/levels/levels.lock.json', import.meta.url);
const lock: Record<string, string> = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : {};
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let added = 0;
for (const l of LEVELS) {
  if (lock[l.id] || (only && !only.test(l.id))) continue;
  lock[l.id] = levelHash(l);
  added++;
}
const sorted = Object.fromEntries(Object.entries(lock).sort((a, b) => ALL_IDS.indexOf(a[0]) - ALL_IDS.indexOf(b[0])));
writeFileSync(lockFile, JSON.stringify(sorted, null, 2) + '\n');
console.log(`froze ${added} level(s); ${Object.keys(sorted).length} frozen in total`);
