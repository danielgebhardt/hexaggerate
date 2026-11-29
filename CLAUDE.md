# hexaggerate: notes for Claude

_Created from the home lab's `app-template` (home-lab runbook 07 §16). Replace the placeholders as the project takes shape._

## About
- What it is, who uses it: a small game for the web (installable, offline web app) and Android. So far only the
  skeleton exists: a title screen that says "Hexaggerate". The game itself is still to be described.
- Source of truth: the lab's Forgejo, `https://git.lab.dgebhardt.com/daniel/hexaggerate` (private).

## Stack and commands
- Same stack as our game sortymcsortsort: TypeScript, [Phaser 4](https://phaser.io), Vite, Vitest; Playwright for the
  web-app check. Node 24 (`.nvmrc`). Every dependency is pinned to an exact version (`.npmrc` has `save-exact=true`);
  `playwright` must stay an exact dev dependency.
- Not here yet, on purpose: the Android wrapper (Capacitor in sortymcsortsort), iOS, GitHub workflows and releases.
  They come later with the GitHub copy.
- Layout: `src/core/` pure logic, no Phaser (unit-tested in `tests/`); `src/scenes/` Phaser scenes (`TitleScene`);
  `src/ui/layout.ts` screen units and safe areas (`#safe-probe` in `index.html`); `src/theme.ts` colours and font.
  `src/main.ts` renders at devicePixelRatio, rebuilds scenes on resize, exposes `window.__game` for browser checks,
  and registers the service worker in production builds only.
- Web app: `scripts/lib/webapp.ts` (Vite plugin, `enforce: 'post'`) emits `manifest.webmanifest`, the icons and `sw.js`
  into every build. The service worker precaches every built file, is network-first (4 s timeout) for page loads and
  cache-first for hashed assets, and deletes old `hex-*` caches. Icons are rendered from `assets/icon.svg` (a
  placeholder) with `sharp` (`scripts/lib/icons.ts`); nothing generated is committed. Portrait only (manifest).
- Commands:
  - `npm ci`: install exactly what `package-lock.json` says (no browsers).
  - `npm run dev`: dev server on the network (no service worker in dev).
  - `npx tsc --noEmit`: typecheck.
  - `npm test`: unit tests (Vitest).
  - `npm run build`: typecheck, then the production build into `dist/`.
  - `npx playwright install --only-shell chromium`: once, the browser for the e2e check.
  - `node e2e/webapp.cjs` (after `npm run build`): serves `dist/` under `/hexaggerate/` and checks Chrome reports no
    installability errors, the service worker controls the page after a reload, and offline the game boots and shows
    the title screen. Uses `/opt/pw-browsers/chromium` instead when that exists.

## Workflow
- Work on a branch; changes reach `main` through a pull request the owner merges in Forgejo.
- Keep `main` releasable. Don't change finished, user-visible behaviour without saying so in the PR.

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
