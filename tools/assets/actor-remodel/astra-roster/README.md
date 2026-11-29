# Lacuna playable brood candidates

Build from the repository root with Blender 5.3. The sources share the Matron's original vertex-colour loft and four-finish palette helpers. A family build writes its raw GLB beside its source. The review tool attaches a temporary copy of the shipped M10 takes by joint name and renders the exported skin under the slice lighting.

```sh
blender -b -t 2 --python-exit-code 1 -P tools/assets/actor-remodel/astra-roster/build.py -- crawler
python3 tools/assets/actor-remodel/astra-roster/review.py crawler
python3 tools/assets/actor-remodel/astra-roster/review.py crawler --rank elite
```

Each regular family has two alternative single-primitive skins on its original unmodified K11 joint hierarchy. Both ranks share one opaque front-sided metallic-roughness material. The material extras include `k11Original` and `authoredActorFinish`. Linear vertex albedo and two embedded four-texel maps distinguish ceramic, flexible tissue, ivory and amber eyes. The K11 mesh coordinates retain source +X forward and source Z up. The retained skeleton and the renderer supply the glTF/game conversions, settled-idle deck origin and per-rank horizontal fit. Each socket is a glTF child of its named joint, transformed using that joint's original inverse bind.

All geometry, finish maps, markers and generator additions are original MIT work. The embedded legacy takes, joint hierarchy and inverse bind matrices retain the Unvanquished attribution and CC BY-SA terms in [the asset credits](../../../../public/asset-credits.html). Production uses the existing external [M10 motion packs and credits](../../../../public/assets/models/motion/CREDITS.md). M10 idle and run last 3.2 s and 0.633 s. The renderer samples `m10-windup`, `m10-strike` and `m10-recovery` (1 s, 0.167 s and 1 s) from the three native phase clocks. Elite windup and recovery have native multipliers of 0.95 and 0.85. All action effects use the existing simulation.

| Candidate | Raw surfaces and triangle counts | Native fit and contact |
| --- | --- | --- |
| Crawler | `crawler.glb` · `k11-crawler-base` 10,410 · `k11-crawler-elite` 11,206 | Dretch, aspect 1.10. Base radius 0.546875 m. Biting tip on `antenna_right0` at `socket_attack` and `socket_attack_elite`. `socket_prow` and `socket_tail` describe the shell axis. Native bite 320/70/280 ms. |

The crawler has swept elytra tapering aft from the pronotum and ivory shears hinged below the eye line. Its mature rank grows two raised pronotal blades. Review views use the native idle, a quarter-stride, 65% of strike and a rear three-quarter view late in stride.

### Stalker

`stalker.glb` supplies `k11-stalker-base` (10,082 triangles) and `k11-stalker-elite` (10,878) on the Basilisk contract, aspect 1.16, base radius 0.6375 m. The four legs support a narrow raised neck and hammer-shaped eye mask. A cambered sickle folds back past each elbow. The larger right sickle carries `socket_attack` on `claw.R`; the mature growth has a separate `socket_attack_elite`, thicker blade, lateral nuchal horns and enlarged shoulder flanges. Native line lunge 460/90/650 ms.

### Spitter

`spitter.glb` supplies `k11-spitter-base` (10,376 triangles) and `k11-spitter-elite` (11,084) on the Marauder contract, aspect 1.28, base radius 0.703125 m. The reservoir feeds a concertina gullet. Its pleats carry interpolated spine and neck weights, so the gland and nozzle remain connected during the reach. The jaw owns both the recessed aperture and its `socket_attack` marker, with a longer `socket_attack_elite` on the mature muzzle. Paired compressor crests distinguish the elite in rear view. Native melee cone 400/90/420 ms. The ranged windup and emission continue to use the native spitter presentation clock.

### Brood carrier

`carrier.glb` supplies `k11-carrier-base` (9,938 triangles) and `k11-carrier-elite` (10,938) on the Dragoon contract, aspect 1.24, base radius 0.825 m. Six folded weight-bearing legs support the chamber. Three paired short sling ribs travel with the underlying tail joints. Its terminal flaps have `socket_brood` on `tip`, and the right ventral claw carries `socket_attack` on `claw.R`. The elite has four lateral horned scutes. Native melee cone 660/120/500 ms. Existing `m10-brood` lasts 0.6 s.

### Brute

`brute.glb` supplies `k11-brute-base` (10,364 triangles) and `k11-brute-elite` (11,088) on the Tyrant contract, aspect 1.55. Base collision radius is 1.340625 m. The right three-knuckle hammer is the active end for both ranks, exposed through `socket_club` and `socket_attack` on `shoulder.r`. The M10 club arc drives this shoulder as a unit. The pectoral bridges the translating joint with graded weights. Raised horned shoulder caps identify the mature animal. Native hammer arc 700/120/550 ms.

### Warden

`warden.glb` contains the independent `k11-brute-boss` skin, 20,680 triangles in one opaque draw on the Tyrant contract. Its four planted limbs, flared frontal shield, keratin ram and hinged tooth arcade have their own geometry. The head carries `socket_ram` on the leading arris. The pressure fissures on that ram and the pressure pad inside the lower arcade carry the first channel of `_K11REGION`. The lower jaw carries `socket_attack`. Native radius 2.0 m, aspect 1.55, `k11RankScale` 2.3. Use the existing `m10-ram-load` (1.0 s), `m10-ram-charge` (0.5 s) and `m10-wall-stun` (0.1 s) under native playback. The paired cheek membranes bridge the jaw through recoil.

To install both Astra Tyrant designs in the same comparison, rebuild the combined raw file. This produces the three selectable skins, common bind, common material, `socket_club` and ordinary `socket_attack` on the right knuckle, plus `socket_ram` and `socket_attack_warden` on the boss. The standalone boss file keeps its unsuffixed jaw marker.

```sh
blender -b -t 2 --python-exit-code 1 -P tools/assets/actor-remodel/astra-roster/build.py -- brute --with-warden
# artifacts/nextgen/astra-roster/tyrant.glb
python3 tools/assets/actor-remodel/astra-roster/review.py warden
python3 tools/assets/actor-remodel/astra-roster/review.py warden --wall-stun
```

### Brood pod

`pod.glb` is a standalone original MIT asset. Its single opaque skinned primitive has 7,106 triangles and seven joints. The 286,024-byte file includes the material and one continuous non-looping 2.4 s action, `brood-hatch`. Place the root at the native pod centre, metre scale 1, glTF +Y up and +Z forward. The sealed foot radius is 0.546875 m. The root `socket_floor` stays at deck height. Five shell leaves turn out from independent basal hinges, revealing their flexible lining and a recessed siphon. The root and adhesion pads remain fixed through the clip.

| Native remaining time | Pose and clip time |
| --- | --- |
| Above 65% of the original duration | Sealed. Sample 0 s. The clip holds the sealed pose through 0.84 s. |
| 65% remaining through 500 ms remaining | Swelling. Map that interval linearly from 0.84 to 1.90 s. |
| Final 500 ms | Opening. Sample `2.4 - remainingMs / 1000` seconds. |
| Native hatch transition | Release the pod instance. The simulation owns the live crawler. |

On the default 2,400 ms schedule, clip time equals native elapsed time. Pause or seek directly with the native clock. The opening phase takes precedence when the remaining time reaches 500 ms. The GLB has no events. Reimported Blender views sample sealed, inflation, peak pressure, mid-opening, fully open and fully open from the rear. All six samples measured 0.546875 m to the farthest point on the deck plane and a floor minimum within 0.000001 m of zero.

```sh
blender -b -t 2 --python-exit-code 1 -P tools/assets/actor-remodel/astra-roster/pod.py
blender -b -t 2 --python-exit-code 1 -P tools/assets/actor-remodel/astra-roster/review_pod.py
```

The candidate review scripts discard backfaces in Cycles. All shipped materials use glTF front faces. The generative shell charts check their winding against an outward reference on the crown, including the reflected blade faces.

### Native integration observations

The Lacuna comparison build is `7840cd14` on the art branch. Ordinary full-detail and distance triangles are respectively 10,410 / 3,828 (Crawler), 10,082 / 3,424 (Stalker), 10,376 / 4,072 (Spitter), 9,938 / 5,104 (Carrier), and 10,364 / 5,690 (Brute). Each distance skin retains its full-detail vertices and weights and substitutes the shorter index set. Elite and guardian skins use their authored detail.

In native Relay Racks playback the Warden initially drove a forefoot 0.45 m through the deck during wall stun. The renderer now samples the heels and toes of the posed support limbs. At the captured calm, windup, charge, wall-stun and recovery frames the lowest points were 0, 0, −0.006, 0 and −0.009 m respectively. The same run observed the full charge and recovery cycle, zero post-ready shader programs, and zero browser errors. The regular Brute's contact solver uses its own knuckle pads. The deck and the simulation retain their original collision geometry. [Warden in the native encounter](../review/warden-lacuna-contact.webp).

The frozen 7840cd14 Armory benchmark ran a Breacher at each desktop quality preset with 25 native enemies, one 15-second observation and at least 10 simulated seconds per preset. Its peak draw and triangle counts were 233 / 352,527 on High and 215 / 337,624 on Low. The corresponding 99cdf17b control recorded 231 / 430,863 and 227 / 423,248. Both revisions completed both presets with zero combat program compilations. The candidate's measured p95 frame intervals were 92.1 ms and 75.1 ms on the shared host. Both exceeded the timing targets. The control and candidate ran at different host loads.

### Travel at native speed

The full-body run retains its M10 joint rotations. The desktop renderer advances its cycle by the distance travelled and accounts for elite size and the small per-actor scale variation. The fitted stride lengths in metres are 0.95 for Crawler, 0.76 for Stalker, 0.92 for Spitter, 1.66 for Carrier, 1.80 for Brute and 2.45 for Warden. These values came from the backward motion of the actual near-deck vertex on each foot during settled native locomotion.

For the five base skins at their catalog speeds, the median backward foot speeds were 4.67, 3.82, 2.41, 2.20 and 1.79 m/s respectively. The roots travelled at 4.69, 3.91, 2.44, 2.19 and 1.88 m/s. Warden's sampled rear feet returned at 2.01 m/s in the 1.88 m/s walk. The same run at two room-clock offsets 180 seconds apart produced the same Crawler leg rotations through acceleration and braking.
