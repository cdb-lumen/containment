# M10 motion adaptations

Blender-authored animation curves, temporary IK controls and export tooling were
created for Containment in November 2026. The generating Python/JavaScript source
uses the repository MIT license. Animation-only GLBs retain the existing model
skeletons and are distributed under CC BY-SA 4.0, consistently with the adapted
models. They contain no marine, weapon or creature mesh, skin, material or texture.

The six shipped banks were repacked on 2026-12-03 by
`tools/assets/i11-models/compact-motion.mjs`: curves are resampled within a 1e-4
tolerance, identical keys are shared and rotations are stored as normalized
16-bit values. Clip names, channel targets, durations, node names and rest
transforms are unchanged. This is a storage change to the same clips, not new
source data, and it does not change their license or attribution.

| File | Skeleton | Clips |
|---|---|---:|
| `marine-motion.glb` | Marine | 73 |
| `crawler-motion.glb` | Crawler | 35 |
| `stalker-motion.glb` | Stalker | 37 |
| `spitter-motion.glb` | Spitter | 34 |
| `carrier-motion.glb` | Carrier | 35 |
| `brute-motion.glb` | Brute, Warden and legacy Queen | 38 |

The Brood Matron and the brood pod do not use these banks. Their rigs and
embedded clips are original repository-MIT work.

Retained skeleton sources and contributors:

- Marine: Unvanquished human male/medium armor; Angel “Angelo” Bedolla,
  Jan “Stannum” van der Weg, Viech and animation contributors.
- Crawler: Dretch; Greg “Gregstein / Gregorein” Bak, Daniel “DandoomBuggy” McCarthy, gavlig.
- Stalker: Mantis/Basilisk; Sewer Hrehorowicz, Sergio “Cupside” Anes Alcolea, Stannum, gavlig.
- Spitter: Marauder; Sewer Hrehorowicz, Osiris, Russ Briggeman Jr., Burning Ice.
- Carrier: Dragoon; Khaos, Raphaël “RXMT” Moreault-Truchon, Enneract, Viech, gavlig.
- Brute: Tyrant; Gregstein, DandoomBuggy, gavlig.

Full retained source attributions, original license versions and source links:
[asset credits](../../../asset-credits.html). [CC BY-SA 4.0 license](https://creativecommons.org/licenses/by-sa/4.0/).
No third-party notice is replaced.
