# Title and ending rebuilds

The V5 title and ending key-art pipeline lives in `render_u10_v5.py` and `deliver_u10.mjs`. It imports K12 hero, V5 enemies (`brute`, `dretch`, `basilisk`), E9 ship kit, and `released-berth` read-only, overrides scene lighting/materials locally, and renders separated holdout-occluded parallax plates plus the ending breach chamber in Blender Cycles with denoising:

```sh
blender -b -t 4 --python-exit-code 1 -P tools/assets/u10-keyart/render_u10_v5.py -- --scene=all --out=artifacts/nextgen/u10-v5/final
node tools/assets/u10-keyart/deliver_u10.mjs --raw=artifacts/nextgen/u10-v5/final/title --ending=artifacts/nextgen/u10-v5/final/ending/ending.png --out=public/assets/ui/u10
```

Packaging requires Node (`sharp`). `--preview` renders faster 1920×1080 previews at reduced samples; full production renders 2560×1440 title plates at 128 samples and the 1920×1080 ending plate. Pass `--scene=title` or `--scene=ending` (or `--title-only` / `--ending-only` to `deliver_u10.mjs`) to rebuild either scene independently. All five layer names (`background`, `midground`, `hero`, `foreground`, `fog`) and responsive delivery sizes are preserved.

The title hero is staged by `hero.stage_hero(..., carry=breacher-carry.json)`, which runs the K12 close-up hold solver (`tools/assets/k12-hero/hold.py`, see its README): shouldered shotgun, IK arms, support hand on the pump. Its `[hold-check]` printout appears in the title render log. To rebuild only the title: `--scene=title --out=artifacts/nextgen/u10-v5/final`, then `deliver_u10.mjs --title-only --raw=artifacts/nextgen/u10-v5/final/title --out=public/assets/ui/u10`.
