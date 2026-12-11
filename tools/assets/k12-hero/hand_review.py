"""Render open gloves, posed prop contact and figure studies. Original MIT."""
import argparse
import json
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector as V, Matrix

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import hero
from render_device import choose_render_device

SHOTS = hero.SELECTION_SHOTS
parser = argparse.ArgumentParser()
parser.add_argument('--model', type=Path, required=True)
parser.add_argument('--out', type=Path, required=True)
parser.add_argument('--rig', choices=SHOTS, nargs='+', default=['breacher'])
parser.add_argument('--views', nargs='+', choices=('open','grip','rig','figure','detail'), required=True)
parser.add_argument('--width', type=int, default=540)
parser.add_argument('--samples', type=int, default=8)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
args.out.mkdir(parents=True, exist_ok=True)
hero.HERO_GLB = args.model.resolve()

def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.world = bpy.data.worlds.new('Slate studio')
    s.world.color = (.095, .115, .145)
    s.render.engine = 'CYCLES'
    choose_render_device(s)
    s.cycles.samples = args.samples
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    bpy.ops.object.camera_add()
    s.camera = bpy.context.object
    s.camera.data.clip_start = .008
    s.render.resolution_x = args.width
    s.render.resolution_y = int(args.width * .86)
    s.render.resolution_percentage = 100
    return s

def render(s, target, toward, up, span, name):
    toward = V(toward).normalized()
    right = V(up).cross(toward).normalized()
    up = toward.cross(right)
    orient = Matrix((right, up, toward)).transposed()
    cam = s.camera
    cam.data.type = 'ORTHO' if name.endswith('-portrait') else 'PERSP'
    cam.data.ortho_scale = span
    cam.data.lens = 65
    cam.location = target + toward * span * cam.data.lens / cam.data.sensor_width
    cam.rotation_euler = orient.to_euler()
    lights = []
    detail = name.endswith('-detail')
    if detail:
        s.world.color = (.009,.016,.027)
        s.view_settings.exposure = -.70
    for direction, power, size, tint in [
        ((-.58,.80,.95), 12, .48, (1,.83,.68)),
        ((1,.5,-.4), 17, .30, (.47,.74,1)),
        ((.65,-.35,.8), 3.8, .70, (.69,.82,1))]:
        dist = max(.45, span)
        offset = orient @ V(direction).normalized() * dist
        bpy.ops.object.light_add(type='AREA', location=target + offset)
        light = bpy.context.object
        light.rotation_euler = (-offset).to_track_quat('-Z','Y').to_euler()
        light.data.energy = power * (dist / .45)**2
        if detail:
            light.data.energy *= .70 if direction[2]>.5 else 1.65
        light.data.size = size * dist
        light.data.color = tint
        lights.append(light)
    s.render.filepath = str((args.out / (name + '.png')).resolve())
    bpy.ops.render.render(write_still=True)
    for light in lights:
        bpy.data.objects.remove(light, do_unlink=True)
    if detail:
        s.world.color = (.095,.115,.145)
        s.view_settings.exposure = 0

def isolate_hand(body, side):
    # Evaluated review copy. Preserve the wrist join while removing occluders.
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(body.evaluated_get(graph), depsgraph=graph)
    obj = bpy.data.objects.new('Hand study ' + side, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.matrix_world = body.matrix_world.copy()
    groups = [g.name for g in body.vertex_groups]
    keep = []
    for v in body.data.vertices:
        bone = groups[max(v.groups, key=lambda g: g.weight).group]
        keep.append(bone.endswith('.'+side) and bone.startswith(('hand.', 'thumb.', 'finger_', 'forearm.')))
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context='VERTS')
    bm.to_mesh(mesh)
    bm.free()
    return obj

def hand_views(s, objects, meshes, arm, pose):
    body = next(o for o in meshes if o.name.startswith('k10-body'))
    W = lambda b: arm.matrix_world @ arm.pose.bones[b].head
    for side in 'RL':
        piece = isolate_hand(body, side)
        for obj in meshes:
            obj.hide_render = True
        wrist = W('hand.' + side)
        index, pinky = [W('finger_' + f + '.01.' + side) for f in ('index','pinky')]
        along = ((index+pinky)*.5 - wrist).normalized()
        across = (pinky-index).normalized()
        normal = along.cross(across).normalized() * (-1 if side == 'R' else 1)
        centre = wrist + along * .13
        for label, direction in [('back',normal),('palm',-normal),('side',-across + normal*.27)]:
            render(s, centre, direction+along*.12, -along, .37, f'{pose}-{side}-{label}')
        bpy.data.objects.remove(piece, do_unlink=True)

if 'open' in args.views:
    scene = setup()
    bpy.ops.import_scene.gltf(filepath=str(hero.HERO_GLB))
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.animation_data_clear()
    for b in arm.pose.bones:
        b.matrix_basis.identity()
    # Contract metres are enlarged by the K10 conversion.
    arm.matrix_world = Matrix.Scale(1/6.8, 4) @ arm.matrix_world
    bpy.context.view_layer.update()
    hero._restore_roles(meshes)
    hand_views(scene, meshes, meshes, arm, 'open')

if set(args.views) - {'open'}:
    for rig in args.rig:
        scene = setup()
        weapon, view = SHOTS[rig]
        path = hero.ROOT / 'artifacts/nextgen/title32-studio' / (rig+'-carry.json')
        objects, meshes, arm = hero.stage_hero(rig, weapon, brace=False, carry=json.loads(path.read_text()))
        W = lambda b: arm.matrix_world @ arm.pose.bones[b].head
        hands = [W('finger_middle.01.' + side) for side in 'RL']
        centre = (hands[0]+hands[1])*.5
        if 'rig' in args.views:
            for label, direction in [('portrait', view), ('three-quarter', (.46,1.15,.39) if rig != 'pyro' else (.7,-1,.19))]:
                render(scene, centre, direction, (0,0,1), max(.53, (hands[0]-hands[1]).length+.31), f'{rig}-{label}')
        if 'detail' in args.views:
            render(scene, centre, V(view)+V((.15,0,-.20)), (0,0,1),
                   max(.56,(hands[0]-hands[1]).length+.29), f'{rig}-detail')
        if 'figure' in args.views:
            right = W('upper_arm.R')-W('upper_arm.L')
            right.z = 0
            right.normalize()
            rear = right.cross(V((0,0,1))) + right*.72 + V((0,0,.24))
            render(scene, W('hips') + V((0,0,.03)), rear, (0,0,1), 2.86, f'{rig}-back')
            render(scene, W('thigh.R').lerp(W('shin.R'),.24), rear, (0,0,1), 1.24, f'{rig}-hips')
            render(scene, W('hips')-V((0,0,.11)), -rear+right*.55+V((0,0,.48)), (0,0,1),
                   .95, f'{rig}-waist')
            elbow_view = (.70,-1,.19) if rig == 'pyro' else view
            render(scene, W('forearm.R').lerp(W('hand.R'),.32), elbow_view, (0,0,1), .65, f'{rig}-elbow')
        if 'grip' in args.views:
            hand_views(scene, objects, meshes, arm, 'grip-'+rig)
