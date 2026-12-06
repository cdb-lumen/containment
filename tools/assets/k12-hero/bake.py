"""Bake the analytic V5 hard surfaces onto one shared PBR atlas. Original MIT."""
import importlib.util
import json
from pathlib import Path

import bpy

import materials as M
from contract import export_marine

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'artifacts/v5-marine-preview/bakes'
KIT = ROOT / 'tools/assets/v5-pbr-kit'


def foundation(name):
    spec = importlib.util.spec_from_file_location('v5_marine_' + name, KIT / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def salvage_atlas(objects):
    """Reserve separate blocks so rig lamps can't bleed into the shared suit."""
    unwrap = foundation('sculpt').atlas_uv
    blocks = [(.012, .012, .713), (.015, .737, .249), (.287, .737, .249),
              (.737, .014, .249), (.737, .287, .249)]
    for obj, (u, v, span) in zip(objects, blocks):
        unwrap([obj], margin=.007, angle=63., method='smart')
        for loop in obj.data.uv_layers['Atlas'].data:
            x, y = loop.uv
            loop.uv = (u + x * span, v + y * span)


def bake_and_export(lows, highs, transform, *, pack, samples):
    baker = foundation('pbr_baker')
    salvage_atlas(lows)
    roles = {o: [s.material.get('k12Role', 'graphite') for s in o.material_slots] for o in lows}
    lookups = {}

    def surface_materials(obj, mode):
        def material(role):
            key = (role, mode)
            if key not in lookups:
                source = M.orm(role) if mode == 'orm' else M.get(role, {
                    'contact': 'render', 'normal': 'render', 'albedo': 'albedo',
                    'emissive': 'emission',
                }[mode]).copy()
                lookups[key] = source
            return lookups[key]
        return [material(role) for role in roles[obj]]

    def contact_occluders(obj):
        # The body is common to all variants. Each variant sees the body,
        # but no variant gets baked as an occluder into the shared body UVs.
        return () if obj == lows[0] else (lows[0],)

    paths = baker.bake_pbr(
        [(lo, hi, None) for lo, hi in zip(lows, highs)], OUT, name='salvage-marine',
        samples=samples, cage=.024, ray=.055, contact_distance=.075, emissive_margin=1,
        surface_materials=surface_materials, contact_occluders=contact_occluders,
    )
    for obj in lows:
        mesh = obj.data
        mesh.attributes.remove(mesh.attributes['v5_part'])
        mesh.transform(transform)
        mesh.update()
    raw = OUT / 'marine-raw.glb'
    stats = export_marine(
        lows, raw,
        baker.gltf_material('V5 Salvage Marine / ceramic, smoked glass and salvage steel',
                            emissive_strength=2.1, normal_scale=.74, occlusion=.65),
        baker.map_order(paths),
    )
    result = baker.pack_actor_glb(raw, 'marine', stage=OUT / 'stage') if pack else {}
    (OUT / 'metrics.json').write_text(json.dumps({'meshes': stats, 'packed_bytes': result}, indent=2) + '\n')
