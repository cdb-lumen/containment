# Breakwater salvage marine

Rebuild the character and all four outfits with Blender 5.3 from the repository root.

```sh
blender -b --python-exit-code 1 -P tools/assets/actor-remodel/astra/marine.py
node tools/assets/i11-models/optimize.mjs --actor=marine --input=tools/assets/actor-remodel/astra/marine.glb
```

The shared pressure suit has a ribbed waist, a two-piece breastplate, stamped ceramic guards, articulated gloves, layered work boots and a smoke-glass welding visor. Breacher carries a forearm load shoe and a hydraulic accumulator. Cryo carries bridged blue dewars. Pyro carries two transverse fuel bottles below splayed exhaust stacks. Arc carries a violet twin-ring induction yoke.

## Placement and attachment

Authoring coordinates are metres, +X to the marine's right, +Y forward and +Z up. The generator scales by 6.8 and rotates the mesh into the retained source bind coordinates, with the face toward −X and Z up. Use the existing marine factory, standing fit at 2.05 m, Y-up conversion, facing correction and mixer. The posed game actor faces local +Z. The gameplay collider remains a 0.5 m radius.

The original 123 skeleton nodes, skin with 122 joints, inverse binds, 17 embedded clips and their buffer payload are preserved byte-for-byte or structurally verbatim from the K10 skeleton contract. The shared M10 motion GLB continues to bind by name. The stock weapon attaches at `tag_weapon` on the firing hand using the existing wrist correction. The weapon model owns `muzzle`. Retained fingers have individual joint weights. The sleeve bridges wrist motion, and the knee, elbow and waist rings blend between adjacent joints.

Use `k10-body` with exactly one of `k10-rig-breacher`, `k10-rig-cryo`, `k10-rig-pyro` or `k10-rig-arc`. Each has a separate `__lod_low` mesh. Its node metadata identifies its full geometry through `perf13LOD`, `perf13SourceNode` and `perf13SourceMesh`, as expected by the existing LOD loader.

## Geometry and finish

One material definition serves all ten skinned primitives. Each worn combination takes two primary skin draws, excluding the gun, shadows and game presentation passes. The two embedded 4 × 1 PNGs select roughness/metallic response and helmet/chest lights. Albedo is linear vertex color. The skinned primitives include the existing `_RIG_PAINT` role attribute. The complete GLB is 3,750,604 bytes.

| Outfit | Full outfit triangles | Full with body | Low outfit triangles | Low with body |
| --- | ---: | ---: | ---: | ---: |
| Breacher | 2,028 | 19,355 | 1,124 | 11,047 |
| Cryo | 2,952 | 20,279 | 1,864 | 11,787 |
| Pyro | 3,042 | 20,369 | 1,860 | 11,783 |
| Arc | 2,632 | 19,959 | 1,488 | 11,411 |

The full shared body has 17,327 triangles and 8,899 vertices. The low body has 9,923 triangles and 5,197 vertices. Each includes the helmet, boots and hands. Body sizing excludes all rig equipment.

## Provenance and review

All new geometry, pigments, finish maps and generating code are original repository-MIT work. The retained skeleton and source clips are by Angel “Angelo” Bedolla, Jan “Stannum” van der Weg, Viech and the Unvanquished animation contributors. The originals carry CC BY-SA 3.0 and the adapted glTF data carry CC BY-SA 4.0, as recorded in the embedded notice and the repository's public asset credits.

Blender review used the exported GLB, the existing shotgun/rifle/pistol, the retained standing weapon layers and M10 run/fire samples. Twelve renders cover all four outfits. The desktop Armory review used a production build with the candidate substituted at both marine asset URLs and the existing capture runner.
