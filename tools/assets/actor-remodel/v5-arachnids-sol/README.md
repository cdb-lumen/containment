# Lacuna V5 arachnids

Original MIT geometry and bakes for the Stalker, Carrier, Brood Matron and Brood Pod. Stalker and Carrier retain the Unvanquished skeletons and legacy motion credited in `public/asset-credits.html`. The Matron and Pod retain the original MIT Lacuna motion.

## Build

Run from the root with Blender 5.3 and the repository's Node dependencies installed.

```sh
npm ci
export K11_THREADS=3
author=tools/assets/actor-remodel/v5-arachnids-sol
for actor in basilisk dragoon matron brood-pod; do
  blender -b -t 3 --python-exit-code 1 -P "$author/build.py" -- "$actor" --preview silhouette
  blender -b -t 3 --python-exit-code 1 -P "$author/build.py" -- "$actor"
done
npm run build
node "$author/review.mjs" plan "$author/review/portrait.json"
node scripts/nextgen/studio.mjs "$author/review/portrait.json" --out="$author/review/portrait"
node "$author/review.mjs" png "$author/review/portrait"
```

The optional `angles` plan variant changes the cameras for a second inspection. The `round2` variant renders only the Stalker and Carrier. The workbench views, extracted motion contract, high-to-low intermediates and review images are local outputs.

Each limb uses a pinched, striated flexor under asymmetric carapace, plus a shared-weight hinge across adjacent bones. Thin beveled blade teeth are part of the blade itself. Each abdominal chamber uses a continuous weighted membrane with separate transverse ribs and color-keyed vein emission. The Matron's capillary pass is masked to the membrane and baked into the emissive atlas. Its `--refresh-emission` option reuses the non-emissive maps from the last full bake. The Py script uses the repository's chitin, sinew and biomembrane relief maps on the high source, then bakes contact AO, tangent normals, albedo, ORM and emissive in Cycles. Each isolated part uses its own OpenVDB cage, and finish transfer is spatially separated to keep one overlapping layer from staining another. The shipped atlases use 1024² 4:4:4 JPEG albedo and normal and 512² PNG ORM and emissive.

Packing targets the existing asset URLs. Stalker and Carrier share bytes across the regular and plain paths. The Matron has one shared URL. The Pod's plain and `-ktx` paths both use the same compatible baked maps, and no Pod distance LOD. The Matron uses its five runtime takes, with `birth` and `brace` names over the original `attack` and `bite` samplers. The Pod similarly aliases `brood-hatch` to `open`, both spanning 72 frames at 30 fps. No animation channels, physics rules or presentation code need to change.

## Round 2

The Elite Stalker has swept bronze-edged crown spires and two independently serrated knife edges on each wrist. The original joints and motion clips remain in place. The rear tip lift is a bind-shape adjustment. It does not cancel the retained strike's below-deck tibia travel. The Carrier keeps its Round 1 geometry. Its new angular sac chart gets more atlas space, a dark capillary network, a gloss ramp and muted warm lobe cores. The rib shadow is projected from the same curve as each physical rib, so it remains on the membrane even when the light moves.

Build only `basilisk` and `dragoon` for this pass. Use `--save-cage` on a full bake and `--reuse-cage` for shader-only iteration. The cage is an ignored, temporary Blender file and is not needed to rebuild from source.
