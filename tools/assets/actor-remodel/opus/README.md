# Opus candidates: Brood Matron and salvage marine

Independent interpretation of `../README.md`. Everything here (geometry, rigs, Matron motion, colour,
palette textures and generating code) is original repository-MIT work. Blender 5.3 only, no add-ons,
no external downloads. Review renders go to `artifacts/actor-remodel/opus/` (gitignored).

- `kit.py`: shared analytic geometry kit (Catmull-Rom sweeps, lat/long ellipsoids, thick convex
  shells with rolled rims and sunk growth grooves), palette material, Cycles AO bake to vertex
  colours, armature/keyframe writer and review helpers.
- `matron.py` -> `matron.glb`; `marine.py` (+ `marine_review.py`) -> `marine.glb`.

Both actors use one material: base colour is `COLOR_0` (painted zone colour multiplied by baked AO),
roughness/metalness come from a 16x16 `metallicRoughnessTexture` palette and emission from a 16x16
`emissiveTexture` palette, both addressed by flat `TEXCOORD_0` (one texel cell per zone, constant
per face, nearest sampling). There is no normal map and no node graph beyond glTF PBR. Bevels,
rims, grooves and joint flanges are geometry.

## Brood Matron (`matron.glb`)

Rebuild: `blender -b -P tools/assets/actor-remodel/opus/matron.py` (add `-- --review` for studio,
rear three-quarter, side and game-angle renders of idle, mid-stride, cast, release, bite and death).

Design: a low petrol cephalothorax under three shingled mantle shields (each rear edge rides over the
next band, bronze worn margins, two growth grooves); a compact ivory-faced head with swept horns,
three pairs of small amber ocelli in dark sockets, heavy serrated sickle mandibles and short palps;
a gravid amethyst sac hanging below seven petrol hoops with shingled dorsal scutes and bronze
spiracle collars; the brood vent (weapon end) is a bronze trumpet lip with a wine dome and five
ivory hooks, readable from the rear three-quarter view. Eight planted legs: bronze-ringed coxa,
keeled femur with a wine flexor tendon and two worn growth ridges, a flange that hoods the knee
membrane with a short swept spur, a long tapered tibia with worn ridges below the knee, ivory
tarsal claw.

Contract (glTF):

- Units metres, +Y up, front +Z (mandible tips at z = +2.04), ground at y = 0 (claw tips -1 mm).
  Origin = centre of the planted-leg ring. Rest/idle extents: x +-1.82, y 0 .. 2.01 (horn tips),
  z -2.35 (vent hooks) .. +2.04.
- Footprint: the eight planted claw tips lie at 1.86-2.02 m from the origin (mean 1.92 m). Uniform
  fit to the native radius 46/32 = 1.4375 m: 0.749 by the mean claw ring, 0.61 by the widest idle
  extent (vent hooks, 2.35 m). Proportions are authored for a uniform scale only.
- Scene: `matron_rig` (armature node) -> joint `root` (at origin) -> ... ; one skinned mesh
  `matron_body`. 43 joints: `root`, `body`, `head`, `mandible_L/R`, `palp_L/R`, `abdomen_1/2/3`,
  `vent`, and per leg `coxa_/femur_/tibia_/tarsus_{1..4}_{L,R}` (1 = front, L = the animal's left,
  +X). Four influences per vertex.
- Mesh: one primitive, 20,250 triangles, 11,346 vertices, one material `matron` (one draw).
  Attributes POSITION, NORMAL, TEXCOORD_0, COLOR_0, JOINTS_0, WEIGHTS_0 and `_VENT` (float 0..1:
  vent dome/trumpet 1, spiracle slits 0.6) for an integration-driven brood-vent glow.
  Not double-sided. Emission: amber photophores only, `KHR_materials_emissive_strength` 4.
- Sockets (plain nodes under joints; use position only):
  `jaw_socket` under `head`, between the mandible tips (rest 0, 0.73, 2.00);
  `brood_socket` under `vent`, at the vent mouth (rest 0, 0.95, -2.04);
  `crown_socket` under `head`, above the horns (rest 0, 1.80, 1.05) for indicators.
- Actions, in place (root never moves), 50 fps samples, linear:
  - `idle` 2.4 s loop: breathing sac, head scan, mandible flicker, front-left claw tap.
  - `walk` 0.8 s loop: alternating tetrapod gait with a rear-to-front ripple, duty 0.5, feet slide
    back at 2.375 m/s (76 native units/s); suggested timeScale = ground speed / 2.375.
  - `attack` 1.0 s brood cast: brace 0-0.18, rear and gather 0.10-0.65 (abdomen lifts 0.46 rad,
    vent curls down, front legs raised 0.18-0.80), sac pumps at about 0.39 and 0.60 s, heave and vent
    burst 0.80 -> 1.00; the release peak is the last frame (t = 1.0 s = native pod spawn). Crossfade
    about 0.2 s back to idle/walk.
  - `bite` 1.28 s, native melee profile: wind-up 0-0.66 (rear, mandibles open, front claws lift),
    strike 0.66-0.78 (0.30 m lunge, mandibles snap, contact 0.78), recovery to 1.28.
  - `death` 2.0 s: recoil 0-0.4, legs give and the body settles 0.22-0.92, leg curl 0.85-1.8,
    holds a grounded crouch (lowest vertex +19 mm).
  Lowest vertex over every clip >= -1 mm. Legs are solved per frame with an analytic two-bone IK
  and baked to joint TRS; the file has no constraints, drivers or helper objects.
- Budget: 20,250 triangles / 1 material / 1 draw / 43 joints (reference guardian ~21k,
  1 material). GLB 1.27 MB uncompressed (two 16x16 PNGs).
- No reused animation or third-party data.

## Salvage marine (`marine.glb`)

Rebuild: `blender -b -P tools/assets/actor-remodel/opus/marine.py` (add `-- --review [--hands]` for
rest, ready, stride and game-scale renders of all four rigs with the shipping weapons on
`tag_weapon`, posed with the shipping M10 clips; `--rigs=`, `--poses=`, `--views=` narrow it).

Design: one shared human base in a dark flexible pressure suit (corrugated at waist, elbows, knees
and neck) under broad bevelled ceramic plates in salvage off-white: a chest plate that wraps to the
flanks, two overlapping abdominal bands, back plate, gorget ring, belt with pouches, codpiece and
seat plate, tassets, rerebraces, elbow cops, flared vambraces, cuisses, big knee cops, keeled
greaves with calf plates, armoured gloves with knuckle guards and heavy boots (rubber sole, toe cap,
heel counter, ankle hinge discs, cuff ring). Every plate edge is a rolled bevel in a brighter worn
tone that catches deck light; the main plates carry one sunk panel groove; there is no small
all-over panelling or texture noise. Helmet: a low boxy dome with a jutting V brow peak over a
recessed smoked visor and a single cyan slit, split cheek guards around a metal rebreather chin, a
flat bright keel from the peak to the back (heading from above), and a flared neck guard with a
regulator block and twin amber lamps (the readable back). The right shoulder carries a neutral
pauldron; each rig adds the large accent pauldron on the leading (support, left) shoulder, so from
above weapon (right hand, dark), dominant shoulder (accent) and support hand (light glove plate on
the foregrip) separate.

Rigs (accent in a few large regions; shared helmet, boots, proportions, roughness and mark scale):

- Breacher (gold): largest pauldron, three lames and a raised impact ridge; breaching shield on the
  support forearm; twin gold hydraulic accumulators across the back on a dark cradle.
- Cryo (ice): pauldron with three radiator fins; twin dewars standing above the shoulders with
  accent upper thirds and cyan vent lamps; manifold; coolant line along the firing arm to a wrist
  cuff weighted wholly to `hand.R` (the runtime coolant-grip anchor).
- Pyro (orange): pauldron with a flared metal heat-shield flap; squat fuel drum low across the back
  with accent ends and band; two angled heat stacks with pilot glows.
- Arc (violet): pauldron with an insulator stack; capacitor mast with three accent induction rings
  rising past the helmet and a violet terminal glow; discharge cable down the support arm.

Contract:

- Exported with `tools/assets/k10-marine/contract.export_marine` onto the untouched
  `marine-contract.glb`: same 123 nodes, 122-joint skin, inverse binds, `tag_weapon`/`tag_head`/
  `tag_gear` sockets and the 17 legacy clips (Unvanquished-derived, CC BY-SA; separate notice). All
  M10 clips in `public/assets/models/motion/marine-motion.glb` drive it by bone name. Shipping
  weapons attach to `tag_weapon` unchanged.
- Same source frame as the shipping marine (Z-up skeleton units under the `IQE Z-up to glTF Y-up`
  root; design metres x 6.8). Rest mesh faces design +Y like the existing body.
- Meshes `k10-body` and `k10-rig-{breacher,cryo,pyro,arc}`: one shared material `opus-marine`
  (`k10Original` extras); body + selected rig = 2 draws, as now.
- Attributes POSITION, NORMAL, TEXCOORD_0 (+TEXCOORD_1 alias from the writer), COLOR_0, JOINTS_0,
  WEIGHTS_0 and `_RIG_PAINT` = 1 on the accent pauldron faces only (clavicle/upper-arm bones, so the
  runtime paints them with the rig colour and the player beacon finds the shoulder). Backpack and
  forearm accents are vertex colour with `_RIG_PAINT` 0, so the equipment rule leaves them alone.
- Integration notes (no runtime edits were made): head-bone vertices still receive the K12-tuned
  visor/cowl treatment in `ActorSurface` (crown darkening above skeleton z 12.9-13.3 and the cyan
  V band along x = -0.74 + 0.72|y|). This helmet's slit sits at design z ~1.89 and the brow peak edge
  at ~1.91; its crown above 1.956 m would be darkened by that rule, so retune or skip it for this
  candidate. There is no base-colour map (the `USE_MAP` hook is inert); colour comes from COLOR_0.
  `prepareMarinePaint` also paints every rig-skin vertex whose main bone is `upper_arm.*`: here that
  covers the accent lames (intended) and the short stretch of the Cryo coolant line and Arc cable
  that rides the upper arm (they would take the rig colour). Driving rig paint from `_RIG_PAINT`
  alone avoids that.
- Weighting: pressure suit by part-limited capsule envelopes (torso, arms, legs never share bones
  across limbs); every plate rigid on one bone, except the elbow cops (upper arm/forearm), knee cops
  (shin/thigh), tassets (thigh/hips) and boot cuffs. Pauldron caps are rigid on the clavicle and
  their lames rigid on the upper arm, so no plate collapses under linear blend skinning when the
  support arm crosses the chest.
- Budget: `k10-body` 20,738 triangles (11,462 vertices); rigs breacher 2,856, cryo 2,430, pyro
  2,240, arc 3,084; body + largest rig 23,822 (reference ~25k). One material, two draws. GLB
  3.25 MB uncompressed, of which 1.73 MB is the retained skeleton/clip payload. Body height 2.038 m
  (design), so the runtime's 2.05 fit is nearly 1:1; the Arc mast stands above the helmet and is
  excluded from that fit like the current rig kit.
- Review (gitignored) under `artifacts/actor-remodel/opus/marine/`: `sheet-figures.png` (rest,
  ready and stride, all rigs), `sheet-game.png` / `sheet-game-quarter.png` (gameplay-scale ortho at
  55 degrees, roughly 95 px tall per marine at 1080p, and the 1/4 downsample), `sheet-hands.png`
  (all five shipping weapons in their ready poses).
- Reused data: only the retained skeleton/inverse binds/legacy clips in `marine-contract.glb` and,
  for review renders only, the shipping M10 motion and weapon GLBs. No new animation is authored.

## Shipping marine

From the repository root, generate the selected source, append the retained low-detail index sets and pack both loader URLs. The staging directory holds intermediate geometry only.

```sh
blender -b --python-exit-code 1 -P tools/assets/actor-remodel/opus/marine.py
stage=artifacts/actor-remodel/opus/lod
mkdir -p "$stage/plain"
cp tools/assets/actor-remodel/opus/marine.glb "$stage/marine.glb"
cp "$stage/marine.glb" "$stage/plain/marine.glb"
K11_PACK_MODEL=marine node tools/assets/i11-models/lod.mjs --models="$stage" --out="$stage/receipt.json"
node tools/assets/i11-models/optimize.mjs --actor=marine --input="$stage/marine.glb"
```

The authored material flag preserves the helmet and rig colours in the renderer. The palette is intrinsic to the mesh. The shared weapon solver positions the support hand after the firing wrist and weapon pose are known.

The shipping generator orients mirrored plate patches against the modelled exterior normal and emits the helmet dome and ellipsoids with outward winding. This keeps the ceramic and optics visible under the single-sided game material. For the original comparison submission use `-- --candidate`. The shipping full-detail body and selected outfit use 22,978–23,822 triangles, or 9,913–10,385 with the shadow indices.
