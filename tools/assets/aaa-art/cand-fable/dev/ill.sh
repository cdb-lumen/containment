#!/bin/sh
# Dev wrapper: quiet illustrate.py run. usage: dev/ill.sh <shot.json> [illustrate args...]
cd "$(dirname "$0")/../../../../.." || exit 1
blender -b -t 3 --python-exit-code 1 -P tools/assets/aaa-art/cand-fable/illustrate.py -- --shot "$@" 2>&1 | grep -E "illustrate\]|\[camera\]|Error|Traceback|File \"|^\w+Error|hold-check" | cut -c1-600
