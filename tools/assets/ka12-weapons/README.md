# KA12 arsenal

Original MIT geometry and procedural hard-surface generator for all five Containment player weapons (`pistol`, `rifle`, `shotgun`, `plasma`, `rocket`). Blender 5.3 + Node:

```sh
blender -b -t 3 -P tools/assets/ka12-weapons/weapons.py -- --round=3
node tools/assets/ka12-weapons/pack.mjs
```

Use `--forms` for rapid unbaked geometry/silhouette review renders without texture baking or GLB writes; `--only=rifle` limits generation to a single weapon. Keep `-t 3` bounded when running alongside sibling asset tasks.

## Pipeline & Contracts

- **Round-3 Baking (`weapons.py`)**: Builds 1-segment beveled gameplay geometry alongside a matched 3-segment rounded-edge high-poly copy, baking 512×512 Cycles diffuse zones, ambient occlusion, geometric curvature edge wear, exploded part-isolated tangent-space bevel normals, and emissive maps (`plasma` coils/cells, `rocket` thermal rings and smart-optic lenses).
- **Socket & Attachment Precision**: Exports a single clean `<id>-ka12-arsenal` mesh plus exact float64 `muzzle` and `ejection` socket nodes aligned with the marine's right-hand `tag_weapon` frame and left-hand `SUPPORT_WRIST` contact targets in `src/render/weapons.ts`.
- **Shipping Compression (`pack.mjs`)**: Applies lossless `EXT_meshopt_compression` with 16-bit normal/UV quantization (preserving full-precision float32 `POSITION` and exact socket translations), writing KTX2 (`KHR_texture_basisu`: sRGB ETC1S colour/emission, linear UASTC+Zstd18 normal) shipping GLBs to `public/assets/models/<id>.glb` and matching meshopt+PNG fallback GLBs to `public/assets/models/plain/<id>.glb`.
- **Staging & Review Artifacts**: Staged uncompressed GLBs write to `artifacts/nextgen/ka12-final/weapons/models/`, and Cycles `three-quarter`, `side`, and `top` review renders plus baked map PNGs and `manifest.json` write to `artifacts/nextgen/ka12-final/weapons/round-3/`.
