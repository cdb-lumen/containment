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

Use Blender 5.3 with Metal where available. Asset review files are local.
