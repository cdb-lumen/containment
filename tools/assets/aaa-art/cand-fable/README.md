# Illustration kit (look-development candidate `fable`)

One JSON description per image → one finished interface image, in one look: Cycles light
transport, then an inked, tone-stepped, graded finish done in numpy. Original MIT code.

```sh
# from the repository root; one Blender process at a time
blender -b -t 3 --python-exit-code 1 -P tools/assets/aaa-art/cand-fable/illustrate.py -- \
    --shot tools/assets/aaa-art/cand-fable/shots/portrait-breacher.json            # final
    # add --preview      ≤ 960 px wide, ≤ 32 samples, no supersampling -> <out>/wip/<name>-preview.png
    # add --post-only    re-run the finish on the cached EXR (seconds; use it to tune "post")
    # add --set camera.azimuth=40 --set post.exposure=0.3      dotted overrides, JSON values
    # add --out <dir>    default artifacts/nextgen/aaa-art/lookdev/fable
node tools/assets/aaa-art/cand-fable/sheet.cjs                                     # contact sheet vs incumbents
```

Several `--shot` files may be given in one call. Each run writes `<out>/exr/<name>.exr`
(beauty, scene-linear) and `<name>.util.exr` (clean depth / normal / id passes for the ink).

## Files

| File | What it is |
|---|---|
| `illustrate.py` | entry point: reads the shot, builds the scene, renders beauty + utility EXR, runs the finish |
| `kit/core.py` | scene reset, Cycles settings and passes, EXR output, bevelled box / cylinder / tube / label helpers |
| `kit/assets.py` | subjects: `hero` (K12 marine through `stage_hero` + hold solver), `creature` (V5 clips), `weapon`, `E9Kit` |
| `kit/props.py` | subject finishes and remodelled props: `medkit`, `injector`, `shell` |
| `kit/materials.py` | material upgrades: `bevel`, `edge_wear`, `weapon_finish`, `creature_finish`, `deck`, `haze`, `pbr`, `emitter` |
| `kit/camera.py` | `orbit` (frames a subject by fill fraction and anchor), `free`, `depth_of_field` |
| `kit/lights.py` | the palette and the named rigs `portrait`, `threat`, `product`, placed relative to camera and subject size |
| `kit/sets.py` | `none` (cut-out, optional contact shadow), `stage` (product backdrop), `breach` (title corridor) |
| `kit/post.py` | the finish: bloom, filmic curve, tone steps, ink, grade, grain, downsample; presets `scene`, `subject`, `threat`, `product` |
| `shots/*.json` | the five benchmark descriptions |
| `dev/` | probes used while developing (pose/angle sheets, GLB inspector, quiet wrapper) |

## The description format

```jsonc
{
  "name": "threat-brute",            // output file name
  "size": [1120, 476],               // delivered pixels
  "transparent": true,               // cut-out with alpha (outline + contact shadow + accent halo)
  "supersample": 2, "samples": 128,  // render at size x supersample, box-downsampled in post

  "subjects": [                      // everything with "kind"; "id" names it for camera/lights
    {"kind": "creature", "id": "brute", "creature": "brute",        // brute | brute-elite | warden | crawler | crawler-elite | stalker | stalker-elite
     "action": "attack3", "progress": 0.45,                         // shipping clip and where in it (0..1)
     "height": 2.3, "loc": [0, 0, 0], "yaw": 0,                     // metres; yaw 0 faces -Y
     "bones": [["head", 10, "Z"]],                                  // optional local-axis tweaks after the clip
     "finish": {"coat": 0.5, "emission": 6, "saturation": 0.92, "value": 0.62, "rough": 0.7}}
    // {"kind": "hero", "rig": "breacher|cryo|pyro|arc", "weapon": "shotgun|rifle|plasma|rocket|pistol",
    //  "attitude": [["ribs", 8, "pitch"], ["head", -6, "pitch"]],  // turns after the hold is solved; + pitch = lean into the gun
    //  "finish": {"glow": 10}}
    // {"kind": "weapon", "weapon": "shotgun", "tilt": 4, "cant": -8, "ground": true, "finish": {"wear": 0.8}}
    // {"kind": "prop", "prop": "medkit|injector|shell", "loc": [..], "yaw": 0}
  ],

  "camera": {                        // "mode": "orbit" (default) or "free" (location / look_at / lens)
    "frame": "brute",                // subject id(s) the framing is solved for
    "azimuth": 38,                   // degrees round the subject from its front; + = toward its left
    "elevation": -9,                 // + looks down, - is a low hero angle
    "lens": 35,                      // mm on a 36 mm sensor
    "fill": 0.95, "fill_w": 0.7,     // share of frame height / width the framed points may take
    "anchor": [0.5, 0.5],            // where their centre lands (u from left, v from bottom)
    "frame_z": [0.47, 1.0],          // optional: frame only this height band (0.47..1 = waist-up)
    "dof": {"focus": "brute", "fstop": 4}
  },

  "set": {"kind": "none", "shadow": true},
  // {"kind": "stage", "strip": "#59d7ff", "accent": "#f2a52a", "wall": 3.0, "strip_height": 1.5,
  //  "tray": {"size": [2.9, 1.5], "height": 0.1}, "wall_glow": 13,
  //  "items": [{"prop": "shell", "at": [0.3, 0.62], "lying": true, "yaw": 65}],   // at = (right, toward camera) in subject radii
  //  "stencil": {"text": "12G", "at": [1.5, 1.0], "size": 0.6}}                   // optional painted bulkhead lettering
  // {"kind": "breach", "depth": 5.4, "u": 0.53, "hole": [3.2, 3.3], "actors": [ {creature spec, "at": [right of hole, forward], "yaw": 38} ],
  //  "back_power": 3000, "shaft_power": 6500, "haze_density": 0.014, "practical": "#ff8a2a", "embers": 46}

  "lights": {
    "rig": "threat",                 // portrait | threat | product (kit/lights.py)
    "accent": "brute",               // a rig name, a brood family, or "#hex": the colour that carries meaning
    "rim": "#7fd6ff", "key": "#bfe3ff",
    "gain": 2.2,                     // whole-rig multiplier
    "scale": [0.72, 1.5, 1, 1, 1],   // per-light multipliers, in rig order
    "around": "brute",               // optional: build the rig round one subject instead of the framed points
    "extra": [{"loc": [..], "target": [..], "power": 100, "size": 1, "colour": "#.."}]
  },
  "world": ["#06121a", 0.5],         // ambient colour and strength
  "post": {"preset": "threat", "exposure": 0.0}   // any key of kit/post.py DEFAULTS overrides the preset
}
```

Conventions: metres, Z up, subjects are built facing −Y at the origin. Rig powers are per
1 m of subject radius and scale with radius², so the same rig exposes a shell and a Brute
alike; distances and sizes in `stage` are in subject radii for the same reason.

## Recipe for a new image

1. Copy the closest shot (`portrait-*` for a rig, `threat-*` for a creature, `service-*` /
   `weapon-*` for a product, `title` for a scene).
2. Pick the pose with `--preview` and a couple of `--set camera.azimuth=…` /
   `--set subjects.0.action=…` runs (`dev/shots/probe-*.json` show the pattern).
3. Set the accent (`lights.accent`), then tune only `lights.gain`, `lights.scale` and
   `post.exposure` until the squint test gives three value groups.
4. Tune the finish with `--post-only` (ink, steps, bloom, grade): no re-render needed.
5. Render the final, look at it at full size and at its in-game size beside the incumbent.
