"""Scene, render passes and small mesh helpers for the illustration kit (original MIT code).

One look for every Blender-made interface image: Cycles light transport, written
as a multilayer EXR with the utility passes ``post.py`` needs for ink and tone.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector as V

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
PLAIN = ROOT / 'public/assets/models/plain'
sys.path.insert(0, str(ROOT / 'tools/assets/k10-marine'))
sys.path.insert(0, str(ROOT / 'tools/assets/k12-hero'))

SUBJECT = 1      # object pass_index: gets full ink + tone steps
SET = 0          # set dressing: light ink only
EMITTER = 2      # practicals: never inked


def hex_linear(value):
    """'#f2b632' (display sRGB) -> linear RGB tuple."""
    if not isinstance(value, str):
        return tuple(value)[:3]
    value = value.lstrip('#')

    def channel(i):
        v = int(value[i:i + 2], 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(channel(i) for i in (0, 2, 4))


def reset(width, height, samples=64, transparent=False, volume=False):
    from render_device import choose_render_device
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_render_device(scene)
    c = scene.cycles
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = .02
    c.use_denoising = True
    c.max_bounces = 6
    c.diffuse_bounces = 2
    c.glossy_bounces = 3
    c.transmission_bounces = 4
    c.transparent_max_bounces = 8
    c.volume_bounces = 0 if not volume else 1
    c.sample_clamp_indirect = 6.0
    c.caustics_reflective = c.caustics_refractive = False
    c.pixel_filter_type = 'BLACKMAN_HARRIS'
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
    r.film_transparent = transparent
    r.use_persistent_data = False
    # The display transform is done in post.py; the EXR stays scene-linear.
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    world = scene.world = bpy.data.worlds.new('kit world')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.010, .020, .030, 1)
    bg.inputs[1].default_value = 1.0
    layer = scene.view_layers[0]
    layer.use_pass_z = True
    layer.use_pass_normal = True
    layer.use_pass_object_index = True
    layer.use_pass_material_index = True
    layer.use_pass_emit = True
    return scene


def set_world(scene, colour, strength=1.0):
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*hex_linear(colour), 1)
    bg.inputs[1].default_value = strength


def render_exr(scene, path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    settings = scene.render.image_settings
    try:
        settings.media_type = 'MULTI_LAYER_IMAGE'
    except (AttributeError, TypeError):
        pass
    settings.file_format = 'OPEN_EXR_MULTILAYER'
    settings.color_depth = '32'
    try:
        settings.exr_codec = 'ZIP'
    except TypeError:
        pass
    scene.render.filepath = str(path.with_suffix(''))
    scene.render.use_file_extension = True
    bpy.ops.render.render(write_still=True)
    return path.with_suffix('.exr')


def hide_gltf_helpers():
    for o in bpy.data.objects:
        if o.name.startswith('Icosphere') or any(c.name == 'glTF_not_exported' for c in o.users_collection):
            o.hide_render = True


def tag(objects, index):
    for o in objects:
        o.pass_index = index


def world_points(objects, step=1):
    """Evaluated (posed, modified) world-space vertices of the visible meshes."""
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for obj in objects:
        if obj.type != 'MESH' or obj.hide_render:
            continue
        ev = obj.evaluated_get(graph)
        mesh = ev.to_mesh()
        mw = np.array(ev.matrix_world, dtype=np.float64)
        n = len(mesh.vertices)
        co = np.empty(n * 3, np.float32)
        mesh.vertices.foreach_get('co', co)
        co = co.reshape(n, 3)[::step].astype(np.float64)
        co = co @ mw[:3, :3].T + mw[:3, 3]
        points.extend(V(c) for c in co)
        ev.to_mesh_clear()
    return points


def bounds(points):
    lo = V((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    hi = V((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return lo, hi


def move_roots(objects, matrix):
    """Apply a world transform to an imported hierarchy through its roots."""
    pool = set(objects)
    for o in objects:
        if o.parent not in pool:
            o.matrix_world = matrix @ o.matrix_world
    bpy.context.view_layer.update()


def placement(loc=(0, 0, 0), yaw=0.0, scale=1.0, pitch=0.0, roll=0.0):
    return (Matrix.Translation(V(loc)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @
            Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(roll), 4, 'Y') @
            Matrix.Scale(scale, 4))


# ---------------------------------------------------------------- mesh helpers
def box(name, loc, size, mat, bevel=.012, rot=(0, 0, 0), segments=2, index=SET):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    if mat is not None:
        o.data.materials.append(mat)
    if bevel > 0:
        m = o.modifiers.new('Bevel', 'BEVEL')
        m.width = bevel
        m.segments = segments
        m.limit_method = 'ANGLE'
        for p in o.data.polygons:
            p.use_smooth = True
        o.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    o.pass_index = index
    return o


def cylinder(name, loc, radius, depth, mat, rot=(0, 0, 0), verts=32, bevel=.0, index=SET):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    o = bpy.context.object
    o.name = name
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    if mat is not None:
        o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    if bevel > 0:
        m = o.modifiers.new('Bevel', 'BEVEL')
        m.width = bevel
        m.segments = 2
        m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(40)
    o.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    o.pass_index = index
    return o


def tube(name, pts, radius, mat, index=SET):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 4
    spl = data.splines.new('BEZIER')
    spl.bezier_points.add(len(pts) - 1)
    for kp, co in zip(spl.bezier_points, pts):
        kp.co = co
        kp.handle_left_type = kp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    o.pass_index = index
    return o


def label(text, loc, height, mat, rot=(90, 0, 0), extrude=.0008, index=SET, align='CENTER', spacing=1.0):
    """Stencil lettering (built-in font) as a thin extruded curve; ``rot`` in degrees."""
    data = bpy.data.curves.new(f'label {text}', 'FONT')
    data.body = text
    data.size = height
    data.align_x = align
    data.align_y = 'CENTER'
    data.extrude = extrude
    data.space_character = spacing
    o = bpy.data.objects.new(f'label {text}', data)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    o.data.materials.append(mat)
    o.pass_index = index
    return o


def poly(name, verts, faces, mat, thickness=0.0, index=SET):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.materials.append(mat)
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    if thickness:
        s = o.modifiers.new('Solidify', 'SOLIDIFY')
        s.thickness = thickness
    o.pass_index = index
    return o


def render_utility(scene, path):
    """Second, cheap render for the ink: clean depth / normal / id passes with no
    haze, no depth of field and no light transport, so edges never pick up noise."""
    c = scene.cycles
    c.samples = 4
    c.use_adaptive_sampling = False
    c.use_denoising = False
    c.max_bounces = 0
    if scene.camera:
        scene.camera.data.dof.use_dof = False
    for o in scene.objects:
        if o.get('kitVolume') or o.get('kitCatcher') or o.type == 'LIGHT':
            o.hide_render = True
    # Geometric normals only: bump, weave and stochastic bevel normals would read as ink noise.
    for m in bpy.data.materials:
        if m.node_tree:
            for node in m.node_tree.nodes:
                if node.type in ('BUMP', 'NORMAL_MAP', 'BEVEL'):
                    node.mute = True
    return render_exr(scene, path)
