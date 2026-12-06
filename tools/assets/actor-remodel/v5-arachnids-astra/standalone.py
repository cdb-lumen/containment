"""Bake a replacement skin against the original Matron or Pod's Blender-authored rig."""
import json
import runpy
import sys
from copy import deepcopy
from mathutils import Matrix

import bpy
import arachnid as A
from contract import make_contract


def build(asset, original, name, unit, sculpt, aliases, palette=None):
    work = A.ARTIFACTS / asset
    work.mkdir(parents=True, exist_ok=True)
    source = work / 'original.glb'
    # Generate the authored joint heads and exact native takes at their original scale.
    original_args = sys.argv
    try:
        sys.argv = [original, '--', f'--out={source}']
        template = runpy.run_path(str(A.HERE.parent / original))
    finally:
        sys.argv = original_args
    contract = work / 'rig.glb'
    make_contract(source, contract)
    A.kit.reset_scene()
    m = A.Arachnid(unit=unit)
    A.S.TILE = A.TILE * unit
    A.LOOK.update(unit=unit, work=work)
    sculpt(m, template)
    low = m.object(name)
    mask = low.data.attributes.new('k11_region', 'FLOAT2', 'POINT')
    mask.data.foreach_set('vector', [v for vent in m.region for v in (0., vent)])
    high = A.sculpt_high(low, m, target_tris=280000)
    A.S.atlas_uv([low], margin=.003)
    A.weight_atlas([low], m)
    paths = A.bake([(low, high)], {**A.PALETTE, **(palette or {})}, work / 'maps', name=asset, unit=unit)
    high_count = A.triangles(high)
    voxel_count = high["voxelTriangles"]
    bpy.data.objects.remove(high)
    A.strip_for_export(low)
    # Standalone Blender glTF exports carry Y-up vertices. K11 uses source Z-up.
    low.data.transform(Matrix(((1,0,0,0), (0,0,1,0), (0,-1,0,0), (0,0,0,1))))
    low.data.update()
    raw = work / f'{asset}-raw.glb'
    A.export_creature([low], raw, A.B.gltf_material(name, normal_scale=.62), A.B.map_order(paths), contract)
    doc, data = A.read_glb(raw)
    replacement = doc['nodes'].pop()
    doc['scenes'][0]['nodes'].remove(len(doc['nodes']))
    original_node = next(n for n in doc['nodes'] if n['name'] == name)
    original_node['mesh'] = replacement['mesh']
    for alias, native in aliases.items():
        clip = deepcopy(next(a for a in doc['animations'] if a['name'] == native))
        clip['name'] = alias
        doc['animations'].append(clip)
    doc['asset']['generator'] = 'Containment / V5 arachnids / Blender'
    doc['asset']['copyright'] = 'Original sculpture, rig, animation and finish: MIT (Containment).'
    A.write_glb(doc, data, raw)
    packed = A.B.pack_actor_glb(raw, asset, stage=work/'stage')
    metrics = {'high_tris': high_count, 'voxel_tris': voxel_count, 'low_tris': A.triangles(low), 'packed': packed}
    (work/'metrics.json').write_text(json.dumps(metrics, indent=2)+'\n')
    print(metrics, flush=True)
