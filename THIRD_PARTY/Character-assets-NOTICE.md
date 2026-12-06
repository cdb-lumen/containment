# Character and arsenal asset scope after the V5 rebuilds

Shipping character and weapon artwork is original repository-MIT work. No Unvanquished body, armour, creature or weapon mesh or texture remains in any shipping GLB under `public/assets/models/`, `public/assets/models/plain/` or `public/assets/brood-growth/`.

The original MIT V5 sculpts and Blender Cycles PBR textures baked on Metal replace the earlier unit rebuilds. The retained Unvanquished skeletons, sockets and clips keep their Creative Commons attribution and are not relicensed under MIT.

| Shipped file | Original artwork (MIT) | Rebuild source |
|---|---|---|
| `marine.glb` | V5 salvage marine body, four rig modules and PBR textures | `tools/assets/k12-hero/` (`marine.py`, `rebuild.sh`) and `tools/assets/v5-pbr-kit/` |
| `brute.glb` | V5 Brute, elite Brute and Warden sculpts and PBR textures | `tools/assets/actor-remodel/v5-heavy-astra/` and `tools/assets/v5-pbr-kit/` |
| `dretch.glb`, `marauder.glb` | V5 Crawler and Spitter base and elite sculpts and PBR textures | `tools/assets/actor-remodel/v5-swarm-sol/` and `tools/assets/v5-pbr-kit/` |
| `basilisk.glb`, `dragoon.glb` | V5 Stalker and Carrier base and elite sculpts and PBR textures | `tools/assets/actor-remodel/v5-arachnids-sol/` and `tools/assets/v5-pbr-kit/` |
| `matron.glb` | V5 Brood Matron sculpt and PBR textures, original armature and five clips | `tools/assets/actor-remodel/v5-arachnids-astra/matron.py` and `tools/assets/v5-pbr-kit/` |
| `brood-pod.glb`, `brood-pod-ktx.glb` | V5 brood pod sculpt and PBR textures, original rig and animation | `tools/assets/actor-remodel/v5-arachnids-astra/pod.py` and `tools/assets/v5-pbr-kit/` |
| `tyrant.glb` | Legacy Reactor Vault Queen K11 body and baked textures (legacy saves only) | `tools/assets/k11-creatures/` |
| `pistol.glb`, `rifle.glb`, `shotgun.glb`, `plasma.glb`, `rocket.glb` | KA12 arsenal geometry and baked textures | `tools/assets/ka12-weapons/` |

The Matron and the brood pod are original throughout, including rig and animation. No third-party data remains in them.

Unvanquished character skeletons, joint hierarchy/rest transforms, inverse bind data, attachment sockets and retained legacy animation clips remain in `marine.glb`, `dretch.glb`, `basilisk.glb`, `marauder.glb`, `dragoon.glb`, `brute.glb` and `tyrant.glb`, in both `public/assets/models/` and `public/assets/models/plain/`. The animation-only motion banks in `public/assets/models/motion/` hold Containment-authored clips on those retained skeletons and remain separately attributed in `public/assets/models/motion/CREDITS.md`. These data keep the Creative Commons terms and source contributors in `public/asset-credits.html`; MIT does not relicense them. Tyrant attribution covers the Brute, the Warden and the legacy Queen; the legacy Queen overlay remains applicable.

The offline actor, motion and weapon packers use glTF Transform and meshoptimizer under their MIT licenses; see `glTF-Transform-LICENSE.txt` and `meshoptimizer-LICENSE.txt`. Weapon textures are encoded to KTX2 offline with Khronos KTX-Software `toktx`; see `T12-textures-NOTICE.md`. None of these tools ship. The runtime decoder bundled in Three.js uses meshoptimizer; existing Three and meshoptimizer notices are retained.
