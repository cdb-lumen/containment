# V5 Salvage Marine

Original MIT geometry and finishes. The retained K10 contract provides the
same joints, inverse binds and animation clips under its separate CC BY-SA
attribution. Game and close-up skins share the original 6.8× axis conversion.

```sh
npm ci
K11_THREADS=3 blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/marine.py -- --preview
sh tools/assets/k12-hero/rebuild.sh
K11_THREADS=3 blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/marine.py -- --hero --portrait-kit
```

- `salvage.py` authors the V5 shell, harness, joint overlaps, boots and four
  equipment silhouettes. `body.py`, `helmet.py` and `kit.py` supply the
  shaped pressure layers, projected plates, gloves and mechanical primitives.
- The rig paint lives on the left shield and right shoulder stripe. Keep
  added armor outboard of the weapon sockets, and keep the rear thigh,
  knee and upper calf open to the charcoal pressure suit. The lower
  calf skids are side plates, not wraparound shells.
- `materials.py` owns the ceramic, smoked glass, metal and emissive roles. The
  satin ceramic leaves the dark steel exposed at the rim. Fabric and
  straps use the V5 kit's hexweave source for tangent relief and thread tone.
- `bake.py` pairs the analytic hard-surface high meshes with the in-game skins.
  No voxel remesh touches the plates. Cycles bakes exploded high-to-low
  normals, assembled contact AO and per-role colour, roughness, metalness
  and emission through the common V5 PBR baker.
- The packed marine and plain fallback each contain five full skins and five
  index-reduced shadow LODs, with shoulder paint and atlas-derived bone
  regions. A shared RGB atlas supplies 1024² base/normal JPEGs and 512²
  ORM JPEG/emissive PNG. Both variants use the same maps.
- `--preview` renders quick silhouettes. `--bake` writes only local atlas
  and raw GLB, and adding `--export` also packs the two shipping GLBs.
  Look for the bake and silhouette outputs under
  `artifacts/v5-marine-preview/`.
- `--hero --portrait-kit` writes the high-detail
  `artifacts/nextgen/k12-work/hero/marine-selection.glb` expected by
  `selection24.py`. Plain `--hero` writes `marine-hero.glb` for the older
  portrait and key-art tools. No portrait images are rebuilt by default.

## Close-up hold (`hold.py`)

`stage_hero(..., carry=json)` keeps only the in-game carry's legs, hips and
stance; `hold.solve` re-poses the upper body for close-ups (selection24
portraits and the U10 title hero; the ending's pistol pose is untouched):

- Grip, trigger guard, forend/foregrip, stock butt and launcher saddle are
  measured from the plain/ weapon GLBs (ray casts and sections seeded by the
  KA12 profiles in `tools/assets/ka12-weapons/weapons.py`; the GLBs have no
  grip sockets).
- The weapon is shouldered level along the carry's aim and slid back until the
  butt touches the chest/shoulder below the pauldron (the launcher's saddle
  drops onto the right shoulder and the head leans away). The search picks the
  highest clear placement, then clavicle protraction / blade, then the largest
  close-up weapon scale (`SCALES`) the short-armed marine can hold with bent
  elbows; the game's oversized weapons do not fit his reach at 1.0.
- Arms use Blender IK (forearm, chain 2) with a pole swept around the
  shoulder-wrist axis to the least arm/pauldron penetration; hands are turned
  onto palm frames (palm on the grip side, knuckles at the leading edge) and
  fingers close joint by joint until each phalanx touches the weapon.
- Every run prints `[hold]` placement and `[hold-check]` diagnostics (weapon
  vs helmet/torso/pauldron/arm overlaps, helmet gap, palm gap, glove
  penetration, IK error, elbow-in-torso). Set `HOLD_DEBUG=1` for per-candidate
  and per-phalanx detail. These are printouts, not gates.

```sh
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/selection24.py -- [--preview] [--rig pyro]
python3 tools/assets/u10-keyart/ink_contour.py public/assets/ui/studio/portrait-{breacher,cryo,pyro,arc}.png
```

Pyro's portrait camera looks from the front-left: the launcher rests on the
right shoulder and would hide the helmet from the right.

Use Blender 5.3 with Metal where available. Asset review files are local.

## Articulated close-up marine v2

Build the close-up GLB and render the four selector previews from the repository root.
The model is 32 MB and is intended for offline illustration.

```sh
export PYTHONDONTWRITEBYTECODE=1
art=artifacts/nextgen/aaa-art/hands
hero_model=artifacts/nextgen/k12-work/hero/marine-selection-v2.glb
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/marine.py -- --hero --portrait-kit --hero-v2
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/selection24.py -- --preview --model "$hero_model" --out "$art/portraits-preview"
```

Staging scripts select this version by setting `hero.HERO_GLB` to the v2 path
before calling `hero.stage_hero(..., brace=False, carry=carry)`. The original
selection GLB remains the default in the selector. The contract still has 122
skin joints and 17 clips.

- `closeup_suit.py` builds one subdivided pressure shell per hand. Four distal
  openings lead into the finger loops. A radial opening leads through the thumb
  web into the opposed thumb. Flex loops blend the neighboring bone weights.
  Rigid ceramic knuckles and a split dorsal shield sit on graphite saddles.
  The finger pads, palm pads and wrist seal follow the pressure shell.
- The forearm has a tapered sleeve, a two-plane outer plate, an inner splint,
  retention straps and a separate elbow cop with a recessed pin.
  `pressure_trousers.py` joins both legs through a weighted crotch gusset and
  fits the seat panels, upper thigh and waistband to the same garment. The
  long thigh plates follow the femur and the shorter tassets ride the hip.
- The v2 hold uses triangle contact to choose an elbow pose, fits the palm to
  the prop surface and curls the digit chains through bounded angles.
  `prop_contact.py` measures containment per connected prop piece. This
  accounts for overlapping shells and inward-facing decorative triangles.
  Final glove penetration uses the evaluated skinned vertices. The original
  mesh uses the original sampled-cloud diagnostic.
- `hand_review.py` writes isolated palm, dorsal and radial views, selector-angle
  and three-quarter prop views, and posed figure details. `--out` is required.
  The v2 panel preview resolves a 640-pixel ink render to transparent 320-pixel
  PNG with the repository's Sharp installation.

The sheet also uses matching incumbent hand and figure studies in `$art/before`.

```sh
old_model=artifacts/nextgen/k12-work/hero/marine-selection.glb
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/hand_review.py -- --model "$old_model" --out "$art/before" --views open grip --rig breacher
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/hand_review.py -- --model "$old_model" --out "$art/before" --views rig figure --rig breacher cryo pyro arc
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/hand_review.py -- --model "$hero_model" --out "$art/final" --views open grip rig figure detail --rig breacher --width 1152 --samples 24
blender -b -t 3 --python-exit-code 1 -P tools/assets/k12-hero/hand_review.py -- --model "$hero_model" --out "$art/final" --views rig figure detail --rig cryo pyro arc --width 896 --samples 16
node tools/assets/k12-hero/hand_sheet.cjs "$art"
```
