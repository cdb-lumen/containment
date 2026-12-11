# Architecture and Direction Docs

`main` is the single integration and GitHub Pages release branch.

## Current presentation and controls

The renderer combines geometry silhouettes, authored actor-region lines, broad material value bands, localized sightline interior cutaways, and fixture-shaped room lighting. Actor interior lines follow major body/armor regions rather than skin-normal noise; world architecture retains crease lines. Friendly sustained effects yield to actors and hostile attack warnings. Simulation footprints and hit decisions remain deterministic inside the game layer.

The [graphics contract](../../src/render/graphicsOptions.ts) exposes `inkOutlines` (`off`, `silhouette`, `full`), `stylizedShading`, and `adaptiveResolution` alongside postprocessing and manual `resolutionScale`. High defaults to Full ink and adaptive resolution; Low defaults to Silhouettes and fixed scale. Both presets enable stylized shading. Settings persist UI/audio/graphics preferences separately from expedition checkpoints.

The HUD publishes measured CSS-pixel reservations through `src/ui/gameAdapter.ts` to `DepthRenderer.setHudInsets`. The combat camera frames the marine and nearby engaged threats within the usable viewport while preserving full-body HUD clearance. Threats overlapping HUD panels fade those panels while keeping critical numerals and danger markers legible.

## Core documentation

- [00-VISION.md](00-VISION.md) — Creative direction, aesthetic pillars, and Combat Rig design.
- [01-ENGINEERING.md](01-ENGINEERING.md) — Architecture invariants, performance budgets, verification policy, and licensing rules.
- [02-DIVISION-PROTOCOL.md](02-DIVISION-PROTOCOL.md) — The boon system: Divisions, slot Cores, rarity, Overclock, Cross-links, signals, and the contracts between modules.
- [../PERFORMANCE.md](../PERFORMANCE.md) — CPU and GPU optimization architecture notes.
- [../../CONTRIBUTING.md](../../CONTRIBUTING.md) — Branching, Conventional Commits, hooks, and verification workflow.
- [../../scripts/nextgen/README.md](../../scripts/nextgen/README.md) — Production capture, playtest bot, benchmark, and studio tooling usage.
- [../../README.md](../../README.md) — Game overview, controls, settings, and third-party asset credits.
