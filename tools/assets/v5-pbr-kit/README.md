# V5 PBR kit

Original MIT tooling for the V5 creature remodel: sculpt a matched high-poly source for a skinned game mesh, bake a four-map PBR material in Cycles, and pack the GLB for the runtime. Run everything with Blender 5.3 and `-t 3` so authoring never saturates the shared machine.

| File | Purpose |
| --- | --- |
| `sculpt.py` | Part recording, anatomy builders, OpenVDB high-poly source, relief displacement, decimation, atlas UV and weight transfer. |
| `pbr_baker.py` | Zone shader, exploded selected-to-active bakes, RGB8 PNG writer, glTF material and the `pack_actor_glb` packer. |
| `proof_brute.py` | Vertical slice: Brute, Elite Brute and Warden on the Tyrant contract, packed as `brute`. |
| `maps/*-relief.png` | 1024² embossed relief height sources: chitin carapace, biomembrane veins, sinew muscle, salvage hex-weave. |

The concept turnarounds that brief the Wave 2 artists are kept outside the repository with the antigravity V5 brain (`v5-concepts/ref-marine-rigs.png`, `ref-heavy-castes.png`, `ref-stalker-crawler.png`, `ref-spitter-carrier.png`, `ref-matron-pod.png`). Read the relevant sheet before you sculpt a caste.

## Pipeline

```sh
blender -b -t 3 --python-exit-code 1 -P tools/assets/v5-pbr-kit/proof_brute.py -- --preview   # low skins only, workbench views
blender -b -t 3 --python-exit-code 1 -P tools/assets/v5-pbr-kit/proof_brute.py                 # sculpt, bake, export, pack
```

The full run takes about 15 minutes on the authoring Mac. It writes the raw GLB, maps and `metrics.json` to `artifacts/v5-foundation-slice/work/`, then packs `public/assets/models/brute.glb` and `plain/brute.glb`.

1. **Low skin.** Build the game surface with a ring-loft builder wrapped by `sculpt.recording(Animal)`. Each `rings` call becomes a part with a `v5_part` face id, a `Loft` UV (cylindrical arc length, or a plate's planar frame after `m.planar(...)`) and two zone colours. Zones come from the Lacuna palette and finish slots (`classify`). A builder can force a zone with `m.role = 'ivory'`, for example. Weights come from the builder's bone tags. If a mesh has no bone tags, use `transfer_weights(target, source)`: DataTransfer nearest-face (or `mapping='NEAREST'`) followed by Clean, Limit Total 4 and Normalize. With `armature=` it falls back to envelope weights.
2. **Anatomy.** `tergite` / `shell_rows` make the V-keeled shell with a rolled bead lip and a tucked underside. `tergite_series` shingles plates along a spine. The remaining builders are `claw` (knuckle-ringed phalanges with a hooked ivory tip), `ribbed_horn`, `spike_crest`, `mandible`, `vent` (bronze tube with an emissive core on `_K11REGION`) and `drape`, which lays points on the current surface. Do not use plain spheres, pancakes or woks for armour.
3. **High source.** `build_high(low, target_tris=320_000)` runs Subdivision 1 and then OpenVDB voxel remesh on each part separately, so parts never fuse. The voxel size is chosen for the target and clamped to the part's thickness. In skeleton units the shared voxel is about 0.04, which is roughly 0.015 m at the fitted game scale. The function then transfers loft UV and zones, and displaces along the normal. The displacement combines the relief maps per zone (chitin on shell, sinew on flesh, veins on membrane and fissures, fine chitin on ivory) with 3D fBm and Voronoi micro-sculpture. Each rank comes out at 200k to 500k triangles.
4. **Atlas.** `atlas_uv(lows, margin=.004)` runs Smart UV Project and packs one shared atlas over every rank, because the ranks share one glTF material.
5. **Bake.** `bake_pbr([(low, high, palette), ...], out_dir)` bakes contact AO on the assembled skin. It then moves every part to its own grid cell and bakes high to low: an OpenGL tangent-space normal and EMIT passes of the zone shader. The shader uses Cycles Pointiness for worn edge chips and polished bronze margins, a local AO node for cavities, and noise mottling.
6. **Export.** Use `contract.export_creature` with `gltf_material(...)` and `map_order(paths)`. Before export, remove the `Finish`/`Loft` UVs, colour attributes and `v5_part` so that no `COLOR_0` tints the albedo.
7. **Pack.** `pack_actor_glb(raw, actor)` runs `i11-models/lod.mjs`, which adds a 30% `__lod_low` per rank. It then runs `optimize.mjs --actor=<actor> --input=<stage>.glb`, which adds meshopt, `authoredActorFinish` and `_ACTORREGION`.

## Material contract

All ranks share one opaque glTF material whose textures are embedded RGB8 PNGs. The files are written by the kit's own encoder, which uses adaptive per-row filters and zlib level 9, equivalent to Blender's PNG compression 95.

| Slot | Size | Content |
| --- | --- | --- |
| `baseColorTexture` | 1024² sRGB | Zone albedo, edge chips, AO cavity darkening |
| `normalTexture` (`scale` 1.0) | 1024² Non-Color | OpenGL +Y tangent space |
| `metallicRoughnessTexture` + `occlusionTexture` (`strength` .85) | 512² Non-Color | One ORM image: R = AO, G = roughness, B = metalness; factors 1.0 |
| `emissiveTexture` | 512² sRGB | Photophores, fissures and vent cores; `emissiveFactor` 1 and `KHR_materials_emissive_strength` 3.5 |

The runtime keeps authored maps untouched when material extras carry `authoredActorFinish`. For example, `ActorRegions.patchActorRegions` returns before its palette override. Three.js `GLTFLoader` reads roughness from G and metalness from B, and `aoMap` reads R of the same texture. Keep a packed actor below 3.5 MB; 0.8 to 2.2 MB is the target.

`tools/assets/i11-models/actor-regions.mjs` assigns `_ACTORREGION` strictly from bone names for any primitive on a 2D atlas. A primitive counts as atlas-textured when its material has a normal map, or a colour or metal-roughness image that is square or taller than 64 px. The legacy 1D finish-strip rules (the spitter sac band at u > 8/9 and the ceramic strip at u < .24) apply only to strip textures.

## Licensing

The kit code, relief maps and V5 geometry are original MIT work. Packed creatures keep the retained Unvanquished skeleton and legacy motion under CC BY-SA, as credited in `public/asset-credits.html`.

## Image-to-3D probe (2026-12-06)

TripoSR (MIT) was tried with a 1.6 GB checkpoint, MPS inference and CPU `skimage` marching cubes. On a cropped `ref-heavy-castes.png` pose it produced a 105k-triangle mesh in 42 s. The surface was lumpy and noisy, with floating spikes and no readable plate, limb or digit structure. It is inferior to an analytic low skin plus voxel high source as an anatomical underlay, so it was not adopted, and the weights were deleted.
