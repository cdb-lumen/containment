# Lacuna Brood Matron

Rebuild with Blender 5.3 from the repository root.

```sh
blender -b -t 3 --python-exit-code 1 -P tools/assets/actor-remodel/astra/matron.py
stage=artifacts/nextgen/actor-remodel-pack
mkdir -p "$stage"
cp tools/assets/actor-remodel/astra/matron.glb "$stage/matron.glb"
K11_PACK_MODEL=matron node tools/assets/i11-models/lod.mjs --models="$stage" --out="$stage/matron.json"
node tools/assets/i11-models/optimize.mjs --actor=matron --input="$stage/matron.glb"
```

The full skin has 19,756 triangles, 26 joints and one opaque, front-sided glTF metallic-roughness primitive. The source GLB includes linear vertex albedo and two embedded four-texel finish maps for roughness/metallic response and the six amber photophores. All geometry, materials and motion are original MIT work. The in-game carrier boss mesh at the brief revision has 21,000 triangles.

## Placement and motion

At neutral authoring scale use identity placement with glTF +Y up, +Z toward the head, X across the feet and the deck at Y=0. Units are metres. The centre remains at the simulation actor origin. The native 46-pixel radius and pod positions continue to come from the simulation. Integration uniformly fits the neutral footprint to the native radius of 46/32 m. Preserve the scale across all three axes.

| Embedded action | Seconds | Sampling contract |
| --- | ---: | --- |
| idle | 3.0 | Loop. Sac, valve, mandibles and mantle breathe together. |
| walk | 1.0 | Loop in place. Each leg supports weight for 60% of its cycle. The armature stores 1.494 m of root travel per cycle before the native footprint fit. |
| attack | 1.2 | Sample the first second from the native 1,000 ms brood countdown. The front pair of claws lifts and spreads while six stay planted and the sac tilts up. At release play the remaining 0.2 seconds. Blend directly back to locomotion on interrupt. |
| bite | 0.6 | Telegraph with opening mandibles through frame 5. Jaw closure and neck extension peak at frame 8 (0.267 s), followed by recovery. |
| death | 1.4 | Play once and clamp the last pose. The body settles between the feet. |

Use the animated node world positions of `socket_attack` at the mandibles and `socket_brood` between the paired rear valve leaves. Both sockets are included in the armature. The rigid parent `root` carries no motion. The actions animate the mantle, sac, skull, jaw hinges, valves and leg segments independently. Movement and spawning have no animation events.

The exported GLB was reimported in Blender and rendered in all five actions, including a rear three-quarter mid-stride and a loaded brood cast. At native size one stride spans 1.333 m, or 1.78 cycles per second at 76 simulation units/s. Reimported toe trajectories during stance drifted 0.2 mm along travel and at most 0.9 mm vertically.
