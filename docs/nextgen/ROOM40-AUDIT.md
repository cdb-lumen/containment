# ROOM40 — story-room audit at the gameplay camera (2026-11-28)

Lead: Claude Opus (room polish). Base: `99cdf17b` (= wave 37 `cbdcffd7` plus docs). Source frames: `artifacts/nextgen/final28/` (`rooms/combat-calm-<room>.webp`, `twenty-native.png`, `twenty-arena-calm.png`), which were captured at that build.

## What fails across the route

1. **Light is painted, not cast.** Every arena has a hard-edged, see-through rectangle or trapezoid on the deck with no lamp above it. Walls, prop tops and actors around it stay flat (R33-C's main change, R33-A environments).
2. **Voids instead of architecture.** Large parts of the frame are black, featureless floor or out-of-bounds (Manual Control left half, Swarm Junction, Shielding Gate, Passenger Vault). Walkable and blocked areas look the same.
3. **Entrances and exits read as nothing.** There are no jambs, thresholds, door leaves or status lights, so the player cannot see where they came in or which way is out.
4. **Incidents read as debris piles.** Cut pipes, planks and crates scattered in mid-room (Coolant Plant, Communal Atrium, Armory, Freight Hold) look like loose clutter rather than a broken machine with a source and a spill path.
5. **Cover is ambiguous.** Small debris and chest-high colliders share the same value and outline.

## Priority (worst first)

| Room | Main failure |
|---|---|
| Manual Control Chamber (19) | half-frame void; a sourceless pale rectangle; no sense of a control room |
| Coolant Plant (13) | debris-pile incident, ruler-edged pool, no coolant source or plant equipment |
| Swarm Junction (16) | dark purple void; the junction and hatches do not show; lanes vs walls unreadable |
| Shielding Gate (17) | gate leaf and frame do not read as a big structure; empty dark deck |
| Passenger Vault (2), Residential Gallery (3), Diagnostic Gallery (11) | large empty dark decks, sourceless pools |
| Transmission Chamber (10) | the pool ends in a hard horizontal line (R33-A) |

Better already: Awakening Bay, Relay Racks, Overload Floor and Safety Interlock have a recognisable hero structure.

## Plan

- Representative pass on the four worst rooms. LIGHT40 builds every lit area from a visible source, starting from the unmerged LIGHT38 key light: a real key on High, a soft gradient on Low. DRESS40 adds identity, doors, lanes, hazard sources, cover and lived-in traces.
- The lead reviews in real combat. If the approach holds, it rolls out across the other story rooms.
- Bench and check both tiers before merging.
