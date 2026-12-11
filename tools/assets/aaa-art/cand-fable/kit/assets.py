"""Subjects: the K12 hero, V5 creatures, shipping weapons and the E9 ship kit (original MIT code).

Everything is imported read-only from the shipping sources; the hero comes through
``tools/assets/k12-hero/hero.py: stage_hero`` (carry stance + two-hand hold solver).
"""
import json
import math

import bpy
from mathutils import Euler, Matrix, Vector as V

from . import core
from .core import ROOT, PLAIN, SUBJECT, SET

CREATURES = {
    # id -> (glb, mesh, family, default height in metres)
    'brute': ('brute', 'k11-brute-base', 'brute', 2.3),
    'brute-elite': ('brute', 'k11-brute-elite', 'brute', 2.4),
    'warden': ('brute', 'k11-brute-boss', 'warden', 2.7),
    'crawler': ('dretch', 'k11-crawler-base', 'crawler', .62),
    'crawler-elite': ('dretch', 'k11-crawler-elite', 'crawler', .66),
    'stalker': ('basilisk', 'k11-stalker-base', 'stalker', 1.45),
    'stalker-elite': ('basilisk', 'k11-stalker-elite', 'stalker', 1.5),
}


class Subject:
    def __init__(self, objects, meshes, arm=None, name=''):
        self.objects, self.meshes, self.arm, self.name = objects, meshes, arm, name

    def points(self, step=1):
        return core.world_points(self.meshes, step)

    def move(self, matrix):
        core.move_roots(self.objects, matrix)
        return self

    def materials(self):
        return {s.material for o in self.meshes for s in o.material_slots if s.material}


def _turn(arm, name, deg, axis_w):
    bone = arm.pose.bones[name]
    axis = (arm.matrix_world.to_3x3().inverted() @ V(axis_w)).normalized()
    head = bone.matrix.translation.copy()
    bone.matrix = (Matrix.Translation(head) @ Matrix.Rotation(math.radians(deg), 4, axis) @
                   Matrix.Translation(-head) @ bone.matrix)
    bpy.context.view_layer.update()


def hero(rig='breacher', weapon='shotgun', attitude=(), loc=(0, 0, 0), yaw=0.0):
    """The marine in the carry stance with the solved two-hand hold.

    ``attitude`` is a list of ``[bone, degrees, axis]`` world-axis turns applied
    after the hold is solved; the weapon follows the hand, so the grip stays
    closed. Axis letters are in the hero's own frame: 'pitch' (+ = lean forward
    into the gun), 'yaw' (+ = turn to his left), 'roll' (+ = tip to his right).
    The hero is built facing -Y at the origin, then placed with ``loc``/``yaw``.
    """
    import hero as k12
    k12.HERO_GLB = ROOT / 'artifacts/nextgen/k12-work/hero/marine-selection.glb'
    carry = json.loads((ROOT / f'artifacts/nextgen/title32-studio/{rig}-carry.json').read_text())
    objects, meshes, arm = k12.stage_hero(rig, weapon, brace=False, carry=carry)
    core.hide_gltf_helpers()
    carrier = next(o for o in objects if o.type == 'EMPTY' and o.name.startswith('portrait held'))
    visible = [o for o in objects if o.type == 'MESH' and not o.hide_render]
    subject = Subject(objects, visible, arm, f'hero-{rig}')
    core.tag(objects, SUBJECT)
    subject.carrier = carrier
    # Normalise the facing: the weapon's bore (stock -> muzzle) points along -Y.
    muzzle = next((o for o in objects if o.name.split('.')[0] == 'muzzle'), None)
    gun = [o for o in visible if o.parent is carrier or (o.parent and o.parent.parent is carrier)]
    if muzzle is not None and gun:
        lo, hi = core.bounds(core.world_points(gun))
        aim = muzzle.matrix_world.translation - (lo + hi) / 2
        subject.move(Matrix.Rotation(-math.pi / 2 - math.atan2(aim.y, aim.x), 4, 'Z'))
        lo, hi = core.bounds(subject.points(4))
        subject.move(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    subject.gun = gun
    # Attitude: world-axis turns in the hero's own frame (he faces -Y, his right is -X).
    axes = {'pitch': (1, 0, 0), 'yaw': (0, 0, 1), 'roll': (0, -1, 0)}
    for bone, deg, axis in attitude:
        held = carrier.matrix_world.copy()
        tag0 = arm.matrix_world @ arm.pose.bones['tag_weapon'].matrix
        _turn(arm, bone, deg, axes[axis])
        tag1 = arm.matrix_world @ arm.pose.bones['tag_weapon'].matrix
        carrier.matrix_world = tag1 @ tag0.inverted() @ held
        bpy.context.view_layer.update()
    subject.move(core.placement(loc, yaw))
    return subject


def bone_world(subject, bone, tail=False):
    pb = subject.arm.pose.bones[bone]
    return subject.arm.matrix_world @ (pb.tail if tail else pb.head)


def _pose_nla(arm, action_name, progress):
    data = arm.animation_data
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
    raise ValueError(f'action {action_name} not found on {arm.name}')


def creature(kind='brute', action='attack', progress=.3, height=None, loc=(0, 0, 0), yaw=0.0,
             tilt=(0, 0), bones=(), emissive=1.0, index=SUBJECT):
    """A V5 creature posed from one of its shipping clips, feet on ``loc``.

    Built facing -Y (yaw 0), like the hero. ``bones`` = [[bone, degrees, 'X'|'Y'|'Z']]
    local-axis tweaks on top of the clip (head turn, jaw).
    """
    glb, mesh_name, family, default_h = CREATURES[kind]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(PLAIN / f'{glb}.glb'))
    imported = [o for o in bpy.data.objects if o not in before]
    core.hide_gltf_helpers()
    arm = next(o for o in imported if o.type == 'ARMATURE')
    grp = bpy.data.objects.new(f'creature {kind}', None)
    bpy.context.collection.objects.link(grp)
    aspect, active = 1.0, []
    for o in imported:
        if o.parent is None:
            o.parent = grp
        if o.type == 'MESH':
            keep = o.name.split('.')[0] == mesh_name
            o.hide_render = not keep or o.name.startswith('Icosphere')
            if keep:
                active.append(o)
                aspect = float(o.get('k11Aspect', 1.0))
        elif o.type == 'EMPTY':
            o.hide_render = True
    grp.scale.z = aspect
    bpy.context.view_layer.update()
    _pose_nla(arm, action, progress)
    for bone, deg, axis in bones:
        b = arm.pose.bones.get(bone)
        if b:
            b.matrix = b.matrix @ Matrix.Rotation(math.radians(deg), 4, axis)
            bpy.context.view_layer.update()
    subject = Subject([grp] + imported, active, arm, kind)
    subject.family = family
    # The clips face +X in Blender after the glTF import: turn to -Y, then normalise.
    grp.matrix_world = Matrix.Rotation(-math.pi / 2, 4, 'Z') @ grp.matrix_world
    bpy.context.view_layer.update()
    lo, hi = core.bounds(subject.points(4))
    scale = (height or default_h) / max(.05, hi.z - lo.z)
    grp.matrix_world = Matrix.Scale(scale, 4) @ grp.matrix_world
    bpy.context.view_layer.update()
    lo, hi = core.bounds(subject.points(4))
    grp.matrix_world = Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)) @ grp.matrix_world
    bpy.context.view_layer.update()
    grp.matrix_world = (core.placement(loc, yaw) @ Euler((math.radians(tilt[0]), math.radians(tilt[1]), 0)).to_matrix().to_4x4()
                        @ grp.matrix_world)
    bpy.context.view_layer.update()
    for m in subject.materials():
        bs = m.node_tree.nodes.get('Principled BSDF')
        if bs:
            bs.inputs['Emission Strength'].default_value *= emissive
    core.tag(subject.objects, index)
    return subject


def weapon(kind='shotgun', loc=(0, 0, 0), yaw=0.0, tilt=0.0, cant=0.0, length=None, ground=False):
    """A shipping weapon as a product: muzzle toward +X, centred on ``loc``; ``tilt`` lifts the
    muzzle, ``cant`` rolls the weapon about its bore (degrees)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(PLAIN / f'{kind}.glb'))
    imported = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in imported if o.type == 'MESH']
    subject = Subject(imported, meshes, None, kind)
    lo, hi = core.bounds(subject.points())
    size = hi - lo
    centre = (lo + hi) / 2
    scale = (length / max(size)) if length else 1.0
    # Turn the bore (centre -> muzzle socket) to +X.
    muzzle = next((o for o in imported if o.name.split('.')[0] == 'muzzle'), None)
    aim = (muzzle.matrix_world.translation - centre) if muzzle else V((0, -1, 0))
    subject.move(Matrix.Scale(scale, 4) @ Matrix.Rotation(-math.atan2(aim.y, aim.x), 4, 'Z') @ Matrix.Translation(-centre))
    subject.move(Matrix.Translation(V(loc)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @
                 Matrix.Rotation(math.radians(-tilt), 4, 'Y') @ Matrix.Rotation(math.radians(cant), 4, 'X'))
    if ground:
        # set it down: lowest point rests on z = loc.z
        lo, hi = core.bounds(subject.points())
        subject.move(Matrix.Translation((0, 0, loc[2] - lo.z)))
    core.tag(imported, SUBJECT)
    return subject


class E9Kit:
    """Read-only E9 ship-kit prefab instancer (set dressing)."""

    def __init__(self, sets=('structure/structure.glb', 'industrial/kit.glb')):
        self.prefabs = {}
        for rel in sets:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/e9-ship-kit' / rel))
            for o in [o for o in bpy.data.objects if o not in before]:
                if o.parent is None and o.type == 'EMPTY':
                    self.prefabs[o.name.split('.')[0]] = o
                o.hide_render = True
        core.hide_gltf_helpers()

    def spawn(self, prefab, loc, rot=(0, 0, 0), scale=(1, 1, 1)):
        created = []

        def clone(obj, parent=None):
            c = obj.copy()
            bpy.context.collection.objects.link(c)
            c.hide_render = False
            c.parent = parent
            c.matrix_parent_inverse = Matrix.Identity(4)
            c.matrix_basis = obj.matrix_local.copy()
            c.pass_index = SET
            created.append(c)
            for ch in obj.children:
                clone(ch, c)
            return c
        root = clone(self.prefabs[prefab])
        rot_m = Euler(tuple(math.radians(a) for a in rot), 'XYZ').to_matrix().to_4x4()
        root.matrix_world = Matrix.Translation(loc) @ rot_m @ Matrix.Diagonal((*scale, 1.0))
        bpy.context.view_layer.update()
        return created
