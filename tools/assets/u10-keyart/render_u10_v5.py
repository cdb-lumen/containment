"""U10 V5 Key Art & Final Transmission Cycles Renderer.

Authoring script for:
  1. Main Menu parallax plates + composite (`background`, `midground`, `hero`,
     `foreground`, `fog`) at 2560x1440.
  2. Final Transmission sacrifice ending (`ending.png`) at 1920x1080.

Reads ONLY V5/E9/K12 assets (`marine-selection.glb`, `brute.glb`, `dretch.glb`,
`basilisk.glb`, `e9-ship-kit`, `released-berth.glb`). Never imports pre-V5
`tyrant.glb`.

Usage:
  blender -b -t 4 --python-exit-code 1 -P tools/assets/u10-keyart/render_u10_v5.py -- --scene=title --preview
  blender -b -t 4 --python-exit-code 1 -P tools/assets/u10-keyart/render_u10_v5.py -- --scene=ending --preview
  blender -b -t 4 --python-exit-code 1 -P tools/assets/u10-keyart/render_u10_v5.py -- --scene=all
"""
import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Matrix, Vector as V

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'tools/assets/k10-marine'))
from render_device import choose_render_device  # noqa: E402
sys.path.insert(0, str(ROOT / 'tools/assets/k12-hero'))
import hero  # noqa: E402

hero.HERO_GLB = ROOT / 'artifacts/nextgen/k12-work/hero/marine-selection.glb'


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--scene', choices=['title', 'ending', 'all'], default='all')
    p.add_argument('--preview', action='store_true', help='Fast 50%/32-sample preview')
    p.add_argument('--plates', default='background,midground,hero,foreground,fog')
    p.add_argument('--out', type=Path, default=ROOT / 'artifacts/nextgen/u10-v5')
    return p.parse_args(argv)


def reset_cycles(width, height, samples, exposure=-0.52):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_render_device(scene)
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.volume_bounces = 2
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transparent_max_bounces = 8
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = exposure
    scene.world = bpy.data.worlds.new('U10World')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.008, 0.018, 0.028, 1.0)
    bg.inputs[1].default_value = 0.08
    return scene


def hide_gltf_helpers():
    for o in bpy.data.objects:
        if o.name.startswith('Icosphere') or any(c.name == 'glTF_not_exported' for c in o.users_collection):
            o.hide_render = True
            o.visible_camera = False


def make_mat(name, color, metallic=0.35, roughness=0.35, emission=0.0, emission_color=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color, 1.0)
    bs.inputs['Metallic'].default_value = metallic
    bs.inputs['Roughness'].default_value = roughness
    bs.inputs['Emission Color'].default_value = (*(emission_color or color), 1.0)
    bs.inputs['Emission Strength'].default_value = emission
    return mat


def make_wet_steel_mat(name='WetDeckSteel'):
    """Dark reflective steel deck with organic moisture roughness variation."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    bs = nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.018, 0.030, 0.042, 1.0)
    bs.inputs['Metallic'].default_value = 0.86

    tex = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 2.8
    noise.inputs['Detail'].default_value = 5.0
    noise.inputs['Roughness'].default_value = 0.55
    links.new(tex.outputs['Object'], noise.inputs['Vector'])

    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[0].color = (0.10, 0.10, 0.10, 1.0)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.30, 0.30, 0.30, 1.0)
    links.new(noise.outputs['Fac'], ramp.inputs[0])
    links.new(ramp.outputs['Color'], bs.inputs['Roughness'])

    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.035
    bump.inputs['Distance'].default_value = 0.01
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return mat


def make_contact_shadow_mat(name='ContactShadowMat', darkness=0.84):
    """Soft radial-gradient transparent shadow decal for midground creature grounding."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out_n = nodes.new('ShaderNodeOutputMaterial')
    transp = nodes.new('ShaderNodeBsdfTransparent')
    dark = nodes.new('ShaderNodeBsdfDiffuse')
    dark.inputs['Color'].default_value = (0.004, 0.009, 0.015, 1.0)
    mix = nodes.new('ShaderNodeMixShader')

    tex = nodes.new('ShaderNodeTexCoord')
    grad = nodes.new('ShaderNodeTexGradient')
    grad.gradient_type = 'QUADRATIC_SPHERE'
    mapping = nodes.new('ShaderNodeMapping')
    mapping.inputs['Location'].default_value = (-1.0, -1.0, 0.0)
    mapping.inputs['Scale'].default_value = (2.0, 2.0, 1.0)
    links.new(tex.outputs['UV'], mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'], grad.inputs['Vector'])

    mul = nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = darkness
    links.new(grad.outputs['Fac'], mul.inputs[0])

    links.new(mul.outputs[0], mix.inputs['Fac'])
    links.new(transp.outputs['BSDF'], mix.inputs[1])
    links.new(dark.outputs['BSDF'], mix.inputs[2])
    links.new(mix.outputs['Shader'], out_n.inputs['Surface'])
    return mat


def add_contact_shadow(name, loc, sx, sy, mat, reg):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(loc[0], loc[1], loc[2]))
    o = bpy.context.object
    o.name = name
    o.scale = (sx, sy, 1.0)
    o.data.materials.append(mat)
    reg(o)
    return o


def grade_e9_materials(dark_factor=0.34):
    """Grade E9 ship kit materials from bright lab ceramic to weathered dark hull steel."""
    for m in bpy.data.materials:
        if not m.name.startswith('e9-') or not m.use_nodes:
            continue
        nt = m.node_tree
        bs = nt.nodes.get('Principled BSDF')
        if not bs:
            continue
        if m.name == 'e9-cyan':
            bs.inputs['Emission Strength'].default_value = 3.6
            continue
        if m.name == 'e9-amber':
            bs.inputs['Emission Strength'].default_value = 3.4
            continue
        if m.name in ('e9-green', 'e9-red', 'e9-violet'):
            continue
        bc_inp = bs.inputs['Base Color']
        factor = dark_factor
        if 'ceramic' in m.name:
            factor = dark_factor * 0.65
            bs.inputs['Metallic'].default_value = 0.28
            bs.inputs['Roughness'].default_value = 0.44
        elif 'floor' in m.name:
            factor = dark_factor * 0.60
            bs.inputs['Metallic'].default_value = 0.48
            bs.inputs['Roughness'].default_value = 0.26
        elif 'body' in m.name or 'trim' in m.name:
            factor = dark_factor * 0.80
            bs.inputs['Metallic'].default_value = 0.70
            bs.inputs['Roughness'].default_value = 0.34

        if bc_inp.links:
            src_sock = bc_inp.links[0].from_socket
            nt.links.remove(bc_inp.links[0])
            mul = nt.nodes.new('ShaderNodeMix')
            mul.data_type = 'RGBA'
            mul.blend_type = 'MULTIPLY'
            mul.inputs[0].default_value = 1.0
            mul.inputs[7].default_value = (factor * 0.84, factor * 0.96, factor * 1.08, 1.0)
            nt.links.new(src_sock, mul.inputs[6])
            nt.links.new(mul.outputs[2], bc_inp)


def area_light(name, loc, energy, size, color, target, spread_deg=180.0):
    bpy.ops.object.light_add(type='AREA', location=loc)
    l = bpy.context.object
    l.name = name
    l.data.energy = energy
    l.data.size = size
    l.data.color = color
    l.data.spread = math.radians(spread_deg)
    l.rotation_euler = (V(target) - l.location).to_track_quat('-Z', 'Y').to_euler()
    return l


def spot_light(name, loc, energy, spot_deg, blend, color, target, radius=0.15):
    bpy.ops.object.light_add(type='SPOT', location=loc)
    l = bpy.context.object
    l.name = name
    l.data.energy = energy
    l.data.spot_size = math.radians(spot_deg)
    l.data.spot_blend = blend
    l.data.color = color
    l.data.shadow_soft_size = radius
    l.rotation_euler = (V(target) - l.location).to_track_quat('-Z', 'Y').to_euler()
    return l


def add_box(name, loc, size, mat, reg, rot_deg=(0, 0, 0), bevel=0.018):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    o.data.materials.append(mat)
    if bevel > 0:
        m = o.modifiers.new('Bevel', 'BEVEL')
        m.width = bevel
        m.segments = 2
        o.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    reg(o)
    return o


def add_tube(name, pts, radius, mat, reg, rads=None):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 3
    spl = data.splines.new('BEZIER')
    spl.bezier_points.add(len(pts) - 1)
    for i, (kp, co) in enumerate(zip(spl.bezier_points, pts)):
        kp.co = co
        kp.handle_left_type = 'AUTO'
        kp.handle_right_type = 'AUTO'
        if rads is not None:
            kp.radius = rads[i]
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    reg(o)
    return o


def add_mesh(name, verts, faces, mat, reg, thickness=0.0):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.materials.append(mat)
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    if thickness > 0:
        s = o.modifiers.new('Solidify', 'SOLIDIFY')
        s.thickness = thickness
    reg(o)
    return o


class E9Kit:
    """Read-only E9 ship-kit prefab library instancer."""

    def __init__(self, dark_factor=0.34):
        self.prefabs = {}
        for rel in ('structure/structure.glb', 'clinical/clinical.glb', 'industrial/kit.glb'):
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/e9-ship-kit' / rel))
            imported = [o for o in bpy.data.objects if o not in before]
            for o in imported:
                if o.parent is None and o.type == 'EMPTY':
                    key = o.name.split('.')[0]
                    self.prefabs[key] = o
                o.hide_render = True
                o.visible_camera = False
        hide_gltf_helpers()
        grade_e9_materials(dark_factor=dark_factor)

    def spawn(self, prefab, loc, rot_deg=(0, 0, 0), scale=(1, 1, 1), reg=None):
        src = self.prefabs[prefab]
        created = []

        def clone(obj, parent=None):
            c = obj.copy()
            bpy.context.collection.objects.link(c)
            c.hide_render = False
            c.visible_camera = True
            c.parent = parent
            c.matrix_parent_inverse = Matrix.Identity(4)
            c.matrix_basis = obj.matrix_local.copy()
            if reg is not None:
                reg(c)
            created.append(c)
            for ch in obj.children:
                clone(ch, c)
            return c

        root = clone(src)
        rot_m = Euler(tuple(math.radians(a) for a in rot_deg), 'XYZ').to_matrix().to_4x4()
        root.matrix_world = Matrix.Translation(loc) @ rot_m @ Matrix.Diagonal((*scale, 1.0))
        bpy.context.view_layer.update()
        return root, created


def pose_nla(arm, action_name, progress):
    data = arm.animation_data
    if not data:
        return
    for track in data.nla_tracks:
        track.mute = True
    for track in data.nla_tracks:
        for strip in track.strips:
            if action_name not in (track.name, strip.name, strip.action.name):
                continue
            data.action = strip.action
            if getattr(strip, 'action_slot', None):
                data.action_slot = strip.action_slot
            s0, s1 = strip.action.frame_range
            f = s0 + (s1 - s0) * progress
            bpy.context.scene.frame_set(math.floor(f), subframe=f % 1)
            bpy.context.view_layer.update()
            return
    raise ValueError(f'Action {action_name} not found on {arm.name}')


def evaluated_bbox(meshes):
    deps = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in meshes:
        ev = o.evaluated_get(deps)
        pts.extend([ev.matrix_world @ v.co for v in ev.data.vertices])
    lo = V((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = V((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def import_v5_creature(glb_name, mesh_name, action, progress, loc, yaw_deg, height_m,
                       tilt_deg=(0, 0, 0), reg=None, ground_z=None, emissive_scale=1.0,
                       head_pitch_deg=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/models/plain' / f'{glb_name}.glb'))
    imported = [o for o in bpy.data.objects if o not in before]
    hide_gltf_helpers()
    arm = next(o for o in imported if o.type == 'ARMATURE')
    grp = bpy.data.objects.new(f'V5_{mesh_name}', None)
    bpy.context.collection.objects.link(grp)
    aspect = 1.0
    active_meshes = []
    hidden = set()
    for o in imported:
        if o.name.startswith('Icosphere') or any(c.name == 'glTF_not_exported' for c in o.users_collection):
            o.hide_render = True
            hidden.add(o)
            continue
        if o.parent is None:
            o.parent = grp
        if o.type == 'MESH':
            keep = (o.name.split('.')[0] == mesh_name)
            o.hide_render = not keep
            if keep:
                active_meshes.append(o)
                if o.get('k11Aspect'):
                    aspect = float(o['k11Aspect'])
                for m in o.data.materials:
                    if m and m.use_nodes and emissive_scale != 1.0:
                        bs = m.node_tree.nodes.get('Principled BSDF')
                        if bs:
                            bs.inputs['Emission Strength'].default_value *= emissive_scale
            else:
                hidden.add(o)
    grp.scale.z = aspect
    bpy.context.view_layer.update()
    pose_nla(arm, action, progress)
    if head_pitch_deg != 0.0:
        for bn in ('neck', 'head'):
            b = arm.pose.bones.get(bn)
            if b:
                b.matrix = b.matrix @ Matrix.Rotation(math.radians(head_pitch_deg * 0.5), 4, 'Z')
                bpy.context.view_layer.update()
    grp.rotation_euler = (
        math.radians(tilt_deg[0]),
        math.radians(tilt_deg[1]),
        math.radians(yaw_deg),
    )
    bpy.context.view_layer.update()
    lo, hi = evaluated_bbox(active_meshes)
    scale = height_m / max(0.05, hi.z - lo.z)
    grp.scale *= scale
    bpy.context.view_layer.update()
    lo2, hi2 = evaluated_bbox(active_meshes)
    cx = (lo2.x + hi2.x) * 0.5
    cy = (lo2.y + hi2.y) * 0.5
    target_z = ground_z if ground_z is not None else loc[2]
    grp.location += V((loc[0] - cx, loc[1] - cy, target_z - lo2.z))
    bpy.context.view_layer.update()
    all_objs = [grp] + imported
    if reg is not None:
        for o in all_objs:
            reg(o, hidden_flag=(o in hidden))
    return grp, active_meshes, all_objs


def shift_camera_to_screen(scene, cam, world_pt, target_u, target_v):
    bpy.context.view_layer.update()
    for axis, target, prop in ((0, target_u, 'shift_x'), (1, target_v, 'shift_y')):
        before = world_to_camera_view(scene, cam, world_pt)[axis]
        cur = getattr(cam.data, prop)
        setattr(cam.data, prop, cur + 0.01)
        bpy.context.view_layer.update()
        after = world_to_camera_view(scene, cam, world_pt)[axis]
        if abs(after - before) > 1e-6:
            setattr(cam.data, prop, cur + (target - before) * 0.01 / (after - before))
        bpy.context.view_layer.update()


# =============================================================================
# SCENE 1: MAIN MENU KEY ART (5 PARALLAX PLATES)
# =============================================================================
def build_title_scene(out_dir, preview=False, plates_arg='background,midground,hero,foreground,fog'):
    w, h = (1280, 720) if preview else (2560, 1440)
    samples = 32 if preview else 128
    scene = reset_cycles(w, h, samples, exposure=-0.52)
    out_dir.mkdir(parents=True, exist_ok=True)

    plates = {n: [] for n in ('background', 'midground', 'hero', 'foreground', 'fog')}
    hidden = set()

    def reg(plate):
        def _add(o, hidden_flag=False):
            plates[plate].append(o)
            o['u10Plate'] = plate
            if hidden_flag:
                hidden.add(o)
        return _add

    reg_bg = reg('background')
    reg_mg = reg('midground')
    reg_hero = reg('hero')
    reg_fg = reg('foreground')
    reg_fog = reg('fog')

    # Materials
    steel_dark = make_mat('CorridorDarkSteel', (0.012, 0.021, 0.028), metallic=0.78, roughness=0.40)
    steel_rib = make_mat('CorridorSteelRib', (0.044, 0.068, 0.086), metallic=0.84, roughness=0.28)
    fracture_edge = make_mat('TornFractureSteel', (0.15, 0.20, 0.23), metallic=0.88, roughness=0.22)
    cable_mat = make_mat('DarkCableRubber', (0.009, 0.013, 0.017), metallic=0.14, roughness=0.58)
    wet_deck = make_wet_steel_mat('WetCorridorDeck')
    amber_lamp = make_mat('EmergencyAmberLamp', (1.0, 0.32, 0.03), metallic=0.05, roughness=0.25, emission=7.0)
    cyan_strip = make_mat('CorridorCyanStrip', (0.18, 0.72, 0.92), metallic=0.1, roughness=0.2, emission=3.2)
    ember_mat = make_mat('HotSparkEmber', (1.0, 0.28, 0.02), metallic=0.0, roughness=0.2, emission=18.0)
    contact_mat = make_contact_shadow_mat('CreatureContactShadow', darkness=0.84)

    kit = E9Kit(dark_factor=0.30)

    # 1. Corridor Floor & Wet Steel Deck (Background)
    add_box('DeckBase', (0.0, 3.0, -0.08), (10.0, 22.0, 0.16), wet_deck, reg_bg, bevel=0.0)
    for ix in range(-2, 3):
        for iy in range(-2, 7):
            prefab = 'deck-oxidised-panel' if (ix + iy) % 2 == 0 else 'deck-rubber-panel'
            kit.spawn(prefab, (ix * 2.0, iy * 2.0, -0.056), reg=reg_bg)
    add_box('WetSheenOverlay', (0.0, 1.5, 0.001), (6.4, 8.2, 0.002), wet_deck, reg_bg, bevel=0.0)
    kit.spawn('drainage-grating', (-0.25, 0.85, -0.036), rot_deg=(0, 0, 90), scale=(1.05, 1.0, 1.0), reg=reg_bg)
    kit.spawn('door-threshold', (-0.30, 3.15, -0.02), rot_deg=(0, 0, 0), scale=(0.95, 1.0, 1.0), reg=reg_bg)
    # Flat floor debris plates integrated into background deck
    for idx, (sx, sy, rotz) in enumerate([(-1.25, 2.05, 24), (0.62, 2.38, 42)]):
        add_box(f'DeckShard_{idx}', (sx, sy, 0.015), (0.38, 0.24, 0.025), fracture_edge, reg_bg, rot_deg=(0, 0, rotz), bevel=0.006)

    # 2. Left Corridor Wall (Dark moody E9 bulkheads keeping left 36% UI crisp & calm!)
    for y in (-2.0, 2.0, 6.0, 10.0):
        kit.spawn('wall-bulkhead', (-3.4, y, 0.0), rot_deg=(0, 0, 90), scale=(1.0, 1.0, 2.9), reg=reg_bg)
    kit.spawn('pipe-manifold', (-3.0, 0.4, 0.0), rot_deg=(0, 0, 90), scale=(1.2, 1.0, 1.3), reg=reg_bg)

    # 3. Right Corridor Wall & Overhead Ribs (Darkened behind hero so Breacher silhouette pops!)
    for y in (-2.0, 2.0, 6.0, 10.0):
        kit.spawn('wall-bulkhead', (3.3, y, 0.0), rot_deg=(0, 0, -90), scale=(1.0, 1.0, 2.9), reg=reg_bg)
    kit.spawn('comms-rack-tall', (2.75, 2.05, 0.0), rot_deg=(0, 0, -104), reg=reg_bg)
    kit.spawn('comms-rack-low', (2.82, -0.45, 0.0), rot_deg=(0, 0, -90), reg=reg_bg)

    for y in (-1.2, 1.2, 3.5, 6.2, 9.0):
        add_box(f'CeilingRib_{y}', (-0.1, y, 3.55), (7.6, 0.28, 0.34), steel_rib, reg_bg)
        add_box(f'CeilingPanel_{y}', (-0.1, y + 1.2, 3.72), (7.6, 2.2, 0.14), steel_dark, reg_bg)
    add_box('OverheadLightStrip', (0.75, 0.6, 3.36), (1.4, 0.07, 0.035), cyan_strip, reg_bg, bevel=0.005)
    for i in range(4):
        x = 0.75 + i * 0.34
        add_tube(f'CeilingConduit_{i}', [(x, -2.5, 3.22), (x, 0.5, 3.18), (x - 0.1, 3.4, 3.12)], 0.028, steel_rib, reg_bg)

    # 4. Damaged Pressure Bulkhead & Jagged Breach Opening at y = 3.65 (shifted slightly right so left 34% stays calm!)
    cx_b, cy_b, cz_b = -0.05, 3.65, 1.48
    n_seg = 24
    inner_pts, outer_pts = [], []
    for i in range(n_seg):
        a = math.tau * i / n_seg
        rad = 1.56 + 0.18 * math.sin(i * 2.3) + 0.10 * math.cos(i * 4.1)
        ix = cx_b + math.cos(a) * rad * 1.15
        iz = max(0.0, cz_b + math.sin(a) * rad * 0.96)
        inner_pts.append((ix, iz))
        ox = cx_b + math.cos(a) * 5.8
        oz = cz_b + math.sin(a) * 4.5
        outer_pts.append((ox, oz))
    for i in range(n_seg):
        j = (i + 1) % n_seg
        a, b = inner_pts[i], inner_pts[j]
        c, d = outer_pts[i], outer_pts[j]
        add_mesh(
            f'BreachWallSector_{i}',
            [(c[0], cy_b, c[1]), (d[0], cy_b, d[1]), (b[0], cy_b, b[1]), (a[0], cy_b, a[1])],
            [(0, 1, 2, 3)],
            steel_dark,
            reg_bg,
            thickness=0.14,
        )
        # Keep torn flanges strictly clear of left ~34% UI wall (`x > -0.95`)
        if i % 2 == 0 and a[1] > 0.25 and b[1] > 0.25 and a[0] > -0.95 and b[0] > -0.95:
            nx = (a[0] + b[0]) * 0.5 - cx_b
            nz = (a[1] + b[1]) * 0.5 - cz_b
            ln = max(0.1, math.hypot(nx, nz))
            curl_x = (a[0] + b[0]) * 0.5 - (nx / ln) * 0.24
            curl_z = (a[1] + b[1]) * 0.5 - (nz / ln) * 0.20
            add_mesh(
                f'TornFlange_{i}',
                [(a[0], cy_b - 0.04, a[1]), (b[0], cy_b - 0.04, b[1]),
                 (curl_x + (b[0] - a[0]) * 0.35, cy_b - 0.30, curl_z + (b[1] - a[1]) * 0.35),
                 (curl_x - (b[0] - a[0]) * 0.35, cy_b - 0.30, curl_z - (b[1] - a[1]) * 0.35)],
                [(0, 1, 2, 3)],
                fracture_edge,
                reg_bg,
                thickness=0.04,
            )

    # Inner deep breached ship interior beyond y = 3.65 (lit with atmospheric violet-cyan depth)
    for iy in (5.6, 8.6):
        kit.spawn('wall-bulkhead', (-2.4, iy, 0.0), rot_deg=(0, 0, 90), scale=(1.0, 1.0, 2.6), reg=reg_bg)
        kit.spawn('wall-bulkhead', (2.1, iy, 0.0), rot_deg=(0, 0, -90), scale=(1.0, 1.0, 2.6), reg=reg_bg)
    kit.spawn('clinical-scanner-arch', (-0.05, 8.2, 0.0), rot_deg=(0, 0, 6), scale=(0.95, 1.0, 1.30), reg=reg_bg)
    kit.spawn('airway-exchanger', (0.7, 6.2, 0.0), rot_deg=(0, 0, 24), reg=reg_bg)
    kit.spawn('pipe-manifold', (-1.5, 5.8, 0.0), rot_deg=(0, 0, 75), reg=reg_bg)
    add_box('BreachBackWall', (-0.10, 11.8, 2.0), (10.0, 0.3, 6.0), steel_rib, reg_bg)

    # Emergency amber fixture on upper breach lintel (clear of far-left UI)
    add_box('EmergencyLampHousing', (-1.05, 3.45, 2.95), (0.34, 0.16, 0.22), steel_rib, reg_bg)
    add_box('EmergencyLampLens', (-1.05, 3.36, 2.95), (0.26, 0.03, 0.12), amber_lamp, reg_bg, bevel=0.005)
    for k, x in enumerate((-0.75, 0.25, 0.92)):
        add_tube(f'BreachCable_{k}', [(x, 3.55, 3.4), (x - 0.08, 3.35, 2.92), (x + 0.06, 3.25, 2.40)], 0.022, cable_mat, reg_bg)

    # 5. Midground: V5 Lantern Brood Creatures (ALL grounded cleanly on deck/threshold!)
    # Warden (`brute.glb` -> `k11-brute-boss`): 3/4 profile angled toward the Breacher on the right!
    import_v5_creature(
        'brute', 'k11-brute-boss', 'attack', 0.25,
        loc=(-0.60, 2.60, 0.0), yaw_deg=-68, height_m=2.04,
        reg=reg_mg, ground_z=0.0, emissive_scale=0.45,
    )
    add_contact_shadow('Shadow_Warden', (-0.60, 2.55, 0.004), 2.1, 1.8, contact_mat, reg_mg)

    # Stalker (`basilisk.glb` -> `k11-stalker-base`): grounded solidly on the deck beside/behind-right of Warden!
    import_v5_creature(
        'basilisk', 'k11-stalker-base', 'stand', 0.15,
        loc=(0.40, 2.62, 0.0), yaw_deg=-52, height_m=1.42,
        reg=reg_mg, ground_z=0.0, emissive_scale=1.15,
    )
    add_contact_shadow('Shadow_Stalker', (0.40, 2.58, 0.004), 1.4, 1.2, contact_mat, reg_mg)

    # Crawler 1 (`dretch.glb` -> `k11-crawler-base`): charging across central deck toward Breacher
    import_v5_creature(
        'dretch', 'k11-crawler-base', 'attack', 0.22,
        loc=(-0.62, 0.72, 0.0), yaw_deg=-34, height_m=0.60,
        reg=reg_mg, ground_z=0.0, emissive_scale=1.15,
    )
    add_contact_shadow('Shadow_Crawler1', (-0.62, 0.72, 0.004), 0.90, 0.72, contact_mat, reg_mg)

    # Crawler 2 (`dretch.glb` -> `k11-crawler-base`): flanking right-center firmly on deck
    import_v5_creature(
        'dretch', 'k11-crawler-base', 'stand', 0.10,
        loc=(0.24, 1.38, 0.0), yaw_deg=-58, height_m=0.56,
        reg=reg_mg, ground_z=0.0, emissive_scale=1.15,
    )
    add_contact_shadow('Shadow_Crawler2', (0.24, 1.38, 0.004), 0.85, 0.68, contact_mat, reg_mg)

    # 6. Hero: V5 Breacher via stage_hero + breacher-carry.json
    carry = json.loads((ROOT / 'artifacts/nextgen/title32-studio/breacher-carry.json').read_text())
    h_objs, h_meshes, h_arm = hero.stage_hero('breacher', 'shotgun', brace=False, carry=carry)
    hide_gltf_helpers()
    # yaw = -134 aims shotgun cleanly left-forward toward Crawlers & Warden,
    # displaying the `07` amber left shoulder guard toward camera and leaving visor 100% clear!
    hero_yaw = -134.0
    hero_loc = V((1.38, -1.78, 0.0))
    hero_xform = Matrix.Translation(hero_loc) @ Matrix.Rotation(math.radians(hero_yaw), 4, 'Z')
    for o in h_objs:
        if o.parent not in h_objs:
            o.matrix_world = hero_xform @ o.matrix_world
        is_hid = o.hide_render or o.name.startswith('Icosphere') or any(c.name == 'glTF_not_exported' for c in o.users_collection)
        reg_hero(o, hidden_flag=is_hid)
    bpy.context.view_layer.update()

    for m in bpy.data.materials:
        if m.name == 'k12-glow' and m.use_nodes:
            bs = m.node_tree.nodes.get('Principled BSDF')
            if bs:
                bs.inputs['Emission Strength'].default_value = 11.5
        elif m.name == 'k12-visor' and m.use_nodes:
            bs = m.node_tree.nodes.get('Principled BSDF')
            if bs:
                bs.inputs['Base Color'].default_value = (0.005, 0.035, 0.055, 1.0)
                bs.inputs['Emission Color'].default_value = (0.04, 0.30, 0.42, 1.0)
                bs.inputs['Emission Strength'].default_value = 0.85

    # 7. Camera: visor aligned with .ka-breath (~80% X, 30% from top -> v = 0.70)
    cam_loc = V((0.06, -4.50, 1.48))
    cam_target = V((0.18, 2.2, 1.38))
    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.object
    scene.camera = cam
    cam.rotation_euler = (cam_target - cam_loc).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 36.0
    bpy.context.view_layer.update()

    visor_world = h_arm.matrix_world @ h_arm.pose.bones['head'].head + V((0.0, 0.0, 0.06))
    shift_camera_to_screen(scene, cam, visor_world, 0.800, 0.702)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (cam_loc - visor_world).length
    cam.data.dof.aperture_fstop = 4.5

    # 8. Foreground (NON-EMPTY! Extreme perimeter out-of-focus framing + warm sparks, zero overlap on hero/UI)
    fg_right = cam.matrix_world.to_3x3() @ V((1, 0, 0))
    fg_up = cam.matrix_world.to_3x3() @ V((0, 1, 0))
    fg_fwd = cam.matrix_world.to_3x3() @ V((0, 0, -1))

    def cam_pt(u_offset, v_offset, dist):
        fov_scale = dist / (cam.data.lens / 36.0)
        sx = (u_offset - 0.5 + cam.data.shift_x) * fov_scale
        sy = ((v_offset - 0.5) * (9.0 / 16.0) + cam.data.shift_y) * fov_scale
        return cam_loc + fg_fwd * dist + fg_right * sx + fg_up * sy

    # Corner-only foreground framing (clear of Breacher, weapon muzzle, and left-side UI buttons)
    add_tube('FG_BottomRightPipe', [cam_pt(0.87, -0.08, 1.32), cam_pt(0.95, 0.04, 1.32), cam_pt(1.03, 0.14, 1.32)], 0.026, steel_dark, reg_fg)
    add_tube('FG_TopRightConduit', [cam_pt(0.81, 1.03, 1.32), cam_pt(0.89, 0.945, 1.32), cam_pt(1.01, 0.90, 1.32)], 0.019, cable_mat, reg_fg)
    add_tube('FG_BottomLeftPipe', [cam_pt(-0.02, 0.068, 1.32), cam_pt(0.10, 0.040, 1.32), cam_pt(0.20, -0.04, 1.32)], 0.022, steel_dark, reg_fg)
    rng_sp = random.Random(99)
    spark_coords = [
        (0.85, 0.935, 1.34), (0.88, 0.90, 1.36), (0.82, 0.955, 1.35), (0.91, 0.88, 1.31),
        (0.64, 0.14, 1.65), (0.69, 0.09, 1.55), (0.58, 0.07, 1.70), (0.93, 0.18, 1.42),
    ]
    for si, (su, sv, sd) in enumerate(spark_coords):
        p0 = cam_pt(su, sv, sd)
        dx = rng_sp.uniform(-0.010, 0.010)
        dy = rng_sp.uniform(-0.016, -0.007)
        add_tube(f'FG_Spark_{si}', [p0, p0 + fg_right * dx + fg_up * dy], 0.0028, ember_mat, reg_fg)

    # 9. Lighting Hierarchy
    spot_light('BreachVioletMain', (-0.30, 8.8, 2.55), 2200, 68, 0.45, (0.38, 0.45, 1.0), (-0.35, 1.2, 0.4), radius=0.45)
    area_light('BreachInteriorDepth', (-0.30, 6.2, 2.3), 480, 2.8, (0.30, 0.55, 1.0), (-0.30, 11.2, 1.6))
    area_light('BreachCyanFloorBounce', (-0.30, 4.4, 1.75), 380, 2.2, (0.28, 0.68, 1.0), (-0.35, 0.6, 0.0))
    area_light('CorridorOverheadFill', (0.35, 0.4, 3.2), 90, 2.2, (0.34, 0.60, 0.82), (0.1, 1.2, 0.5))
    area_light('CorridorLeftSkim', (-1.2, 1.4, 2.6), 34, 2.4, (0.22, 0.44, 0.64), (-3.3, 1.2, 1.2))
    area_light('EmergencyAmberSpill', (-1.85, 3.0, 2.65), 175, 0.8, (1.0, 0.34, 0.05), (-0.8, 1.6, 0.6))
    area_light('BroodTopRim', (-0.5, 2.1, 2.95), 220, 1.8, (0.68, 0.85, 1.0), (-0.4, 1.6, 0.8))
    area_light('CrawlerFrontFill', (0.4, -0.4, 1.15), 55, 1.4, (0.42, 0.68, 0.90), (-0.5, 1.2, 0.4))
    # Hero Breacher cinematic rig
    area_light('HeroBreachColdRim', (-0.4, 0.7, 2.35), 310, 1.2, (0.42, 0.80, 1.0), visor_world - V((0, 0, 0.15)))
    area_light('HeroAmberShoulderKey', (2.5, -2.5, 2.3), 155, 1.2, (1.0, 0.56, 0.22), visor_world - V((0.1, 0, 0.35)))
    area_light('HeroVisorFrontFill', (0.4, -3.5, 1.85), 42, 1.8, (0.48, 0.78, 0.96), visor_world - V((0, 0, 0.25)))

    # 10. Focused Volumetric Breach Fog (`fog` plate, fades smoothly to zero on left UI & edges!)
    vol_mat = bpy.data.materials.new('BreachFogVolume')
    vol_mat.use_nodes = True
    nt = vol_mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new('ShaderNodeOutputMaterial')
    vp = nt.nodes.new('ShaderNodeVolumePrincipled')
    vp.inputs['Color'].default_value = (0.36, 0.64, 0.88, 1.0)
    vp.inputs['Anisotropy'].default_value = 0.50

    tex = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.45)
    nt.links.new(tex.outputs['Generated'], sub.inputs[0])
    length_n = nt.nodes.new('ShaderNodeVectorMath')
    length_n.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length_n.inputs[0])

    falloff = nt.nodes.new('ShaderNodeValToRGB')
    falloff.color_ramp.interpolation = 'EASE'
    falloff.color_ramp.elements[0].position = 0.04
    falloff.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    falloff.color_ramp.elements[1].position = 0.48
    falloff.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(length_n.outputs['Value'], falloff.inputs[0])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.7
    noise.inputs['Detail'].default_value = 3.5
    nt.links.new(tex.outputs['Object'], noise.inputs['Vector'])

    ramp_n = nt.nodes.new('ShaderNodeValToRGB')
    ramp_n.color_ramp.elements[0].position = 0.30
    ramp_n.color_ramp.elements[0].color = (0.18, 0.18, 0.18, 1.0)
    ramp_n.color_ramp.elements[1].position = 0.76
    ramp_n.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(noise.outputs['Fac'], ramp_n.inputs[0])

    mul1 = nt.nodes.new('ShaderNodeMath')
    mul1.operation = 'MULTIPLY'
    nt.links.new(falloff.outputs['Color'], mul1.inputs[0])
    nt.links.new(ramp_n.outputs['Color'], mul1.inputs[1])

    mul2 = nt.nodes.new('ShaderNodeMath')
    mul2.operation = 'MULTIPLY'
    mul2.inputs[1].default_value = 0.115
    nt.links.new(mul1.outputs[0], mul2.inputs[0])
    nt.links.new(mul2.outputs[0], vp.inputs['Density'])
    nt.links.new(vp.outputs['Volume'], out_n.inputs['Volume'])

    add_box('BreachFogDomain', (-0.10, 3.1, 1.55), (5.0, 6.2, 3.2), vol_mat, reg_fog, bevel=0.0)

    bpy.ops.wm.save_as_mainfile(filepath=str(out_dir / 'title.blend'))

    selected = [p.strip() for p in plates_arg.split(',') if p.strip()]
    for plate in selected:
        for name, items in plates.items():
            for o in items:
                if o in hidden:
                    o.hide_render = True
                    continue
                o.hide_render = False
                o.is_holdout = False
                if plate == 'background':
                    o.hide_render = name != 'background'
                    o.visible_camera = name == 'background'
                elif plate in ('midground', 'hero', 'foreground', 'fog'):
                    if name == plate:
                        o.visible_camera = True
                    elif name == 'background':
                        o.visible_camera = False
                    else:
                        o.hide_render = True

        if plate == 'midground':
            cam.data.dof.focus_distance = (cam_loc - V((-0.45, 2.2, 1.1))).length
            cam.data.dof.aperture_fstop = 8.0
        elif plate == 'foreground':
            cam.data.dof.focus_distance = (cam_loc - visor_world).length
            cam.data.dof.aperture_fstop = 2.8
        else:
            cam.data.dof.focus_distance = (cam_loc - visor_world).length
            cam.data.dof.aperture_fstop = 4.5

        scene.render.film_transparent = (plate != 'background')
        scene.render.filepath = str(out_dir / f'{plate}.png')
        bpy.ops.render.render(write_still=True)
        print(f'[u10] rendered {plate}.png', flush=True)


# =============================================================================
# SCENE 2: FINAL TRANSMISSION ENDING ART (1920x1080, FOCAL IN UPPER 60%)
# =============================================================================
def build_ending_scene(out_dir, preview=False):
    w, h = (960, 540) if preview else (1920, 1080)
    samples = 32 if preview else 128
    scene = reset_cycles(w, h, samples, exposure=-0.62)
    out_dir.mkdir(parents=True, exist_ok=True)

    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.004, 0.010, 0.018, 1.0)
    bg.inputs[1].default_value = 0.05

    objs_list = []

    def reg_e(o, hidden_flag=False):
        objs_list.append(o)
        if hidden_flag:
            o.hide_render = True

    steel_hull = make_mat('EndingHullSteel', (0.020, 0.034, 0.046), metallic=0.80, roughness=0.36)
    steel_edge = make_mat('EndingCutAlloy', (0.11, 0.15, 0.18), metallic=0.88, roughness=0.25)
    dark_steel = make_mat('EndingDarkFrame', (0.007, 0.013, 0.019), metallic=0.68, roughness=0.46)
    cyan_beam_core = make_mat('TransmissionCore', (0.28, 0.88, 1.0), metallic=0.0, roughness=0.1, emission=24.0)
    star_mat = make_mat('DistantStar', (0.65, 0.82, 1.0), metallic=0.0, roughness=1.0, emission=2.2)

    # Rich fiery reactor plasma shader (deep crimson-amber flame turbulence!)
    reactor_plasma = bpy.data.materials.new('ReactorPlasmaFire')
    reactor_plasma.use_nodes = True
    nt = reactor_plasma.node_tree
    bs = nt.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.06, 0.008, 0.001, 1.0)
    tex = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.9
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(tex.outputs['Object'], noise.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[0].color = (0.18, 0.012, 0.001, 1.0)
    mid = ramp.color_ramp.elements.new(0.55)
    mid.color = (0.95, 0.18, 0.01, 1.0)
    ramp.color_ramp.elements[-1].position = 0.78
    ramp.color_ramp.elements[-1].color = (1.0, 0.56, 0.08, 1.0)
    nt.links.new(noise.outputs['Fac'], ramp.inputs[0])
    nt.links.new(ramp.outputs['Color'], bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value = 9.5

    kit = E9Kit(dark_factor=0.30)

    # 1. Elevated Transmission Overlook Deck (y: -0.6..+4.2, leaving bottom 40% dark abyss for UI text!)
    add_box('GallerySubfloor', (0.4, 1.8, -0.22), (12.8, 5.0, 0.34), dark_steel, reg_e, bevel=0.03)
    for ix in range(-3, 4):
        for iy in range(0, 2):
            prefab = 'deck-oxidised-panel' if (ix + iy) % 2 == 0 else 'deck-rubber-panel'
            kit.spawn(prefab, (ix * 2.0, iy * 2.0 + 0.4, -0.055), reg=reg_e)
    kit.spawn('floor-glass-channel', (-0.6, 0.85, -0.04), rot_deg=(0, 0, 0), scale=(1.2, 1.0, 1.0), reg=reg_e)
    kit.spawn('drainage-grating', (1.9, 0.6, -0.04), rot_deg=(0, 0, 90), scale=(0.8, 1.0, 1.0), reg=reg_e)

    for i in range(7):
        fx = -4.8 + i * 1.65
        add_box(f'FrontDeckFascia_{i}', (fx, -0.72, -0.45), (1.58, 0.22, 0.65), dark_steel, reg_e, bevel=0.02)

    kit.spawn('wall-bulkhead', (-5.5, 0.8, 0.0), rot_deg=(0, 0, 90), scale=(1.1, 1.0, 2.8), reg=reg_e)
    kit.spawn('wall-bulkhead', (-5.5, 4.4, 0.0), rot_deg=(0, 0, 90), scale=(1.1, 1.0, 2.8), reg=reg_e)
    kit.spawn('wall-bulkhead', (6.2, 1.6, 0.0), rot_deg=(0, 0, -90), scale=(1.1, 1.0, 2.6), reg=reg_e)

    for i in range(9):
        tx = -4.2 + i * 1.15
        ty = 4.35 + 0.32 * math.sin(i * 1.7)
        add_box(f'TornRearSill_{i}', (tx, ty, -0.02), (1.18, 0.55, 0.14), steel_edge, reg_e, rot_deg=(8, -6 + (i % 3) * 5, i * 4))

    # 2. Row of real Cryo Berths (`released-berth.glb`) on right gallery, cleanly separated from grating & console
    for idx, (bx, by, yaw) in enumerate([
        (2.85, 2.35, -20),
        (4.75, 2.35, -20),
        (3.80, 0.55, -20),
    ]):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/awakening/released-berth/released-berth.glb'))
        berth_objs = [o for o in bpy.data.objects if o not in before]
        hide_gltf_helpers()
        grp = bpy.data.objects.new(f'CryoBerth_{idx}', None)
        bpy.context.collection.objects.link(grp)
        for o in berth_objs:
            if o.parent is None:
                o.parent = grp
            reg_e(o)
        grp.scale = (0.46, 0.46, 0.46)
        grp.rotation_euler = (0, 0, math.radians(yaw))
        grp.location = (bx, by, 0.01)
        bpy.context.view_layer.update()

    # 3. Uplink Station: E9 `comms-uplink-dish` on `comms-rack-low` pedestal (no purple ring!)
    kit.spawn('comms-rack-low', (-3.25, 2.25, 0.0), rot_deg=(0, 0, 14), scale=(1.2, 1.5, 1.02), reg=reg_e)
    dish_pos = V((-3.25, 2.25, 0.90))
    dish_tilt = (-26.0, 20.0, -32.0)
    kit.spawn('comms-uplink-dish', dish_pos, rot_deg=dish_tilt, scale=(0.76, 0.76, 0.76), reg=reg_e)
    kit.spawn('comms-rack-tall', (-4.75, 2.55, 0.0), rot_deg=(0, 0, 28), reg=reg_e)
    kit.spawn('comms-rack-low', (-4.45, 0.65, 0.0), rot_deg=(0, 0, 52), reg=reg_e)

    add_tube('UplinkDeckConduit', [(-0.85, 1.65, 0.04), (-1.95, 1.95, 0.04), (-2.85, 2.15, 0.12)], 0.036, steel_edge, reg_e)

    dish_rot = Euler(tuple(math.radians(a) for a in dish_tilt), 'XYZ').to_matrix()
    beam_dir = (dish_rot @ V((0.0, 0.0, 1.0))).normalized()
    dish_feed = dish_pos + beam_dir * 0.76

    add_tube('DishFeedCore', [dish_feed - beam_dir * 0.06, dish_feed + beam_dir * 0.12], 0.075, cyan_beam_core, reg_e)

    beam_vol = bpy.data.materials.new('VolumetricTransmissionBeam')
    beam_vol.use_nodes = True
    nt = beam_vol.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new('ShaderNodeOutputMaterial')
    vp = nt.nodes.new('ShaderNodeVolumePrincipled')
    vp.inputs['Color'].default_value = (0.16, 0.86, 1.0, 1.0)
    vp.inputs['Emission Color'].default_value = (0.14, 0.84, 1.0, 1.0)
    vp.inputs['Anisotropy'].default_value = 0.68

    tex = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tex.outputs['Object'], sep.inputs['Vector'])
    sqx = nt.nodes.new('ShaderNodeMath'); sqx.operation = 'MULTIPLY'
    nt.links.new(sep.outputs['X'], sqx.inputs[0]); nt.links.new(sep.outputs['X'], sqx.inputs[1])
    sqy = nt.nodes.new('ShaderNodeMath'); sqy.operation = 'MULTIPLY'
    nt.links.new(sep.outputs['Y'], sqy.inputs[0]); nt.links.new(sep.outputs['Y'], sqy.inputs[1])
    r2 = nt.nodes.new('ShaderNodeMath'); r2.operation = 'ADD'
    nt.links.new(sqx.outputs[0], r2.inputs[0]); nt.links.new(sqy.outputs[0], r2.inputs[1])
    rad = nt.nodes.new('ShaderNodeMath'); rad.operation = 'SQRT'
    nt.links.new(r2.outputs[0], rad.inputs[0])

    z_norm = nt.nodes.new('ShaderNodeMapRange')
    z_norm.inputs['From Min'].default_value = -14.0
    z_norm.inputs['From Max'].default_value = 14.0
    z_norm.inputs['To Min'].default_value = 0.12
    z_norm.inputs['To Max'].default_value = 1.05
    nt.links.new(sep.outputs['Z'], z_norm.inputs['Value'])

    ratio = nt.nodes.new('ShaderNodeMath'); ratio.operation = 'DIVIDE'
    nt.links.new(rad.outputs[0], ratio.inputs[0])
    nt.links.new(z_norm.outputs['Result'], ratio.inputs[1])

    falloff = nt.nodes.new('ShaderNodeValToRGB')
    falloff.color_ramp.interpolation = 'EASE'
    falloff.color_ramp.elements[0].position = 0.0
    falloff.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    falloff.color_ramp.elements[1].position = 0.88
    falloff.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(ratio.outputs[0], falloff.inputs[0])

    em_gain = nt.nodes.new('ShaderNodeMath'); em_gain.operation = 'MULTIPLY'
    em_gain.inputs[1].default_value = 4.6
    nt.links.new(falloff.outputs['Color'], em_gain.inputs[0])
    nt.links.new(em_gain.outputs[0], vp.inputs['Emission Strength'])

    dens_gain = nt.nodes.new('ShaderNodeMath'); dens_gain.operation = 'MULTIPLY'
    dens_gain.inputs[1].default_value = 0.14
    nt.links.new(falloff.outputs['Color'], dens_gain.inputs[0])
    nt.links.new(dens_gain.outputs[0], vp.inputs['Density'])
    nt.links.new(vp.outputs['Volume'], out_n.inputs['Volume'])

    beam_len = 28.0
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1.35, depth=beam_len, location=dish_feed + beam_dir * (beam_len * 0.5))
    beam_obj = bpy.context.object
    beam_obj.name = 'VolumetricTransmissionBeamMesh'
    beam_obj.rotation_euler = beam_dir.to_track_quat('Z', 'Y').to_euler()
    beam_obj.data.materials.append(beam_vol)
    reg_e(beam_obj)

    spot_light('TransmissionDishSpot', dish_feed, 1600, 18, 0.7, (0.2, 0.90, 1.0), dish_feed + beam_dir * 8.0, radius=0.10)

    # 4. `cryo-service-console` + Lone V5 Salvage Marine standing naturally in silhouette
    console_pos = V((-0.25, 1.75, 0.0))
    kit.spawn('cryo-service-console', console_pos, rot_deg=(0, 0, -14), scale=(1.02, 1.02, 1.12), reg=reg_e)

    h_objs, h_meshes, h_arm = hero.stage_hero('breacher', 'pistol', brace=False, curl=28)
    hide_gltf_helpers()
    for o in h_objs:
        if 'pistol' in o.name.lower() or 'portrait held' in o.name.lower():
            o.hide_render = True
            for ch in o.children_recursive:
                ch.hide_render = True

    # Verified natural console-operating pose (arms lowered forward onto terminal, head bowed solemnly)
    for bn, ang, ax in [
        ('ribs', -12, 'Y'),
        ('neck', -10, 'Y'),
        ('head', -16, 'Y'),
        ('upper_arm.R', -34, 'X'),
        ('upper_arm.R', -24, 'Z'),
        ('forearm.R', -15, 'X'),
        ('upper_arm.L', -24, 'X'),
        ('upper_arm.L', 20, 'Z'),
        ('forearm.L', 15, 'X'),
    ]:
        b = h_arm.pose.bones.get(bn)
        if b:
            b.matrix = b.matrix @ Matrix.Rotation(math.radians(ang), 4, ax)
            bpy.context.view_layer.update()

    active_hero_meshes = [o for o in h_meshes if not o.hide_render and o.name != 'Icosphere']
    lo_h, _ = evaluated_bbox(active_hero_meshes)
    marine_loc = V((0.20, 0.92, -lo_h.z))
    marine_yaw = 124.0
    m_xform = Matrix.Translation(marine_loc) @ Matrix.Rotation(math.radians(marine_yaw), 4, 'Z')
    for o in h_objs:
        if o.parent not in h_objs:
            o.matrix_world = m_xform @ o.matrix_world
        is_hid = o.hide_render or o.name.startswith('Icosphere') or any(c.name == 'glTF_not_exported' for c in o.users_collection)
        reg_e(o, hidden_flag=is_hid)

    # 5. Shattered Rear Superstructure & Anchored Bulkhead Mullions Framing Burning Reactor Core
    for idx, (rx, ry, rz, rrot) in enumerate([
        (-3.6, 8.2, 2.2, (0, 18, 8)),
        (4.1, 9.4, 2.4, (0, -22, -12)),
    ]):
        add_box(f'ShatteredHullRib_{idx}', (rx, ry, rz), (0.62, 1.2, 6.2), steel_hull, reg_e, rot_deg=rrot, bevel=0.04)
    add_box('BrokenCeilingGirder_L', (-2.6, 5.2, 4.45), (4.6, 0.45, 0.38), steel_edge, reg_e, rot_deg=(6, -16, 12))
    add_box('BrokenCeilingGirder_R', (3.2, 5.6, 4.25), (4.8, 0.45, 0.38), steel_edge, reg_e, rot_deg=(-4, 14, -10))

    # Anchored rear bulkhead window/breach frame at y = 14.5 (outer sill + upper header + vertical mullions)
    core_center = V((1.35, 17.5, 2.35))
    add_box('ReactorFrameSill', (1.35, 14.6, -0.35), (8.4, 0.75, 0.85), steel_hull, reg_e, bevel=0.04)
    add_box('ReactorFrameHeader', (1.35, 14.6, 5.35), (8.4, 0.75, 0.90), steel_hull, reg_e, rot_deg=(0, -3, 0), bevel=0.04)
    add_box('ReactorFrameJamb_L', (-2.45, 14.6, 2.5), (0.95, 0.75, 6.2), steel_hull, reg_e, bevel=0.04)
    add_box('ReactorFrameJamb_R', (5.15, 14.6, 2.5), (0.95, 0.75, 6.2), steel_hull, reg_e, bevel=0.04)
    # Clean anchored vertical structural mullions rooted into sill and header (zero floating diagonal X-bars!)
    for mx in (-0.35, 2.75):
        add_box(f'ReactorMullion_{mx}', (mx, 14.6, 2.5), (0.28, 0.45, 5.8), dark_steel, reg_e, bevel=0.02)

    kit.spawn('reactor-servicebay', (1.2, 13.8, -0.1), rot_deg=(0, 0, 22), scale=(1.5, 1.4, 1.5), reg=reg_e)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=2.1, location=(core_center.x, core_center.y + 1.5, core_center.z - 0.1))
    core_sph = bpy.context.object
    core_sph.name = 'BurningReactorCore'
    core_sph.scale = (1.55, 0.85, 1.1)
    core_sph.data.materials.append(reactor_plasma)
    reg_e(core_sph)

    area_light('ReactorFireMain', (1.2, 14.0, 2.2), 3600, 4.2, (1.0, 0.28, 0.03), (0.0, 1.5, 1.2))
    area_light('ReactorBackRim', (0.8, 7.8, 2.3), 850, 3.0, (1.0, 0.40, 0.10), (0.2, 1.2, 1.3))

    rng = random.Random(42)
    for i in range(16):
        dx = rng.uniform(-4.5, 4.5)
        dy = rng.uniform(6.2, 14.0)
        dz = rng.uniform(0.4, 4.6)
        add_box(f'DriftingHullShard_{i}', (dx, dy, dz), (rng.uniform(0.18, 0.60), rng.uniform(0.12, 0.40), 0.04), steel_edge, reg_e, rot_deg=(i * 31, i * 19, i * 47), bevel=0.008)
    for i in range(20):
        ex = rng.uniform(-2.2, 4.0)
        ey = rng.uniform(5.5, 14.5)
        ez = rng.uniform(0.3, 4.2)
        add_tube(f'ReactorEmber_{i}', [(ex, ey, ez), (ex + 0.04, ey - 0.05, ez + 0.08)], 0.012, reactor_plasma, reg_e)

    for i in range(52):
        sx = rng.uniform(-24, 24)
        sy = 42.0
        sz = rng.uniform(3.2, 18.0)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=0.03 + (i % 3) * 0.014, location=(sx, sy, sz))
        st = bpy.context.object
        st.name = f'Star_{i}'
        st.data.materials.append(star_mat)
        reg_e(st)

    # 6. Chamber Lighting
    area_light('CryoBerthColdKey', (4.0, -1.8, 3.8), 460, 3.5, (0.20, 0.62, 1.0), (3.6, 1.5, 0.4))
    area_light('DishSteelRim', (-4.5, -1.5, 4.2), 420, 3.0, (0.42, 0.80, 1.0), (-3.0, 2.0, 1.5))
    area_light('ConsoleCyanUplight', (-0.25, 1.75, 1.05), 145, 0.65, (0.18, 0.88, 1.0), (0.20, 0.92, 1.6))
    area_light('ChamberAmbientFill', (0.0, -5.5, 4.5), 70, 5.0, (0.18, 0.36, 0.56), (0.5, 2.0, 0.8))

    dust_vol = bpy.data.materials.new('ChamberDustVolume')
    dust_vol.use_nodes = True
    nt = dust_vol.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new('ShaderNodeOutputMaterial')
    vp = nt.nodes.new('ShaderNodeVolumePrincipled')
    vp.inputs['Color'].default_value = (0.34, 0.52, 0.70, 1.0)
    vp.inputs['Density'].default_value = 0.011
    vp.inputs['Anisotropy'].default_value = 0.45
    nt.links.new(vp.outputs['Volume'], out_n.inputs['Volume'])
    add_box('ChamberDustDomain', (0.0, 8.0, 3.0), (18.0, 24.0, 9.0), dust_vol, reg_e, bevel=0.0)

    # 7. CRITICAL VIEWPORT FRAMING: Upper 60% (`y_from_top = 6%..58%`), bottom dark abyss
    cam_loc = V((1.65, -8.2, 2.35))
    cam_target = V((-0.20, 2.2, 1.55))
    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.object
    scene.camera = cam
    cam.rotation_euler = (cam_target - cam_loc).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 33.0
    bpy.context.view_layer.update()

    shift_camera_to_screen(scene, cam, V((0.20, 0.92, 0.0)), 0.50, 0.44)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (cam_loc - V((-0.2, 1.5, 1.0))).length
    cam.data.dof.aperture_fstop = 5.6

    bpy.ops.wm.save_as_mainfile(filepath=str(out_dir / 'ending.blend'))
    scene.render.film_transparent = False
    scene.render.filepath = str(out_dir / 'ending.png')
    bpy.ops.render.render(write_still=True)
    print('[u10] rendered ending.png', flush=True)


def main():
    args = parse_args()
    if args.scene in ('title', 'all'):
        build_title_scene(args.out / 'title', preview=args.preview, plates_arg=args.plates)
    if args.scene in ('ending', 'all'):
        build_ending_scene(args.out / 'ending', preview=args.preview)


if __name__ == '__main__':
    main()
