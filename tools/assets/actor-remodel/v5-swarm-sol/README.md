# V5 Swarm Crawler and Acid Spitter

Two original MIT creature families with base and elite skins. Each preserves the retained K11 skeleton, binds, motion, and existing attack sockets. Neither legacy skin supplied surface geometry. The crawler has seven rolled-lip tergites, two serrated mouth blades and raptorial forelegs. The spitter uses a continuous compressor body and ribbed throat, a pair of flared recessed nozzles, and a dorsal reservoir braced by flank ribs. Its vein field is recessed in the relief, shaded into the albedo and submerged emission, and backed by a wet ORM finish.

Rebuild from the repository root on Blender with Metal Cycles. The Blender command stays in the foreground with a three-thread CPU budget. The work directory holds expendable sculpt checkpoints, bake maps and staged GLBs. It is not part of the deliverable.

```sh
npm ci
work=/tmp/containment-v5-swarm-sol
PYTHONDONTWRITEBYTECODE=1 K11_THREADS=3 blender -b -t 3 --python-exit-code 1 \
  -P tools/assets/actor-remodel/v5-swarm-sol/build.py -- all --work "$work"
npm run build
node tools/assets/actor-remodel/v5-swarm-sol/review-plan.mjs > "$work/plan.json"
node scripts/nextgen/studio.mjs "$work/plan.json" --out="$work/captures"
node tools/assets/actor-remodel/v5-swarm-sol/collect-review.mjs \
  "$work/captures" "$work" tools/assets/actor-remodel/v5-swarm-sol/review
```

The OpenVDB sources use the original V5 chitin, sinew and biomembrane reliefs. Each family's full gameplay skins are collapse-decimated and share an atlas. The packer adds the attribute-aware index-only distance LODs, preserves authored PBR, and stages the same GLB on both texture capability paths. The review uses the staged production WebGL fixture, including retained attack and movement poses and mixed castes on prepared room decks. The 480×270 shots are rendered at that size, not downscaled from the 1440×810 shots.

The crawler's second dorsal shield is rust copper with a bronze roll. The plate finish uses aligned growth striations, shaded underlaps and satin ORM. The broader ivory pincers retain their original bite tips and frame a stronger orange-magenta photophore.

The spitter's rear gland dimensions are scaled by the cube root of 1.30, with a separate luminous ventral sac and outward-canted ampules on the elite. The resolved part finish keeps wetness off the braces, and the tapered capillaries are recessed in bind space and carry fine detail from the biomembrane relief. Ribbed ankle sleeves overlap the ivory tips, and the head tusks curve down and forward beside the retained twin nozzles. The review includes close views of the dorsal shields, oral core, vials and throat at both resolutions.
