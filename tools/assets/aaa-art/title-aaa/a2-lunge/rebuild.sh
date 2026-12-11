#!/bin/sh
# From the checkout root. All Blender invocations are sequential.
set -eu
export PYTHONDONTWRITEBYTECODE=1
kit=tools/assets/aaa-art/title-aaa/a2-lunge
out=artifacts/nextgen/aaa-art/title-aaa/a2-lunge
mkdir -p "$out/work" "$out/previz" "$out/plates" "$out/review"
node "$kit/look.cjs"
blender -b -t 4 --python-exit-code 1 -P "$kit/baseline.py" -- finish eye > "$out/work/baseline.log" 2>&1
cp "$out/work/finish.png" "$out/work/unchanged-rough.png"
for lens in low eye high; do sh "$kit/render.sh" previz "$lens"; done
node "$kit/previz.cjs"
cp "$out/previz/eye-menu.png" "$out/previz/pick.png"
blender -b -t 4 --python-exit-code 1 -P "$kit/pose.py" > "$out/work/pose.log" 2>&1
sh "$kit/render.sh" light eye
sh "$kit/render.sh" finish eye
node "$kit/finish.cjs" study
sh "$kit/render.sh" details eye
sh "$kit/render.sh" final eye
node "$kit/finish.cjs"
