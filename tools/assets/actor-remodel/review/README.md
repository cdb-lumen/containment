# Matron and marine selection

Each row shows the original submission before integration refinements. Astra is on top, Opus below. Both rows use the same Blender camera, studio lights, idle footprint or standing-height fit, action phases, and rear view. Marine sheets use the same retained M10 actions on both skeletons. These sheets expose the skin and joint articulation. The game also attaches a separate weapon to the animated hand.

| Design | Selected model and reasoning |
| --- | --- |
| [Brood Matron](matron-blender.webp) | **Astra, Lacuna.** At the native 1.4375 m radius the large petrol knee plates and raised purple joints keep all eight legs legible. The small cluster of amber eyes and separate ivory mandibles give the front a clear focal point, while the amethyst membrane reads between the ribs from the rear. These proportions closely follow the owner's still. Opus gives the cast a stronger lift and articulates its vent hooks well, but its thin dark legs recede against the deck. The selected model received a longer planted stride after review. |
| [Breacher](breacher-blender.webp) | **Opus marine.** The gold shoulder, paired horizontal accumulators and forearm guard make the facing and rig readable together. The Astra rear silhouette merges its accumulator and shoulder rails. |
| [Cryo](cryo-blender.webp) | **Opus marine.** The paired upright dewars extend to shoulder height and flank the helmet in stride. Astra's lower blue cylinders remain clear from the rear but disappear more readily behind the helmet from above. |
| [Pyro](pyro-blender.webp) | **Opus marine.** The separate exhaust stacks rise above the transverse fuel drum and stay visible in three-quarter views. Astra's two lower bottles give a strong rear accent but shorten the profile from the side. |
| [Arc](arc-blender.webp) | **Opus marine.** Three violet insulator rings make the mast legible through aim and recoil. Astra's open induction yoke has a distinctive rear profile, but overlaps the helmet and shoulder from the front. |

The selected marine shares one ceramic breastplate, a projecting brow, segmented pressure suit and armoured boots across its outfits. The five original high meshes produce two visible skin draws. After selection, the existing seam-preserving index simplifier supplied matching Low/shadow geometry using the original skin weights and vertex colours. Weapons remain separate.

The original paired Blender authoring sources are in ../astra/ and ../opus/. The original Matron submissions were Astra 25d3aafa and Opus c95f5788. The marine submissions were Astra e987911e and Opus e605e585. The owner reference generator is ../../matron-study/build.py.

## Desktop renderer

These paired sheets use the actual animation mixer, equipped weapon, lighting, post-processing and socket constraints. Each column uses the same camera and pose setup for both artists. The Matron's outer knees and exposed membrane stay visible in the rear view. The marine sheets show the large cylinders, fuel drum and induction mast rotating with the body. In the original Opus submission the renderer culled several outward-facing armour panels on one side, including part of the helmet. The close-up investigation traced this to the winding of mirrored plates, ellipsoids and the helmet dome. Correcting the generator restored the cream visor brow, chest, left and right greaves and shoulder lames with single-sided materials. All five full-detail meshes retain their original vertex positions. [Breacher before and after the winding correction](marine-armour-finish.webp).

[Matron](matron-game.webp) · [Breacher](breacher-game.webp) · [Cryo](cryo-game.webp) · [Pyro](pyro-game.webp) · [Arc](arc-game.webp)

## Equipped marine and camera

The old and selected models share a 2.05 m standing fit, centred root and 0.5 m simulation radius. The equipment and limb silhouettes change the drawn extent. Both revisions' marine factory, socket solver and DrawnMarineEnvelope were sampled with their shipping GLBs at the same camera tilt, four headings and four poses (ready, run, fire and a rig-specific cast). Across those 64 paired samples, the Arc marine running across the view occupied 1.77 m of camera-plane height, previously 2.55 m. Firing toward the camera, Arc occupied 2.40 m, previously 2.17 m. Pyro running across the view occupied 1.92 m, previously 2.58 m. These dimensions include the equipped weapon and feet locator. Pixel size and HUD clearance also depend on the room camera.
