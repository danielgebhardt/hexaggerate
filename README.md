# Hexaggerate

A hex-stacking puzzle game for Android, iOS and the web (working title). Drop stacks of coloured hexagon tiles on a
hex board: matching colours flow together, and ten of a colour in a row burst. Every level has a fixed queue of
stacks, so each one is a real puzzle with a par, proved by a solver.

Source of truth: the home lab's Forgejo (`https://git.lab.dgebhardt.com/daniel/hexaggerate`). Notes for Claude:
`CLAUDE.md`.

## How to play

- The **tray** at the bottom holds 3 stacks. Drag one onto an empty cell (or tap it, then tap a cell). When all 3 are
  used, the next 3 arrive; the small **next** row shows what's coming.
- After a stack lands, its neighbours whose **top colour** matches pour their whole top run onto it. A stack that gave
  its top away shows the colour underneath, which can pull from *its* neighbours in turn: chain reactions.
- A stack whose top run reaches **10 tiles** bursts and the tiles count toward the level's **goal** (clear N tiles, or
  N of one colour).
- You **win** as soon as the goal is met. You **lose** if there's no empty cell left for the tray, or the stacks run
  out first.
- **Stars:** 3 if you win within par (the fewest placements possible), 2 within par + 20% (at least +2), else 1.
  Undo is unlimited but costs a star; restarting forgives it.
- Every colour has its own symbol on the top tile, so the game never relies on colour alone.
- **Cracked stone** (from level 25) holds no stack. Every burst right beside it takes a crack off (the lines on
  top show how many are left); when the last one goes, it breaks and the cell is yours to build on.
- **Frozen stacks** (from level 50) sit under ice (the number shows its layers). They don't pour and nothing pours
  onto them. Every burst right beside one takes a layer off; when the last one goes, it thaws and joins in at once.
- **Fences** (from level 75) run along the edge between two cells: nothing pours across a fence, and a burst
  doesn't reach across it.
- **Colour pads** (from level 100) only take a stack whose top colour matches the pad (its symbol shows which).
- **Padlocks** (from level 125) lock a stack like ice does, but only a burst of the lock's colour right beside it
  takes a pin out.
- **Portals** (from level 150) come in numbered pairs: the two cells count as neighbours, so tiles pour through and
  bursts reach through.

174 levels in seven sets; a level opens when the one before it is cleared.

| Levels | Set | What's in it |
| --- | --- | --- |
| 1–24 | Basics | Two to five colours, old towers, colour goals, stone, and junk colours that can never make ten |
| 25–49 | Cracked Stone | Bursts break cracked stone (1–3 cracks) and give the room back |
| 50–74 | Deep Freeze | Bursts thaw frozen stacks (1–3 layers); later levels mix in cracked stone |
| 75–99 | Fence Lines | Fences split the board; later levels mix in stone and ice |
| 100–124 | Colour Pads | Cells that take one colour only |
| 125–149 | Padlocks | Locked stacks that only their key colour opens |
| 150–174 | Portals | Numbered pairs of far cells that are neighbours |

Levels 1–5 were made by hand. The rest were made by a generator (`pnpm generate`) from per-level specs: it keeps
a candidate only if the solver proves its par within about a second, two simple bots (random and greedy) win about
as often as the level's place in the difficulty curve asks, every obstacle changes the par or the bots' wins, and it
isn't a near-copy of another level. Every shipped level is frozen by hash (`src/levels/levels.lock.json`).

## Run it

You need Node 24 (`.nvmrc`).

```bash
pnpm install --frozen-lockfile # install the exact versions in pnpm-lock.yaml
pnpm dev                       # open the printed URL; use your browser's phone emulation
                               #   ?level=basics-03 opens a level, ?debug shows the diagnostics panel
pnpm test                      # rules, solver vs brute force, every level's stored solution and frozen hash, undo, stars
pnpm build                     # typecheck + production build into dist/
pnpm exec playwright install --only-shell chromium   # once: the browser for the e2e checks
pnpm e2e                       # plays a sample of levels with touch drags, UI flows, and the web-app check
pnpm e2e:all                   # plays all 174 levels with touch drags
pnpm levels                    # pars, solver effort, bot win rates and the obstacle audit per level
pnpm levels:verify             # re-proves every par with the solver
```

To try it on a phone during development, run `pnpm dev` and open the network URL on a phone on the same network.

## Play it on a phone

Every push to `main` deploys the web app to GitHub Pages (`.github/workflows/pages.yml`). Open the Pages URL on the
phone, then:

- **iPhone/iPad:** in **Safari**, tap **Share**, then **Add to Home Screen**, and start the game from that icon. A
  Safari tab keeps separate progress from the Home Screen app.
- **Android:** in Chrome, tap **Install app** (or ⋮ → *Add to Home screen*).

It runs full screen, works offline after the first visit, saves progress on the device, and updates itself the next
time you open it while online.

## How it's built

| Piece | Tech |
| --- | --- |
| Game engine | [Phaser 4](https://phaser.io) (2D WebGL), everything drawn with Graphics |
| Language / bundler | TypeScript + Vite; scripts run with tsx |
| Sound | Synthesised with WebAudio (no audio files) |
| Saving, haptics | Capacitor Preferences / Haptics web fallbacks (localStorage, `navigator.vibrate`) |
| Web app | `scripts/lib/webapp.ts`: manifest, icons drawn in code, offline service worker |
| Tests | Vitest (rules, solver, levels), Playwright (touch playthroughs at Pixel 7 size, web app) |
| CI | GitHub Actions on the GitHub copy: tests, build, deploy to Pages |
| Android, iOS | Capacitor, in a later pull request |

```
src/
  core/          pure rules, no Phaser (unit-tested)
    hex.ts         axial hex maths (pointy-top)
    engine.ts      board, tray, resolve (pours and bursts), goals, win/loss
    solver.ts      exact IDA* solver for par
    players.ts     random and greedy bots for the level report
    session.ts     undo and stars
    sets.ts        the level sets: ids and display numbers
    audit.ts       does every obstacle matter?
  levels/        the hand-made levels (TypeScript), the generated ones (levels.json), the lock file
  game/          Phaser side: scenes (menu, levels, play), drawing, palette, audio, save, platform, debug panel
    feel.ts        every animation timing, named
  name.ts        the display name
scripts/
  generate.ts    the level generator (specs, builder, evaluator in lib/)
  levels.ts      the level report
  verify.ts      re-prove every par
  freeze.ts      pin new levels in the lock file
  lib/           web-app plugin and icon rasteriser
tests/           Vitest
e2e/             play.ts, flows.ts (Playwright, real touches), webapp.cjs (installable/offline)
```

### Why par is exact

`src/core/solver.ts` searches placement sequences with iterative deepening, pruned by a lower bound that can never
overestimate: a tile can only burst if it's on the board, a colour only bursts ten at a time, and stacks arrive in a
fixed order. A transposition table skips positions already ruled out. The tests cross-check it against plain brute
force on hundreds of tiny boards, and assert each level's par exactly. The bound knows nothing about *where* stacks
go, so the solver is fast only when a level's tile supply is tight; `pnpm levels` shows how hard it worked.
