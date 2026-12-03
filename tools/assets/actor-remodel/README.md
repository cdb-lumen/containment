# Playable actor art direction

Both artists build the same design independently with Blender. The first pair is the Brood Matron and the playable marine with all four rig outfits. The source for the owner's Matron study is in ../matron-study/build.py. Its portrait and game-angle views set the anatomical and material direction. Judge every design first in motion at the game's desktop camera distance.

## Shared design brief

The brood has a dark petrol carapace over flexible wine-colored tissue. Let broad, convex shell planes catch a grazing highlight, with worn bronze margins, warm ivory hard points and small, localized amber photophores at the face. Give the Matron a visibly gravid, ribbed amethyst abdomen, distinct from her compact horned head, paired mandibles and planted articulated legs. Arrange the major masses so head, body and weapon end can be identified in silhouette, in particular from the rear three-quarter view. Shape tendons, joints and flange overlaps to describe how the animal moves. Concentrate fine grooves and wear at load-bearing edges. Read the existing enemy families' different body plans and attacks before adapting this vocabulary.

The marine belongs to the industrial salvage facility. Use a human ribcage and pelvis with space to articulate waist, elbows and knees. Broad hard plates overlap a flexible pressure suit. Give each plate a bevel to catch deck light and concentrate wear where plates meet. Give the helmet a directional brow and a readable back. Distinguish weapon, dominant shoulder and support hand even from above. Share proportions, helmet family, boot construction, material roughness and mark scale between the four rigs. Give each rig recognizable functional equipment and carry its established accent in a small number of large regions. Keep the gun's hand fit and muzzle socket credible under locomotion, aim and recoil. Avoid all-over small panels, bright outlines and high-frequency texture noise.

## Review and delivery

Supply rebuildable original Blender sources and skinned candidate GLBs. Identify any reused animation data and its existing license. Preserve the game coordinate frame, contact footprint, hit rules, named sockets, native pose vocabulary, pooling and graphics-tier loading. The existing actor contracts and runtime in src/render/models.ts describe those interfaces. A distinct Matron rig may use its own embedded motion actions if their timing and integration are documented. Agree the exact contract with integration. Keep per-character geometry and material draws within the envelope of the current game assets. Compare the two submissions for each design under the same lighting, ground, framing, scale, facing, idle, mid-stride and attack poses. Inspect the winning actors on High and Low at native desktop size and downsampled to 480 by 270.

The desktop comparison uses `slice-studio.json`. With a candidate installed, run the following from the repository root. Use a separate output directory for each artist. The saved setup holds the key and rim lighting, actor yaw, camera, orthographic span, equipped weapons and animation samples fixed across both builds.

```sh
npm run build
node scripts/nextgen/studio.mjs tools/assets/actor-remodel/slice-studio.json --out=artifacts/nextgen/actor-remodel-review/candidate/studio
```

## Remaining playable designs

Use the two selected slice models as the shared exemplars when building the rest of the roster. Match the way light breaks across a shell, the width of its exposed rim and the spacing of its surface detail at the game camera. Preserve differences in body plan and gait.

| Design | Silhouette and performance |
| --- | --- |
| Swarm crawler | Low wedge with a forward biting end, a narrow rear and ground clearance between legs. The pack's individual headings should be visible during a turn. |
| Stalker | Long forelimbs tuck against a lean torso, then reach down the line of its lunge. The shoulder and elbow must carry that motion through its recovery. |
| Spitter | Give the head a directional muzzle and the throat a flexible reservoir. Show their connection during the ranged windup and through the short melee cone. |
| Brood carrier | Carry the swollen brood chamber between weight-bearing legs. Use fewer, shorter ribs than the Matron so its own profile remains legible beside her. |
| Brute | Forequarters and heavy knuckles take the weight. Build an arm arc around a clear shoulder fulcrum and leave enough space for the wrist to pass the chest. |
| Warden | The charged guardian has a load-bearing ram and a wider frontal shield. Its recoil at a wall and exposed feature during stun must remain legible from overhead. |
| Brood pod | An attached sac with a foot that stays on the deck. Model the closed, swelling and opening reads, retaining the native transition to a live crawler. |

Each of the five regular families has an elite. Carry over its base anatomy, locomotion and contact points, with a larger or more mature identifying structure. Include each elite in both authors' submissions. The Warden and Matron receive their own comparisons. The legacy Reactor Vault Queen keeps its existing save coverage.

For the five regular families the shipped armatures and motions are available under `tools/assets/k11-creatures/contracts/` and `public/assets/models/motion/`. The renderer can switch a single opaque surface between `k11-<family>-base` and `k11-<family>-elite` on the same armature. The optional `k11-brute-boss` surface is the Warden. These ranks share a material, bind transforms and socket hierarchy. Attach a named socket to the striking anatomy (`socket_attack`), the heavy club (`socket_club`), or the charging ram (`socket_ram`). A distinct elite tip can use an additional socket with the `_elite` suffix. A vertex-colour palette or shared atlas can carry different markings on each rank. For a Warden built on this contract, mark the glowing ram with the first channel of the existing `_K11REGION` attribute. Preserve the armature and clip attributions when using the retained contract.

For sizing and pose timing consult src/game/enemies/catalog.ts, meleeAttacks.ts and bossDefinitions.ts. At the starting revision the ordinary full-detail skins range from 7,600 to 11,500 triangles, and the two guardians are approximately 20,000 each. The full-detail marine body plus its largest outfit is 24,842 triangles. Use these values as production references.

When authoring an in-place walk, measure the distance one planted foot travels backwards in the fitted game model. Divide that distance by the fraction of the cycle the foot spends in stance to obtain metres of root travel per cycle. Supply this value with each new walk and check it against the creature's native speed (32 simulation units per metre). New attack clips should identify the frame of contact or release and give the name of the animated jaw, claw, or vent socket. The renderer can then follow the native warning, strike and recovery clocks even when an elite has a shorter windup.

The stationary brood pod uses the ordinary crawler's native radius of 0.546875 m. Its shell begins swelling at 65% remaining hatch time, opens during the last 500 ms and yields to the crawler on the next native transition. Keep the root at the deck throughout those stages.

The remaining roster uses one native studio plan for both submissions. The 76 views cover front and rear locomotion, attack preparation and contact for both ranks of all five regular families, ranged fire for the Spitter, charge and wall stun for the Warden, and six views of the pod hatch. For each submission, build its game assets, then run the same commands with its own output directory.

```sh
review=artifacts/nextgen/actor-remodel-review/roster
mkdir -p "$review"
node tools/assets/actor-remodel/roster-studio.mjs > "$review/poses.json"
node scripts/nextgen/studio.mjs "$review/poses.json" --out="$review/candidate/studio"
```

For a matched single-sided Blender inspection, the renderer accepts either author's raw K11-compatible export. For example:

```sh
python3 tools/assets/actor-remodel/astra-roster/review.py stalker \
  --input=path/to/submission/stalker.glb --rank=elite --out="$review/candidate/blender/stalker/elite"
```

## Rebuilding the playable GLBs

The selected marine has a separate shadow mesh for each kit. Its generator and complete packing command are in [the marine source notes](opus/README.md#shipping-marine). The [Matron source notes](astra/MATRON.md) cover her embedded clips and both mesh levels.

The Astra family generator writes the raw GLB beside the generator. Pass `-- brute --with-warden` to emit the combined regular, elite and guardian raw file under `artifacts/nextgen/astra-roster/tyrant.glb`. The shipping packer uses the name `brute` for this combined file. The retained Queen uses a separate asset. Each rank gets a simplified distance mesh before meshopt packing. For example, these commands reproduce both shipping Crawler capability paths.

```sh
sources=tools/assets/actor-remodel/astra-roster
stage=artifacts/nextgen/actor-remodel-pack
mkdir -p "$stage/plain"
blender -b -t 3 --python-exit-code 1 -P "$sources/build.py" -- crawler
cp "$sources/crawler.glb" "$stage/dretch.glb"
cp "$sources/crawler.glb" "$stage/plain/dretch.glb"
K11_PACK_MODEL=dretch node tools/assets/i11-models/lod.mjs --models="$stage" --out="$stage/dretch.json"
node tools/assets/i11-models/optimize.mjs --actor=dretch --input="$stage/dretch.glb"
```

The corresponding simplify/pack names are `basilisk/basilisk` for Stalker, `marauder/marauder` for Spitter, `dragoon/dragoon` for Carrier and `brute/brute` for the combined Brute and Warden. Each Opus regular GLB already includes its full and distance skins. To build and pack the Opus Spitter, for example, run the following.

```sh
sources=tools/assets/actor-remodel/opus-roster
blender -b -t 3 --python-exit-code 1 -P "$sources/build.py" -- spitter
node tools/assets/i11-models/optimize.mjs --actor=marauder --input="$sources/out/spitter.glb"
```

The Lacuna pod generator is `tools/assets/actor-remodel/astra-roster/pod.py`. Pack its `pod.glb` with `optimize.mjs --actor=brood-pod`. The compressed-texture and fallback capability paths use the same self-contained palette finish.

Run `node tools/assets/i11-models/compact-motion.mjs <raw-motion-directory>` after rebuilding the six motion banks. It retains clip names, targets, metadata and duration while sharing held keys and storing normalized 16-bit rotations.
