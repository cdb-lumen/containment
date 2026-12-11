#!/bin/sh
# Run from the checkout root. Blender runs sequentially with four worker threads.
set -eu
kit=tools/assets/aaa-art/title-aaa/a-lunge
out=artifacts/nextgen/aaa-art/title-aaa/a-lunge
mkdir -p "$out/work" "$out/previz" "$out/plates" "$out/review"
node "$kit/look.cjs"
for lens in low eye high; do sh "$kit/render.sh" previz "$lens"; done
node "$kit/previz.cjs"
cp "$out/previz/eye-menu.png" "$out/previz/pick.png"
sh "$kit/render.sh" light eye
sh "$kit/render.sh" finish eye
node "$kit/finish.cjs" study
sh "$kit/render.sh" final eye
node "$kit/finish.cjs"
