# Hexaggerate

A small game for the web and Android. For now it's a skeleton: a title screen that says "Hexaggerate".

Source of truth: the home lab's Forgejo (`https://git.lab.dgebhardt.com/daniel/hexaggerate`). Notes for Claude: `CLAUDE.md`.

## Develop (it's a web app)

You need Node 24 (`.nvmrc`).

```bash
npm ci                 # install the exact versions in package-lock.json
npm run dev            # open the printed URL; use your browser's phone emulation
npx tsc --noEmit       # typecheck
npm test               # unit tests (Vitest)
npm run build          # typecheck + production build into dist/
npx playwright install --only-shell chromium   # once: the browser for the web-app check
node e2e/webapp.cjs    # after a build: installable, service worker, works offline
```

To try it on a phone during development, run `npm run dev` and open the network URL on a phone connected to the same Wi-Fi.

## How it's built

| Piece | Tech |
| --- | --- |
| Game engine | [Phaser 4](https://phaser.io) (2D WebGL) |
| Language / bundler | TypeScript + Vite |
| Tests | Vitest (logic), Playwright (built web app) |
| Web app | `scripts/lib/webapp.ts` (Vite plugin): manifest, icons and an offline service worker |
| Android | Later (with the GitHub copy) |

```
src/
  core/        pure game logic, no Phaser (easy to test)
  scenes/      Phaser scenes (Title)
  ui/          layout helpers (screen units, safe areas)
  theme.ts     colours and font
  main.ts      boots Phaser, registers the service worker
tests/         unit tests
scripts/lib/   build helpers: web-app plugin, icon rendering
assets/        icon.svg, the source of every app icon (placeholder)
e2e/webapp.cjs checks the built web app: installable, service worker, works offline, title screen shows
```
