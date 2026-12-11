"""Dev helper: list what the source GLBs contain (meshes, materials, actions)."""
import sys
from pathlib import Path
import bpy
ROOT = Path(__file__).resolve().parents[5]
try:
    import OpenImageIO as oiio
    print('OIIO', oiio.VERSION_STRING)
except Exception as e:
    print('NO OIIO', e)
import numpy
print('numpy', numpy.__version__)
try:
    import scipy; print('scipy', scipy.__version__)
except Exception as e:
    print('no scipy')
for name in sys.argv[sys.argv.index('--')+1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p = ROOT / name
    bpy.ops.import_scene.gltf(filepath=str(p))
    print('=====', name)
    for o in bpy.data.objects:
        extra = ''
        if o.type == 'MESH':
            extra = f'v={len(o.data.vertices)} f={len(o.data.polygons)} mats={[m.name if m else None for m in o.data.materials]} dims={tuple(round(d,2) for d in o.dimensions)} props={dict(o.items())}'
        print(' ', o.type, repr(o.name), 'parent=', o.parent.name if o.parent else None, extra)
    for a in bpy.data.actions:
        print('  ACTION', a.name, tuple(a.frame_range))
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        bs = m.node_tree.nodes.get('Principled BSDF')
        if bs:
            def val(n):
                s = bs.inputs[n]
                return ('TEX:' + s.links[0].from_node.type) if s.links else (tuple(round(x,3) for x in s.default_value) if hasattr(s.default_value,'__len__') else round(s.default_value,3))
            print('  MAT', m.name, 'base', val('Base Color'), 'metal', val('Metallic'), 'rough', val('Roughness'), 'emis', val('Emission Color'), val('Emission Strength'))
    for im in bpy.data.images:
        print('  IMG', im.name, tuple(im.size))
