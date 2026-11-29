# hexaggerate: notes for Claude

## About
- What it is, who uses it: an original hex-stacking **puzzle** game for Android, iOS and the web, by the owner, played
  on real phones. Place stacks of coloured hexagon tiles on a hex board; matching top colours flow together; runs of
  10 burst. Unlike most of the genre it is not endless: every level has a fixed queue, so it is deterministic, a
  solver can solve it, and it has a par. 74 levels in 3 sets (`src/core/sets.ts`): Basics 1–24 (`basics-01` …
  `basics-05` hand-made, the rest generated), Cracked Stone 25–49 (`crack-01` …) and Deep Freeze 50–74 (`ice-01` …).
- Use genre mechanics only: our own name, art and levels. Never copy the look, names or levels of an existing game.
- Display name: `GAME_NAME` in `src/name.ts` (the working title; index.html and the manifest take it from there).
- Source of truth: the lab's Forgejo, `https://git.lab.dgebhardt.com/daniel/hexaggerate` (private).
- Sister project with the same stack and architecture: Blockers Gonna Block (GitHub,
  `danielgebhardt/blockers-gonna-block`; read-only reference, never push or comment there).

## Stack and commands
- TypeScript, [Phaser 4](https://phaser.io), Vite, Vitest, tsx; Playwright for the e2e checks. Node 24 (`.nvmrc`).
  Every dependency is pinned exactly (`.npmrc`: `save-exact=true`); `playwright` must stay an exact dev dependency.
- `@capacitor/core`, `preferences`, `haptics` and `status-bar` are dependencies already: `src/game/platform.ts` and
  `save.ts` use their web fallbacks (localStorage, `navigator.vibrate`). Not here yet, on purpose: the Capacitor
  `android/` and `ios/` projects, the app id, icon/splash scripts, keystore and their CI builds. They come in a
  later pull request.
- CI: `.github/workflows/pages.yml` runs only on the GitHub copy (filled from Forgejo; no CI runs on lab pull
  requests). On every push to `main` it runs `npm ci`, `npm test` and `npm run build`, then deploys `dist/` to GitHub
  Pages, which is how the owner plays it on a phone. It needs Settings → Pages → Source = GitHub Actions. The e2e
  checks don't run there; run them yourself.
- No image or audio files committed: everything is drawn with Phaser Graphics (`src/game/draw.ts`), sounds are
  synthesised with WebAudio (`src/game/audio.ts`), and the web-app icons are rasterised at build time
  (`scripts/lib/iconart.ts`). Renders at devicePixelRatio, portrait only, respects safe-area insets.
- Web app: `scripts/lib/webapp.ts` (Vite plugin) emits the manifest, icons and `sw.js` into every build and puts
  `GAME_NAME` into index.html. `src/main.ts` registers the service worker only in production browser builds (never
  native); network-first for page loads (4 s timeout), cache-first for hashed assets, old `hex-*` caches deleted.
- iOS Home Screen web apps report `vibrate` in navigator but leave it undefined: `buzz()` in `platform.ts` checks it
  is a function and swallows errors (`tests/platform.test.ts`, carried over from Blockers).
- Commands:
  - `npm ci`: install exactly what `package-lock.json` says (downloads no browsers).
  - `npm run dev`: dev server on the network (no service worker in dev). `?level=basics-03` opens a level directly;
    `?debug` (or 5 quick taps in the top-left corner) opens the diagnostics panel.
  - `npx tsc --noEmit`: typecheck. `npm test`: unit tests (Vitest, about 10 s; it re-proves all 74 pars).
  - `npm run build`: typecheck, then the production build into `dist/`.
  - `npx playwright install --only-shell chromium`: once, the browser for the e2e checks (`PLAYWRIGHT_BROWSERS_PATH`
    is respected). The e2e scripts use `PW_CHROMIUM` or `/opt/pw-browsers/chromium` instead when set/present.
  - `npm run e2e`: build, then `e2e/play.ts` (a sample of levels' stored solutions with real touch drags at Pixel 7
    size, the drawn board checked after every drag: a win at par with 3 stars), `e2e/flows.ts` (undo, restart,
    snap-back, tap to place, a loss, a stone breaking, a stack thawing, undo across both) and `node e2e/webapp.cjs`
    (installable, service worker, offline). The sample: the first level of each set, every level that introduces
    something, every fifth level (22 levels). About 9 minutes. `npm run e2e:all` plays all 74 (about 30 minutes).
    `npx tsx e2e/play.ts basics-02 --shots` runs one level and saves screenshots to `e2e/shots/` (gitignored).
  - `npm run levels`: per level, the solver's par and effort, random/greedy bot wins out of 200, how greedy loses,
    and the obstacle audit (not asserted). `-- --md` prints a markdown table.
  - `npm run levels:verify`: re-proves every par with the solver and replays every stored solution (npm test
    replays and re-proves them too, with a smaller budget).
  - `npm run generate`: the level generator (below). `npx tsx scripts/freeze.ts`: freeze new levels.

## Workflow
- Work on a branch; changes reach `main` through a pull request the owner merges in Forgejo.
- Keep `main` releasable. Don't change finished, user-visible behaviour without saying so in the PR.
- **Never change a shipped level**: saves are keyed by its id, and every level (data and par) is frozen in
  `src/levels/levels.lock.json` (`tests/levels.test.ts` fails if one changes; basics-01 … 05 are also pinned by hash
  in the test). Make a new level instead. Names and tips aren't frozen.
- **Sets are append-only** (`src/core/sets.ts`): a new set (level 75 on) goes at the end with its own id prefix;
  never resize a shipped set. Add its specs to `scripts/lib/specs.ts`, run `npm run generate -- --only '^key-'`,
  check `npm run levels`, then `npx tsx scripts/freeze.ts` and commit `levels.json` and the lock file.

## Game rules (pure TS in `src/core`, no Phaser)
- **Board:** pointy-top hexes in axial coordinates (q, r), r growing downwards. A level's board is every cell within
  `radius` of the centre, minus `blocked` cells. Each cell is stone (plain or cracked), empty, or holds a stack
  (frozen or not).
- **Stacks:** colour ids bottom to top, written as letters in level data (`OSGYBVP`: orange, sky blue, green,
  yellow, blue, vermillion, purple). The **top run** is the unbroken run of the top colour.
- **Tray:** 3 slots, dealt in order from the level's fixed queue; the next 3 are dealt only when all 3 are used
  (fewer at the end). The next tray is shown as a small preview.
- **Move:** place one tray stack on an empty cell (not stone, not cracked stone, nothing on it). Placed stacks
  never move by hand.
- **Cracked stone** (set 2 on; level data `cracked: [q, r, cracks 1–3]`): a stone cell that holds no stack and never
  pours. Each burst on a neighbouring cell takes one crack off; at 0 it breaks and is an empty cell from then on.
- **Frozen stacks** (set 3 on; `frozen: [q, r, stack, ice 1–3]`): a stack already on the board, under ice. While
  frozen it neither gives nor receives tiles (pours skip it) and never bursts; its cell is taken. Each burst on a
  neighbouring cell takes one layer of ice off; at 0 it thaws and is an ordinary stack.
- **Resolve** (`resolve()` in `engine.ts`, the one place the rules live): worklist = [placed cell]; take the first
  cell X (skip if empty or frozen), c = its top colour; for each neighbour N in the fixed order E, SE, SW, W, NW, NE
  that isn't frozen and whose top is c, pour N's whole top run onto X and append N to the worklist (unless already on
  it); then if X's top run is 10 or more, burst it (count the tiles per colour), then for each neighbour of X in the
  same order take a crack off cracked stone / a layer of ice off a frozen stack, then append X again, then each stack
  that just thawed (so it pulls its matching neighbours straight away); repeat. Termination: runs on the board
  (frozen ones too) + cracks + ice falls by exactly 1 with every event (pour, burst, crack, thaw), so resolve always
  ends (property-tested). The engine returns the new state plus pour/burst/crack/thaw events; the scene only animates
  events (a burst's cracks and thaws play together with it).
- **Goals:** clear N tiles in total and/or N of given colours (only burst tiles count). **Win** as soon as the goal
  is met after a resolve (win beats lose). **Lose** when the tray has stacks but no empty cell is left, or when the
  queue and tray are used up first.
- **Par and stars:** par = fewest placements to win, proved by the solver. 3 stars at or under par, 2 within par +
  20% (at least +2), otherwise 1; using undo costs 1 star (minimum 1). Undo takes back one placement with its whole
  cascade; restart clears the undo penalty.
- **Unlocking and saves:** a level opens once the one before it is cleared, across sets too (a set opens when the
  last level of the set before it is cleared). Save version 1, key `hexaggerate.save.v1`, keyed by level id: best
  stars and fewest placements, sound, haptics, tips seen.

## Key code
- `src/core/hex.ts`: axial maths (directions, distance, board cells, pixel conversions).
- `src/core/engine.ts`: compile, tray dealing, `resolve`, `place`, `status`, `legalMoves`, stored solutions.
- `src/core/solver.ts`: exact IDA* with an admissible tile-supply bound (per k more placements, the best choice of
  stacks allowed by the arrival order; colours under 10 tiles can't clear; a frozen stack's tiles count only once
  the tiles that could already burst make as many bursts as it has ice), a Zobrist transposition table (stacks,
  cracks, ice, tray, queue, cleared), symmetric tray slots tried once, last-ply pruning, move ordering, and a node
  budget. Cross-checked against brute force on tiny boards, with and without obstacles.
  **Its limit:** the bound ignores where stacks go (and so where stone breaks or ice thaws), so it proves par
  quickly only when par is close to the bound (tight tile supply). Loose levels (lots of spare tiles, par far above
  the bound) can exceed any budget; the generator keeps only levels it proves within 250k nodes (about a second).
- `src/core/players.ts`: random and greedy bots (greedy: most tiles cleared now, then most merged; it doesn't plan
  for obstacles). `src/core/session.ts`: undo and stars. `src/core/audit.ts`: neutralise each obstacle (a cracked
  wall, i.e. neighbouring cracked stones, becomes plain stone; a frozen stack loses its ice) and compare par and bot
  wins: every obstacle must change par, greedy wins by 10+ or random wins by 8+ out of 200.
- `src/core/sets.ts`: the sets (name, blurb, size), ids → display numbers. `src/core/levelhash.ts`: level fingerprint.
- `src/levels/index.ts`: the hand-made levels (with their stored solutions) and the assembled `LEVELS` in play
  order; `levels.json`: the generated levels (name, tip, data, par, solution); `levels.lock.json`: frozen hashes.
- `scripts/generate.ts` + `scripts/lib/` (`specs.ts` per-slot families, tiers, names, tips; `build.ts` candidate
  builder; `evaluate.ts` bots → solver → par → audit with tier windows calibrated on basics-01 … 05; `similar.ts`
  near-copy check; `worker.ts`). Resumable: candidates are logged to `scripts/out/<id>.jsonl` (gitignored); 2
  worker threads by default (shared CPU). `scripts/sweep.ts` explores parameter families.
- `src/game/scenes`: `MenuScene` (stars, Continue), `LevelSelectScene` (set overview, then a 5-column grid per
  set with stars), `PlayScene` (drag a tray stack onto a cell with a highlighted
  target, or tap a stack then a cell; snap-back on a bad drop; input locked while events play; HUD, win/lose panels).
  `src/game/feel.ts` holds every animation timing as a named constant.
- `src/game/draw.ts`: hexagonal prism tiles (lighter top face, colour symbol on the top tile), stacks (compressed
  with a count above 12 tiles), sockets, stone pillars, cracked stone (one crack line per crack left), the ice
  shell (translucent prism, one outline per layer, a count badge drawn by the scene), icons. `palette.ts`:
  Okabe–Ito-based colours, each with a symbol.
- `src/game/debug.ts`: on-device diagnostics panel (DOM): loop, tweens, drag, tray, errors. `?debug` or 5 quick taps
  in the top-left corner; tap the panel to close; never persisted.
- Test hook: `window.__hex` = `{ game, play }`; `play.info()` (rules state and what's drawn: stacks, cracks, ice),
  `slotPoint`, `dropPoint`, `cellPoint`, `closeOverlay` are what the e2e scripts drive.

## Lab sessions (the home lab's dev VM)

<!-- From home-lab config/forgejo/lab-sessions-claude-md.md (runbook 07 §16; decision 43). Keep this section in sync with it. -->

You may be a **lab session**: Claude Code on the home lab's dev VM, started from the Claude app ("dev: …").
Check with `whoami`: `fjagent` means you are. Then these rules come first, over anything else in this file:

- **Where the code lives:** `origin` is the lab's Forgejo (`https://git.lab.dgebhardt.com/daniel/hexaggerate`), the
  source of truth. A GitHub copy, if there is one, is read-only and filled from Forgejo: never push or open PRs there.
- **No branches on Forgejo:** you have read access only, so Forgejo refuses any push to a branch (`main` included).
  Work on any local branch and hand your work in as a pull request pushed with AGit (below). Never merge, and don't
  ask how to get around this: the owner reviews and merges.
- **No tags or releases:** only the owner creates them (Forgejo refuses yours).
- **A pull request is a push** (Forgejo's AGit flow). Pick one short topic per task (lower case, dashes), then:
  ```bash
  git push origin HEAD:refs/for/main/<topic> -o title="WIP: <title>" -o description="<what, why, checks run>"
  ```
  Push options can't contain line breaks: keep the description on one line (add detail later in a comment).
  The first push opens the pull request and prints its link, worded "Visit the existing pull request" even when
  it's new (the API lists its head as `refs/pull/<number>/head`). Every later push to the same
  `refs/for/main/<topic>` updates it; after a rebase or an amend add `-o force-push=true`. Title and description
  are read on the first push only.
- **Save often:** your worktree is on a disk that isn't backed up. Commit and push to your pull request at every
  checkpoint, so nothing is lost if the lab restarts. Keep "WIP:" at the start of the title until you're done.
- **Checks:** no CI runs on lab pull requests. Run them yourself before you finish, and put the results in the pull
  request's description or a comment:
  - `npm ci`
  - `npx tsc --noEmit`
  - `npm test`
  - `npm run build`
  - `npx playwright install --only-shell chromium`
  - `node e2e/webapp.cjs`
- **Forgejo's API**, with your own token (no dollar signs in these blocks on purpose: Forgejo's repo templates would
  expand them). Your open pull requests, with their numbers:
  ```bash
  curl -sS -H @/home/fjagent/.config/forgejo/auth-header 'https://git.lab.dgebhardt.com/api/v1/repos/daniel/hexaggerate/pulls?state=open' | python3 -c 'import json,sys; [print(p["number"], p["head"]["ref"], p["title"]) for p in json.load(sys.stdin)]'
  ```
  When you're done, take "WIP:" out of the title (PATCH `pulls/<number>`), or add a comment (POST `issues/<number>/comments`):
  ```bash
  python3 - <<'PY' > /tmp/fj.json
  import json; print(json.dumps({"title": "<title without WIP>"}))   # or {"body": "<comment>"}
  PY
  curl -sS -X PATCH -H @/home/fjagent/.config/forgejo/auth-header -H 'Content-Type: application/json' \
    --data @/tmp/fj.json https://git.lab.dgebhardt.com/api/v1/repos/daniel/hexaggerate/pulls/<number> | python3 -c 'import json,sys; print(json.load(sys.stdin).get("html_url"))'
  ```
  Then give the owner the link.
- **Don't** change CI workflow files unless the task is about CI (say so in the pull request), add secrets or
  credentials to the repo, or install anything system-wide (you can't; use the project's own tooling).
- **Memory and CPU are shared** with other lab sessions and the MTP runner: one heavy build or test run at a time.
