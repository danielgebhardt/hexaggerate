/**
 * Shared helpers for the Playwright checks: serve the production build, launch Chromium,
 * open a level at Pixel 7 size, and touch the screen with real CDP touch events.
 *
 * The browser: PW_CHROMIUM if set, else /opt/pw-browsers/chromium if it exists, else
 * Playwright's own (pnpm exec playwright install --only-shell chromium).
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type CDPSession, type Page, chromium, devices } from 'playwright';
import { type PreviewServer, build, preview } from 'vite';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface Info {
  id: string;
  index: number;
  placements: number;
  par: number;
  status: 'playing' | 'won' | 'lost';
  stars: number;
  usedUndo: boolean;
  busy: boolean;
  overlay: string | null;
  selected: number;
  tray: number[];
  stacks: string[];
  shown: string[];
  cracks: number[];
  ice: number[];
  shownCracks: number[];
  shownIce: number[];
  cleared: number[];
  buttons: Record<string, [number, number, number, number]>;
  panel: Record<string, [number, number, number, number]>;
}

export async function start(opts: { shots?: boolean } = {}): Promise<{ browser: Browser; ctx: BrowserContext; server: PreviewServer; url: string }> {
  // test the production build, as it ships
  if (!process.env.E2E_NO_BUILD) await build({ root, logLevel: 'error' });
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('dist/ is missing: run pnpm build');
  const server = await preview({ root, preview: { port: 4321, strictPort: false }, logLevel: 'error' });
  const url = server.resolvedUrls!.local[0];
  const exe = process.env.PW_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // Pixel 7 viewport and touch; full pixel ratio only for screenshots (software GL is slow at 2.6x)
  const ctx = await browser.newContext({ ...devices['Pixel 7'], ...(opts.shots ? {} : { deviceScaleFactor: 1 }) });
  return { browser, ctx, server, url };
}

export const info = (page: Page) => page.evaluate(() => (window as any).__hex.play.info() as Info);

/** Wait until no animation is running. */
export async function idle(page: Page): Promise<Info> {
  for (let t = 0; t < 200; t++) {
    const i = await info(page);
    if (!i.busy) return i;
    await page.waitForTimeout(50);
  }
  throw new Error('the board stayed busy');
}

/** Animation speed for the checks (?speed): E2E_SPEED=1 plays them as on a phone. */
export const SPEED = Number(process.env.E2E_SPEED ?? 4);

/** Open a level directly, close its tip card, and return the page with a CDP session for touches. */
export async function openLevel(ctx: BrowserContext, url: string, id: string) {
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?level=${id}&speed=${SPEED}`);
  await page.waitForFunction((id) => (window as any).__hex?.play?.info().id === id, id, { timeout: 20000 });
  await page.waitForTimeout(300);
  const first = await info(page);
  if (first.overlay !== 'intro') throw new Error(`expected the tip card, got overlay ${first.overlay}`);
  await page.evaluate(() => (window as any).__hex.play.closeOverlay());
  const cdp = await ctx.newCDPSession(page);
  return { page, cdp, errors };
}

export async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 }],
  });
}

export async function tap(page: Page, cdp: CDPSession, x: number, y: number) {
  await touch(cdp, 'touchStart', x, y);
  await page.waitForTimeout(40);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(80);
}

/** Tap the middle of a button given as [centre x, centre y, w, h] (CSS px). */
export const tapButton = (page: Page, cdp: CDPSession, b: [number, number, number, number]) => tap(page, cdp, b[0], b[1]);

/** Drag tray slot `slot` onto cell `cell` with a real touch drag, then wait for the board to settle. */
export async function dragTo(page: Page, cdp: CDPSession, slot: number, cell: number) {
  await idle(page);
  const [sx, sy] = await page.evaluate((k) => (window as any).__hex.play.slotPoint(k), slot);
  const [dx, dy] = await page.evaluate((c) => (window as any).__hex.play.dropPoint(c), cell);
  // a thumb is never exactly centred
  const x0 = sx + 3;
  const y0 = sy - 2;
  await touch(cdp, 'touchStart', x0, y0);
  await page.waitForTimeout(30);
  const steps = 12;
  for (let k = 1; k <= steps; k++) {
    await touch(cdp, 'touchMove', x0 + ((dx - x0) * k) / steps, y0 + ((dy - y0) * k) / steps);
    await page.waitForTimeout(12);
  }
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(60);
  return idle(page);
}

/** What's drawn matches the rules: stacks, cracked stone and ice. */
export const drawnMatches = (i: Info) =>
  JSON.stringify(i.shown) === JSON.stringify(i.stacks) &&
  JSON.stringify(i.shownCracks) === JSON.stringify(i.cracks) &&
  JSON.stringify(i.shownIce) === JSON.stringify(i.ice);

export function check(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
  console.log('  ✓ ' + msg);
}
