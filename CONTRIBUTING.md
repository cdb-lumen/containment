# Contributing to Containment

Thank you for contributing to **Containment**. This guide covers repository setup, branch workflow, Conventional Commits, architecture invariants, and how changes are verified.

## Prerequisites & Setup

Containment targets **desktop browsers with keyboard and mouse** (mobile and touch compatibility were removed on 2026-10-31).

- **Node.js**: `>=22.12.0` (CI runs Node 24) and `npm`.
- **Playwright Chromium** (for captures, playtests, and benchmarks):

```sh
npm ci
npx playwright install chromium
```

Running `npm ci` triggers `npm run prepare` (`scripts/setup-hooks.mjs`), which configures `git config core.hooksPath .githooks` so commit messages are validated locally before committing. If `npm ci` runs in a restricted sandbox, run `node scripts/setup-hooks.mjs` once outside the sandbox.

- **Blender** (optional, for rebuilding 3D assets under `tools/assets/`): headless scripts run with `blender -b -P <script>`. Keep generator scripts updated whenever shipped GLBs change.

### Sparse Checkout Notice

This repository uses a partial, sparse checkout that excludes legacy evidence directories (`docs/art-evidence/`, `docs/pr-screenshots/`, `docs/qa-evidence/`). **Do not** disable sparse checkout or add files beneath those paths.

## Branch & Pull Request Workflow

- **`main`** is the single integration and GitHub Pages deployment branch on `chernodub/containment`.
- **Upstream read-only**: never push to or open PRs against `cdb-lumen/containment` (`upstream`).
- Create short-lived topic branches off `main` using `<type>/<kebab-slug>`:
  - `feat/cryo-shard-telegraph`
  - `fix/hud-ammo-wrapping`
  - `perf/pool-acid-decals`
  - `art/warden-pauldrons`
  - `docs/contributing-guide`
  - `chore/cleanup-scripts`
- Keep PRs focused and open them against `main` using the repository pull request template. Both the PR title and every commit in the PR must pass Conventional Commits validation in CI (`.github/workflows/verify.yml`).

## Commit Convention (Conventional Commits)

All commit messages and pull request titles must follow the [Conventional Commits 1.0.0](https://www.conventionalcommits.org/) specification:

```text
<type>[optional (<scope>)][!]: <description>

[optional body]

[optional footer(s)]
```

### Header Rules

- **Format**: lowercase `<type>`, optional lowercase `(<scope>)`, optional `!` for breaking changes, `: `, then `<description>`.
- **Length**: target **<= 72 characters** (hard limit **100 characters**).
- **Style**: imperative mood (*add*, *fix*, *remove*, *remodel* — not *added* or *fixes*), start lowercase except proper nouns/acronyms (`WebGL`, `HUD`, `V5`, `OFL`), and **no trailing period**.
- **Body**: leave one blank line after the header; explain *why* the change was made and summarize verification results.

### Allowed Types

| Type | Purpose |
| --- | --- |
| `feat` | New gameplay mechanic, ability, UI screen, audio feature, or player-facing capability |
| `fix` | Bug fix in simulation, rendering, UI, audio, or tooling |
| `perf` | Frame time, draw call, memory, asset size, or preparation optimization |
| `refactor` | Internal code restructuring with no intended behavioral change |
| `art` | Original 3D models, textures, room kits, animations, shaders, or key art (`tools/assets/`, `public/assets/`) |
| `style` | CSS/formatting/whitespace adjustments without logic changes |
| `docs` | Documentation (`README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `docs/`) |
| `build` | Build pipeline, Vite/TypeScript config, or dependency updates |
| `ci` | GitHub Actions workflows, templates, or hook/lint automation |
| `chore` | Repository maintenance, cleanup, or non-user-facing tooling |
| `revert` | Revert a previous commit (`revert: ...` or `Revert "<header>"`) |

### Canonical Scopes

Scopes are optional but strongly encouraged and should match the owning module:

- Simulation: `game`, `abilities`, `combat`, `enemies`, `roguelike`, `waves`, `world`, `pickups`
- Presentation: `render`, `post`, `lighting`, `camera`, `vfx`, `ui`, `hud`, `audio`
- Assets & Tooling: `assets`, `tools`, `scripts`, `ci`, `docs`, `deps`

### Breaking Changes

Indicate breaking changes (for example, incompatible checkpoint formats or removed public debug hooks) by appending `!` after the type/scope (`feat(roguelike)!: ...`) and/or adding a `BREAKING CHANGE: <details>` footer. Note that expedition saves in `src/game/roguelike/checkpoints.ts` must remain backward-compatible whenever possible via versioned migrations/defaults.

### Examples

Valid:

```text
feat(render): replace binary interior cutaways with sightline dither fade
fix(abilities): fit F power deployments around room obstacles
perf(post): skip half-size depth snapshot on low quality tier
art(assets): bake V5 Salvage Marine PBR maps in Cycles
docs: add contributing guidelines and conventional commit hooks
chore(scripts): prune unreferenced single-wave gallery helpers
```

Invalid:

```text
update stuff                                  # missing type and colon
feat(UI): Fixed HUD bug.                      # uppercase scope, past tense, trailing period
fix:                                          # missing description
wip                                           # non-conventional commit
```

Local validation runs automatically via `.githooks/commit-msg`, and you can check manually with:

```sh
node scripts/check-commit-msg.mjs --range origin/main..HEAD
```

## Architecture & Engineering Guardrails

See [docs/nextgen/01-ENGINEERING.md](docs/nextgen/01-ENGINEERING.md) and [AGENTS.md](AGENTS.md) for full details:

1. **Deterministic, render-free simulation**: `src/DepthGame.ts` and `src/game/**` must never import Three.js, access DOM APIs, read wall-clock time, or call `Math.random()`. Use seeded PRNG state and emit snapshots + `GameEffect` events.
2. **Presentation reads snapshots**: `src/render/**`, `src/ui/**` (via `src/ui/gameAdapter.ts`), and `src/game/audio/**` consume simulation state without altering hit or placement outcomes.
3. **Quality tiers & lifecycle**: Preserve `high` and `low` graphics presets (`src/render/graphicsOptions.ts`), prewarm shaders during room preparation (`renderer.prepare`) with zero mid-combat compilation, and call `dispose()` on all GPU resources.
4. **Stable automation hooks**: Preserve `#start`, `#continue`, `#settings`, `#quality`, `#pause`, `#resume`, `#menu`, `#master-volume`, `#sound`, `#reroll`, `[data-mutation]`, `[data-route]`, `[data-purchase]`, `[data-weapon]`, `body[data-state]`, `window.__containmentPerformance`, and `?debug=1` / `window.__containmentDebug` (or update consuming scripts in the same PR).
5. **Licensing & fonts**: Keep original art/code MIT, self-hosted Barlow fonts OFL (`public/fonts/`, `THIRD_PARTY/Barlow-OFL.txt`), and all third-party notices accurate under `THIRD_PARTY/`, `public/asset-credits.html`, `public/audio-credits.html`, and asset-local `CREDITS.md` files.

## Verification Workflow

Containment intentionally has **no automated unit-test or assertion test suites** (removed by owner decision on 2026-11-15). Do not re-add Vitest or test runners. Verify every change against the real build and game tools:

```sh
npm run verify                                           # Required: TypeScript check + Vite production build
npm run playtest:smoke                                   # 3-room desktop Chromium bot campaign (0 errors/defects)
npm run capture -- --label=review --scenarios=title,combat-calm:awakening-bay,pause
```

For deeper gameplay, visual, or performance work (see [scripts/nextgen/README.md](scripts/nextgen/README.md)):

- `npm run playtest -- --rig=<breacher|cryo|pyro|arc> --seed=1729` for full 20-room native input runs.
- `npm run playtest:sim -- --label=balance --workers=2` for deterministic simulation balance sweeps.
- `npm run bench` / `npm run bench:rooms` for measured CPU/draw/shader comparisons (run serially with no competing browsers).
- Inspect captured PNGs at both native desktop resolution and `480x270` thumbnail scale.
