"""Re-skin the shipped brute forelimbs without re-baking. MIT.

    blender -b -P tools/assets/actor-remodel/v5-heavy-astra/reskin.py -- /path/to/original/brute.glb

Rebuilds the base and elite low skins with ``heavy.sculpt`` (the same code
path as ``build.py``), exports their per-vertex bone weights, and lets
``rig.mjs`` write them into ``public/assets/models/brute.glb`` and
``plain/brute.glb``. Geometry, UVs, maps, LODs and clips stay byte-identical;
only skin attributes, joint extras and pad socket attachments change. A full
``build.py`` run produces the same rig from source.
"""
import importlib.util
import json
import sys
import tempfile
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
# proof_brute imports the astra-roster module named ``build``; load ours aside.
_spec = importlib.util.spec_from_file_location('v5_heavy_build', HERE / 'build.py')
build = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build)

TARGET = ROOT / 'public/assets/models/brute.glb'
PLAIN = ROOT / 'public/assets/models/plain/brute.glb'


def dump(obj):
    """Evaluated vertex positions and normalized top-four weights, as exported."""
    for modifier in obj.modifiers:
        if modifier.type == 'ARMATURE':
            modifier.show_viewport = False
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = obj.evaluated_get(depsgraph).to_mesh(preserve_all_data_layers=True, depsgraph=depsgraph)
    names = {g.index: g.name for g in obj.vertex_groups}
    positions, joints, weights = [], [], []
    for vertex in mesh.vertices:
        pairs = sorted(((names[g.group], g.weight) for g in vertex.groups if g.weight > 0),
                       key=lambda p: p[1], reverse=True)[:4]
        total = sum(w for _, w in pairs) or 1
        positions.extend(obj.matrix_world @ vertex.co)
        joints.append([n for n, _ in pairs])
        weights.append([w / total for _, w in pairs])
    obj.evaluated_get(depsgraph).to_mesh_clear()
    return {'positions': positions, 'joints': joints, 'weights': weights}


def main():
    source = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    lows, _markers, _accents, limbs = build.ranks()
    skins = {o.name: dump(o) for o in lows if not o.name.endswith('boss')}
    with tempfile.TemporaryDirectory(dir=HERE, prefix='.reskin-') as work:
        path = Path(work) / 'weights.json'
        path.write_text(json.dumps(skins))
        build.rig(source, [TARGET, PLAIN], limbs, work, weights=path, pack=True)


if __name__ == '__main__':
    main()
