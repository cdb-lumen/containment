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

The selected slice at 4f5b0e61 produced 22 desktop combat PNGs with no capture failures or browser errors on Apple M1 Pro / ANGLE Metal at 1920×1080. High and Low Armory views show all four equipped kits during their native ability effects. The High effects partially cover the forearms at peak brightness. The Matron sheet shows the two graphics presets in Armory, her melee strike in Awakening Bay and the open-pod encounter in Swarm Junction. The original deck panel in Swarm Junction partly occludes the far legs; the room lead received the capture. These are visual observations. Frame-time comparisons use the separate benchmark.

[Matron encounters at 480×270](matron-combat.webp) · [All four rigs at 480×270, High and Low](marine-combat.webp) · [Original-pixel marine crops](marine-native-crops.webp)

## Equipped marine and camera

The old and selected models share a 2.05 m standing fit, centred root and 0.5 m simulation radius. The equipment and limb silhouettes change the drawn extent. Both revisions' marine factory, socket solver and DrawnMarineEnvelope were sampled with their shipping GLBs at the same camera tilt, four headings and four poses (ready, run, fire and a rig-specific cast). Across those 64 paired samples, the Arc marine running across the view occupied 1.77 m of camera-plane height, previously 2.55 m. Firing toward the camera, Arc occupied 2.40 m, previously 2.17 m. Pyro running across the view occupied 1.92 m, previously 2.58 m. These dimensions include the equipped weapon and feet locator. Pixel size and HUD clearance also depend on the room camera.

The shipping marine also ran forward, backward, sideways and diagonally with each of the four outfits and its equipped weapon. At 220 simulation units/s the root travelled at 6.875 m/s. Across the 32 rig/direction combinations, median boot motion back under the body during near-deck contact was 6.88–6.97 m/s. The lowest sampled sole lay 6–11 mm below deck and its swing reached 0.15–0.24 m. All samples used the native actor, socket solver and directional clips.

## Enemy roster comparison

GPT-6.2 Astra (high) and Claude Opus 5.5 (xhigh) each built the five enemy families, their elites, the Warden and the pod. Both received the same brief and the selected marine and Matron as exemplars. Their original submissions are 10fb0e12 and 918199b2. Both sets of raw roster exports rebuilt byte-for-byte in Blender 5.3.0 on the integration checkout.

The Blender sheets use single-sided materials and the same orthographic cameras, lights, native footprint and M10 animation samples. Astra occupies the upper row and Opus the lower row. Each family's last column shows its elite. For the Warden it shows wall stun. The two pod actions use their own authored durations and the same six native hatch landmarks. The desktop studio uses the actual animation mixer, shader and renderer. Its 76 views per artist include both regular ranks, the Spitter shot, the Warden's melee and ram, and the native pod clock.

[Swarm crawler](crawler-sculpt.webp) · [Stalker](stalker-sculpt.webp) · [Spitter](spitter-sculpt.webp) · [Brood carrier](carrier-sculpt.webp) · [Brute](brute-sculpt.webp) · [Warden](warden-sculpt.webp) · [Pod](pod-sculpt.webp)

| Playable design | Selection in the desktop renderer |
| --- | --- |
| [Crawler](crawler-roster.webp) | **Astra.** Paired ivory jaw tips point forward through the loaded and extended bite. From behind, the two raised shell ridges still show which way a moving pack is headed. The elite adds worn horns without changing the wedge. Opus's fine looped jaw is clearest in close-up. |
| [Stalker](stalker-roster.webp) | **Astra.** The two ivory foreblades fold past the head, then separate into one clear leading edge during the lunge. They remain visible against the dark floor from front and rear, including on the long-limbed elite. Opus has an articulate mantis profile whose slim blade merges with its legs at this distance. |
| [Spitter](spitter-roster.webp) | **Opus.** A warm terminal muzzle, ivory cheek points and lengthening wine-coloured throat lead the eye along the shot. The elite retains these features beneath its taller dorsal plates. Astra's broader reservoir is visible from the rear, but its barrel tip recedes against the forelimbs during release. The selected model's cast foot contacts and stride were calibrated after comparison. |
| [Brood carrier](carrier-roster.webp) | **Astra.** Three broad bands of membrane remain identifiable above the splayed load-bearing legs in stride and strike. The mature shell carries small raised horns. Opus's finer ribs and long claw points are visible in close-up, while its chamber occupies less of the overhead silhouette beside the other families. |
| [Brute](brute-roster.webp) | **Astra.** The shoulder, wine-coloured upper arm and ivory three-digit hammer remain connected as a readable striking limb through its sweep. The other fist supports the body. Its elite shoulder horns break the outline. The Opus dome and small recessed head overlap from above and obscure the start of the dominant arm. |
| [Warden](warden-roster.webp) | **Astra.** The wide, low four-point stance holds the weight behind the ram. The pale upper wedge and open pink lower arcade remain distinct during recoil. Opus's bright ram marks the stun clearly, but its long neck and fine legs reduce the bulk behind the impact. We also compared the artist's larger submitted scale. The supplementary sheet shows Astra, Opus at the common footprint, then Opus at the submitted scale. [Warden scale views](warden-fit.webp) |
| [Pod](pod-roster.webp) | **Astra.** The shell stays seated on a broad adhesion pad. Five hinged leaves expose a recessed chamber through the last half-second. Its wine-coloured lining and petrol plates echo the Matron. Opus has strong opening contrast, but its flat petals spread far beyond the closed body and obscure the small hatchling's release point. |

The Spitter forelimbs originally sank 0.22 m on the base and 0.28 m on the elite during the sampled shot. After fitting the ground contact, their lowest points stayed within 3 mm of deck from windup into recovery. The muzzle continues to follow its authored joint. In settled travel the four distal foot samples returned at 2.39–2.51 m/s against 2.44 m/s of root travel. The adjustments affect presentation only.

The complete prior Lacuna configuration at 7840cd14 cleared all 20 rooms unassisted with Arc, seed 1729, and zero runtime errors. Its campaign runner exited 1 for two room loads exceeding five seconds, in Passenger Vault and Manual Control Chamber.

## Frozen desktop build 301b4a3c

The type-check and Vite production build passed. Eight 1920×1080 crowd frames cover High and Low in Armory and Infested Workshop. Both presets show the marine exchanging fire with regular and elite enemies. Broad shoulder plates and brood chambers still read at 480×270. The small Crawler's mandibles and the Spitter's muzzle are easier to see in native pixels. There were zero browser errors or capture failures. [Crowd at 480×270 per frame](roster-combat.webp)

Five native encounters ran in Relay Racks with the normal game camera and a stationary invulnerable marine. They recorded windup and strike for the Stalker, the Warden charging into the wall and recovering, and the Matron casting, opening pods and hatching crawlers. The Spitter and Carrier remained at range in this placement. The Warden's lowest vertex at calm, load, charge, stun and recovery was 0, 0, −0.006, 0 and −0.009 m. All five encounters reported zero post-ready compilations, console errors, request failures and page errors. A foreground rail partly occludes the calm small actors here. This placement and the affected frames were shared with the environment lead. [Native-pixel crops](roster-pixel-crops.webp)

The Armory benchmark used a Breacher and 25 native enemies on Apple M1 Pro / ANGLE Metal. Each preset ran one 15-second observation with at least 10 simulation seconds. Both completed with zero combat program compilations, WebGL errors or context losses.

| Preset | Peak draws, control → final | Peak triangles, control → final | Final p95 frame interval |
| --- | --- | --- | --- |
| High | 231 → 231 | 430,863 → 376,595 | 124.2 ms |
| Low | 227 → 216 | 423,248 → 343,876 | 91.7 ms |

The control was fork/main at 99cdf17b. It and the final build ran under different shared-host loads. Both missed the frame-time targets. Draw and triangle counts describe these sampled scenes; the timing observations do not establish a hardware frame-rate improvement.

The final unassisted Arc campaign at seed 1729 cleared all 20 rooms in 3,408.8 wall seconds with zero runtime errors. The native bot issued keyboard and mouse input and sampled the fast-rendering fixed-step mode. Its process exited 1 for a loading diagnostic in Manual Control Chamber. The full transition took 7.125 s. Room reflection preparation took 4.703 s, actor preparation 2.6 ms, and shader wait 0.954 s. The gameplay lead received the phase trace. [Normal campaign frames, including the Warden impact and final clear](roster-final-campaign.webp)

A second unassisted run used Breacher over the first three rooms of seed 1729. All three cleared with zero runtime errors. Its runner also exited 1 for a 7.355 s initial Awakening Bay load. The preparation record shows 3.780 s for reflection and 4.4 ms for actors.

Six additional desktop PNGs show the Brute and Warden together on High and Low and the Spitter's warning, discharge and recovery in Awakening Bay. This exposed a stale 28-unit placement radius in the old Brute footprint scene. The capture now reads the current regular and guardian definitions and places their centres at their two radii plus a 2-unit gap. The game supplied 42.9 units for the ordinary Brute and 64 for the Warden. All six captures passed with zero browser errors or failures. The subsequent production rebuild produced the same 37 JavaScript and CSS files, byte for byte, as 301b4a3c. [Guardian tier and ranged attack frames](warden-spitter-combat.webp)
