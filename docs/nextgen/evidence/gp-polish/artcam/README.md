# GP-ARTCAM camera verdict

**OK to integrate from the camera side.** Across 10,560 fixed steps per build, every sampled pose met the hero-scale floor, stayed clear of the HUD panels and remained fully inside the viewport. There was no emergency pullback. The remodel changes silhouette height appreciably in some poses.

| Metric at 1280×720 | Baseline A | Remodel B |
|---|---:|---:|
| Minimum drawn height, px | 74.65 | 75.96 |
| Fifth-percentile drawn height, px | 99.20 | 94.40 |
| Minimum reference height, px | 66.67 | 66.67 |
| Minimum HUD panel clearance, px | 16.002 | 16.001 |
| Minimum viewport edge clearance, px | 16.000 | 16.000 |
| Minimum HUD-safe rectangle clearance, px | 8.000 | 8.001 |
| Frames with HUD overlap / viewport exit / emergency pullback | 0 / 0 / 0 | 0 / 0 / 0 |
| Zoom range | 1.046–1.346 | 1.046–1.346 |
| Stationary camera travel, m | 418.664 | 452.974 |
| Stationary camera reversals | 558 | 599 |
| Stationary zoom travel | 8.720 | 8.839 |

The smallest B pose was Breacher dashing in Armory, frame 465, at 75.96 px against a 66.67 px floor. The largest aligned height drop was Arc moving toward the bottom of the screen with S in Awakening Bay, frame 288, from 171.12 to 111.54 px. Arc moving right in Infested Workshop, frame 144, went from 160.98 to 109.83 px. Arc during the toward-camera firing sequence in Awakening Bay ranged from 140.68–150.54 px in A and 135.73–144.69 px in B. These are screen projections from the input sequence and the live camera placement.

Stationary camera travel increased 8.2% and reversals increased 7.3%. Stationary zoom travel increased 1.4%. Mean paired zoom changed by +0.0027. The largest aligned zoom difference was −0.1603 at Pyro frame 646 during enemy approach in Infested Workshop, from 1.2787 to 1.1184. The moving opponents and aim changes in the fixture contribute to these differences, so the totals do not isolate silhouette-driven breathing.

See [per-room and per-rig tables](tables.md), [methodology](methodology.md), [baseline frames](A-1.json) and [remodel frames](B-1.json).

## Desktop captures

| Scenario | A | B |
|---|---|---|
| `combat-kiting:infested-workshop` | 8/8 frames passed | 8/8 frames passed |
| `combat-kiting:armory` | 8/8 frames passed | 8/8 frames passed |
| `i2-kiting-high:armory` | Live encounter visibility guard failed before capture, 4 visible of 8 remaining | Same guard failed before capture, 4 visible of 9 remaining |

Both completed bursts passed the full-body usable viewport, HUD overlap, reference hero scale and room AABB guards, along with their scenario guards. I inspected all four contact sheets at native sheet size and with 480×270 cells. The live Armory scenario stopped during setup after approximately three seconds of live Arc gameplay. Post-failure evidence in both builds shows the marine fully in frame, a 100 px reference height and no HUD overlap. Neither live run reached the capture framing assertions.

[Baseline capture manifest](capture-A/manifest-summary.json) · [Remodel capture manifest](capture-B/manifest-summary.json)

[Baseline Armory sheet](capture-A/combat-kiting-armory-sprite.png) · [Remodel Armory sheet](capture-B/combat-kiting-armory-sprite.png)

[Baseline Workshop sheet](capture-A/combat-kiting-infested-workshop-sprite.png) · [Remodel Workshop sheet](capture-B/combat-kiting-infested-workshop-sprite.png)
