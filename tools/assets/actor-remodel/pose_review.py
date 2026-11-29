"""Render a candidate GLB at the game fit, retaining the idle fit in every pose.

blender -b -t 3 -P tools/assets/actor-remodel/pose_review.py -- \
    path/to/model.glb output/directory --radius 1.4375 --poses idle walk attack
For a marine use --height 2.05, --rig and the candidate's contract-facing yaw.
The game remains the authority for final motion blending, sockets and lighting.
"""
import argparse
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument('model', type=Path)
    parser.add_argument('out', type=Path)
    fit = parser.add_mutually_exclusive_group(required=True)
    fit.add_argument('--radius', type=float)
    fit.add_argument('--height', type=float)
    parser.add_argument('--poses', nargs=3, required=True, metavar=('IDLE', 'WALK', 'ATTACK'))
    parser.add_argument('--rig', choices=['breacher', 'cryo', 'pyro', 'arc'], default='breacher')
    parser.add_argument('--rank', choices=['base', 'elite', 'boss'], default='base')
    parser.add_argument('--span', type=float, help='Orthographic frame width in metres')
    parser.add_argument('--focus-height', type=float, help='Camera target above the deck in metres')
    parser.add_argument('--yaw', type=float, default=0, help='Degrees to align the front to Blender -Y')
    return parser.parse_args(sys.argv[sys.argv.index('--') + 1:])


def pose(arm, name, progress):
    data = arm.animation_data
    # Blender's glTF importer stashes actions in muted tracks and records the
    # correct action slot on each strip. Keep that binding on multi-slot files.
    for track in data.nla_tracks:
        for strip in track.strips:
            if name not in (track.name, strip.name, strip.action.name):
                continue
            data.action = strip.action
            if strip.action_slot:
                data.action_slot = strip.action_slot
            start, end = strip.action.frame_range
            frame = start + (end - start) * progress
            bpy.context.scene.frame_set(math.floor(frame), subframe=frame % 1)
            return
    raise ValueError(f'{name} missing on {arm.name}: {[t.name for t in data.nla_tracks]}')


def vertices(meshes):
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in meshes:
        posed = obj.evaluated_get(deps)
        for vertex in posed.data.vertices:
            yield posed.matrix_world @ vertex.co


def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()


def light(name, pos, color, power, size, target):
    bpy.ops.object.light_add(type='AREA', location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = power
    obj.data.color = color
    obj.data.size = size
    aim(obj, target)


def render():
    opt = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(opt.model.resolve()))
    # The glTF importer adds a unit icosphere as a custom bone display. That
    # helper has no exported triangles and would put the fitted feet 1 m high.
    imported = [obj for obj in scene.objects if
                not all(c.hide_render or c.name == 'glTF_not_exported' for c in obj.users_collection)]
    arm = next(obj for obj in imported if obj.type == 'ARMATURE')
    for track in arm.animation_data.nla_tracks:
        track.mute = True
    group = bpy.data.objects.new('Game fit', None)
    scene.collection.objects.link(group)
    for obj in imported:
        if not obj.parent:
            obj.parent = group
        if obj.type == 'MESH':
            rank = re.match(r'k11-[a-z]+-(base|elite|boss)(?:$|[_.])', obj.name)
            obj.hide_render = ('__lod_low' in obj.name or
                               ('k10-rig-' in obj.name and opt.rig not in obj.name) or
                               (rank is not None and rank[1] != opt.rank))
    group.rotation_euler.z = math.radians(opt.yaw)
    # Contract-bound brood meshes carry a vertical design-space conversion.
    # Blender imports the game's upright axis as Z.
    group.scale.z = next((float(obj['k11Aspect']) for obj in imported if
                          obj.type == 'MESH' and not obj.hide_render and obj.get('k11Aspect')), 1.)
    pose(arm, opt.poses[0], 0)
    meshes = [o for o in imported if o.type == 'MESH' and not o.hide_render and 'k10-rig-' not in o.name]
    points = list(vertices(meshes))
    low, high = (Vector(fn(p[i] for p in points) for i in range(3)) for fn in (min, max))
    center = (high + low) * .5
    radius = max(math.hypot(p.x - center.x, p.y - center.y) for p in points)
    scale = opt.radius / radius if opt.radius else opt.height / (high.z - low.z)
    group.scale *= scale
    group.location = -scale * Vector((center.x, center.y, low.z))
    target_height = .72 * opt.radius / 1.4375 if opt.radius else .98
    focus = Vector((0, 0, target_height if opt.focus_height is None else opt.focus_height))
    bpy.ops.mesh.primitive_plane_add(size=100)
    floor = bpy.data.materials.new('Review deck')
    floor.use_nodes = True
    deck = floor.node_tree.nodes.get('Principled BSDF')
    deck.inputs['Base Color'].default_value = (.048, .060, .072, 1)
    deck.inputs['Roughness'].default_value = .88
    bpy.context.object.data.materials.append(floor)
    light('Key', (-3, -4, 7), (1, .86, .72), 640, 4, focus)
    light('Return', (2, 4, 5), (.58, .79, 1), 620, 3, focus)
    light('Fill', (4, -3, 3), (.85, .91, 1), 280, 3, focus)
    scene.world = bpy.data.worlds.new('Review studio')
    scene.world.color = (.09, .09, .09)
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    scene.camera = camera
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = opt.span or (3.8 if opt.radius else 3.0)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 10
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    opt.out.mkdir(parents=True, exist_ok=True)
    for view, offset, action, phase in [
        ('portrait', (3.3, -5.8, 2.6), opt.poses[0], 0),
        ('idle', (2.1, -4.7, 7.0), opt.poses[0], 0),
        ('stride', (2.1, -4.7, 7.0), opt.poses[1], .25),
        ('attack', (2.1, -4.7, 7.0), opt.poses[2], .65),
        ('rear', (-2.1, 4.7, 7.0), opt.poses[1], .75),
    ]:
        pose(arm, action, phase)
        camera.location = focus + Vector(offset)
        aim(camera, focus)
        scene.render.filepath = str((opt.out / (view + '.png')).resolve())
        bpy.ops.render.render(write_still=True)


render()
