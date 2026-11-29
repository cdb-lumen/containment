# ROOM40–44: story rooms as lived-in spaces with motivated light

Lead: Claude Opus (room polish), with GPT-6.2 Sol low workers in isolated worktrees. Base `99cdf17b` (fork/main). Delivered head `873661e9`, plus this report. Branch `t3/polish-story-room-dressing`. The head includes the gameplay lead's PR #1 (`dd39176c`), merged so that verification ran on the combined game. The audit that started the work is `ROOM40-AUDIT.md`.

## What changed

**Light (LIGHT40–43, PERF44).** The hard-edged painted rectangles are gone. Each arena's light now starts at its visible fixture and falls off smoothly, with no ruler edges. On High, a real fixture key lights the actors, so the marine and creatures get a lit side and a dark side. Static machinery takes the same key's falloff and facing per vertex. On Low the same colour and origin are baked, with no new light or render pass. Every door has a header diffuser and approach strips placed from the installed door frames. Layout-driven sconces and lane-edge strips keep every playable floor readable without a flat ambient fill. In each room the darkest 10% of playable-floor samples rose on both tiers; Manual Control went from 0.3 to 22.6 on High. Practicals explain the remaining glows: the authorization screen, the coolant pump, the Swarm breaches, the shield rail and the machinery added by the dressing passes.

**Dressing (DRESS40–43).** All twenty story rooms received original Blender kits (`tools/assets/rooms40/`, `tools/assets/rooms41/`), each sharing one tiny KTX2 palette per room. The kits give each room:
- framed thresholds with a door leaf and an exit-state light,
- worn traffic lanes and edge trims,
- named machinery on the big cover blocks,
- one broken object per incident instead of debris piles, keeping the incident's exact collider,
- crew traces at the edges.

Dressing is presentation-only: no collider, boundary, spawn or exit moved. Rails and housings that hid actors were lowered (Swarm Junction plenums at the brood pods, the Relay Racks foreground rail, the Service Shaft ingress shutter).

**Loading (LOAD43).** The room hold now waits for the ship kit, with a 30 s safety deadline, instead of dropping it silently under host load. Manual Control's kit is textureless and shares programs.

## Named before/after examples

All examples use a native 1920×1080 crop at the spawn camera, before `99cdf17b` on the left and after `873661e9` on the right, on High. They are in `evidence/room40/`.

| Room | What to look at |
|---|---|
| [Manual Control Chamber](evidence/room40/manual-control-chamber.jpg) | The authorization desk, framed entry and plated cable route turn a half-black void into a control booth. |
| [Coolant Plant](evidence/room40/coolant-plant.jpg) | The painted rectangle is gone. The rupture connects to a header pipe above the wet deck, where a field of loose parts used to be. |
| [Communal Atrium](evidence/room40/communal-atrium.jpg) | An irrigation trough and benches replace the leaf-and-debris pile. |
| [Crew Checkpoint](evidence/room40/crew-checkpoint.jpg) | Two scanner portals and curved guides define the lane. |
| [Residential Gallery](evidence/room40/residential-gallery.jpg) | Cabin lockers and bunks frame the lane, and one fallen bunk replaces the packing pile. |
| [Freight Hold](evidence/room40/freight-hold.jpg) | Cargo pods and wall racks give the turn a storage silhouette. |
| [Swarm Junction](evidence/room40/swarm-junction.jpg) | The lowered vent housing, marked throat and resin trails. The Matron is no longer hidden at the pods. |
| [Breached Loading Bay](evidence/room40/breached-loading-bay.jpg) | Folded hull plates frame the void. The calm camera crops most of the loader. |

Full galleries are not committed. They are in `artifacts/nextgen/room44-final/` of the FINAL44 worktree: 240 native frames covering 20 rooms × spawn, centre and fight × High and Low, plus before and after contact sheets at 480×270.

## Verification

- `npm run build` passes at `873661e9`.
- **Quiet A-B-A frame bench**, at load 1.5–3, Safety Interlock and Transmission, Pyro and Arc, 2 × 20 s. High frames over 20 ms:

  | Room and rig | Base | Final |
  |---|---:|---:|
  | Safety Interlock, Pyro | 1.81% | 0.96% |
  | Safety Interlock, Arc | 1.74% | 0.92% |
  | Transmission, Pyro | 1.24% | 1.12% |
  | Transmission, Arc | 1.26% | 0.85% |

  The final median adaptive scale was 0.825–0.95. Low was unchanged at 0.2–0.7%. Resident programs on Low were 377 in Safety, 368 in Transmission and 373 in Manual Control; the budget is 400, and Manual Control was 459 on the base. On High they were 166–172.
- **Measured, not assumed.** The first combined head pinned High at the 0.75 scale floor, reaching 5.3% over 20 ms in one trial. Ablation located the cost in the arena key and the per-fragment facing shaders. PERF44 moved static fixture shading to vertices and restored the budget.
- **Room preparation (`bench:rooms`).** Manual Control prepares in 0.84 s on High and 1.06 s on Low (it was 3.5–3.7 s). Native campaign holds peaked at 2.76 s.
- **Native desktop campaigns** at `873661e9`: Breacher 1729, Arc 2718 and Story/novice Cryo 1729 each cleared 20/20 with zero deaths, runtime errors and stalls. Review of the 60 mid-room screenshots found no confirmed actor sinking and no dressing hiding an actor.
- **Capture guards.** All accepted frames had zero marine-bounds, HUD-clearance, hero-scale and room-AABB trips on both builds. The minimum hero reference height was 100 px. The maximum view outside the room AABB was 9.43%, against the 18% bound. The authored-hull exterior peaked at 19.84% in Communal Atrium's High fight on both builds; it is a diagnostic, not the enforced bound. One kiting fixture trips a world-warning crop in Manual Control (the overhead sign is 4.2 px above the viewport). It trips identically on the base, on the gameplay PR alone and on the final head, so it is pre-existing.

## Limitations

- **Weakest rooms:**
  - Infested Workshop: the spawn view is still mostly open floor, because the floor has no colliders to dress.
  - Shielding Gate's centre: the gate's endpoints don't read as one mechanism.
  - Breached Loading Bay: the calm centre view crops most of the loader.
  - Crew Checkpoint: the old inspection wreck competes with the new scanner axis.
  - Diagnostic Gallery, Safety Interlock, Containment Annulus and Overload Floor improved mostly at their edges.
- Creatures in Manual Control's unlit upper lane are hard to separate in the heaviest fight, on both revisions.
- **Awakening Bay loading on Low.** One `bench:rooms` sweep measured a 12 s first entry on Low; the gameplay lead's later sweep measured 2.79 s, so it is not consistently reproduced. GP-LOAD2 (`1ee54da0`, on top of this head) restores reflection-program retention on High only, bounded and released on a tier switch, context loss and dispose. High median preparation went from 1,121 to 868 ms (sequential); Low stays at a peak of 377 programs; High frames over 20 ms are 0.61% in Safety Interlock and 0.63% in Transmission. The legacy Reactor Vault exceeds the 3 s guard on both builds, so that is pre-existing.
- **Load-sensitive timing.** The frame bench is valid only below load 4. All timing claims are CPU and GPU submission on this machine, not certified hardware frame rates.
