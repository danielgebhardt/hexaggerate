/**
 * Checks the built web app the way a sub-path host (such as GitHub Pages) serves it: dist/ under /hexaggerate/.
 *   1. Chrome reports no installability errors (manifest, icons, service worker).
 *   2. After a reload, the service worker controls the page.
 *   3. Offline (context.setOffline), a reload still boots the game and the menu shows the
 *      game's name (drawn on screen); a level opens offline too.
 *   4. No page errors along the way.
 *
 * Usage: pnpm build && node e2e/webapp.cjs
 * Uses the project's `playwright` dev dependency (installed by pnpm install --frozen-lockfile; it downloads no browsers).
 * The browser comes from `pnpm exec playwright install --only-shell chromium`; /opt/pw-browsers/chromium
 * is used instead when it exists.
 */
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const REPO = 'hexaggerate';
// the display name lives in src/name.ts (GAME_NAME)
const TITLE = /GAME_NAME = '([^']+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'src', 'name.ts'), 'utf8'))[1];
const DIST = path.join(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    if (!url.startsWith(`/${REPO}/`)) {
      res.writeHead(404).end();
      return;
    }
    let file = path.join(DIST, url.slice(REPO.length + 2));
    if (file.endsWith(path.sep) || url === `/${REPO}/`) file = path.join(file, 'index.html');
    if (!file.startsWith(DIST) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const fail = (msg) => {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
};

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    fail('dist/index.html is missing: run pnpm build first');
    return;
  }
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/${REPO}/`;
  const exe = '/opt/pw-browsers/chromium';
  // A persistent (normal) profile: Chrome never offers to install a web app in an incognito context.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'webapp-check-'));
  const context = await chromium.launchPersistentContext(profile, {
    ...(fs.existsSync(exe) && fs.statSync(exe).isFile() ? { executablePath: exe } : {}),
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 1,
  });
  const page = context.pages()[0] || (await context.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const booted = () => page.waitForFunction(() => window.__hex && window.__hex.game.scene.isActive('menu'), null, { timeout: 15000 });

  try {
    await page.goto(url);
    await booted();

    // 1. Installability
    const cdp = await context.newCDPSession(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    if (installabilityErrors.length) fail(`installability errors: ${JSON.stringify(installabilityErrors)}`);
    else console.log('ok: no installability errors');

    // 2. Service worker controls the page after a reload
    await page.reload();
    await booted();
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    if (!controlled) fail('service worker does not control the page after reload');
    else console.log('ok: service worker controls the page');

    // 3. Offline: boots and shows the title screen
    await context.setOffline(true);
    await page.reload();
    await booted();
    console.log('ok: game boots offline');
    const title = await page.evaluate((name) => {
      const game = window.__hex.game;
      const t = game.scene.getScene('menu').children.list.find((o) => o.type === 'Text' && o.text === name);
      if (!t) return null;
      const b = t.getBounds();
      return { text: t.text, visible: t.visible && t.alpha > 0, onScreen: b.width > 0 && b.left >= 0 && b.right <= game.scale.width && b.top >= 0 && b.bottom <= game.scale.height };
    }, TITLE);
    if (!title || title.text !== TITLE || !title.visible || !title.onScreen) fail(`menu does not show the name: ${JSON.stringify(title)}`);
    else console.log(`ok: the menu shows "${title.text}" offline`);
    const docTitle = await page.title();
    if (docTitle !== TITLE) fail(`document title is ${JSON.stringify(docTitle)}`);
    await page.goto(`${url}?level=basics-01`);
    await page.waitForFunction(() => window.__hex && window.__hex.play && window.__hex.play.info().id === 'basics-01', null, { timeout: 15000 });
    console.log('ok: a level opens offline');

    // 4. Page errors
    if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  } catch (e) {
    fail(e.stack || String(e));
  } finally {
    await context.close();
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
  if (!process.exitCode) console.log('web app check passed');
})();
