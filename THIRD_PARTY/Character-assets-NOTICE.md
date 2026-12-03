# Character and arsenal asset scope after the Wave-1 rebuilds

Shipping character and weapon artwork is original repository-MIT work. No Unvanquished body, armour, creature or weapon mesh or texture remains in any shipping GLB under `public/assets/models/`, `public/assets/models/plain/` or `public/assets/brood-growth/`.

| Shipped file | Original artwork (MIT) | Rebuild source |
|---|---|---|
| `marine.glb` | Salvage marine body and four rig modules, textures | `tools/assets/actor-remodel/opus/marine.py` |
| `dretch.glb`, `basilisk.glb`, `dragoon.glb`, `brute.glb` | Crawler, Stalker, Carrier, Brute and Warden bodies, elite skins and finish | `tools/assets/actor-remodel/astra-roster/` |
| `marauder.glb` | Spitter body, elite skin and finish | `tools/assets/actor-remodel/opus-roster/` |
| `matron.glb` | Brood Matron mesh, materials, armature and five clips | `tools/assets/actor-remodel/astra/matron.py` |
| `brood-pod.glb`, `brood-pod-ktx.glb` | Brood pod mesh, rig, animation and finish | `tools/assets/actor-remodel/astra-roster/pod.py` |
| `tyrant.glb` | Legacy Reactor Vault Queen K11 body and baked textures (legacy saves only) | `tools/assets/k11-creatures/` |
| `pistol.glb`, `rifle.glb`, `shotgun.glb`, `plasma.glb`, `rocket.glb` | KA12 arsenal geometry and baked textures | `tools/assets/ka12-weapons/` |

The Matron and the brood pod are original throughout, including rig and animation. No third-party data remains in them.

Unvanquished character skeletons, joint hierarchy/rest transforms, inverse bind data, attachment sockets and retained legacy animation clips remain in `marine.glb`, `dretch.glb`, `basilisk.glb`, `marauder.glb`, `dragoon.glb`, `brute.glb` and `tyrant.glb`, in both `public/assets/models/` and `public/assets/models/plain/`. The animation-only motion banks in `public/assets/models/motion/` hold Containment-authored clips on those retained skeletons and remain separately attributed in `public/assets/models/motion/CREDITS.md`. These data keep the Creative Commons terms and source contributors in `public/asset-credits.html`; MIT does not relicense them. Tyrant attribution covers the Brute, the Warden and the legacy Queen; the legacy Queen overlay remains applicable.

The offline actor, motion and weapon packers use glTF Transform and meshoptimizer under their MIT licenses; see `glTF-Transform-LICENSE.txt` and `meshoptimizer-LICENSE.txt`. Weapon textures are encoded to KTX2 offline with Khronos KTX-Software `toktx`; see `T12-textures-NOTICE.md`. None of these tools ship. The runtime decoder bundled in Three.js uses meshoptimizer; existing Three and meshoptimizer notices are retained.
