#!/bin/sh
# Run from the checkout root. Keep a single three-thread Blender process active.
set -eu
export PYTHONDONTWRITEBYTECODE=1
art=artifacts/nextgen/aaa-art/final/real/title
kit=tools/assets/aaa-art/real
astra=tools/assets/aaa-art/cand-astra
mkdir -p "$art/work"
if [ -f artifacts/nextgen/aaa-art/lookdev/astra/work/arsenal.blend ]; then
  cp artifacts/nextgen/aaa-art/lookdev/astra/work/arsenal.blend "$art/work/arsenal.blend"
elif [ ! -f "$art/work/arsenal.blend" ]; then
  CONTAINMENT_ILLUSTRATION_OUTPUT="$art" blender -b -t 3 --python-exit-code 1 -P "$astra/arsenal.py"
fi
blender -b -t 3 --python-exit-code 1 -P "$kit/title_pose.py"
blender -b -t 3 --python-exit-code 1 -P "$kit/title.py" -- title
node "$kit/title_finish.cjs" title .40
blender -b -t 3 --python-exit-code 1 -P "$kit/title.py" -- plates
node "$kit/title_finish.cjs" plates .18
blender -b -t 3 --python-exit-code 1 -P "$kit/title.py" -- ending
node "$kit/title_finish.cjs" ending .35
