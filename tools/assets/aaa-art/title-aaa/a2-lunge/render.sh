#!/bin/sh
set -eu
export PYTHONDONTWRITEBYTECODE=1
kit=tools/assets/aaa-art/title-aaa/a2-lunge
out=artifacts/nextgen/aaa-art/title-aaa/a2-lunge
mkdir -p "$out/previz" "$out/work" "$out/plates" "$out/review"
blender -b -t 4 --python-exit-code 1 -P "$kit/scene.py" -- "$1" "$2" > "$out/work/$1-$2.log" 2>&1 || { tail -35 "$out/work/$1-$2.log"; exit 1; }
