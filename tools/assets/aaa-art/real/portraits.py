"""Bake the posed, unscaled K12 selector into independent illustration-kit collections."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[4]
KIT = ROOT / 'tools/assets/aaa-art/cand-astra'
OUT = ROOT / 'artifacts/nextgen/aaa-art/final/real/portraits'
sys.path.insert(0, str(KIT))
import studio
import arsenal
import tailoring
import hero
import hold

hero.HERO_GLB = ROOT / 'artifacts/nextgen/k12-work/hero/marine-selection-v2.glb'
WEAPONS = dict(breacher='shotgun', cryo='rifle', pyro='rocket', arc='plasma')


def launcher_palm_fit(original):
    """Search the tall launcher grip for a contact patch that clears the index and heel."""
    def fit(weapon, hand, to_prop, palm, normal, across, forward, scale):
        if weapon.id != 'rocket' or hand.side != 'R' or hasattr(hand, 'launcher_tilt'):
            return original(weapon, hand, to_prop, palm, normal, across, forward, scale)
        samples = list(hand.palm_cloud_all[::3])
        inv = hand.world(hand.bone).inverted()
        for joint in (1, 2, 3):
            bone = hand.arm.pose.bones['finger_index.0%d.R' % joint]
            m = inv @ hand.world(bone)
            samples += [m @ p for p in hand.cloud[bone.name][::5]]
        best = None
        for tilt in (0, -14, 14, -25, 25):
            for roll in (0, -14, 14):
                turn = around(palm, tilt, across) @ around(palm, roll, normal)
                trial = turn @ to_prop
                pos = original(weapon, hand, trial, palm, normal, across, forward, scale)
                delta = pos - palm
                deep = max(weapon.solid.penetration(trial @ p + delta) for p in samples) * scale
                gap = weapon.bvh_local.find_nearest(pos)[3] * scale
                score = deep*12 + gap + (abs(tilt)+abs(roll))*.000010
                if best is None or score < best[0]:
                    best = score, pos, tilt, roll
        _, placed, tilt, roll = best
        natural = hand.target_world
        def fitted(target, n, k):
            return around(target, tilt, k) @ around(target, roll, n) @ natural(target, n, k)
        hand.launcher_tilt = tilt, roll
        hand.target_world = fitted
        print('Launcher grip cant', tilt, roll, flush=True)
        return placed
    return fit


def around(point, degrees, axis):
    return Matrix.Translation(point) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-point)


def left_shoulder(arm, gun):
    """Transfer the solved hold to the other shoulder using the kit's bind-plane construction."""
    bones = arm.pose.bones
    world = arm.matrix_world
    rest = {b.name: world @ b.bone.matrix_local for b in bones}
    posed = {b.name: world @ b.matrix for b in bones}
    a, b = [rest['upper_arm.' + side].translation for side in 'LR']
    normal = (a - b).normalized()
    pivot = (a + b) * .5
    mirror = Matrix.Identity(4)
    for i in range(3):
        for j in range(3):
            mirror[i][j] -= 2 * normal[i] * normal[j]
    bind = Matrix.Translation(pivot) @ mirror @ Matrix.Translation(-pivot)
    flip = Matrix.Diagonal((1, -1, 1, 1))
    targets = {}
    for name in rest:
        opposite = name[:-2] + ('.L' if name.endswith('.R') else '.R') if name.endswith(('.L', '.R')) else name
        other = opposite if opposite in rest else name
        targets[name] = world.inverted() @ flip @ posed[other] @ rest[other].inverted() @ bind @ rest[name]
    depths = sorted({len(b.parent_recursive) for b in bones})
    for depth in depths:
        for b in bones:
            if len(b.parent_recursive) == depth:
                b.matrix = targets[b.name]
        bpy.context.view_layer.update()
    gun.matrix_world = flip @ gun.matrix_world @ Matrix.Diagonal((-1, 1, 1, 1))
    bpy.context.view_layer.update()


def pose(rig, arm, gun):
    world = arm.matrix_world
    bones = arm.pose.bones

    def frame(name):
        return world @ bones[name].matrix

    def turn(name, degrees, axis):
        transform = around(frame(name).translation, degrees, axis)
        bones[name].matrix = world.inverted() @ transform @ frame(name)
        bpy.context.view_layer.update()
        return transform

    if rig == 'cryo':
        left_shoulder(arm, gun)
    pitch, twist, head_turn = {
        'breacher': (16, -6, -16), 'cryo': (4, 0, 15),
        'pyro': (5, 1, 18), 'arc': (3, 10, -22)
    }[rig]
    gun_frame = gun.matrix_world.copy()
    lean = turn('ribs', pitch, 'Y')
    rotate = turn('ribs', twist, 'Z')
    gun.matrix_world = rotate @ lean @ gun_frame
    turn('head', {'breacher': 8, 'cryo': 17}.get(rig, -pitch * .63), 'Y')
    turn('head', head_turn, 'Z')
    # A step at the hips and knees changes the load-bearing leg independently of the weapon.
    if rig in ('arc', 'breacher'):
        for name, degrees in [('thigh.L', -18 if rig == 'arc' else -13),
                              ('thigh.R', 13 if rig == 'arc' else 6)]:
            turn(name, degrees, 'Y')
    if rig == 'pyro':
        # Plant one knee forward underneath the launcher and keep the other leg
        # loaded behind the hips. Rotate the actual joint chain at native length.
        for side, thigh_axis, shin_axis in (
            ('R', (.55, -.25, -.80), (-.18, -.03, -.98)),
            ('L', (-.25, .26, -.93), (-.17, .05, -.98)),
        ):
            names = [name + '.' + side for name in ('thigh', 'shin', 'foot', 'toe')]
            rest = [world @ bones[name].bone.matrix_local for name in names]
            natural = [(frame(name) @ bind.inverted()).to_3x3().normalized()
                       for name, bind in zip(names, rest)]
            joint = frame(names[0]).translation.copy()
            for i, axis in enumerate((thigh_axis, shin_axis, (1, 0, -.20))):
                offset = rest[i+1].translation - rest[i].translation
                direction = Vector(axis).normalized()
                source = (natural[i] @ offset).normalized()
                rotation = (source.rotation_difference(direction).to_matrix() @ natural[i]).to_4x4()
                m = Matrix.Translation(joint) @ rotation @ Matrix.Translation(-rest[i].translation)
                bones[names[i]].matrix = world.inverted() @ m @ rest[i]
                bpy.context.view_layer.update()
                joint = joint + direction * offset.length
            bones[names[-1]].matrix = world.inverted() @ m @ rest[-1]
            bpy.context.view_layer.update()
        goal = frame('hand.L')
        pole = goal.translation + Vector((.21, .03, -.53))
        hold._ik_arm(arm, 'L', goal, pole)
        bones['hand.L'].matrix = world.inverted() @ goal
        bpy.context.view_layer.update()
    if rig in ('breacher', 'arc', 'cryo'):
        shift, weapon_pitch = {'breacher': ((-.057, -.018, -.11), -6),
                               'arc': ((-.15, -.035, -.17), 5),
                               'cryo': ((.015, .015, .065), -9)}[rig]
        trigger = 'L' if rig == 'cryo' else 'R'
        delta = Matrix.Translation(shift) @ around(frame('hand.' + trigger).translation, weapon_pitch, 'Y')
        goals = {s: delta @ frame('hand.' + s) for s in 'RL'}
        if rig == 'arc':
            # Keep the elbows flexed as the rifle moves from the original shoulder pose to the hip.
            for _ in range(4):
                for s in 'RL':
                    sh = frame('upper_arm.' + s).translation
                    elbow = frame('forearm.' + s).translation
                    wrist = frame('hand.' + s).translation
                    reach = ((sh-elbow).length + (elbow-wrist).length) * .94
                    v = goals[s].translation - sh
                    if v.length > reach:
                        moved = Matrix.Translation(v.normalized() * (reach - v.length))
                        delta = moved @ delta
                        goals = {h: moved @ m for h, m in goals.items()}
        poles = {s: frame('forearm.' + s).translation + Vector((-.1, -.18 if s == 'R' else .18, -.08)) for s in 'RL'}
        gun.matrix_world = delta @ gun.matrix_world
        for s in 'RL':
            error, _ = hold._ik_arm(arm, s, goals[s], poles[s])
            bones['hand.' + s].matrix = world.inverted() @ goals[s]
            bpy.context.view_layer.update()
            print('Adjusted wrist', rig, s, round(error, 5), flush=True)
    # Centre hand crops between the metacarpals and middle fingertips.
    centres = {s: (frame('finger_middle.01.' + s).translation +
                   frame('finger_middle.03.' + s).translation) * .5 for s in 'RL'}
    return {'R': centres['L'], 'L': centres['R']} if rig == 'cryo' else centres


def coat(meshes):
    materials = {m for obj in meshes for m in obj.data.materials if m}
    for material in materials:
        role = material.get('k12Role')
        if not role:
            continue
        tree = material.node_tree
        bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
        if role == 'visor':
            bs.inputs['Roughness'].default_value = .145
            bs.inputs['Coat Weight'].default_value = .23
        if role == 'visor_edge':
            bs.inputs['Emission Strength'].default_value = 2.2
        if role not in ('ceramic', 'amber', 'ice', 'fire', 'violet'):
            continue
        # The underlying K12 paint already supplies the chipped coating and cavity dirt.
        # Grade its roughness upward so intact ceramic and exposed steel catch different lights.
        bs.inputs['Coat Weight'].default_value = .035
        base = bs.inputs['Base Color']
        if base.links:
            source = base.links[0].from_socket
            tex = tree.nodes.new('ShaderNodeTexNoise')
            coord = tree.nodes.new('ShaderNodeTexCoord')
            tree.links.new(coord.outputs['Generated'], tex.inputs['Vector'])
            tex.inputs['Scale'].default_value = 72
            tex.inputs['Detail'].default_value = 4.5
            ramp = tree.nodes.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position = .30
            ramp.color_ramp.elements[0].color = (.30, .32, .32, 1)
            ramp.color_ramp.elements[1].position = .64
            ramp.color_ramp.elements[1].color = (.93, .91, .85, 1)
            tree.links.new(tex.outputs['Fac'], ramp.inputs[0])
            over = tree.nodes.new('ShaderNodeMixRGB')
            over.blend_type = 'MULTIPLY'
            over.inputs[0].default_value = .73
            tree.links.new(source, over.inputs[1])
            tree.links.new(ramp.outputs[0], over.inputs[2])
            tree.links.new(over.outputs[0], base)
            if role == 'amber':
                dye = tree.nodes.new('ShaderNodeMixRGB')
                dye.blend_type = 'MULTIPLY'
                dye.inputs[0].default_value = 1
                dye.inputs[2].default_value = (.78, .43, .14, 1)
                tree.links.new(over.outputs[0], dye.inputs[1])
                tree.links.new(dye.outputs[0], base)
                bs.inputs['Specular IOR Level'].default_value = .18
        r = bs.inputs['Roughness']
        if r.links:
            add = tree.nodes.new('ShaderNodeMath')
            add.operation = 'ADD'
            add.inputs[1].default_value = .16
            tree.links.new(r.links[0].from_socket, add.inputs[0])
            tree.links.new(add.outputs[0], r)


def fit_uniform(lib, source, shell):
    # The low carries bring the hands across the waist. Fit the webbing to hips
    # and cloth without letting an outward ray terminate at a finger or elbow.
    groups = hold._dominant(source)
    hidden = ('hand.', 'forearm.', 'finger_', 'thumb.')
    data = shell.data
    faces = [p for p in data.polygons if not any(groups[i].startswith(hidden) for i in p.vertices)]
    fit_mesh = bpy.data.meshes.new('Uniform fitting surface')
    fit_mesh.from_pydata([v.co for v in data.vertices], [], [tuple(p.vertices) for p in faces])
    for material in data.materials:
        fit_mesh.materials.append(material)
    fit_mesh.polygons.foreach_set('material_index', [p.material_index for p in faces])
    guide = bpy.data.objects.new('fitting body-high', fit_mesh)
    fitting = bpy.data.collections.new('Tailor guides')
    bpy.context.scene.collection.children.link(fitting)
    fitting.objects.link(guide)
    guide.matrix_world = shell.matrix_world
    for key in ('helmet relative', 'upper_arm.R', 'forearm.R'):
        fitting[key] = lib[key]
    bpy.context.view_layer.update()
    before = set(bpy.data.objects)
    tailoring.costume(fitting)
    for obj in set(bpy.data.objects) - before:
        lib.objects.link(obj)
    bpy.data.objects.remove(guide, do_unlink=True)
    bpy.data.collections.remove(fitting)
    bpy.data.meshes.remove(fit_mesh)


def isolate_reflections(lib):
    # The kit tags every imported mesh for Freestyle. Keep the off-camera
    # practicals in an instanced collection so the line pass sees only the suit.
    cards = bpy.data.collections.new('Glossy reflection sources')
    for obj in list(lib.objects):
        if obj.name.startswith('Visor | reflected ship practical'):
            cards.objects.link(obj)
            lib.objects.unlink(obj)
    instance = bpy.data.objects.new('Ship lighting reflected in visor', None)
    instance.instance_type = 'COLLECTION'
    instance.instance_collection = cards
    lib.objects.link(instance)


def bake(rig):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    weapon = WEAPONS[rig]
    carry = ROOT / ('artifacts/nextgen/title32-studio/' + rig + '-carry.json')
    import prop_contact
    native_fit = prop_contact.fit_palm
    if rig == 'pyro':
        prop_contact.fit_palm = launcher_palm_fit(native_fit)
    try:
        objects, meshes, arm = hero.stage_hero(rig, weapon, brace=False, carry=json.loads(carry.read_text()))
    finally:
        prop_contact.fit_palm = native_fit
    gun = next(o for o in objects if o.name.startswith('portrait held') and o.type == 'EMPTY')
    if rig == 'breacher':
        rest_head = arm.matrix_world @ arm.pose.bones['head'].matrix
        (OUT / 'work/breacher-head.json').write_text(json.dumps([list(row) for row in rest_head]))
    rest_head = Matrix(json.loads((OUT / 'work/breacher-head.json').read_text()))
    hands = pose(rig, arm, gun)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    lib = bpy.data.collections.new('Portrait ' + rig)
    scene.collection.children.link(lib)
    coat(meshes)
    for obj in meshes:
        if obj.hide_render or obj.name.startswith('Icosphere'):
            continue
        evaluated = obj.evaluated_get(graph)
        data = bpy.data.meshes.new_from_object(evaluated, depsgraph=graph, preserve_all_data_layers=True)
        copy = bpy.data.objects.new('cast ' + obj.name, data)
        lib.objects.link(copy)
        copy.matrix_world = evaluated.matrix_world.copy()
    # Reuse the studio's conforming ceramic stripes, visor optic, and webbing.
    helmet = arm.matrix_world @ arm.pose.bones['head'].matrix @ rest_head.inverted()
    lib['helmet relative'] = [v for row in helmet for v in row]
    for name in ('upper_arm.R', 'forearm.R'):
        lib[name] = list(arm.matrix_world @ arm.pose.bones[name].head)
    bpy.context.view_layer.update()
    body = next(obj for obj in meshes if obj.name.startswith('k10-body'))
    fit_uniform(lib, body, next(obj for obj in lib.objects if 'body-high' in obj.name))
    accent = {'breacher':'c78c34','cryo':'66bdcf','pyro':'de7329','arc':'ab74db'}[rig]
    transfer = bpy.data.materials['Rig | warning ochre'].node_tree.nodes.get('Principled BSDF')
    transfer.inputs['Base Color'].default_value = (*studio.rgb(accent), 1)
    held = next(o for o in objects if o.type == 'MESH' and o not in meshes and 'ka12' in o.name)
    weapon_frame = held.matrix_world.copy()
    parts = arsenal.restore_castings(weapon)
    bpy.context.view_layer.update()
    for obj in parts:
        obj.matrix_world = weapon_frame @ obj.matrix_world
        lib.objects.link(obj)
    isolate_reflections(lib)
    bpy.data.libraries.write(str(OUT / 'work' / (rig + '.blend')), {lib}, path_remap='ABSOLUTE', compress=True)
    save_crop_centres(rig, hands)


def save_crop_centres(rig, hands):
    scene = bpy.context.scene
    book = json.loads((OUT / 'book.json').read_text())
    scene.render.resolution_x = scene.render.resolution_y = 1024
    cam = studio.camera(scene, book['portrait-' + rig]['camera'])
    bpy.context.view_layer.update()
    uv = {s: list(world_to_camera_view(scene, cam, p))[:2] for s, p in hands.items()}
    coords = {s: [round(x*1024), round((1-y)*1024)] for s, (x, y) in uv.items()}
    (OUT / 'work' / (rig + '-hands.json')).write_text(json.dumps({'centres': coords, 'world': {s: list(p) for s,p in hands.items()}}))


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    if args[0] == 'project':
        for rig in args[1:]:
            points = json.loads((OUT / 'work' / (rig + '-hands.json')).read_text())['world']
            save_crop_centres(rig, {side: Vector(p) for side, p in points.items()})
    else:
        for selected in args:
            bake(selected)
