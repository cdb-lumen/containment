## Summary

<!-- Describe what this PR changes and why. Keep PR titles in Conventional Commits format: <type>(<scope>): <description> -->

## Verification

- [ ] `npm run verify` (`tsc --noEmit && vite build`) passes
- [ ] `npm run playtest:smoke` passes with 0 errors/defects (for gameplay, input, or rendering changes)
- [ ] `npm run capture` PNGs inspected at native size and `480x270` (for visual/UI changes)
- [ ] `npm run bench` / `npm run bench:rooms` compared serially (for render/hot-path changes)

<!-- Paste measured numbers, capture labels, or relevant screenshots/notes here. -->

## Checklist

- [ ] Follows [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/nextgen/01-ENGINEERING.md](docs/nextgen/01-ENGINEERING.md)
- [ ] Simulation remains deterministic and render-free (`src/DepthGame.ts`, `src/game/**`)
- [ ] GPU resources are pooled/disposed cleanly and High/Low tiers work
- [ ] Preserves stable DOM hooks, `window.__containmentDebug`, and backward-compatible checkpoints
- [ ] Third-party notices / `THIRD_PARTY/` and asset `CREDITS.md` files are accurate
