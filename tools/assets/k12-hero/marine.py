"""V5 Salvage Marine on the untouched K10 skeleton. Original MIT.

  blender -b -t 3 -P tools/assets/k12-hero/marine.py -- --preview
  blender -b -t 3 -P tools/assets/k12-hero/marine.py -- --bake --export
  blender -b -t 3 -P tools/assets/k12-hero/marine.py -- --hero --portrait-kit

All authored skins use metres until D places them back in source coordinates.
"""
import json
import math
import sys
import zlib
from pathlib import Path
import bpy
from mathutils import Matrix, Vector as V

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(ROOT / 'tools/assets/k10-marine'))
import kit
from body import RIGS
from helmet import SELECTED
from salvage import Salvage, SalvageHelmet

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WORK = ROOT / 'artifacts/nextgen/k12-work'
PREVIEW = ROOT / 'artifacts/v5-marine-preview'
S = 6.8
D = Matrix(((0, -S, 0, 0), (S, 0, 0, 0), (0, 0, S, 0), (0, 0, 0, 1)))


def arg(name, default=None):
    return next((a.split('=', 1)[1] for a in ARGS if a.startswith('--' + name + '=')), default)


def load_contract():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / 'tools/assets/k10-marine/marine-contract.glb'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.animation_data_clear()
    for b in arm.pose.bones:
        b.matrix_basis.identity()
    Di = D.inverted()
    joints = {b.name: Di @ (arm.matrix_world @ b.head_local) for b in arm.data.bones}
    tails = {b.name: Di @ (arm.matrix_world @ b.tail_local) for b in arm.data.bones}
    return arm, joints, tails


def build(joints, tails, high):
    col = bpy.data.collections.new('k12 ' + ('high' if high else 'low'))
    bpy.context.scene.collection.children.link(col)
    suit_type = Salvage
    if high and "--hero-v2" in ARGS:
        from closeup_suit import CloseupSuit
        suit_type = CloseupSuit
    suit = suit_type(joints, tails, high, col)
    suit.build_body()
    helmet = SalvageHelmet(SELECTED, high, col)
    suit.groups['body'].extend(helmet.build())
    for rig in RIGS:
        suit.build_rig(rig)
    result = []
    for key, objects in suit.groups.items():
        seen = {}
        for obj in objects:
            kit.apply_all(obj)
            name = obj.name.split('.')[0]
            seen[name] = seen.get(name, 0) + 1
            # Semantic names survive differences in source tessellation. The
            # ordinal separates repeated cast parts such as belt pouches.
            part = zlib.crc32(f'{name}:{seen[name]}'.encode()) & 0x7fffffff
            if not high:
                mask = obj.data.attributes.new('rig_paint', 'FLOAT', 'FACE')
                for e in mask.data:
                    e.value = obj.get('v5Paint', 0.)
            attr = obj.data.attributes.new('v5_part', 'INT', 'FACE')
            for e in attr.data:
                e.value = part
        name = 'k10-body' if key == 'body' else 'k10-rig-' + key
        result.append(kit.join(objects, name + ('-high' if high else '')))
    for obj in list(col.objects):
        if obj not in result:
            bpy.data.objects.remove(obj, do_unlink=True)
    return result


def studio(scene, samples=48):
    from render_device import choose_render_device
    scene.render.engine = 'CYCLES'; choose_render_device(scene)
    scene.cycles.samples = samples; scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = -.7
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.03, .04, .05, 1); bg.inputs[1].default_value = .5
    for name, loc, power, size, colour in [('key', (2.6, 3.2, 3.2), 520, 2.2, (1, .9, .8)), ('rim', (-2.4, -2.6, 3.0), 700, 1.5, (.6, .8, 1)),
                                           ('fill', (-3, 2.5, 1.2), 110, 3, (.6, .75, .9))]:
        bpy.ops.object.light_add(type='AREA', location=loc); l = bpy.context.object; l.name = name
        l.data.energy = power; l.data.size = size; l.data.color = colour
        l.rotation_euler = (V((0, 0, 1.1)) - l.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -.002)); floor = bpy.context.object
    m = bpy.data.materials.new('review floor'); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .025, .03, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .6
    floor.data.materials.append(m)
    return floor


def review(low, high):
    scene = bpy.context.scene
    out = WORK / ('review-' + arg('round', '0')); out.mkdir(parents=True, exist_ok=True)
    floor = studio(scene, int(arg('samples', '40')))
    if '--xray' in ARGS:   # HERO19: undersuit in flat red, to find where it shows through the plates
        for o in low:
            for slot in o.material_slots:
                if slot.material and slot.material.get('k12Role') == 'fabric':
                    red = bpy.data.materials.new('xray'); red.use_nodes = True
                    red.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1, 0, 0, 1)
                    slot.material = red
        print('XRAY', sorted({s.material.get('k12Role', s.material.name) for o in low for s in o.material_slots if s.material}), flush=True)
    bpy.ops.object.camera_add(); cam = bpy.context.object; scene.camera = cam
    files = []
    views = arg('views', 'beauty,back,game').split(',')
    for rig in RIGS:
        for view in views:
            if view == 'face' and rig != 'breacher':
                continue
            use_high = not view.startswith('g')
            for o in low + high:
                is_high = o.name.endswith('-high')
                o.hide_render = (is_high != use_high) or (o.name.startswith('k10-rig-') and not o.name.startswith('k10-rig-' + rig))
            if view == 'beauty':
                d, tgt, lens, res = V((.75, 1, .12)), V((0, 0, 1.04)), 78, (540, 720)
            elif view == 'face':
                d, tgt, lens, res = V((.55, 1, .15)), V((0, .02, 1.70)), 85, (700, 700)
            elif view == 'back':
                d, tgt, lens, res = V((-.7, -1, .45)), V((0, 0, 1.08)), 78, (540, 720)
            elif view == 'game':   # in-game: 50° down, marine ~130 px tall
                d, tgt, lens, res = V((.3, -.9, 1.6)), V((0, 0, 1.0)), 50, (200, 200)
            else:   # HERO19 'g<deg>': game camera at 52° down, marine yawed so it faces <deg> (0 = screen right)
                a = math.radians(float(view[1:]) + 90)
                d, tgt, lens, res = V((-math.sin(a) * .62, -math.cos(a) * .62, .8)), V((0, 0, 1.0)), 50, (200, 200)
            d.normalize()
            cam.location = tgt + d * (6.2 if view != 'face' else 2.2); cam.data.lens = lens
            if view.startswith('g'):
                cam.location = tgt + d * 3.6
            cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            scene.render.resolution_x, scene.render.resolution_y = res
            floor.hide_render = view.startswith('g')
            scene.render.film_transparent = view.startswith('g')
            path = out / f'{rig}-{view}.png'; scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            files.append(str(path))
    (out / 'files.json').write_text(json.dumps(files))
    print('K12 REVIEW', out, flush=True)


def preview(objects):
    """Fast bind-pose silhouette pass with no bakes, posing or textures."""
    out = PREVIEW / ('silhouette-' + arg('round', '1'))
    out.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.view_settings.view_transform = 'Standard'
    shade = scene.display.shading
    shade.light = 'STUDIO'
    shade.color_type = 'MATERIAL'
    shade.show_cavity = True
    shade.cavity_type = 'BOTH'
    shade.background_type = 'WORLD'
    scene.world.color = (.042, .054, .069)
    cam = bpy.data.objects.new('V5 silhouette camera', bpy.data.cameras.new('V5 silhouette camera'))
    scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 600, 720
    scene.render.image_settings.file_format = 'PNG'
    for rig in RIGS:
        for obj in objects:
            obj.hide_render = obj.name not in ('k10-body', 'k10-rig-' + rig)
        for tag, direction, height, size in (
            ('front', (.52, 1, .10), 1.04, 2.45),
            ('back', (-.59, -1, .27), 1.08, 2.45),
            ('high', (.48, -.64, 1), 1.14, 2.26),
        ):
            target = V((0, -.02, height))
            cam.location = target + V(direction).normalized() * 5
            cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
            cam.data.ortho_scale = size
            scene.render.filepath = str(out / f'{rig}-{tag}.png')
            bpy.ops.render.render(write_still=True)


def stats(objs):
    return {o.name: kit.triangles(o) for o in objs}


def main():
    if '--hero-v2' in ARGS:
        if not {'--hero', '--portrait-kit'}.issubset(ARGS) or any(
                flag in ARGS for flag in ('--bake', '--export', '--review', '--preview')):
            raise ValueError('Build the close-up model with --hero --portrait-kit --hero-v2')
    arm, joints, tails = load_contract()
    arm.hide_render = True
    if '--hero' in ARGS and not any(flag in ARGS for flag in ('--bake', '--review', '--preview')):
        low = []
    else:
        low = build(joints, tails, False)
        print('V5 MARINE full game meshes', json.dumps(stats(low)), flush=True)
    if '--preview' in ARGS:
        preview(low)
        return
    high = build(joints, tails, True) if any(flag in ARGS for flag in ('--review', '--bake', '--hero')) else []
    if high:
        print('V5 MARINE high sources', json.dumps(stats(high)), flush=True)
    if '--review' in ARGS:
        review(low, high)
    if '--bake' in ARGS:
        from bake import bake_and_export
        bake_and_export(low, high, D, pack='--export' in ARGS, samples=int(arg('samples', '24')))
    if '--hero' in ARGS:
        import hero
        if '--portrait-kit' in ARGS:
            model = 'marine-selection-v2.glb' if '--hero-v2' in ARGS else 'marine-selection.glb'
            hero.HERO_GLB = hero.HERO_GLB.with_name(model)
        if '--hero-v2' in ARGS:
            high[0].name = 'k10-body-high-v2'
        hero.save_hero(arm, high, D)


if __name__ == '__main__':
    main()
