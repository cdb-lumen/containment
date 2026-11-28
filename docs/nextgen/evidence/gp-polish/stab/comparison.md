# Desktop stability comparison

Baseline commit `99cdf17b`. The renderer change is `39864358`, and the playtest runner change is `38ab355c`.

| Scenario | Baseline | After |
|---|---|---|
| Context restore while a Low-tier preparation job is waiting on assets | Recovery enabled Continue after zero fresh preparation passes. | Recovery enabled Continue after one fresh preparation pass. Native movement worked after Resume. |
| Context loss during combat, pause, consecutive recovery and a room transition | Recovery exposed the acknowledgement and resumed play. | Same. Each completed combat recovery accepted fresh movement input. |
| Context loss at reward | Returned to the Diagnostic Gallery choice. | Same. |
| Reload during Awakening Bay combat | Continue returned to the saved starting boon and restored its health and build. Combat had 87 HP before the reload and the checkpoint had 100 HP. | Continue returned to the starting boon. |
| Reload at reward, route and shop | Returned to Diagnostic Gallery reward, Diagnostic Gallery route and Communal Atrium supply stop, respectively. | Same room, phase, health, rig, weapon and build at each saved boundary. |
| Production URL without query | Continue restored the route screen. | Same. |
| Desktop resize in combat, on transition and during context loss | The canvas matched the viewport at 1024×640, 1280×720, 1920×1080, 2560×1080 and 3440×1440. The marine stayed on screen. | Same, including the return to 1280×720. |
| High → Low → High through pause settings | Both selections applied during the active expedition. | Same. |
| Blur handler | Paused combat and accepted Resume. | Same. |
| Repeated restore observations | Restored-screen samples were 270 geometries and 142 textures across three consecutive recoveries. | 273–274 geometries and 143–145 textures across three recoveries. Live combat differed between runs. No increasing trend appeared across successive recoveries. |

The detailed browser recordings are in `before/results.json` and `after/results.json`, alongside the PNGs. The reward, route and supply stop use fixture arrival and the game's normal room-clear persistence path. The transition and tier race hold asset readiness to control when recovery overlaps pending work. Play uses Chromium desktop RAF with native mouse and keyboard input. No benchmark or hardware performance comparison was made.

Chromium reported the document as visible during tab switching and window minimization in this automation session. A simulated hidden-document event paused the expedition, and fresh movement and firing worked after Resume. In the final headed pass, fresh movement and firing also worked after Continue and the room readiness hold.

The initial Arc legacy playtest reloaded combat before any checkpoint existed and correctly found no Continue. This ended the runner's campaign at the title screen. The runner now waits for a saved boundary before interrupting combat or pause. The baseline report is archived in before/legacy-first-combat-report.json.

The exact Cryo playtest cleared all six rooms with all 14 checkpoint comparisons passing, zero errors and zero defects.

The exact Arc legacy rerun cleared all five rooms with all 12 checkpoint comparisons passing, zero errors and zero defects. The combat reload occurred in Forklift Loop and restored the saved Freight Crossing route.
