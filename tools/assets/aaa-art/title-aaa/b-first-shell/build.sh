#!/bin/sh
# Rebuild candidate b-first-shell from the checkout root. One Blender process at a time.
#   sh tools/assets/aaa-art/title-aaa/b-first-shell/build.sh [previz|final|all]
set -eu
export PYTHONDONTWRITEBYTECODE=1
kit=tools/assets/aaa-art/title-aaa/b-first-shell
art=artifacts/nextgen/aaa-art/title-aaa/b-first-shell
what=${1:-all}
mkdir -p "$art/work" "$art/previz" "$art/plates" "$art/review"
# Inputs: the Astra KA12 beauty casting and the K12 two-hand hold, baked into this folder.
cp artifacts/nextgen/aaa-art/lookdev/astra/work/arsenal.blend "$art/work/arsenal.blend"
blender -b -t 3 --python-exit-code 1 -P "$kit/pose.py"

if [ "$what" = previz ] || [ "$what" = all ]; then
  # Step 2 thumbnails: three camera/staging variants at 960 x 540, eight samples.
  # (Variant B has since been refined; A and C are as judged.)
  for v in A B C; do
    blender -b -t 3 --python-exit-code 1 -P "$kit/scene.py" -- "$v" --rough
    cp "$art/work/rough/$v.png" "$art/previz/rebuilt-$v.png"
    node "$kit/review.cjs" "$art/previz/rebuilt-$v.png" "$art/previz/rebuilt-$v-menu.jpg" 960
  done
fi

if [ "$what" = final ] || [ "$what" = all ]; then
  # Final flat frame and the five registered plates at 2560 x 1440.
  blender -b -t 3 --python-exit-code 1 -P "$kit/scene.py" -- B
  blender -b -t 3 --python-exit-code 1 -P "$kit/scene.py" -- B --plates --samples 160 --only background midground hero foreground
  node "$kit/finish.cjs" "$art/work/final" B
fi
