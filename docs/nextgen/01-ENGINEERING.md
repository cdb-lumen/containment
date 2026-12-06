# CONTAINMENT — Engineering Rules

Read `00-VISION.md` and `../../CONTRIBUTING.md` first. These rules apply to all changes in the repository.

## Repository facts

- Working repo: `/Users/chernodub/.t3/projects/containment-game`, integration branch **`main`** on fork `chernodub/containment` (`origin` / `fork`). Upstream `cdb-lumen/containment` is read-only (`pushurl = DISABLED`): never push or open PRs there.
- The checkout is a **partial, sparse clone**. `docs/art-evidence`, `docs/pr-screenshots`, and `docs/qa-evidence` are deliberately excluded. Never disable sparse checkout and never `git add` files beneath those paths.
- Legacy files may use compact formatting; match surrounding style when making targeted edits, and write **new files in clean, readable multi-line TypeScript** with short doc comments on exported APIs.
- Node 22.12+ (CI uses Node 24) and npm. Run `npm ci` once per checkout (also configures `.githooks`). Playwright Chromium is cached in `~/Library/Caches/ms-playwright`.
- Blender is installed (`blender` on `PATH`, or `/Applications/Blender.app/Contents/MacOS/Blender`; run headless with `blender -b -P <script>`). Any shipped asset may be remodelled from the ground up — keep generator scripts under `tools/assets/` so assets can be rebuilt.
- Commits and PR titles follow Conventional Commits (`CONTRIBUTING.md`).

## Verification — there are no automated test suites

Owner decision (2026-11-15): every automated test was removed (unit/integration tests, Python asset tests, browser smoke, authored-room gates, CI test steps). Tag `pre-test-removal` is the last commit that contains them. **Do not add tests, test runners, assertion gates, or proof infrastructure.**

Verify changes against the real application instead:

```sh
npm ci
npm run verify                                                  # tsc --noEmit + vite build — must pass
npm run capture -- --label=<label> --scenarios=<relevant>       # inspect PNGs at native and 480x270
npm run playtest:smoke                                          # 3-room desktop bot smoke check
npm run playtest -- --rig=<id> --seed=1729                      # full native bot campaign
npm run bench                                                   # when performance could be affected
```

- Inspect rendered PNGs at native size and at `480x270`, and use multi-frame burst sprite sheets for motion.
- Keep simulation deterministic, checkpoints backward compatible, and keyboard navigation working by design and playtesting.

## Architecture rules

1. **Simulation is deterministic and render-free.** Everything under `src/game/**` and `src/DepthGame.ts` must not import Three.js, touch the DOM, read wall-clock time, or use `Math.random()` (use the existing seeded PRNG patterns). It communicates outward through snapshots (`game.<system>.snapshot`) and emitted `GameEffect` events.
2. **Renderer and audio subscribe; they never decide gameplay.** Visual presentation must never change a hit or placement decision.
3. **UI reads snapshots.** UI code lives in `src/ui/**`, is DOM/CSS/SVG, reads through `src/ui/gameAdapter.ts`, and calls game methods only through the same public APIs input uses.
4. **Quality tiers.** Expensive rendering features are tiered: `high` (default) and `low`. Low must remain an inexpensive forward path. Additive graphics options build on top of the active tier (`src/render/graphicsOptions.ts`).
5. **Budgets (High, 1920x1080, heavy combat, mid-range laptop GPU):** <= 16.6 ms frame on real hardware; main-thread update+render JS <= 8 ms on an M-series Mac; <= 350 draw calls in a typical room; no per-frame allocations in hot loops (pool particles, lights, decals, DOM combat text); zero mid-combat shader compilation hitches (prewarm in `renderer.prepare`).
6. **Pooling and lifecycle.** Every pooled/GPU resource implements `dispose()`; room transitions and WebGL context loss/restore must not leak.
7. **Accessibility.** Keyboard reachability for every menu action, visible focus rings, `prefers-reduced-motion` respected (shake, flashes, parallax, UI motion), color is never the sole signal, and text contrast stays >= 4.5:1 on its backing.
8. **Stable tool hooks.** Capture, bench, and playtest harnesses drive the UI through stable selectors (`#start`, `#continue`, `#settings`, `#quality`, `#pause`, `#resume`, `#menu`, `#master-volume`, `#sound`, `#reroll`, `[data-mutation]`, `[data-route]`, `[data-purchase]`, `[data-weapon]`, `body[data-state]`) and `window.__containmentPerformance`. Keep them intact or update consuming scripts in the same change. Extend `window.__containmentDebug` (`?debug=1`) rather than adding ad-hoc globals.
9. **Saves.** Checkpoints are versioned and validated (`src/game/roguelike/checkpoints.ts`). Any new persisted field needs backward-compatible defaults on load, round-trip persistence, and corrupt-data rejection. Keep UI preferences separate from run saves.
10. **Licensing.** Original work only. Do not copy names, characters, icons, UI layouts, sounds, or art from existing games. New runtime npm dependencies require a permissive license, small footprint, and any required license text under `THIRD_PARTY/`. Fonts must be OFL and self-hosted (`public/fonts/`).
