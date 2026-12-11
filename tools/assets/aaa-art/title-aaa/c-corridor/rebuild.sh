#!/bin/sh
# Run from the checkout root. Single Blender process, four CPU threads.
set -eu
export PYTHONDONTWRITEBYTECODE=1
a=artifacts/nextgen/aaa-art/title-aaa/c-corridor
s=tools/assets/aaa-art/title-aaa/c-corridor
base=artifacts/nextgen/aaa-art/final/real/title
mkdir -p "$a/work" "$a/previz" "$a/plates" "$a/review"
cp "$base/book.json" "$a/book.json"
cp "$base/work/arsenal.blend" "$base/work/breacher.blend" "$a/work/"
blender -b -t 4 --python-exit-code 1 -P "$s/base.py" -- title --rough > "$a/work/baseline.log" 2>&1
node "$s/references.cjs"
for step in thumbnails pose light material atmosphere final; do
  blender -b -t 4 --python-exit-code 1 -P "$s/stage.py" -- "$step" > "$a/work/$step.log" 2>&1
  case "$step" in
    thumbnails) node "$s/finish.cjs" thumbs ;;
    light|material|atmosphere) node "$s/finish.cjs" look "$step" ;;
    final) node "$s/finish.cjs" ;;
  esac
done
