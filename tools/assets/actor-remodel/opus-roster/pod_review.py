"""Brood pod stage sheet through Blender's glTF importer (single-sided). MIT.

blender -b -t 3 -P pod_review.py -- out/brood-pod.glb sheet.jpg
Samples the embedded `hatch` clip at sealed, swelling and opening times.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
model, sheet = Path(args[0]).resolve(), Path(args[1]).resolve()
STAGES = [('sealed', 0.0, (1.3, -2.3, 1.2)), ('sealed-top', 0.2, (.6, -1.4, 2.6)), ('swelling', .70, (.6, -1.4, 2.6)),
          ('swelling-late', .98, (1.3, -2.3, 1.2)), ('opening', 1.2, (.6, -1.4, 2.6)), ('open', 1.5, (.6, -1.4, 2.6)),
          ('open-side', 1.5, (1.3, -2.3, 1.2)), ('open-top', 1.5, (.01, -.2, 3.0))]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=str(model))
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
for o in scene.objects:
    if o.type == 'MESH':
        o.hide_render = '__lod_low' in o.name or not o.data.polygons
        for slot in o.material_slots:
            m = slot.material
            tree = m.node_tree
            bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
            out = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
            geo = tree.nodes.new('ShaderNodeNewGeometry')
            clear = tree.nodes.new('ShaderNodeBsdfTransparent')
            mix = tree.nodes.new('ShaderNodeMixShader')
            tree.links.new(geo.outputs['Backfacing'], mix.inputs[0])
            tree.links.new(bsdf.outputs[0], mix.inputs[1])
            tree.links.new(clear.outputs[0], mix.inputs[2])
            tree.links.new(mix.outputs[0], out.inputs['Surface'])
data = arm.animation_data
strip = next(s for t in data.nla_tracks for s in t.strips if 'hatch' in (t.name, s.name, s.action.name))
for t in data.nla_tracks:
    t.mute = True
data.action = strip.action
if strip.action_slot:
    data.action_slot = strip.action_slot
bpy.ops.mesh.primitive_plane_add(size=20)
deck = bpy.data.materials.new('deck')
deck.use_nodes = True
deck.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.048, .060, .072, 1)
bpy.context.object.data.materials.append(deck)
focus = Vector((0, 0, .38))


def light(name, pos, colour, power, size):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy, d.color, d.size = power, colour, size
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = pos
    o.rotation_euler = (focus - o.location).to_track_quat('-Z', 'Y').to_euler()


light('Key', (-1.5, -2, 3.5), (1, .86, .72), 160, 2)
light('Return', (1, 2, 2.5), (.58, .79, 1), 150, 1.5)
light('Fill', (2, -1.5, 1.5), (.85, .91, 1), 70, 1.5)
scene.world = bpy.data.worlds.new('w')
scene.world.color = (.09, .09, .09)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1.7
scene.render.engine = 'CYCLES'
scene.cycles.samples = 16
scene.cycles.use_denoising = True
scene.render.threads_mode = 'FIXED'
scene.render.threads = 3
scene.render.resolution_x = scene.render.resolution_y = 320
paths = []
for label, t, offset in STAGES:
    frame = t * 30
    scene.frame_set(int(frame), subframe=frame % 1)
    cam.location = focus + Vector(offset)
    cam.rotation_euler = (focus - cam.location).to_track_quat('-Z', 'Y').to_euler()
    p = sheet.parent / f'_{sheet.stem}-{label}.png'
    scene.render.filepath = str(p)
    bpy.ops.render.render(write_still=True)
    paths.append(p)
imgs = [bpy.data.images.load(str(p)) for p in paths]
S = 320
cols, rows = 4, 2
px = np.zeros((S * rows, S * cols, 4), np.float32)
for i, im in enumerate(imgs):
    a = np.array(im.pixels[:], np.float32).reshape(S, S, 4)
    r, c = rows - 1 - i // cols, i % cols
    px[r * S:(r + 1) * S, c * S:(c + 1) * S] = a
out_img = bpy.data.images.new('sheet', S * cols, S * rows)
out_img.pixels[:] = px.ravel()
out_img.filepath_raw = str(sheet)
out_img.file_format = 'JPEG' if sheet.suffix == '.jpg' else 'PNG'
out_img.save()
for p in paths:
    p.unlink()
