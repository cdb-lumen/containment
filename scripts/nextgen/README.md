# Tooling and verification harnesses

Containment has no automated unit or assertion test suite; verification runs against the real production build (`dist/`) on desktop Chromium (keyboard + mouse) alongside deterministic simulation sweeps.

## Screenshot capture (`npm run capture`)

Captures staged production scenes (including the DOM HUD) at High graphics quality using full Chromium (`ANGLE Metal` on macOS, `GL` on Linux, SwiftShader only as final fallback) and saves PNGs, burst sprite sheets, `manifest.json`, and an embedded `index.html` contact sheet under `artifacts/nextgen/<label>/`.

```sh
npm run capture -- --label=review --scenarios=all
npm run capture -- --label=ui --scenarios=title,title-settings,starting-boon,reward,route,pause,dead,shop
npm run capture -- --label=combat --scenarios=combat-calm:armory,combat-heavy:armory --burst=6 --step-ms=150
npm run capture -- --label=compare --compare=before-label,after-label
```

Key flags:
- `--label=<name>`: output folder under `artifacts/nextgen/`.
- `--scenarios=<list>`: comma-separated scenario IDs from `scenarios.mjs` (supports `name:templateId`, e.g. `combat-calm:awakening-bay`, `ability:cryo-nova`).
- `--rooms=<list>`: override the 10 default rooms expanded by `all` or room scenarios.
- `--burst=<n>` / `--step-ms=<ms>` / `--sprite-width=<px>`: multi-frame simulation bursts and row-major sprite sheets.
- `--width=<px>` / `--height=<px>` / `--dpr=<n>`: desktop viewport (defaults `1920x1080`, DPR `1`).
- `--seed=<u32>` / `--build` / `--headed` / `--keep-going` / `--canvas-only`.
- `--compare=<labelA>,<labelB>`: builds a side-by-side `compare.html` from two existing capture manifests without launching Chromium.

All fonts must load from `public/fonts/`; CDN font requests, console/page errors, missing WebGL pixels, or primary HUD overlap/overflow fail the capture run.

## Native desktop playtest (`npm run playtest`)

Drives the production build through real Playwright mouse and keyboard inputs (`InputController`) from Title -> Rig selection -> Starting boon -> 20-room campaign.

```sh
npm run playtest:smoke
npm run playtest -- --rig=cryo --seed=1729
npm run playtest -- --rig=arc --seed=2718 --rooms=6 --headed
npm run playtest -- --rig=breacher --seed=1729 --assisted --checkpoints
npm run playtest:sim -- --label=cohort --workers=2
```

- `--rig=breacher|cryo|pyro|arc`, `--seed=<u32>`, `--rooms=1..20`, `--label=<name>`.
- `--assisted`: 15% incoming damage for late-content reachability (kept separate from organic balance cohorts).
- `--checkpoints`: exercises reload + Continue rollback boundaries across screens.
- `--legacy`: starts the supported v2 `reactor-vault` Queen graph via the guarded initializer.
- `--realtime`: observes normal `requestAnimationFrame` pacing (`playtest:smoke` and default `playtest` step fixed 60 Hz ticks with native held input).
- `npm run playtest:sim` (`scripts/nextgen/playtest/sim.mjs`): fast render-free deterministic simulation sweeps using the shared bot policy.

Outputs are written under `artifacts/nextgen/playtest/<label>/` (`report.json`, `index.html`, `trace.ndjson`, screenshots).

## Gameplay video (`scripts/nextgen/video.mjs`)

Records realtime 1280×720 gameplay clips of chosen rooms from a production build for before/after comparisons. It jumps to each room through `?debug=1` `gotoRoom`, keeps the marine invulnerable, drives a simple fight-band bot (auto-aim, fire, ability use, weapon switching when empty) and overlays live alive/kill counts. It trims the loading pre-roll with Playwright's bundled ffmpeg. This is diagnostic tooling, not a gate.

```sh
node scripts/nextgen/video.mjs --dist-dir=dist --label=after --rooms=freight-hold,coolant-plant,swarm-junction --seconds=60 --rig=arc --seed=1729
```

Output: `artifacts/nextgen/video/<label>/<room>.webm`, `<room>.json` (alive/kill samples) and `summary.json`. Run recordings serially with no competing browser or simulation load.

## Benchmarks (`npm run bench` & `npm run bench:rooms`)

`scripts/nextgen/bench.mjs` scans rooms for peak High-tier draw calls and runs sequential realtime 20s combat trials (25 replenished enemies, native abilities) recording frame/CPU quantiles, draw/triangle counts, adaptive scale, and shader compilation checks:

```sh
npm run bench
npm run bench -- --label=bench-check --rooms=relay-racks,swarm-junction --rigs=arc --tiers=high,low --repeat=3
npm run bench:rooms
```

Run benchmarks serially with no competing browser instances. Do not cite staged capture timings or fixed-step bot CPU submission timings as hardware FPS.

## Studio renders (`npm run studio`)

Renders transparent asset portraits, rig cards, and creature/pod cards from the production build using `scripts/nextgen/studio-plan.mjs`:

```sh
npm run studio
npm run studio -- --creature-cards
npm run studio -- --only='^portrait-'
```

## Audio audition & license audit

- **Audio audition**: run `npm run dev` and open `/scripts/nextgen/audio-audition.html` to audition Web Audio SFX catalogs, room ambiences, and DSP routing interactively.
- **License audit**: `node scripts/nextgen/i10-license-audit.mjs` checks shipped kit/atlas provenance records, source exclusions, and dependency notices without launching a browser.

## Debug hook (`?debug=1`)

Appending `?debug=1` installs `window.__containmentDebug` (`scripts/nextgen/debug.ts`) for deterministic scenario staging (`startRun`, `gotoRoom`, `grantBoons`, `spawn`, `setInput`, `step`, `invulnerable`, `canStand`, `clearShot`, `fillOverdrive`, `uiFixture`, `abilityFixture`, `refresh`). Normal production gameplay never imports the debug module.

`window.__containmentDebug.inspectMapStability()` is a read-only anti-flicker audit of the current room. It walks the visible `renderer.world` graph (hidden subtrees are skipped; `InstancedMesh` instances are expanded) and returns `{roomId, kitState, visibleKitFallbacks, unhookedDoubleSidedOpaque, coplanarDifferentMaterialPairs, skippedComplexMeshes, pairLimitReached}`:

- `visibleKitFallbacks`: visible objects tagged `userData.kitFallback` or named like a legacy fallback group; once `kitState` is `ready` this should be empty.
- `unhookedDoubleSidedOpaque`: opaque `DoubleSide` materials with neither `userData.renderLocalSurface` nor an `onBeforeRender` override.
- `coplanarDifferentMaterialPairs`: same-facing world-AABB faces of primitive opaque meshes (at most 512 vertices; merged kit batches are counted in `skippedComplexMeshes`) that lie within 3.5 mm with overlapping footprints, different materials and equal effective `polygonOffsetFactor`. Floor undersides at `y <= 0.05` are ignored and the list stops at 200 pairs. Rotated meshes use their world AABB, so treat hits as leads to look at in a capture.

`window.__containmentDebug.inspectActorVisibility({fast?})` is a read-only actor and corpse persistence audit of the active playing room. It returns `{roomId, unaccountedEnemyIds, missingLiveActors, onscreenCulledLiveActors, zeroBoneMatrixActors, subDeckActors, safeguards}` (`fast: true` checks root/anchor elevations in O(1) per actor during playtest ticks; full mode inspects visible mesh bounds and weighted GPU `boneMatrices` slots).

It never mutates geometry, materials or transforms and is a diagnostic, not a gate.
