# Gameplay polish — desktop movement, camera and stability (lead report)

Branch `t3/polish-desktop-gameplay`, based on `fork/main` 99cdf17b. Lead: Claude Opus 5.5; workers: GPT-6.2 Sol (low) in isolated worktrees.
Scope agreed with the room-polish lead (room art, lighting, layout) and the actor-art lead (character assets, clips): this branch owns input, simulation movement/collision, camera framing, checkpoint resume and graphics/loading stability.

## Method

Diagnosis started by playing the production build in headless Chromium (ANGLE Metal) with real Playwright keyboard/mouse events, at `?debug=1&playtest-live=1`, which runs the real RAF loop and the real `InputController`. Camera questions were settled with a deterministic fixed-step replay (`?debug=1`, `nativeInput(true)`, `step(1000/60)`), which reproduces every recorded field across runs. Balance effects were checked with the simulated cohort (10 seeds × 4 rigs per build) and native campaigns. No tests were added.

## Issues found and fixed

| # | Player-facing issue (reproduced) | Fix | Before → after |
|---|---|---|---|
| 1 | Holding WASD and resizing the window stopped the marine until the key was released and pressed again | `InputController` no longer resets on `resize`; a held key re-arms from native auto-repeat after any reset (one-shot actions still fire only on a fresh press) | Held W after resize: 0 → 117 units moved (`evidence/gp-polish/input/`); lead's replay of the original probe: 0 → 136 units |
| 2 | Holding the fire button through a resize stopped firing | No resize reset; fire ends only on button release (pointerup/lostpointercapture, `buttons` bit, window `mouseup`), including captured drags outside the window | 0 → 1+ rounds during the hold |
| 3 | After Escape pause → resume with a movement key still held, the marine stayed still | Pause still clears keys (menus own input), but the held key re-arms on its next auto-repeat keydown (about 0.25–0.5 s on macOS) | 0 → 84 units with repeat keydowns |
| 4 | Marine stopped dead against slanted hull edges, snagged on prop corners and stopped up to a substep short of walls (axis-separated movement) | `src/game/world/marineMovement.ts`: sweep the disc to contact (binary search) and spend the remainder along the contact tangent, up to three contacts per substep; dash stops at first solid contact and still passes ordinary enemies; corpse movement unchanged | 20.6° slide 0 → 77.2 px/s (ideal 77.2); 45° 0 → 155.6 (ideal); 69.4° 41.2 → 206.0 (ideal); corner approaches that slide 0/10 → 7/10; wall gap 2.667 → 0.0008 px (`evidence/gp-polish/move/report.md`) |
| 5 | WebGL restored while room assets were still loading: Continue was enabled without preparing the restored context | Restore re-queues the pending warmup for the new context and holds recovery until it finishes | 0 → 1 fresh preparation pass; movement/fire work after Resume (`evidence/gp-polish/stab/comparison.md`) |
| 6 | Multi-second loading-screen holds on room entry (Passenger Vault 4.6–7 s; Shielding Gate 6 s with the new room kits), dominated by the room reflection capture relinking ~23 shader programs every room | Reflection capture compiles the retained warmup materials for its render state once and keeps them (High only); Low keeps its previous inventory | Matched A/B on the room-lead head: median preparation 1.38 → 1.10 s High, Shielding Gate 6.07 → 1.12 s; Passenger Vault capture links 23 → 1 program; entry frames byte-identical; zero combat compiles (`evidence/gp-polish/load/report.md`) |

Not changed after evidence:
- **Camera follow.** A first attempt (ease layered framing offsets, blend the centre-inset recenter) looked better in a noisy live probe. The deterministic A/B showed it worse: stationary camera travel 156.9 → 172.1, reversals 270 → 321 over six rooms, tracking unchanged. Both parts were dropped (`docs/nextgen/GP-CAM2-REPORT.md`). The camera fixture's enemy packer now checks each enemy's scaled body radius before placing it (capture tooling only).
- **Cryo bed overlap in Awakening Bay.** The marine's collision disc clears the bed by 1 px. The visible overlap is the locator ring, which draws without depth testing; no collider change is proposed (`evidence/gp-polish/move/cryo-bed.png`).
- **Checkpoint Continue, desktop resizing (1024×640 to 3440×1440), High/Low switching and blur pausing** behaved correctly before and after; only the playtest runner was adjusted to defer its reload probe until a checkpoint exists.

## Verification

- `npm run build` passes on the final head.
- Native campaigns, seed 1729, `--fast`, every rig, on `a147255c` (input + movement + recovery): Pyro and Arc completed the expedition; Breacher died in room 13 and Cryo in room 12, zero runtime errors in all four. On unmodified 99cdf17b, Breacher completed and Cryo reached the final room. Single-seed outcomes diverge as soon as any trajectory changes, so the balance question was settled by the cohort below.
- Simulated cohort, 10 seeds × 4 rigs: 99cdf17b 28/40 complete (Arc 7, Breacher 8, Pyro 9, Cryo 4) vs this branch 31/40 (Arc 8, Breacher 7, Pyro 10, Cryo 6). No regression.
- Final head (`7dd5a0ab`) Arc 1729 native campaign with `--checkpoints --fast`: all checkpoint probes passed, 19 rooms cleared, died in the 20th (Safety Interlock Station) to ordinary combat. One console error: `Original ship interiors failed: Original ship kit preparation timed out` (host load 12–13). That is the room-art module's fixed 3 s asset deadline falling back to plain geometry; the file is unchanged on this branch and was reported to the room-polish lead.
- Worker campaigns: Arc legacy (5 rooms, 12/12 checkpoint comparisons) and Cryo 2718 (6 rooms, 14/14) with zero errors/defects; Breacher 1729 continuation finished all 20 rooms with zero movement stalls; Arc 8-room loading run had holds of 1.27–3.86 s against the earlier 5–8 s.
- Actor-art compatibility: the remodelled marine (art commit c973b553) was checked against this camera over 10,560 fixed-step frames per build. Hero scale stayed above the floor (min 75.96 px vs 66.67), HUD/edge clearance stayed at 16 px, with zero overlaps and zero emergency pullbacks (`evidence/gp-polish/artcam/`).

### Bench

`npm run bench` and `npm run bench:rooms` were run on both builds while other leads' capture jobs saturated the GPU (1-minute load 5–29). Frame-time medians of 40–240 ms in both builds reflect that contention and are not hardware evidence. Comparable figures:
- CPU update ≈2 ms and render JS ≈9 ms per frame in both builds; draws, triangles, lights and instances are unchanged; zero combat compiles.
- Program inventory (bench trials start on High, then switch tier): High 164–170 → 230–236 (budget 400). Low trials 363–375 → 447–462, over the 400 budget, because programs compiled during the High start stay alive after the switch. A session that starts on Low compiles exactly the same programs as before (243/254/252 in Relay Racks, Diagnostic Gallery and Armory on both builds).
- `bench:rooms` (unmatched load: before 22–27, after 8–16): median preparation fresh 2.15 → 1.37 s, sequential 2.84 → 1.80 s; reflection phase sequential 1.73 → 0.80 s. Its 400-program guard is exceeded on the sequential High traversal (464–469 in the last three rooms) and Manual Control still exceeds the 3 s preparation guard (3.5–3.7 s), mainly texture upload and warm for its new room kit.

## Remaining limitations

- Low-tier program inventory exceeds the bench's 400 budget after a High→Low switch (bench flow, mid-session switch); the bench exits 2 on that line. A Low-from-start session is unchanged.
- Manual Control Chamber preparation (3.5–3.7 s) is dominated by its new room-kit uploads; handed to the room-polish lead.
- The frame pacer caps simulation and rendering at 60 Hz; on 144/165 Hz displays the presented cadence alternates 2/3 refreshes (13.9/20.8 ms). Unchanged here.
- Held-key resume relies on native auto-repeat; with OS key repeat disabled the player must re-press after unpausing.
- OS-level minimise/tab switch could not be observed in headless Chromium (it reports the document visible); blur pausing was verified.
- `i2-kiting-high:armory` capture stops at its live-encounter guard on both 99cdf17b and this branch (pre-existing).
- Under heavy host load, `OriginalRoomInteriors` can miss its 3 s preparation deadline and draw a room without its ship kit (room-art scope; reported).
- Frame-time and GPU figures were not measurable on the shared host; no hardware performance claim is made.
