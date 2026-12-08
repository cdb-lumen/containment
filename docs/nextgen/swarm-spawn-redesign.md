# Swarm spawn redesign (2026-12-07)

Owner request: "way more units on the map; gameplay is slow and boring — think about what must change so it stays playable."

## Diagnosis (measured + read, see R&D phase 1)

- Bot baseline: ~32 kills/min, rooms 40–85 s, 6–15 enemies alive at most, bot rarely threatened.
- Stop-and-go: every beat waits for **zero alive**, then a 2.5 s lull.
- Big groups were *shrunk*: groups of 4+ divided by family-scale² with HP re-inflated (9 crawlers → 6 tankier ones).
- Only ~2–3 enemies may attack at once (`meleeTokens` 2, `windups` 2, 3–4 berths); the rest orbit one ring.
- Player kills ~1–3 crawlers/s; ammo reserves are tiny; crawler is 42 hp.

Adding bodies alone would only add more enemies idling on the ring and more 3-hit crawlers to grind.

## Design pillars

1. **Fodder vs threats.** Ordinary crawler *screen* groups become **fodder**: ~17 hp (1–2 hits), half bite damage, small credit/drop rewards, rendered slightly smaller. Authored threats (brute, stalker, spitter, carrier, guardians, lessons, priorities) keep counts, tokens and telegraphs. Bodies scale ~3×, total HP ~1.5×.
2. **Continuous stream.** Beats overlap: the next beat starts once ≤ `OVERLAP_ALIVE[act]` remain (hard-gated grammars — finale, siege, consequence, guardian/priority, lessons, tutorial room — keep the full clear). Lulls shrink (×0.4, 700 ms when overlapping). Every beat after the first gets a **fodder surge** washing in from two breaches.
3. **More pressure, bounded damage.** More melee tokens / windups / berths so the crowd actually presses; fodder costs ¼ token. Fairness valves: lower fodder damage, longer global hurt cooldown (.22 → .30 s), keep escape wedge, keep telegraphs, keep heavy limit 1.
4. **Player can cut through a crowd.** Rifle/pistol pierce 2, more rifle reserve, more ammo drops, larger boon event budget.
5. **Perf headroom.** Actor pool keeps more free rigs (no mid-fight rebuilds), per-tick caches instead of O(n²) scans, numeric spatial hash, adaptive separation iterations.

## Targets (standard)

| Act (rooms) | Alive cap | Total/room | Kills/min |
|---|---|---|---|
| I (0–3) | 18 | 15–40 | 50–70 |
| II (4–9) | 30 | 50–90 | 80–110 |
| III (10–14) | 40 | 80–130 | 100–130 |
| Final (15–19) | 50 | 110–170 | 110–150 |

All numbers live in `src/game/waves/swarmTuning.ts`.

## Contract between modules

- `EncounterSpawn.fodder?: true` (director → game).
- `EnemySpawnOptions.fodder?: boolean` (game → enemy system).
- `EnemySnapshot.fodder?: true` (enemy system → renderer/UI/director token accounting).
- Fodder applies only to `crawler`. Any transform that changes a request's `enemyId` must drop `fodder`.

## Preserved

Determinism (seeded, no clocks), checkpoint format (no new saved fields), no-retreat rule, authored lessons and room-0 tutorial, guardian reserve hold, DOM hooks, corpse/ragdoll caps.

## Tuning outcome (render-free bot sim, 4 rigs × 3 seeds, standard)

| | Baseline | Swarm |
|---|---|---|
| Kills/min (median) | 32 | 109 |
| Campaign completions | 5/6 (breacher, arc) | 11/12 (all rigs; breacher+arc 6/6) |
| Room length | 38–84 s | 31–74 s |

Fodder counts scale from the authored group count by act only (not stacked on late-wave multipliers), so late rooms plan ~100–140 bodies, not ~200. A first pass that stacked them and used 4 melee tokens killed 10 of 12 bot runs; the shipped values (fodder bite ×.35, 3 standard melee tokens, swarm siphon +3 armour per 5 fodder kills) restored survivability.
