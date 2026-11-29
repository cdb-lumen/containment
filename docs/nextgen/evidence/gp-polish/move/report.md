# Marine movement probe

The 92 native keyboard cases per build covered the ten default story rooms. The probe staged legal approach positions, held real movement keys on the production RAF loop, and recorded positions per RAF. Actual angles account for the InputController's vertical compensation. The native key combinations and available wall orientations determined the angles.

| Observation | Before | After |
| --- | ---: | ---: |
| Awakening Bay, 45° hull slide, peak toward the free tangent (ideal 155.6 px/s) | 0 | 155.6 |
| Communal Atrium, 13.4° hull slide, mean near the wall (ideal 50.9 px/s) | 7.8 | 50.9 |
| Communal Atrium, 43.9° hull slide, mean near the wall (ideal 152.5 px/s) | 139.4 | 152.5 |
| Communal Atrium, 64.6° hull slide, mean near the wall (ideal 198.8 px/s) | 154.4 | 165.1 |
| Overload Floor, 41.2° hull slide, mean near the wall (ideal 144.9 px/s) | 0 | 144.9 |
| Overload Floor, 20.6° void-edge slide, mean near the edge (ideal 77.2 px/s) | 0 | 77.2 |
| Overload Floor, 69.4° void-edge slide, mean near the edge (ideal 206.0 px/s) | 41.2 | 206.0 |
| Rounded prop approaches that deflected more than 1 px sideways | 0/10 | 7/10 |
| Largest residual gap on a straight wall or prop face | 2.667 px | 0.000814 px |
| Largest residual gap after the Shift probe | 2.667 px | 0.000407 px |
| Clear room spawns | 10/10 | 10/10 |

The most noticeable problems were stops on angled hulls, snags on exposed prop corners, then the smaller stand-off at straight contacts and dash stops. The steep Atrium measurement had one usable after interval on a short segment. Overload Floor had 10 and 8 zero-motion intervals at its 20.6° and 69.4° void approaches before the fix, and zero afterward. Awakening Bay's remaining zero-motion samples came after the marine reached the adjoining wall. In three of the ten nominal corner probes, live furnishing projections put flat faces across the approach in Awakening Bay, Breached Loading Bay, and Safety Interlock Station. A straight push into those faces correctly stopped.

The after build recorded 1,308 static-clear position samples and consumed a dash charge in all ten Shift probes. A held movement key was cleared across fixture loading in both builds. A new press moved the marine in all ten baseline rooms and nine after rooms. The Service Shaft Landing after recording saw no movement on that first press. A direct simulation replay from that spawn moved 22 px east over six clear steps. A separate native recheck confirmed that holding D through loading left the marine at x=170 and a fresh quarter-second press moved to x=225 with no browser errors.

The Awakening Bay release footprint stops the 16 px collision radius at x=196 at y=440. The repro point (197,440) leaves 1 px of clearance. The depth-test-disabled locator ring reaches 21.12 px, so its edge visually overlaps the bed at that point. No room-data change is proposed.

Probe scenes use staged starts and ordinary live inputs. The Queen is outside the ten-room showcase. A separate simulation inspection verified that dash stopped at a 108 px combined radius against a Queen-sized solid, and that an embedded marine could move out.

The requested every-frame Breacher run reached its one-hour wall limit in Diagnostic Gallery, after ten rooms cleared, with zero errors and two greater-than-five-second room-loading flags (Passenger Vault and Residential Gallery). The native fast-render continuation resumed the organically earned Transmission Chamber checkpoint and reached the ending with twenty clears and zero errors. Its exit code was 1 because the report inherited the two room-loading flags. Neither report recorded a movement stall.

The completed fast-render baseline on the original production assets cleared six rooms with zero errors or defects. Its asset hashes match the original every-frame baseline, which was stopped after one clear and had already flagged a Passenger Vault loading delay. The after campaign cleared the same first six rooms with no movement stalls. The completed baseline used fast rendering, so its loading timings are a separate observation.
