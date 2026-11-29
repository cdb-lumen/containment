"""Posed review for the Opus marine candidate: shipping M10 clips, shipping weapons on tag_weapon.

Called from marine.py --review. Poses use public/assets/models/motion/marine-motion.glb on the
retained skeleton; weapons are the shipping GLBs placed exactly as src/render/models.ts does
(socket node frame, unit scale, WEAPON_FIT scale). Nothing here is exported.
"""
import json
import math
import struct
from pathlib import Path
import bpy
from mathutils import Matrix, Vector as V, Quaternion
import kit

ROOT = kit.ROOT
MOTION = ROOT / 'public/assets/models/motion/marine-motion.glb'
WEAPON_FIT = {'pistol': .65146, 'rifle': .60640, 'shotgun': .65039, 'plasma': .84341, 'rocket': .84286}
CONV = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # glTF Y-up -> Blender Z-up
S = 6.8
D = Matrix(((0, -S, 0, 0), (S, 0, 0, 0), (0, 0, S, 0), (0, 0, 0, 1)))
Di = D.inverted()


def gltf_json(path):
    raw = Path(path).read_bytes()
    off = 12
    while off + 8 <= len(raw):
        n, kind = struct.unpack_from('<I4s', raw, off)
        if kind == b'JSON':
            return json.loads(raw[off + 8:off + 8 + n])
        off += 8 + n


def gltf_rest_world(doc, name):
    nodes = doc['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    idx = next(i for i, n in enumerate(nodes) if n.get('name') == name)

    def local(n):
        if 'matrix' in n:
            m = n['matrix']
            return Matrix([m[0:4], m[4:8], m[8:12], m[12:16]]).transposed()
        t = Matrix.Translation(V(n.get('translation', (0, 0, 0))))
        q = n.get('rotation', (0, 0, 0, 1))
        r = Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4()
        s = Matrix.Diagonal((*n.get('scale', (1, 1, 1)), 1))
        return t @ r @ s
    m = Matrix.Identity(4)
    i = idx
    while i is not None:
        m = local(nodes[i]) @ m
        i = parent.get(i)
    return m


def merged_motion(out_path):
    """Contract skeleton (with skin) + the M10 clips retargeted by node name, for Blender import only."""
    import sys
    sys.path.insert(0, str(ROOT / 'tools/assets/k10-marine'))
    import contract
    base, bin_a = contract.read_glb(contract.CONTRACT)
    mot, bin_b = contract.read_glb(MOTION)
    binary = bytearray(bin_a)
    names = {n.get('name'): i for i, n in enumerate(base['nodes'])}
    view_map, acc_map = {}, {}

    def view(i):
        if i not in view_map:
            v = dict(mot['bufferViews'][i])
            start = v.get('byteOffset', 0)
            while len(binary) % 4:
                binary.append(0)
            v['byteOffset'] = len(binary)
            v['buffer'] = 0
            binary.extend(bin_b[start:start + v['byteLength']])
            view_map[i] = len(base['bufferViews'])
            base['bufferViews'].append(v)
        return view_map[i]

    def acc(i):
        if i not in acc_map:
            a = dict(mot['accessors'][i])
            a['bufferView'] = view(a['bufferView'])
            acc_map[i] = len(base['accessors'])
            base['accessors'].append(a)
        return acc_map[i]
    for anim in mot['animations']:
        samplers = [{**s, 'input': acc(s['input']), 'output': acc(s['output'])} for s in anim['samplers']]
        channels = []
        for c in anim['channels']:
            nm = mot['nodes'][c['target']['node']].get('name')
            if nm in names:
                channels.append({'sampler': c['sampler'], 'target': {'node': names[nm], 'path': c['target']['path']}})
        base['animations'].append({'name': anim['name'], 'samplers': samplers, 'channels': channels})
    contract.write_glb(base, binary, out_path)
    return out_path


def orthonormal(m):
    loc, rot, _ = m.decompose()
    return Matrix.Translation(loc) @ rot.to_matrix().to_4x4()


def review(objs, J, args):
    scene = bpy.context.scene
    out = kit.ROOT / 'artifacts/actor-remodel/opus/marine/review'
    before = set(bpy.data.objects)
    merged = merged_motion(out.parent / 'review-skeleton.glb')
    bpy.ops.import_scene.gltf(filepath=str(merged))
    imported = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in imported if o.type == 'ARMATURE')
    for o in imported:
        if o.type == 'MESH':
            o.hide_render = True
    if arm.animation_data:
        for t in arm.animation_data.nla_tracks:
            t.mute = True
        arm.animation_data.action = None
    E = bpy.data.objects.new('design-space', None)
    scene.collection.objects.link(E)
    E.matrix_world = Di
    for o in imported:
        if o.parent is None:
            mw = o.matrix_world.copy()
            o.parent = E
            o.matrix_parent_inverse = Matrix.Identity(4)
            o.matrix_basis = mw
    bpy.context.view_layer.update()
    for o in objs.values():
        o.parent = E
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.matrix_basis = D
        m = o.modifiers.new('pose', 'ARMATURE')
        m.object = arm
    doc = gltf_json(merged)
    A = arm.matrix_world.copy()
    socket = arm.data.bones['tag_weapon']
    C = (A @ socket.matrix_local).inverted() @ (E.matrix_world @ CONV @ gltf_rest_world(doc, 'tag_weapon'))
    height = max(v.co.z for v in objs['k10-body'].data.vertices)
    design_per_world = height / 2.05

    weapons = {}
    for wid in WEAPON_FIT:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / f'public/assets/models/plain/{wid}.glb'))
        new = [o for o in bpy.data.objects if o not in before]
        holder = bpy.data.objects.new('weapon-' + wid, None)
        scene.collection.objects.link(holder)
        for o in new:
            if o.parent is None:
                mw = o.matrix_world.copy()
                o.parent = holder
                o.matrix_parent_inverse = Matrix.Identity(4)
                o.matrix_basis = mw
        weapons[wid] = (holder, new)

    actions = {a.name: a for a in bpy.data.actions}

    def find(name):
        return next(a for n, a in actions.items() if n == name or n.startswith(name + '_') or n.startswith(name + '.'))
    upper = set()
    for b in arm.pose.bones['ribs'].children_recursive:
        upper.add(b.name)
    upper.add('ribs')

    def sample(action, frame):
        ad = arm.animation_data or arm.animation_data_create()
        ad.action = action
        if ad.action_slot is None and len(action.slots):
            ad.action_slot = action.slots[0]
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        return {pb.name: pb.matrix_basis.copy() for pb in arm.pose.bones}

    def pose(base, base_frame, top=None, top_frame=0):
        if base is None:
            arm.animation_data.action = None
            for pb in arm.pose.bones:
                pb.matrix_basis = Matrix.Identity(4)
            bpy.context.view_layer.update()
            return
        a = sample(find(base), base_frame)
        if top:
            b = sample(find(top), top_frame)
            for n in upper:
                a[n] = b[n]
        arm.animation_data.action = None
        for pb in arm.pose.bones:
            pb.matrix_basis = a[pb.name]
        bpy.context.view_layer.update()

    def place(wid):
        for k, (holder, parts) in weapons.items():
            vis = k == wid
            for o in parts + [holder]:
                o.hide_render = not vis
        holder = weapons[wid][0]
        F = A @ arm.pose.bones['tag_weapon'].matrix @ C
        Fn = orthonormal(F)
        holder.matrix_world = Fn @ Matrix.Diagonal((*(3 * [WEAPON_FIT[wid] * design_per_world]), 1)) @ CONV.inverted()

    cam, floor, lights = kit.studio()
    rigs = ('breacher', 'cryo', 'pyro', 'arc')
    weapon_of = {'breacher': 'shotgun', 'cryo': 'plasma', 'pyro': 'rifle', 'arc': 'pistol'}
    poses = {'rest': (None, 0, None, 0), 'ready': ('m10-idle', 30, 'm10-ready-rifle', 0), 'stride': ('m10-run-0', 4, 'm10-ready-rifle', 0),
             'fire': ('m10-idle', 30, 'm10-fire-rifle', 0)}
    # Posed M10 clips face the marine along design -Y (the rest mesh faces +Y).
    # Azimuths are relative to the posed muzzle direction (rest: the mesh front, +Y).
    # (azimuth deg, elevation deg, target, distance, lens (0 = game ortho), resolution)
    views = {'front34': (35, 14, (0, 0, 1.05), 5.6, 60, (600, 760)),
             'rear34': (215, 22, (0, 0, 1.10), 5.6, 60, (600, 760)),
             'face': (25, 6, 'head', 1.6, 70, (500, 500)),
             'shoulder': (110, 50, 'upper_arm.L', 1.7, 60, (500, 500)),
             'game': (180, 55, (0, 0, .95), 30.0, 0, (420, 420)),
             'gameside': (90, 55, (0, 0, .95), 30.0, 0, (420, 420)),
             'gamefront': (0, 55, (0, 0, .95), 30.0, 0, (420, 420))}
    sel = next((a.split('=')[1].split(',') for a in args if a.startswith('--views=')), list(views))
    psel = next((a.split('=')[1].split(',') for a in args if a.startswith('--poses=')), list(poses))
    rsel = next((a.split('=')[1].split(',') for a in args if a.startswith('--rigs=')), list(rigs))
    files = []
    for rig in rsel:
        for name, o in objs.items():
            o.hide_render = name.startswith('k10-rig-') and name != 'k10-rig-' + rig
        for pname in psel:
            base, bf, top, tf = poses[pname]
            pose(base, bf, top, tf)
            place('rifle' if pname != 'ready' else weapon_of[rig])
            if pname == 'rest':
                for holder, parts in weapons.values():
                    for o in parts + [holder]:
                        o.hide_render = True
            if pname == 'rest':
                aim_az = 0.0
            else:
                F = orthonormal(A @ arm.pose.bones['tag_weapon'].matrix @ C)
                fwd = F.to_3x3() @ V((0, 0, 1))
                aim_az = math.atan2(fwd.x, fwd.y)
            for vname in sel:
                az, el, tgt, dist, lens, res = views[vname]
                if isinstance(tgt, str):
                    tgt = A @ arm.pose.bones[tgt].head
                a, e = aim_az + math.radians(az), math.radians(el)
                d = (math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))
                kit.aim(cam, tgt, d, dist, lens or 50, ortho=6.0 if not lens else None)
                path = kit.render(out / f'{rig}-{pname}-{vname}.png', res, samples=32)
                files.append(str(path))
    # Hand-fit close-ups, one per weapon, in the ready pose.
    if '--hands' in args:
        for name, o in objs.items():
            o.hide_render = name.startswith('k10-rig-') and name != 'k10-rig-breacher'
        for wid in WEAPON_FIT:
            pose('m10-idle', 30, 'm10-ready-' + wid, 0)
            place(wid)
            hand = A @ arm.pose.bones['hand.R'].head
            kit.aim(cam, hand, (.9, -.6, .45), 1.4, 50)
            files.append(str(kit.render(out / f'hands-{wid}.png', (640, 480), samples=32)))
    (out / 'files.json').write_text(json.dumps(files))
    print('MARINE REVIEW', out, flush=True)
