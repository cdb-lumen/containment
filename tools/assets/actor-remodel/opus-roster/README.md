# Opus roster candidates

Original Blender-run generators for the remaining playable designs, built to the
shared brief in `../README.md` with the selected exemplars (Astra Matron for
material and anatomy language, Opus marine for edge-wear scale and hard/soft
surface logic). Each family is an independent candidate GLB.

## Rebuild

From the repository root (Blender 5.3; its bundled Python supplies numpy):

```sh
blender -b --python-exit-code 1 -P tools/assets/actor-remodel/opus-roster/build.py -- crawler
# review sheets on the native M10 clips, single-sided like the runtime
blender -b -t 3 -P tools/assets/actor-remodel/opus-roster/review.py -- \
    tools/assets/actor-remodel/opus-roster/out/crawler.glb crawler out/dir --rank elite --sheet sheet.png
# integration (not run by this candidate): pack over the legacy asset name
node tools/assets/i11-models/optimize.mjs --actor=dretch --input=tools/assets/actor-remodel/opus-roster/out/crawler.glb
```

`build.py -- <family>` writes `out/<family>.glb` (the production candidate),
`out/<family>-review.glb` (identical plus the native M10 clips merged, for
Blender pose sheets such as `../pose_review.py`; regenerated, not committed)
and `out/<family>.json` (triangles, vertices, sockets and runtime-equivalent
fit numbers). `review/<family>-<rank>.jpg` are the author's single-sided
Cycles sheets: portrait, idle, mid-stride, strike contact, rear three-quarter
stride, side windup and side strike, all on the native M10 clips at the
runtime fit.

## Roster at a glance

| Design | Raw GLB | Integration name | Ranks (triangles) | Low | Sockets |
| --- | --- | --- | --- | --- | --- |
| Swarm crawler | `out/crawler.glb` | `dretch` | base 8,726 · elite 9,782 | 3,968 · 4,348 | attack(+elite), prow, tail |
| Stalker | `out/stalker.glb` | `basilisk` | base 10,070 · elite 10,990 | 4,956 · 5,296 | attack(+elite), tail |
| Spitter | `out/spitter.glb` | `marauder` | base 10,776 · elite 11,493 | 5,397 · 5,625 | attack (bore) |
| Brood carrier | `out/carrier.glb` | `dragoon` | base 11,086 · elite 11,500 | 5,486 · 5,702 | attack, brood, prow |
| Brute | `out/brute.glb` | `tyrant` | base 10,184 · elite 10,653 | 4,190 · 4,330 | club, attack(+elite), prow |
| Warden | `out/brute.glb` | `tyrant` (`k11-brute-boss`) | boss 14,491 | — | ram, attack/club via elite |
| Brood pod | `out/brood-pod.glb` | own asset (rigged) | 4,728 | 2,068 | hatch |

Every rank is one opaque skinned primitive (one draw). `review/*.jpg` are the
author's single-sided Cycles sheets at the runtime fit on the native clips;
`review.py`, `pod_review.py` and `fitcheck.py` reproduce them and the contact
checks. `bonemap.py` prints the per-bone posed regions of any contract skin
(used to read the legacy skins' bone usage before authoring).

## Shared contract

- **Skeleton and motion.** Each regular family keeps its retained K11 contract
  (`tools/assets/k11-creatures/contracts/<asset>.glb`): nodes, joint order,
  inverse binds and legacy clips are copied byte for byte. No new clips are
  authored; the renderer keeps sampling the native M10 pack
  (`public/assets/models/motion/<family>-motion.glb`) by bone name, so native
  windup/strike/recovery clocks, elite windup scaling, deaths and reactions
  are unchanged.
- **Authoring frame.** Geometry is authored around the native `m10-idle` pose
  at 0.5 s (the runtime's footprint sample) in the contract's source frame
  (X forward, Y lateral, Z up, skeleton units) and inverse-skinned into the
  bind pose (`export.py`). Contacts are solved so each foot's lowest point over
  `m10-idle`, `stand`, `m10-run` and `m10-waiting` touches the deck.
- **Proportion.** `k11Aspect` is 1.0: the skins keep the skeleton's true
  proportions, so rotating shells and limbs never shear. Facing stays +X
  (the runtime's -90 degree root yaw is unchanged). The runtime centres on the
  base rank's `stand` bounding box and fits the `m10-idle` radial footprint to
  0.94 x the native body radius; `out/<family>.json` reports both.
- **Ranks and draws.** `k11-<family>-base`, `k11-<family>-elite` (and
  `k11-brute-boss` for the Warden) are complete skins on one skeleton, one
  material and one primitive each: one visible skinned draw. Optional Low
  ranks `k11-<family>-<rank>__lod_low` (perf13 extras) are the same anatomy
  regenerated at 0.55 x ring/sample resolution, not decimated.
- **Material.** One opaque, single-sided glTF metallic-roughness material
  (`authoredActorFinish`, `k11Original`): linear vertex albedo (`COLOR_0`)
  and an 8x1 finish strip addressed by `TEXCOORD_0` with NEAREST sampling:
  petrol ceramic (0.31 rough), wine membrane, warm ivory horn, amber
  photophore (emissive), worn bronze margin (0.46 metal), dark tendon, muted
  inner glow and wet gloss. Every closed part is wound outward (checked by
  signed volume) and the review renderer shows back faces as holes.
- **Sockets.** Named nodes parented to the animated bones:
  `socket_attack`, `socket_club`, `socket_ram`, `socket_brood`, `socket_prow`,
  `socket_tail`, plus `_elite` variants where an elite tip moved.
- **Licenses.** Generators, geometry, vertex finish and sockets: repository
  MIT. Retained skeletons and legacy clips (and the separately loaded M10
  motion) keep their Unvanquished CC BY-SA 4.0 attribution
  (`public/asset-credits.html`, `public/assets/models/motion/CREDITS.md`);
  the GLB `asset.copyright` states both. No third-party mesh or texture.

## Families

### Swarm crawler (`crawler.py`, asset `dretch`)

A low petrol wedge: faceted head shield with a median keel and an ivory
rostrum naming the heading, two amber photophore pairs under brow ridges, a
thoracic shield and pleural flanges over six arched legs (wine coxae and
knees, keeled femora, dark shanks, ivory tarsal blades) leaving open deck
under a ribbed wine belly. The narrow rear is four overlapping tergites with
wear on their trailing lips and a hooked ivory tail spine. Elite: forward-swept
brow horns, serrated larger sickles, a third eye pair, dorsal hooks on the
tergites and paler worn margins.

Native motion read: the M10 bite drops the head to the deck while the left
mandible (`antenna_left0`) scythes across the mouth and the abdomen (`tail`)
arcs over the back; the narrow segmented rear reads as a whip in that arc.

| Node | Triangles | Vertices |
| --- | ---: | ---: |
| k11-crawler-base | 8,726 | 4,544 |
| k11-crawler-elite | 9,782 | 5,147 |
| k11-crawler-base__lod_low | 3,968 | 2,143 |
| k11-crawler-elite__lod_low | 4,348 | 2,392 |

Sockets: `socket_attack` = left sickle tip on `antenna_left0` (centre front
at strike contact), `socket_attack_elite` (longer elite sickle),
`socket_prow` = rostrum on `chest`, `socket_tail` = tail spine on `tail`.
Fit: stand centre x = -0.049 units (legacy +0.056; the new centre sits on
the centre of the six foot contacts), idle radial 0.971 units, 0.529 m per
unit at the native 0.547 m radius, idle height 0.37 m (a low wedge).
Native timings used unchanged: windup 320 ms (elite x0.95), strike 70 ms,
recovery 280 ms (elite x0.85).

### Stalker (`stalker.py`, asset `basilisk`)

A lean raptorial hunter. One long waisted dorsal shield with a keel and
pleurae runs to a prothoracic saddle where the forelimbs hang; a plated neck
rises to a faceted wedge head with large amber eye pairs, a wine jaw and short
ivory mandibles. Each forelimb is a keeled femur down to a membrane elbow, a
tibia up to the wrist and a long flat ivory scythe with a serrated inner edge,
folded back along the limb at idle. The arched wasp abdomen is five
telescoping petrol rings with worn trailing lips over a wine core, ending in
a hanging ivory sting. Four long walking legs keep the native high knees
(coxa, femur rising to the knee, tibia, tarsus, ivory claw). Elite: crested
hood behind the eyes, longer scythes with a second row of teeth and a
forward spur, a third eye pair, keeled tergites with dorsal hooks and
paler margins.

Native motion read: the M10 windup drops the head and tucks the forelimbs;
the strike swings each `claw` bone forward from the wrist, so the folded
scythe unfolds to about 1.95 units ahead of the root, down the line of the
lunge, and `arm_up`/`arm_mid` carry it back through recovery.

| Node | Triangles | Vertices |
| --- | ---: | ---: |
| k11-stalker-base | 10,070 | 5,287 |
| k11-stalker-elite | 10,990 | 5,814 |
| k11-stalker-base__lod_low | 4,956 | 2,714 |
| k11-stalker-elite__lod_low | 5,296 | 2,937 |

Sockets: `socket_attack` = right scythe tip on `claw.R` (the native strike
bone), `socket_attack_elite` (longer elite scythe), `socket_tail` = sting tip
on `sting`. Fit: stand centre (-0.060, 0.049) units (legacy (0.376, -0.063),
which its wide swept blades pulled forward; the new centre is that of the
four foot contacts), idle radial 2.162 units, 0.277 m per unit at the native
0.6375 m radius, idle height 0.61 m. Native timings unchanged: windup 460 ms,
strike 90 ms, recovery 650 ms (elite x0.95 / x0.85).

### Spitter (`spitter.py`, asset `marauder`)

A double-kneed strider built around its weapon. A forward bore on the `jaw`
bone has a worn petrol barrel, an ivory bell lip flanked by ivory baffles and
a dark throat that deepens into an inner glow; three amber photophores per
side sit in a vertical row on the keeled skull. Under the neck hangs a
ribbed amethyst throat reservoir, banded by thin bronze-edged straps and
blended across `spine2`, `neck`, `head` and `jaw`, so it squeezes in the
native windup (head tucked low) and stretches when the head thrusts in the
strike. A pair of glowing dorsal ducts runs from the reservoir over the neck
into the bore, so the connection reads from overhead, and a third duct feeds
the bore from below. The trunk and rear abdomen carry overlapping keeled
shields with worn trailing lips over wine undersides. All limbs follow the
native W-shaped chains: a low coxal knee, a high spiked knee and a long shank
to an ivory tarsal claw; the forelimbs arch over the face and end in heavy
ivory hooks, which the native strike drives forward to the deck. Elite:
larger reservoir with a fourth strap, a second pair of brow baffles, a row of
swept ivory dorsal spines over abdomen and trunk, spurs on both knees and
paler margins.

Native motion read: `socket_attack` is the bore centre on `jaw`, which the
renderer aims through `neck` for ranged spit. The native `m10-windup` lowers
the head and jaw joints to the deck (the jaw joint itself reaches -0.5 units
and the bore's lowest point -1.9 units, legacy -3.4); the skin follows the
native clip and does not alter it.

| Node | Triangles | Vertices |
| --- | ---: | ---: |
| k11-spitter-base | 10,776 | 5,716 |
| k11-spitter-elite | 11,493 | 6,124 |
| k11-spitter-base__lod_low | 5,397 | 2,998 |
| k11-spitter-elite__lod_low | 5,625 | 3,147 |

Sockets: `socket_attack` = bore centre on `jaw` (both ranks). Fit: stand
centre (0.689, 0.072) units (legacy (0.898, 0.006)), idle radial 5.884 units
(legacy 6.241), 0.112 m per unit at the native 0.703 m radius, idle height
0.49 m. Feet are solved to the deck over idle/stand/run/waiting with the
nearly horizontal tarsi aimed down-forward. Native timings unchanged: melee
windup 400 ms, strike 90 ms, recovery 420 ms (elite x0.95 / x0.85); spit
cadence is native.

### Brood carrier (`carrier.py`, asset `dragoon`)

A six-legged porter whose swollen brood chamber hangs low between the rear
legs, behind a compact domed thorax. The chamber is a wet, ribbed amethyst
ovoid crossed by four short petrol ribs over its upper two thirds (the Matron
carries six long scutes over a far larger sac), with a keeled cap where it
meets the waist; it rides `tail`, so the native brood cast rears it over the
back and drives it forward and down between the legs at release. Behind it a
tapered wine ovipositor with three petrol collars (`tail.001`, `tip`) ends in
paired ivory valves. The thorax carries three overlapping keeled shields and
four pleurae; the broad head has a notched keeled shield, three amber eyes
per side, spreading upper mandibles with ivory hooks and hanging lower
mandibles framing the mouth's cone. Raised forelimbs (`upper_arm` chain)
drop heavy ivory hooks with inner teeth to the deck ahead. Six double-kneed
legs follow the native chains to ivory claws, spurred at the high knee.
Elite: a larger chamber with two glowing brood vents between the ribs and a
crest of hooks along the ribs, a median fourth eye, longer mandible hooks and
more hook teeth, paler margins.

Native motion read: `m10-brood` rears the chamber (0-0.3 s) and drives it
down between the legs (0.6 s); the strike lunges the head and swings the
right hook (`claw.R`) out to about 13 units ahead.

| Node | Triangles | Vertices |
| --- | ---: | ---: |
| k11-carrier-base | 11,086 | 5,906 |
| k11-carrier-elite | 11,500 | 6,143 |
| k11-carrier-base__lod_low | 5,486 | 3,080 |
| k11-carrier-elite__lod_low | 5,702 | 3,214 |

Sockets: `socket_attack` = right hook tip on `claw.R`, `socket_brood` =
between the ovipositor valves on `tip`, `socket_prow` = head front on `head`.
Fit: stand centre (0.131, -0.004) units (legacy (0.331, -0.043)), idle radial
9.303 units (legacy 10.645), 0.097 m per unit at the native 0.9625 m radius,
idle height 1.20 m. Native timings unchanged: windup 660 ms, strike 120 ms,
recovery 500 ms (elite x0.95 / x0.85); brood cast per the native 0.6 s clip.
No boss rank: the Matron ships as its own model.

### Brute (`brute.py`, asset `tyrant`, ranks base and elite)

A knuckle-walking heavy. Massive forequarters carry a keeled, overlapping
mantle; thick forelegs (`leg.front`, `foot.front`) end in heavy petrol fists
whose four ivory knuckle claws and dark pads take the weight on the deck,
while smaller hoofed hind legs carry the plated hindquarters. Two clubs hang
from clear wine shoulder balls under keeled pauldrons: each is one rigid arc
on its fulcrum (`shoulder.r|l`, as the native M10 club swing poses them),
from upper arm through a plated club forearm to a knuckled head with ivory
spikes. The club heads hang about 2.2 units up at idle because the native run
lowers the shoulders by about 2; the chest front stays open so the right
wrist passes it as the club rises overhead in the windup and slams ahead in
the strike. A low head with a notched keeled brow, four amber eyes under the
brow ridge and a wine jaw with upturned ivory tusks. Elite: forward-swept brow
horns, a row of dorsal spines on the mantle, bigger spiked club heads with a
crowning spike, tusks and paler worn margins.

| Node | Triangles | Vertices |
| --- | ---: | ---: |
| k11-brute-base | 10,184 | 5,302 |
| k11-brute-elite | 10,653 | 5,568 |
| k11-brute-base__lod_low | 4,190 | 2,275 |
| k11-brute-elite__lod_low | 4,330 | 2,366 |

Sockets: `socket_club` and `socket_attack` = right club head tip on
`shoulder.r` (plus `_elite` for the larger elite club), `socket_prow` = brow
on `head`. Fit (authored at `m10-idle` 0 s, the symmetric frame; the 0.5 s
frame sways the head about 9.5 degrees): stand centre (0.346, 0.009) units,
idle radial 3.471 units, 0.363 m per unit at the regular brute's native
1.341 m body radius, idle height 2.08 m (elite 2.29 m before its 1.3 rank
scale). Native timings unchanged: windup 700 ms, strike 120 ms, recovery 550 ms
(elite x0.95 / x0.85).

### Warden (`k11-brute-boss` in `out/brute.glb`)

Built on the brute body and the same material, with its own head, shield and
ram, reviewed separately (`review/warden-boss.jpg`, rendered with the runtime
recoil emulated by `review.py --warden`).

- **Frontal shield.** Two broad keeled crescent halves on the forequarters
  (chest-rigid) with ivory rims and spikes, wider than the body and parted
  for the neck, read from overhead as the guardian's front.
- **Load-bearing ram.** The long skull (`head`) ends in a heavy ivory ram
  boss with flanking spurs, marked as `_K11REGION.x`, so the runtime's
  `warden-ram` channel lights it while charging and stunned; the maw spill
  attaches to its leading vertex. Horns sweep back from the brow; two amber
  eye pairs sit under it. `socket_ram` is the ram face on `head`.
- **Recoil and exposed feature.** The lower jaw is authored closed on the
  runtime recoil hinge (bind (3.90, 0, 3.50); it is stored pre-rotated by -6
  degrees so the runtime's 6 degree rest closes it). At a wall the runtime
  opens it 76 degrees, exposing a glowing maw bed (`_K11REGION.x`). Along the
  nape, two parted plate rows reveal an ember core slot (`_K11REGION.x`): it
  flares with the stun glow and stays readable from overhead while the runtime
  turns the skull aside at the collar (bind (3.10, 0, 3.26)). The cervical
  sleeve is weighted `neck` -> `head` so it follows the runtime's chest-carried
  neck at full recoil.
- **Scale.** `k11RankScale` 3.5: legs and clubs fill about 0.89 of the 2 m
  guardian collider, the ram projects about 2.9 m ahead of the centre and the
  guardian stands about 3.2 m. Set it to 2.29 to keep the whole silhouette,
  ram included, inside the collider. The Warden resolves club sockets through
  the `_elite` suffix, so its clubs share the elite club size.

| Node | Triangles | Vertices |
| --- | ---: | ---: |
| k11-brute-boss | 14,491 | 7,540 |

No Low rank is authored for the single Warden.

### Brood pod (`pod.py`, own rigged asset)

```sh
blender -b --python-exit-code 1 -P tools/assets/actor-remodel/opus-roster/pod.py
blender -b -t 3 -P tools/assets/actor-remodel/opus-roster/pod_review.py -- \
    tools/assets/actor-remodel/opus-roster/out/brood-pod.glb sheet.jpg
```

An attached sac on a planted foot. A low petrol root plate with seven wine
tendrils ending in small ivory claws grips the deck. A ribbed amethyst bowl
holds a curled crawler under a glowing caul: a petrol wedge head shield,
ivory sickles and amber eyes, so the native swap to a live crawler continues
the read. Five keeled petrol calyx petals with bronze margins and plum
linings close over it in a bud, sealed at the crown by an ivory operculum
hinged to one petal. Glowing veins on the bowl show through the seams as the
calyx parts.

- **Frame and size.** glTF +Z forward, +Y up, metres, grounded (lowest point
  -0.003 m, the tendril claws), footprint radius 0.543 m against the native
  0.546875 m crawler radius; sealed height 0.95 m. Not a K11 contract skin:
  it carries its own skin and clip.
- **Rig (one skin, one draw).** `pod_root` (deck anchor) and `pod_foot` are
  never animated; `pod_bowl` scales from its base (the swelling);
  `pod_brood` rises 0.10 m at the opening; `pod_petal_0..4` hinge on the bowl
  rim (part, then peel). `socket_hatch` (on `pod_bowl`) marks the crown.
- **Clip `hatch`** (1.5 s, 30 fps, linear), sampled only from native pod time:
  `t = 1 - ratio` while sealed (ratio > 0.65, a slow breath);
  `t = 0.35 + 0.65 (0.65 - ratio) / (0.65 - 500 / podDurationMs)` while
  swelling (the bud grows 10 %, the petals part 8 degrees with three beats,
  the bowl swells 16 % and its veins show in the seams);
  `t = 1 + (500 - podRemainingMs) / 1000` in the final 500 ms (petals peel
  62 degrees, the operculum flips with petal 0, the brood rises). Keys: 0 s
  sealed, 0.35 s swelling (65 % remaining), 1.0 s opening (final 500 ms),
  1.5 s open; the crawler replaces the pod on the next native transition.
  The clip's `extras` restate the mapping. The root never leaves the deck.
- **Draws and Low.** `brood-pod` 4,728 triangles / 2,468 vertices;
  `brood-pod__lod_low` 2,068 triangles / 1,130 vertices (perf13 extras), same rig and clip.
- **Integration note.** The shipped renderer swaps `brood-pod` and
  `brood-pod-hatching` meshes and scales the root per stage; using this
  candidate means sampling `hatch` from `podRemainingMs`/`podDurationMs` as
  above instead (a renderer change outside this candidate). Validated by
  Blender's glTF importer and gltf-transform.
