# hexaggerate: notes for Claude

## About
- What it is, who uses it: an original hex-stacking **puzzle** game for Android, iOS and the web, by the owner, played
  on real phones. Place stacks of coloured hexagon tiles on a hex board; matching top colours flow together; runs of
  10 burst. Unlike most of the genre it is not endless: every level has a fixed queue, so it is deterministic, a
  solver can solve it, and it has a par. 174 levels in 7 sets (`src/core/sets.ts`): Basics 1–24 (`basics-01` …
  `basics-05` hand-made, the rest generated), Cracked Stone 25–49 (`crack-`), Deep Freeze 50–74 (`ice-`), Fence
  Lines 75–99 (`fence-`), Colour Pads 100–124 (`pad-`), Padlocks 125–149 (`lock-`) and Portals 150–174 (`portal-`).
- Use genre mechanics only: our own name, art and levels. Never copy the look, names or levels of an existing game.
- Display name: `GAME_NAME` in `src/name.ts` (the working title; index.html and the manifest take it from there).
- Source of truth: the lab's Forgejo, `https://git.lab.dgebhardt.com/daniel/hexaggerate` (private).
- Sister project with the same stack and architecture: Blockers Gonna Block (GitHub,
  `danielgebhardt/blockers-gonna-block`; read-only reference, never push or comment there).

## Stack and commands
- TypeScript, [Phaser 4](https://phaser.io), Vite, Vitest, tsx; Playwright for the e2e checks. Node 24 (`.nvmrc`).
  pnpm 12 from Corepack (`packageManager` in package.json). Every dependency is pinned exactly (`saveExact` in
  `pnpm-workspace.yaml`); `playwright` must stay an exact dev dependency. Shared versions come from the catalog
  `@kahlani84/pnpm-config` (a config dependency): `catalog:` (default) or `catalog:game` (phaser) in package.json;
  don't change the catalog's versions here. Phaser's agent skills are denied (`permissions`), as is esbuild's build
  script (`allowBuilds`); never approve a dependency's skills.
- `@capacitor/core`, `preferences`, `haptics` and `status-bar` are dependencies already: `src/game/platform.ts` and
  `save.ts` use their web fallbacks (localStorage, `navigator.vibrate`). Not here yet, on purpose: the Capacitor
  `android/` and `ios/` projects, the app id, icon/splash scripts, keystore and their CI builds. They come in a
  later pull request.
- CI: `.github/workflows/pages.yml` runs only on the GitHub copy (filled from Forgejo; no CI runs on lab pull
  requests). On every push to `main` it runs `pnpm install --frozen-lockfile`, `pnpm test` and `pnpm build`, then
  deploys `dist/` to GitHub Pages, which is how the owner plays it on a phone. It needs Settings → Pages → Source =
  GitHub Actions. The e2e checks don't run there; run them yourself.
- No image or audio files committed: everything is drawn with Phaser Graphics (`src/game/draw.ts`), sounds are
  synthesised with WebAudio (`src/game/audio.ts`), and the web-app icons are rasterised at build time
  (`scripts/lib/iconart.ts`). Renders at devicePixelRatio, portrait only, respects safe-area insets.
- Web app: `scripts/lib/webapp.ts` (Vite plugin) emits the manifest, icons and `sw.js` into every build and puts
  `GAME_NAME` into index.html. `src/main.ts` registers the service worker only in production browser builds (never
  native); network-first for page loads (4 s timeout), cache-first for hashed assets, old `hex-*` caches deleted.
- iOS Home Screen web apps report `vibrate` in navigator but leave it undefined: `buzz()` in `platform.ts` checks it
  is a function and swallows errors (`tests/platform.test.ts`, carried over from Blockers).
- Commands:
  - `pnpm install --frozen-lockfile`: install exactly what `pnpm-lock.yaml` says (downloads no browsers).
  - `pnpm dev`: dev server on the network (no service worker in dev). `?level=basics-03` opens a level directly;
    `?debug` (or 5 quick taps in the top-left corner) opens the diagnostics panel. `?speed=4` plays the board's
    animations 4x as fast (1 to 10; PlayScene's tweens and clock `timeScale`).
  - `pnpm exec tsc --noEmit`: typecheck. `pnpm test`: unit tests (Vitest, about 20 s; it re-proves all 174 pars).
  - `pnpm build`: typecheck, then the production build into `dist/`.
  - `pnpm exec playwright install --only-shell chromium`: once, the browser for the e2e checks
    (`PLAYWRIGHT_BROWSERS_PATH` is respected). The e2e scripts use `PW_CHROMIUM` or `/opt/pw-browsers/chromium`
    instead when set/present.
  - `pnpm e2e`: build, then `e2e/play.ts` (a sample of levels' stored solutions with real touch drags at Pixel 7
    size, the drawn board checked after every drag: a win at par with 3 stars), `e2e/flows.ts` (undo, restart,
    snap-back, tap to place, a loss, a stone breaking, a stack thawing, undo across both, then a fence, a colour pad,
    a padlock and a portal) and `node e2e/webapp.cjs` (installable, service worker, offline). The sample: the first
    level of each set, every level that introduces something, every fifth level (45 levels). The e2e scripts open
    levels at `?speed=4` (`E2E_SPEED=1` for phone speed). About 11 minutes; `pnpm e2e:all` plays all 174 (about 40
    minutes). `pnpm exec tsx e2e/play.ts basics-02 --shots` runs one level and saves screenshots to `e2e/shots/`
    (gitignored).
  - `pnpm levels`: per level, the solver's par and effort, random/greedy bot wins out of 200, how greedy loses,
    and the obstacle audit (not asserted). `pnpm levels --md` prints a markdown table.
  - `pnpm levels:verify`: re-proves every par with the solver and replays every stored solution (pnpm test
    replays and re-proves them too, with a smaller budget).
  - `pnpm generate`: the level generator (below). `pnpm exec tsx scripts/freeze.ts`: freeze new levels.

## Workflow
- Work on a branch; changes reach `main` through a pull request the owner merges in Forgejo.
- Keep `main` releasable. Don't change finished, user-visible behaviour without saying so in the PR.
- **Never change a shipped level**: saves are keyed by its id, and every level (data and par) is frozen in
  `src/levels/levels.lock.json` (`tests/levels.test.ts` fails if one changes; basics-01 … 05 are also pinned by hash
  in the test). Make a new level instead. Names and tips aren't frozen.
- **Sets are append-only** (`src/core/sets.ts`): a new set (level 75 on) goes at the end with its own id prefix;
  never resize a shipped set. Add its specs to `scripts/lib/specs.ts`, run `pnpm generate --only '^key-'`,
  check `pnpm levels`, then `pnpm exec tsx scripts/freeze.ts` and commit `levels.json` and the lock file.

## Game rules (pure TS in `src/core`, no Phaser)
- **Board:** pointy-top hexes in axial coordinates (q, r), r growing downwards. A level's board is every cell within
  `radius` of the centre, minus `blocked` cells. Each cell is stone (plain or cracked), empty, or holds a stack
  (frozen, locked or not). A cell may also be a colour pad or a portal end; an edge between two cells may be fenced.
- **Stacks:** colour ids bottom to top, written as letters in level data (`OSGYBVP`: orange, sky blue, green,
  yellow, blue, vermillion, purple). The **top run** is the unbroken run of the top colour.
- **Tray:** 3 slots, dealt in order from the level's fixed queue; the next 3 are dealt only when all 3 are used
  (fewer at the end). The next tray is shown as a small preview.
- **Move:** place one tray stack on an empty cell (not stone, not cracked stone, nothing on it). On a colour pad,
  only a stack whose top colour is the pad's colour. Placed stacks never move by hand.
- **Cracked stone** (set 2 on; level data `cracked: [q, r, cracks 1–3]`): a stone cell that holds no stack and never
  pours. Each burst on a neighbouring cell takes one crack off; at 0 it breaks and is an empty cell from then on.
- **Frozen stacks** (set 3 on; `frozen: [q, r, stack, ice 1–3]`): a stack already on the board, under ice. While
  frozen it neither gives nor receives tiles (pours skip it) and never bursts; its cell is taken. Each burst on a
  neighbouring cell takes one layer of ice off; at 0 it thaws and is an ordinary stack.
- **Fences** (set 4 on; `fences: [q1, r1, q2, r2]`, on the edge between two neighbouring cells): those two cells
  are not neighbours. Nothing pours across a fence, and a burst doesn't reach across it (no cracks, ice or pins).
  Compiled into the neighbour table (`nb[i][d] = -1`), so the rest of the rules never see them.
- **Colour pads** (set 5 on; `pads: [q, r, colour]`): a cell that only takes a placed stack whose top colour is the
  pad's. Pours onto and away from it are ordinary. It stays a pad whenever it is empty again.
- **Padlocks** (set 6 on; `locked: [q, r, stack, key colour, pins 1–3]`): like a frozen stack (never gives,
  receives or bursts), but a neighbouring burst takes a pin off only if it is a burst of the key colour; at 0 pins
  it unlocks and joins in like a thawed stack. Stored as ice in State, with the key in `Compiled.key`.
- **Portals** (set 7 on; `portals: [q1, r1, q2, r2]`, two cells that aren't neighbours): the two cells are
  neighbours of each other as well, a seventh neighbour after the six directions, for pours and for bursts alike.
- **Resolve** (`resolve()` in `engine.ts`, the one place the rules live): worklist = [placed cell]; take the first
  cell X (skip if empty, frozen or locked), c = its top colour; for each neighbour N in the fixed order E, SE, SW,
  W, NW, NE, then its portal partner (fenced edges don't count), that isn't frozen or locked and whose top is c, pour N's whole top run onto X and append N to the worklist (unless already on
  it); then if X's top run is 10 or more, burst it (count the tiles per colour), then for each neighbour of X in the
  same order take a crack off cracked stone / a layer of ice off a frozen stack / a pin off a lock whose key is c,
  then append X again, then each stack that just thawed or unlocked (so it pulls its matching neighbours straight
  away); repeat. Termination: runs on the board
  (frozen ones too) + cracks + ice falls by exactly 1 with every event (pour, burst, crack, thaw), so resolve always
  ends (property-tested). The engine returns the new state plus pour/burst/crack/thaw events; the scene only animates
  events (a burst's cracks and thaws play together with it).
- **Goals:** clear N tiles in total and/or N of given colours (only burst tiles count). **Win** as soon as the goal
  is met after a resolve (win beats lose). **Lose** when the tray has stacks but none of them can be placed (no
  empty cell, or only colour pads they don't fit), or when the queue and tray are used up first.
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
  the tiles that could already burst make as many bursts as it has ice, a locked one's only once its key colour
  could burst as many times as it has pins: a fixpoint over the stacks), a Zobrist transposition table (stacks,
  cracks, ice, tray, queue, cleared), symmetric tray slots tried once, last-ply pruning, move ordering, and a node
  budget. Cross-checked against brute force on tiny boards, with and without obstacles.
  **Its limit:** the bound ignores where stacks go (and so where stone breaks or ice thaws), so it proves par
  quickly only when par is close to the bound (tight tile supply). Loose levels (lots of spare tiles, par far above
  the bound) can exceed any budget; the generator keeps only levels it proves within 250k nodes (about a second;
  600k for fence levels: fences take merges away, so par sits further above the bound). Fences, pads and portals
  are fixed, so they don't enter the hash; pins share the ice array.
- `src/core/players.ts`: random and greedy bots (greedy: most tiles cleared now, then most merged; it doesn't plan
  for obstacles). `src/core/session.ts`: undo and stars. `src/core/audit.ts`: neutralise each obstacle (a cracked
  wall, i.e. neighbouring cracked stones, becomes plain stone; a frozen or locked stack loses its ice or lock; a
  fence line, i.e. fences joined end to end, a pad or a portal is removed) and compare par and bot wins: every
  obstacle must change par, greedy wins by 10+ or random wins by 8+ out of 200.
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
  shell (translucent prism, one outline per layer, a count badge drawn by the scene), fences (rails and posts on
  the shared edge), colour pads (tinted socket with the colour's symbol), padlocks (chains and a lock in the key
  colour with its symbol, a pin count badge), portals (a swirl; the scene adds the pair's number), icons. `palette.ts`:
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
- **Your own worktree, never the main checkout:** `git rev-parse --show-toplevel` must print a folder under
  `/work/fjagent/hexaggerate/.claude/worktrees/`. If it prints `/work/fjagent/hexaggerate` itself, you are in the main
  checkout: every new session starts from it, and a timer keeps it on `main` (on any other branch the timer stops and
  the lab's alarm turns red). Don't edit, switch branches or commit there. Make your own worktree first, then work
  only in it:
  ```bash
  git fetch origin main
  git worktree add .claude/worktrees/<topic> -b <topic> origin/main
  cd .claude/worktrees/<topic>
  ```
  If the main checkout is already off `main` or has uncommitted changes, leave it as it is and tell the owner.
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
  - `pnpm install --frozen-lockfile`
  - `pnpm exec tsc --noEmit`
  - `pnpm test`
  - `pnpm build`
  - `pnpm exec playwright install --only-shell chromium`
  - `pnpm e2e`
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
