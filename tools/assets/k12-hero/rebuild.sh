#!/bin/sh
# V5 salvage marine: packed game skins, close-up source and optional K12 art.
set -eu
cd "$(dirname "$0")/../../.."
export K11_THREADS=3 PYTHONDONTWRITEBYTECODE=1
B="blender -b -t 3 --python-exit-code 1"
$B -P tools/assets/k12-hero/marine.py -- --bake --export --hero
if [ "${1:-}" = "--legacy-art" ]; then
    $B -P tools/assets/k12-hero/portraits.py
    $B -P tools/assets/k12-hero/portraits.py -- --title
fi
