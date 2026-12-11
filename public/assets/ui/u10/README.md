# U10 V5 — At the breach

Original rendered title / ending artwork, repository MIT. V5 K12 Breacher with shotgun (`breacher-carry.json`), read-only E9 ship kit, V5 enemies (`brute`, `crawler`, `stalker`), and `released-berth`. Marine/creature skeleton and motion attribution remains in `/asset-credits.html`. No source marine or creature asset is modified by this pipeline.

Blender Cycles and Node `sharp` are required. Ensure `artifacts/nextgen/title32-studio/breacher-carry.json` and `artifacts/nextgen/k12-work/hero/marine-selection.glb` exist, then render and package:

```sh
blender -b -t 4 --python-exit-code 1 -P tools/assets/u10-keyart/render_u10_v5.py -- --scene=all --out=artifacts/nextgen/u10-v5/final
node tools/assets/u10-keyart/deliver_u10.mjs --raw=artifacts/nextgen/u10-v5/final/title --ending=artifacts/nextgen/u10-v5/final/ending/ending.png --out=public/assets/ui/u10
```

Final title Cycles renders use 128 samples with denoising across five aligned 2560×1440 RGBA plates (`background`, `midground`, `hero`, `foreground`, `fog`), retaining the responsive WebP/JPEG/PNG delivery filenames. Fog is blurred 10px at source and composited at 0.55 alpha to match the DOM `.ka-fog` layer; static title composites (`title-{1280,1920,2560}.webp`, `title-1280.jpg`) are assembled directly from the five delivery plates.

The ending scene (`ending-{1280.jpg,1280.webp,1920.webp}`) depicts the breach transmission chamber and console; the live ending screen overlays the active K12 chosen-rig portrait as a terminated suit archive. Title motion, reduced motion, image ownership and nonblocking Start behavior are unchanged.
