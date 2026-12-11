"""Close-up "hero hold" solver for the K12 marine (original MIT code).

The carry JSON exported from the in-game marine is tuned for the top-down
gameplay camera; in a close-up it buries the stock in the helmet and leaves
the gloves floating. ``solve`` keeps the carry legs, hips and stance, then:

1. reads each weapon's stock, pistol grip and forend/foregrip from the shipping
   GLB geometry (sections and ray casts seeded by the KA12 authoring profiles
   in tools/assets/ka12-weapons/weapons.py — the GLBs carry no grip sockets);
2. shoulders the weapon: level bore along the stance's aim, stock butt seated
   against the right shoulder pocket below the pauldron (the launcher's saddle
   rests on top of the right shoulder), searching the smallest drop/offset
   that keeps clear of the helmet, pauldrons and chest and keeps the support
   hands within reach with bent elbows. If the short-armed marine cannot reach,
   it protracts the left clavicle / blades the torso, then draws the weapon at
   the largest close-up scale (SCALES) it can physically shoulder;
3. builds a palm frame per hand (palm point + normal + knuckle line), drives
   both arms with Blender IK (forearm, chain 2, pole target swept around the
   shoulder-wrist axis from "below and outboard" to the elbow with the least
   arm/pauldron penetration), applies the visual transform and turns the
   hands onto the frames;
4. closes every finger joint (proximal -> distal) until each phalanx touches
   the weapon (BVH signed distance against that phalanx's glove vertices); the
   trigger finger only settles beside the guard, thumbs are seated by a small
   clear-of-weapon search;
5. prints a self-check: weapon overlap with helmet/torso/pauldrons, palm-to-
   grip distance per hand, glove penetration and elbow-inside-torso.
"""
import math
import os

import bpy
from mathutils import Matrix, Vector as V
from mathutils.bvhtree import BVHTree

GLTF_TO_BLENDER = Matrix.Rotation(math.pi / 2, 4, 'X')

# Weapon-local glTF frame: +X weapon-left, +Y up, +Z muzzle. Seeds from the
# KA12 profiles (tactical_grip f/h/drop, support grip outlines, stock/saddle).
SPECS = {
    'shotgun': dict(grip=(-.135, -.052, .298), support=('forend', (.37, .62), -.040),
                    butt='stock', pitch=-2.0),
    'rifle': dict(grip=(-.145, -.058, .292), support=('vertical', (.345, -.070), (.345, -.170)),
                  butt='stock', pitch=-2.0),
    'plasma': dict(grip=(-.105, -.048, .255), support=('vertical', (.262, -.080), (.252, -.205)),
                   butt='stock', pitch=-2.0),
    'rocket': dict(grip=(-.105, -.022, .275), support=('vertical', (.292, -.075), (.274, -.270)),
                   butt='saddle', pitch=0.0),
    'pistol': None,
}
GRIP_WRAP = .15     # slight forward tilt of the trigger palm normal (palm on the right side)
FOREND_SWEEP = .8   # forward sweep of the support fingers under a pump/handguard
HELMET = ('head', 'neck', 'neckcontol', 'jaw', 'tag_head', 'eye', 'lip', 'eyelid', 'lower_lip', 'upper_lip')
FINGERS = ('index', 'middle', 'ring', 'pinky')


# ---------------------------------------------------------------- utilities
def _update():
    bpy.context.view_layer.update()


def _world_mesh(obj):
    graph = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(graph)
    mesh = ev.to_mesh()
    mw = ev.matrix_world
    verts = [mw @ v.co for v in mesh.vertices]
    polys = [tuple(p.vertices) for p in mesh.polygons]
    ev.to_mesh_clear()
    return verts, polys


def _dominant(obj):
    names = [g.name for g in obj.vertex_groups]
    out = []
    for v in obj.data.vertices:
        out.append(names[max(v.groups, key=lambda g: g.weight).group] if v.groups else '')
    return out


def _part(name, mesh_name):
    if name.startswith(HELMET):
        return 'helmet'
    if name in ('ribs', 'spine', 'hips', 'tag_gear'):
        return 'torso'
    if name.startswith('shoulder.') or name.startswith('IKshoulder'):
        return 'pauldron'
    if name.startswith('upper_arm.'):
        return 'pauldron' if 'rig' in mesh_name else 'arm' + name[-1]
    if name.startswith(('forearm.', 'hand_armor.')):
        return 'arm' + name[-1]
    if name.startswith(('hand.', 'finger_', 'thumb.')):
        return 'hand' + name[-1]
    return 'legs'


def _signed(bvh, p, limit=.25):
    if hasattr(bvh, "signed_distance"):
        return bvh.signed_distance(p,limit)
    hit = bvh.find_nearest(p, limit)
    if hit[0] is None:
        return limit
    loc, normal, _i, dist = hit
    return dist if (p - loc).dot(normal) >= 0 else -dist


def _mute(meshes, on):
    for o in meshes:
        for m in o.modifiers:
            if m.type == 'ARMATURE':
                m.show_viewport = not on
    _update()


class Body:
    """Posed body split into helmet/torso/pauldron/arm/hand parts (world BVHs)."""

    def __init__(self, meshes, dominants):
        self.meshes = [o for o in meshes if not o.hide_render and o.vertex_groups]
        self.parts, self.verts = {}, {}
        _refresh(self, dominants)


# ---------------------------------------------------------------- weapon
class Weapon:
    def __init__(self, carrier, weapon_id, fitted_gloves=False):
        self.carrier = carrier
        self.id = weapon_id
        self.spec = SPECS[weapon_id]
        self.mesh = next(o for o in carrier.children if o.type == 'MESH')
        self.fit = carrier.matrix_world.to_scale()[0]
        # Local glTF-frame geometry: carrier @ Rx(90) maps glTF straight to world.
        to_local = (carrier.matrix_world @ GLTF_TO_BLENDER).inverted()
        verts, self.polys = _world_mesh(self.mesh)
        self.local = [to_local @ v for v in verts]
        self.solid = None
        if fitted_gloves:
            from prop_contact import PropSolid
            self.solid = PropSolid(self.local,self.polys)
        self.bvh_local = BVHTree.FromPolygons(self.local, self.polys)
        self.contact_local = self.contact(self.bvh_local, Matrix.Identity(4))
        self._measure()

    def frame(self):
        return self.carrier.matrix_world @ GLTF_TO_BLENDER

    def place(self, frame):
        self.carrier.matrix_world = frame @ GLTF_TO_BLENDER.inverted()
        _update()

    def world_bvh(self, frame=None):
        m = frame or self.frame()
        return BVHTree.FromPolygons([m @ v for v in self.local], self.polys)

    def contact(self, bvh, frame):
        if self.solid is None:
            return bvh
        from prop_contact import ContactSurface
        return ContactSurface(bvh,self.solid,frame)

    def _surface(self, centre, direction):
        """Surface point hit when approaching ``centre`` from outside along ``direction``."""
        start = centre - direction * .3
        loc, normal, _i, _d = self.bvh_local.ray_cast(start, direction, .3)
        return loc if loc is not None else centre

    def _measure(self):
        s = self.spec
        lo = min(v.z for v in self.local)
        # Butt: the rear stock face (or launcher saddle cushion underside).
        if s['butt'] == 'stock':
            rear = [v for v in self.local if v.z < lo + .025 and abs(v.x) < .07]
            self.butt = sum(rear, V()) / len(rear)
        else:
            pad = [v for v in self.local if -.58 < v.z < -.22 and abs(v.x) < .09 and -.12 < v.y < -.02]
            low = min(v.y for v in pad)
            self.butt = V((0, low, sum(v.z for v in pad) / len(pad)))
        self.bore_y = max(v.y for v in self.local if abs(v.x) < .02 and v.z > .3)
        # Pistol grip: axis between the frame and the magwell collar, swept ~17°.
        f, h, drop = s['grip']
        top = V((0, h - .035, f - .022))
        bottom = V((0, h - drop + .035, f - .092))
        self.grip_top, self.grip_axis = top, (bottom - top).normalized()
        # Trigger-guard bottom: the middle finger seats just under it.
        guard = [v for v in self.local if f + .03 < v.z < f + .2 and h - .17 < v.y < h - .09 and abs(v.x) < .03]
        self.guard_bottom = min(v.y for v in guard) if guard else h - .148
        self.grip_len = (bottom - top).length
        # Support: forend line along the barrel or a vertical foregrip axis.
        kind = s['support'][0]
        self.support_kind = kind
        if kind == 'forend':
            z0, z1 = s['support'][1]
            y = s['support'][2]
            self.fore_a, self.fore_b = V((0, y, z0)), V((0, y, z1))
        else:
            self.fore_a, self.fore_b = V((0, s['support'][1][1], s['support'][1][0])), V((0, s['support'][2][1], s['support'][2][0]))
        # Report measured section widths so the authoring seeds can be checked.
        mid = (self.grip_top + self.grip_axis * self.grip_len * .5)
        r = self._surface(mid, V((1, 0, 0)))
        l = self._surface(mid, V((-1, 0, 0)))
        self.grip_width = (l - r).length
        print(f'[hold] {self.id}: guard bottom {self.guard_bottom:.3f} butt {tuple(round(c, 3) for c in self.butt)} bore y {self.bore_y:.3f} '
              f'grip width {self.grip_width:.3f} support {kind}', flush=True)

    # Hand frames in glTF weapon space: palm point on the surface, N into the
    # grip, K index->pinky, F wrist->knuckles.
    def grip_frame(self, t):
        centre = self.grip_top + self.grip_axis * t
        n = V((1, 0, GRIP_WRAP)).normalized()                    # palm on the right side of the grip
        n = (n - self.grip_axis * n.dot(self.grip_axis)).normalized()
        k = self.grip_axis.copy()
        palm = self._surface(centre, n)
        return palm, n, k

    def support_frame(self, t):
        a, b = self.fore_a, self.fore_b
        centre = a.lerp(b, t)
        if self.support_kind == 'forend' or (self.solid and self.id=='rifle'):
            # On the short rifle shoe the thumb opposes the curled digits
            # over the lower front corner rather than above the handguard.
            n = V((-.53 if self.id=='rifle' else -.25, 1, 0)).normalized()                     # palm under the pump, heel on the left
            f = V((-1, 0, FOREND_SWEEP)).normalized()              # fingers sweep forward across the pump
            k = f.cross(n).normalized()
        else:
            axis = (b - a).normalized()
            n = V((-1, 0, -.65 if self.solid else .40)).normalized()                     # palm on the left-rear of the foregrip
            n = (n - axis * n.dot(axis)).normalized()
            k = axis
        palm = self._surface(centre, n)
        return palm, n, k


# ---------------------------------------------------------------- hands
class Hand:
    def __init__(self, arm, side, body_mesh, dominant):
        self.arm, self.side = arm, side
        self.bone = arm.pose.bones['hand.' + side]
        self.mesh = body_mesh
        # Rest the fingers straight relative to the hand so the frame is clean.
        for b in self._digits():
            b.matrix_basis.identity()
        self.bone.location = (0, 0, 0)
        _update()
        self.dominant = dominant
        self._clouds()
        # Close the rest spread: turn each finger in the palm plane toward the hand axis.
        _palm, n, _k, f, _w, _kn = self.frame()
        for name in FINGERS:
            b = self.arm.pose.bones[f'finger_{name}.01.{self.side}']
            d = self.world(b).to_3x3() @ V((0, 1, 0))
            d = (d - n * d.dot(n))
            if d.length > 1e-6:
                ang = math.degrees(d.angle(f)) * (1 if f.cross(d).dot(n) < 0 else -1)
                self._rotate(b, n, ang * .8)

    def _digits(self):
        out = []
        for f in FINGERS:
            out += [self.arm.pose.bones[f'finger_{f}.0{k}.{self.side}'] for k in (1, 2, 3)]
        out += [self.arm.pose.bones[f'thumb.0{k}.{self.side}'] for k in (1, 2, 3)]
        return out

    def world(self, bone):
        return self.arm.matrix_world @ bone.matrix

    def _clouds(self):
        """Glove vertices per phalanx (and palm) stored in their bone's local frame."""
        verts, _polys = _world_mesh(self.mesh)
        self.cloud = {}
        names = {b.name for b in self._digits()} | {self.bone.name}
        buckets = {n: [] for n in names}
        for i, n in enumerate(self.dominant):
            if n in buckets:
                buckets[n].append(verts[i])
        for n, pts in buckets.items():
            inv = self.world(self.arm.pose.bones[n]).inverted()
            if self.mesh.name.startswith('k10-body-high-v2'):
                cells = {tuple(round(v/.005) for v in p): p for p in pts}
                self.cloud[n] = [inv @ p for p in cells.values()]
            else:
                step = max(1, len(pts) // 90)
                self.cloud[n] = [inv @ p for p in pts[::step]]
        self.palm_cloud_all = [self.world(self.bone).inverted() @ verts[i]
                               for i, n in enumerate(self.dominant) if n == self.bone.name]

    def points(self, name):
        m = self.world(self.arm.pose.bones[name])
        return [m @ p for p in self.cloud[name]]

    def frame(self):
        """Current world palm frame: (palm point, N, K, F, wrist)."""
        pb = self.arm.pose.bones
        wrist = self.world(self.bone).translation
        knuckles = [self.world(pb[f'finger_{f}.01.{self.side}']).translation for f in FINGERS]
        kc = sum(knuckles, V()) / 4
        f = (kc - wrist).normalized()
        k = knuckles[3] - knuckles[0]
        k = (k - f * k.dot(f)).normalized()
        n = f.cross(k) if self.side == 'R' else k.cross(f)
        # Palm surface: furthest glove points along N across the metacarpals.
        hm = self.world(self.bone)
        pts = [hm @ p for p in self.palm_cloud_all]
        centre = wrist.lerp(kc, .62)
        near = [p for p in pts if abs((p - centre).dot(f)) < .03 and abs((p - centre).dot(k)) < .03]
        depth = max((p - centre).dot(n) for p in near) if near else .02
        palm = centre + n * depth
        return palm, n, k, f, wrist, knuckles

    def target_world(self, palm_t, n_t, k_t):
        """Hand bone world matrix that puts the palm frame on (palm_t, n_t, k_t)."""
        k_t = (k_t - n_t * k_t.dot(n_t)).normalized()
        f_t = k_t.cross(n_t) if self.side == 'R' else n_t.cross(k_t)
        palm, n, k, f, wrist, _kn = self.frame()
        cur = Matrix((f, k, n)).transposed()
        tgt = Matrix((f_t, k_t, n_t)).transposed()
        rot = tgt @ cur.transposed()
        hw = self.world(self.bone)
        loc, q, sc = hw.decompose()
        new_rot = rot @ q.to_matrix()
        head = palm_t - rot @ (palm - wrist)
        return Matrix.LocRotScale(head, new_rot, sc)

    def set_world(self, matrix):
        self.bone.matrix = self.arm.matrix_world.inverted() @ matrix
        _update()

    # --------------------------------------------------- finger closing
    def close(self, wbvh, trigger=False, limit=(95, 100, 80), thumb=True, thumb_target=None):
        """Close each finger until each phalanx touches the weapon surface."""
        _palm, n, k, f, _w, _kn = self.frame()
        lateral = (f.cross(n)).normalized()         # flexion axis: + rotates fingertips toward N
        report = {}
        for name in FINGERS:
            lim = (18, 12, 8) if (trigger and name == 'index') else limit
            chain = [self.arm.pose.bones[f'finger_{name}.0{j}.{self.side}'] for j in (1, 2, 3)]
            if hasattr(wbvh, 'solid'):
                from prop_contact import settle_digits
                report[name] = settle_digits(self,chain,wbvh,lateral,trigger and name=='index')
            else:
                report[name] = self._close_chain(chain, lambda b: lateral, lim, wbvh)
        if thumb:
            if hasattr(wbvh, 'solid'):
                from prop_contact import oppose_thumb
                report['thumb'] = oppose_thumb(self,wbvh,n,lateral,thumb_target)
            else:
                report['thumb'] = self._seat_thumb(wbvh, n, lateral)
        return report

    def _seat_thumb(self, wbvh, n, lateral):
        """Swing thumb.01 over a small grid (about the palm normal and the flexion axis):
        keep the pose clear of the weapon whose tip rests closest to its surface, then
        contact-close the distal joints."""
        pb = self.arm.pose.bones
        chain = [pb[f'thumb.0{j}.{self.side}'] for j in (1, 2, 3)]
        base = {b.name: b.matrix_basis.copy() for b in chain}
        best = None
        for a in range(-50, 51, 10):
            for c in range(-40, 61, 10):
                for b in chain:
                    b.matrix_basis = base[b.name]
                _update()
                self._rotate(chain[0], n, a)
                self._rotate(chain[0], lateral, c)
                pen = self._penetration(wbvh, chain)
                tip = self.world(chain[2]) @ V((0, chain[2].length, 0))
                gap = abs(_signed(wbvh, tip, .2))
                cost = gap + (10 + -pen * 50 if pen < -.002 else 0) + (abs(a) + abs(c)) * .0002
                if best is None or cost < best[0]:
                    best = (cost, a, c)
        for b in chain:
            b.matrix_basis = base[b.name]
        _update()
        self._rotate(chain[0], n, best[1])
        self._rotate(chain[0], lateral, best[2])

        def axis(b):
            d = (self.world(b).to_3x3() @ V((0, 1, 0))).normalized()
            a = d.cross(n)
            return a.normalized() if a.length > 1e-4 else lateral
        closed = self._close_chain(chain[1:], axis, (60, 50), wbvh, gains=(1.0, 1.0))
        return [best[1], best[2]] + closed

    def _penetration(self, wbvh, bones):
        worst = 1.0
        for b in bones:
            for p in self.points(b.name):
                worst = min(worst, _signed(wbvh, p, .05))
        return worst

    def _rotate(self, bone, axis_w, angle):
        aw = self.arm.matrix_world
        axis = (aw.to_3x3().inverted() @ axis_w).normalized()
        head = bone.matrix.translation.copy()
        bone.matrix = (Matrix.Translation(head) @ Matrix.Rotation(math.radians(angle), 4, axis) @
                       Matrix.Translation(-head) @ bone.matrix)
        _update()

    def _close_chain(self, chain, axis_of, limits, wbvh, gains=(1.0, 1.1, .9), step=3.0, touch=.002):
        # Open any phalanx that starts inside the weapon (proximal first), then close.
        opened = [0.0] * len(chain)
        for j, b in enumerate(chain):
            sign = None
            for _ in range(int(60 / step)):
                pen = self._penetration(wbvh, chain[j:])
                if pen >= touch:
                    break
                ax = axis_of(b)
                if sign is None:     # open whichever way leaves the weapon
                    self._rotate(b, ax, -step)
                    worse = self._penetration(wbvh, chain[j:]) < pen
                    self._rotate(b, ax, step)
                    sign = 1 if worse else -1
                self._rotate(b, ax, sign * step)
                opened[j] -= sign * step
        angles = [0.0] * len(chain)
        frozen = [False] * len(chain)
        for _ in range(80):
            moved = []
            for j, b in enumerate(chain):
                if frozen[j] or angles[j] >= limits[j]:
                    continue
                a = min(step * gains[j], limits[j] - angles[j])
                ax = axis_of(b)
                self._rotate(b, ax, a)
                moved.append((j, ax, a))
                angles[j] += a
            if not moved:
                break
            hit = None
            for j in range(len(chain) - 1, -1, -1):
                if self._penetration(wbvh, chain[j:j + 1]) < touch:
                    hit = j if hit is None else min(hit, j)
            if hit is not None:
                # Undo this step for every moving joint at or proximal to the touching link.
                for j, ax, a in reversed(moved):
                    if j <= hit:
                        self._rotate(chain[j], ax, -a)
                        angles[j] -= a
                for j in range(hit + 1):
                    frozen[j] = True
        return [round(a - o) for a, o in zip(angles, opened)]


# ---------------------------------------------------------------- arm IK
def _ik_arm(arm, side, hand_world, pole_world, pole_angle=None):
    """Real Blender IK on forearm (chain 2, pole target) so hand.<side>'s head lands on
    hand_world; applies the visual transform and returns (error, pole_angle)."""
    pb = arm.pose.bones
    forearm, hand = pb['forearm.' + side], pb['hand.' + side]
    hand.location = (0, 0, 0)
    target = bpy.data.objects.new(f'hold ik {side}', None)
    pole = bpy.data.objects.new(f'hold pole {side}', None)
    for o in (target, pole):
        bpy.context.collection.objects.link(o)
    pole.location = pole_world
    want = hand_world.translation
    con = forearm.constraints.new('IK')
    con.target, con.pole_target, con.chain_count = target, pole, 2
    con.use_tail = True
    target.location = want
    _update()

    def elbow_error(d):
        con.pole_angle = math.radians(d)
        _update()
        e = arm.matrix_world @ forearm.head
        s = arm.matrix_world @ pb['upper_arm.' + side].head
        h = arm.matrix_world @ forearm.tail
        axis = (h - s).normalized()
        a, b = e - s, pole_world - s
        a, b = a - axis * a.dot(axis), b - axis * b.dot(axis)
        return a.angle(b) if a.length > 1e-6 and b.length > 1e-6 else math.pi

    if pole_angle is None:
        best = min(range(-180, 180, 15), key=elbow_error)
        pole_angle = min((best + d * .25 for d in range(-60, 61)), key=elbow_error)
    con.pole_angle = math.radians(pole_angle)
    for _ in range(6):   # hand.head is offset from forearm.tail: fixed-point on the target
        _update()
        head = arm.matrix_world @ hand.head
        target.location = target.location + (want - head)
    _update()
    # Apply visual transform, then drop the constraint and helpers.
    mats = {n: pb[n].matrix.copy() for n in ('upper_arm.' + side, 'forearm.' + side)}
    forearm.constraints.remove(con)
    for o in (target, pole):
        bpy.data.objects.remove(o)
    for n in ('upper_arm.' + side, 'forearm.' + side):
        pb[n].matrix = mats[n]
        _update()
    return (arm.matrix_world @ hand.head - want).length, pole_angle


class ArmCloud:
    """Upper-arm (incl. pauldron) and forearm vertices in their bone frames."""

    def __init__(self, arm, side, meshes, dominants, fitted=False):
        self.arm, self.side = arm, side
        names = ('upper_arm.' + side, 'forearm.' + side, 'hand_armor.' + side)
        buckets = {n: [] for n in names}
        self.skins = []
        for o in meshes:
            if o.hide_render or o.name not in dominants:
                continue
            verts, polys = _world_mesh(o)
            labels = dominants[o.name]
            for i, n in enumerate(labels):
                if n in buckets:
                    buckets[n].append(verts[i])
            if fitted:
                # The dense ceramic cuffs and floating pauldron lames have
                # narrow edges that the point cloud skips. Rank pole poses
                # using their actual triangles in the moving bone frame.
                for n in names:
                    ids = [i for i,label in enumerate(labels) if label == n]
                    if not ids:
                        continue
                    remap = {i:j for j,i in enumerate(ids)}
                    faces = [tuple(remap[i] for i in p) for p in polys
                             if p[0] in remap and all(i in remap for i in p)]
                    inv = (arm.matrix_world @ arm.pose.bones[n].matrix).inverted()
                    penalty = 8 if 'rig' in o.name and n.startswith('upper_arm') else 1
                    self.skins.append((n,[inv @ verts[i] for i in ids],faces,penalty))
        self.cloud = {}
        for n, pts in buckets.items():
            if pts:
                inv = (arm.matrix_world @ arm.pose.bones[n].matrix).inverted()
                self.cloud[n] = [inv @ p for p in pts[::max(1, len(pts) // 500)]]

    def points(self, prefix=''):
        out = []
        for n, pts in self.cloud.items():
            if n.startswith(prefix):
                m = self.arm.matrix_world @ self.arm.pose.bones[n].matrix
                out += [m @ p for p in pts]
        return out

    def cost(self, wbvh, torso, helmet):
        w = sum(1 for p in self.points() if _signed(wbvh, p, .06) < -.003)
        for n,pts,faces,penalty in self.skins:
            m = self.arm.matrix_world @ self.arm.pose.bones[n].matrix
            surface = BVHTree.FromPolygons([m @ p for p in pts], faces)
            w += penalty * len(wbvh.overlap(surface))
        t = sum(1 for p in self.points('forearm') if _signed(torso, p, .06) < -.006) if torso else 0
        h = sum(1 for p in self.points('upper_arm') if _signed(helmet, p, .06) < -.003) if helmet else 0
        return w, t, h


def _solve_arm(arm, side, hand_world, shoulder, prefer, cloud, wbvh, torso, helmet):
    """Sweep the pole around the shoulder->wrist axis; keep the elbow with least penetration."""
    pb = arm.pose.bones
    names = ('upper_arm.' + side, 'forearm.' + side)
    saved = {n: pb[n].matrix_basis.copy() for n in names}
    wrist = hand_world.translation
    axis = (wrist - shoulder).normalized()
    base = prefer - axis * prefer.dot(axis)
    base.normalize()
    mid = (shoulder + wrist) / 2
    pole_angle = None
    def sample(phi):
        nonlocal pole_angle
        for n in names:
            pb[n].matrix_basis = saved[n]
        _update()
        d = Matrix.Rotation(math.radians(phi), 3, axis) @ base
        err, pole_angle = _ik_arm(arm, side, hand_world, mid + d * .5, pole_angle)
        w, t, h = cloud.cost(wbvh, torso, helmet)
        return w + .5*t + h + abs(phi)*.08 + err*400, phi, (w,t,h)

    sweep = range(-120,121,10) if cloud.skins else range(-90,91,15)
    best = min(sample(phi) for phi in sweep)
    if cloud.skins and best[2][0]:
        centre = best[1]
        best = min([best]+[sample(centre+d) for d in (-8,-5,-2,2,5,8)])
    cost, phi, pen = best
    for n in names:
        pb[n].matrix_basis = saved[n]
    _update()
    d = Matrix.Rotation(math.radians(phi), 3, axis) @ base
    err, _a = _ik_arm(arm, side, hand_world, mid + d * .5, pole_angle)
    return err, phi, pen


# ---------------------------------------------------------------- solve
def _aim_frame(aim, pitch_deg):
    up = V((0, 0, 1))
    z = V((aim.x, aim.y, 0)).normalized()
    left = up.cross(z).normalized()
    z = Matrix.Rotation(math.radians(-pitch_deg), 3, left) @ z
    y = z.cross(left).normalized()
    return Matrix((left, y, z)).transposed()


# Extra blade (spine/ribs twist toward the aim, head counter-turned) and left
# clavicle protraction, tried in order until the support hand is in reach.
STANCES = ((0, 0, 0), (0, 10, 0), (0, 18, 0), (8, 14, 0), (16, 18, 0))
# The launcher rests on the shoulder; the gunner leans the helmet away from the tube.
SADDLE_STANCES = ((0, 0, 0), (0, 0, 8), (0, 6, 14), (8, 8, 20))
# The game draws weapons oversized for the top-down camera; the close-up uses the
# largest of these fractions the short-armed marine can physically shoulder.
SCALES = (1.0, .94, .88, .83, .78, .74)
REACH = {'R': .93, 'L': .92}      # keep a visible bend in both elbows


def _turn(arm, name, deg, axis_w=V((0, 0, 1))):
    bone = arm.pose.bones[name]
    axis = (arm.matrix_world.to_3x3().inverted() @ axis_w).normalized()
    head = bone.matrix.translation.copy()
    bone.matrix = (Matrix.Translation(head) @ Matrix.Rotation(math.radians(deg), 4, axis) @
                   Matrix.Translation(-head) @ bone.matrix)
    _update()


def _stance(arm, base, aim, blade, clav, roll=0):
    pb = arm.pose.bones
    for name, basis in base.items():
        pb[name].matrix_basis = basis
    _update()
    W = lambda b: arm.matrix_world @ pb[b].head
    z = V((0, 0, 1))
    lead = W('upper_arm.L') - W('spine')
    sign = 1 if z.cross(lead).dot(aim) > 0 else -1
    if blade:
        _turn(arm, 'spine', sign * blade * .45)
        _turn(arm, 'ribs', sign * blade * .55)
        _turn(arm, 'neck', -sign * blade * .85)
    if clav:
        lead = W('upper_arm.L') - W('shoulder.L')
        _turn(arm, 'shoulder.L', (1 if z.cross(lead).dot(aim) > 0 else -1) * clav)
    if roll:      # lean the helmet toward the left, away from a right-shoulder weapon
        _turn(arm, 'neck', -roll * .4, aim)
        _turn(arm, 'head', -roll * .6, aim)


def solve(arm, meshes, carrier, weapon_id, rig, verbose=True):
    if SPECS.get(weapon_id) is None:
        return None
    debug = bool(os.environ.get('HOLD_DEBUG'))
    body_mesh = next(o for o in meshes if o.name.startswith('k10-body'))
    dominants = {o.name: _dominant(o) for o in meshes if o.vertex_groups}
    pb = arm.pose.bones
    fitted = body_mesh.name.startswith('k10-body-high-v2')
    weapon = Weapon(carrier, weapon_id, fitted)
    spec = SPECS[weapon_id]
    aim = (weapon.frame().to_3x3() @ V((0, 0, 1)))
    aim = V((aim.x, aim.y, 0)).normalized()
    rot = _aim_frame(aim, spec['pitch'])
    s = weapon.fit
    left_axis, up_axis, fwd = (rot @ V(c) for c in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
    W = lambda b: arm.matrix_world @ pb[b].head

    # Hands: palm frames on the grips, stored relative to the weapon frame.
    right = Hand(arm, 'R', body_mesh, dominants[body_mesh.name])
    left = Hand(arm, 'L', body_mesh, dominants[body_mesh.name])
    F0 = weapon.frame()
    R0 = F0.to_3x3().normalized()

    def hand_targets(scale):
        """Hand bone targets for a weapon drawn at ``scale``: palm point in glTF units,
        wrist offset and rotation relative to the weapon axes (world units)."""
        fs = Matrix.Translation(F0.translation) @ R0.to_4x4() @ Matrix.Scale(scale, 4)
        out = {}
        for hand in (right, left):
            palm, _n, kk, ff, _w, kn = hand.frame()
            if hand.side == 'R':      # middle knuckle just under the trigger guard
                ax = weapon.grip_axis
                t_mid = (weapon.guard_bottom - .012 - weapon.grip_top.y) / ax.y
                t = min(t_mid + (palm - kn[1]).dot(kk) / scale, weapon.grip_len * .75)
                pl, n, k = weapon.grip_frame(t)
            elif weapon.support_kind == 'forend':
                pl, n, k = weapon.support_frame(spec.get('support_t', .26 if fitted else .1))
            else:
                t = min(.65, ((palm - kn[0]).dot(kk) + .006) / ((weapon.fore_b - weapon.fore_a).length * scale))
                if fitted and weapon_id == 'rifle':
                    t = .72
                pl, n, k = weapon.support_frame(t)
            # Slide along the hand axis so the knuckle line sits on the grip's leading
            # edge (measured by ray cast): the fingers then wrap the edge.
            f_loc = k.cross(n) if hand.side == 'R' else n.cross(k)
            reach_k = (sum(kn, V()) / 4 - palm).dot(ff) / scale
            core = pl + n * .02
            hit = weapon.bvh_local.ray_cast(core + f_loc * .4, -f_loc, .4)[0]
            if hit is not None:
                shift = (hit - pl).dot(f_loc) + .004 / scale - reach_k
                pl = weapon._surface(pl + f_loc * shift + n * .03, n)
            m = hand.target_world(fs @ pl, (R0 @ n).normalized(), (R0 @ k).normalized())
            # Seat the glove: back the palm off along its normal by the 90th-percentile
            # penetration (a lone heel vertex crossing the backstrap must not float the hand).
            to_w = fs.inverted()
            if fitted:
                from prop_contact import fit_palm
                pl = fit_palm(weapon,hand,to_w @ m,pl,n,k,f_loc,scale)
                m = hand.target_world(fs @ pl,(R0 @ n).normalized(),(R0 @ k).normalized())
            else:
                depths = sorted(max(0.0, -_signed(weapon.bvh_local, to_w @ (m @ p), .2))
                                for p in hand.cloud[hand.bone.name])
                push = depths[int(len(depths) * .9)]
                if push > .0005:
                    pl = pl - n * (push + .001 / scale)
                    m = hand.target_world(fs @ pl, (R0 @ n).normalized(), (R0 @ k).normalized())
            loc, q, sc = m.decompose()
            out[hand.side] = (pl, R0.transposed() @ q.to_matrix(), R0.transposed() @ (loc - fs @ pl), sc)
        return out

    def hand_world(fr, rel):
        pl, r_rel, off, sc = rel
        rot3 = fr.to_3x3().normalized()
        return Matrix.LocRotScale(fr @ pl + rot3 @ off, rot3 @ r_rel, sc)

    base = {b.name: b.matrix_basis.copy() for b in pb}

    def frame_at(butt_world, scale):
        return Matrix.Translation(butt_world - rot @ (weapon.butt * scale)) @ rot.to_4x4() @ Matrix.Scale(scale, 4)

    pad_stock = [v for v in weapon.local if v.z < weapon.butt.z + .03]
    pad_stock = pad_stock[::max(1, len(pad_stock) // 60)]
    pad_saddle = [v for v in weapon.local if abs(v.z - weapon.butt.z) < .16 and weapon.butt.y - .01 < v.y < weapon.butt.y + .03]
    pad_saddle = pad_saddle[::max(1, len(pad_saddle) // 60)]

    def cast(body, points, direction, parts=('torso', 'pauldron')):
        best = None
        for p in points:
            for part in parts:
                bvh = body.parts.get(part)
                if bvh:
                    loc, _n, _i, dist = bvh.ray_cast(p, direction, 1.2)
                    if loc is not None and (best is None or dist < best):
                        best = dist
        return best

    best_any = None
    chosen = None
    bodies = {}
    targets = {}
    stances = SADDLE_STANCES if spec['butt'] == 'saddle' else STANCES
    for scale, stance in ((s * f, st) for f in spec.get('scales', SCALES) for st in stances):
        if scale not in targets:
            targets[scale] = hand_targets(scale)
        _stance(arm, base, aim, *stance)
        if stance not in bodies:
            bodies[stance] = Body(meshes, dominants)
        body = bodies[stance]
        clear_parts = [(p, body.parts[p]) for p in ('helmet', 'pauldron', 'torso') if body.parts.get(p)]
        helm = body.parts.get('helmet')
        sh_r, neck = W('upper_arm.R'), W('shoulder.R')
        reach = {side: ((W('forearm.' + side) - W('upper_arm.' + side)).length +
                        (W('hand.' + side) - W('forearm.' + side)).length) * REACH[side] for side in 'RL'}
        candidates = []
        if spec['butt'] == 'stock':
            inward = neck - sh_r
            inward = inward - up_axis * inward.dot(up_axis) - fwd * inward.dot(fwd)
            first_drop = 6 if fitted and weapon_id in ('rifle','plasma') else 0
            for drop in [i * .02 for i in range(first_drop, 15)]:
                for frac in (.15, .25, .05, .35, -.05, .45):
                    candidates.append((drop + abs(frac - .15) * .08, sh_r + inward * frac - up_axis * drop, (drop, frac)))
        else:
            out = sh_r - neck
            out = out - up_axis * out.dot(up_axis) - fwd * out.dot(fwd)
            for lift in (0.0, .015, .03, .045):
                for frac in (0.0, .1, .2, .3, .4, .5, .6):
                    candidates.append((lift + abs(frac) * .05, sh_r + out * frac, (lift, frac)))
        candidates.sort(key=lambda c: c[0])
        for _cost, anchor, params in candidates:
            if spec['butt'] == 'stock':
                # Slide back along the bore until the butt touches the chest/shoulder.
                fr = frame_at(anchor + fwd * .45, scale)
                d = cast(body, [fr @ v for v in pad_stock], -fwd)
                back = (d - .004) if d is not None and d < .7 else .45
                fr = frame_at(anchor + fwd * (.45 - back), scale)
            else:
                # Saddle drops onto the top of the right shoulder, then lifts.
                hi = frame_at(anchor + up_axis * .6, scale)
                d = cast(body, [hi @ v for v in pad_saddle], -up_axis)
                if d is None:
                    continue
                fr = frame_at(anchor + up_axis * (.6 - d + .004 + params[0]), scale)
            wb = weapon.world_bvh(fr)
            hits = [p for p, b in clear_parts if wb.overlap(b)]
            gap = min(_signed(helm, fr @ v, .2) for v in weapon.local[::7]) if helm else 1
            over = {side: max(0.0, (hand_world(fr, targets[scale][side]).translation - W('upper_arm.' + side)).length
                              - reach[side]) for side in 'RL'}
            penalty = len(hits) + max(0.0, .012 - gap) * 20 + (over['R'] + over['L']) * 10
            if debug:
                print('[hold-debug]', round(scale / s, 2), stance, tuple(round(x, 2) for x in params), hits,
                      'gap', round(gap, 3), 'seat', round(((fr @ weapon.butt) - sh_r).dot(fwd), 3),
                      'over', {k: round(v, 3) for k, v in over.items()}, flush=True)
            if best_any is None or penalty < best_any[0]:
                best_any = (penalty, fr, stance + params, gap, scale, targets[scale])
            if penalty == 0:
                chosen = best_any
                break
        if chosen:
            break
    if chosen is None:
        print(f'[hold] WARNING no fully clear placement; best penalty {best_any[0]:.3f}', flush=True)
        chosen = best_any
        _stance(arm, base, aim, *chosen[2][:3])
    _penalty, fr, params, gap, scale, targets = chosen
    weapon.place(fr)
    if verbose:
        print(f'[hold] {rig}/{weapon_id}: close-up scale {scale / s:.2f} stance blade/clavicle/head-roll {params[:3]} '
              f'placement {tuple(round(p, 3) for p in params[3:])} helmet gap {gap:.3f}', flush=True)

    # Fit the arms to the staged prop before closing the fingers.
    body = bodies.get(tuple(params[:3])) or Body(meshes, dominants)
    clouds = {side: ArmCloud(arm, side, meshes, dominants, fitted) for side in 'RL'}
    _mute(meshes, True)
    prefer = {'R': V((0,0,-1))-left_axis*.55, 'L': V((0,0,-1))+left_axis*.15}
    arm_bones = [f'{bone}.{side}' for side in 'RL' for bone in ('upper_arm','forearm','hand')]
    original_arms = {n:pb[n].matrix_basis.copy() for n in arm_bones}

    def pose_arms(frame):
        weapon.place(frame)
        wb = weapon.contact(weapon.world_bvh(),weapon.frame())
        err,elbows = {},{}
        for hand in (right,left):
            side = hand.side
            hw = hand_world(frame,targets[side])
            err[side],phi,pen = _solve_arm(arm,side,hw,W('upper_arm.'+side),prefer[side],
                                           clouds[side],wb,body.parts.get('torso'),body.parts.get('helmet'))
            elbows[side] = phi,pen
            hand.set_world(hw)
        return wb,err,elbows

    wb,err,elbows = pose_arms(fr)
    if fitted and spec['butt']=='stock' and any(pen[0] for _,pen in elbows.values()):
        # Upper-arm plates swing into the original seating surface during
        # IK. Find the first real butt contact against the *posed* shoulder,
        # keeping the close-up hand frames attached to the prop throughout.
        def posed_body():
            _mute(meshes,False)
            result = Body(meshes,dominants)
            _mute(meshes,True)
            return result
        def overlaps(surface,posed):
            return tuple(sum(len(surface.overlap(posed.parts[p])) for p in group if posed.parts.get(p))
                         for group in (('helmet','torso','pauldron'),('armR','armL')))
        posed = posed_body()
        score = overlaps(wb,posed)
        for _ in range(2):
            if score==(0,0):
                break
            best = (score,0.,fr)
            for across in (0.,.006,-.006,.015,-.015,.028,-.028):
                for drop in (0.,.009,-.009):
                    slide = left_axis*across-up_axis*drop
                    raised = Matrix.Translation(slide+fwd*.14) @ fr
                    d = cast(posed,[raised @ v for v in pad_stock],-fwd,('torso','pauldron','armR'))
                    if d is None or abs(.14-d)>.05:
                        continue
                    for clearance in (.0035,.007):
                        offset = slide+fwd*(.14-d+clearance)
                        candidate = Matrix.Translation(offset) @ fr
                        rank = overlaps(weapon.world_bvh(candidate),posed),offset.length
                        if rank<best[:2]:
                            best = (*rank,candidate)
            if best[0]>=score:
                break
            saved = {n:pb[n].matrix_basis.copy() for n in arm_bones}
            for n,m in original_arms.items():
                pb[n].matrix_basis = m
            _update()
            trial,errors,poles = pose_arms(best[2])
            new_body = posed_body()
            new_score = overlaps(trial,new_body)
            if new_score>=score:
                weapon.place(fr)
                for n,m in saved.items():
                    pb[n].matrix_basis = m
                _update()
                break
            fr,wb,err,elbows,posed,score = best[2],trial,errors,poles,new_body,new_score
    if verbose:
        measures = '(prop contact cost, torso samples, helmet samples)' if fitted else '(weapon, torso, helmet) penetrating points'
        print(f'[hold] {rig}: elbow sweep (deg, {measures}) {elbows}', flush=True)
    thumb_target = None
    if fitted and weapon_id in ('shotgun','rifle'):
        # The short support shoe is cradled from below. Stage the opposite
        # thumb pad on its visible outer cheek instead of letting the
        # nearest-surface search tuck the thumb under the other fingers.
        local_palm = fr.inverted() @ left.frame()[0]
        if weapon_id=='shotgun':
            cheek = V((0.,-.052, min(.60,local_palm.z+.100)))
        else:
            cheek = V((0.,-.098, min(.46,local_palm.z+.060)))
        marker = weapon._surface(cheek,V((-1,0,0)))
        thumb_target = fr @ (marker+V((.018,0,0)))
    curls = {'R': right.close(wb, trigger=True), 'L': left.close(wb,thumb_target=thumb_target)}
    _mute(meshes, False)
    return report(arm, meshes, weapon, right, left, dominants, err, curls, rig, verbose)


def _refresh(body, dominants):
    data = {}
    for o in body.meshes:
        verts, polys = _world_mesh(o)
        labels = [_part(n, o.name) for n in dominants[o.name]]
        groups = {}
        for i, l in enumerate(labels):
            groups.setdefault(l, []).append(i)
        for label, ids in groups.items():
            d = data.setdefault(label, ([], []))
            base = len(d[0])
            remap = {i: base + j for j, i in enumerate(ids)}
            d[0].extend(verts[i] for i in ids)
            for p in polys:
                if p[0] in remap and all(i in remap for i in p):
                    d[1].append(tuple(remap[i] for i in p))
    for label, (verts, polys) in data.items():
        body.parts[label] = BVHTree.FromPolygons(verts, polys) if polys else None
        body.verts[label] = verts


def report(arm, meshes, weapon, right, left, dominants, err, curls, rig, verbose=True):
    body = Body(meshes, dominants)
    wb = weapon.world_bvh()
    out = {}
    for part in ('helmet', 'torso', 'pauldron', 'armR', 'armL'):
        bvh = body.parts.get(part)
        out['overlap_' + part] = len(wb.overlap(bvh)) if bvh else 0
    hb = body.parts.get('helmet')
    fr = weapon.frame()
    if weapon.solid and hb and not out['overlap_helmet']:
        # Disjoint helmet/prop meshes: report geometric clearance. An open
        # visor rim can present a back-facing nearest triangle far outside.
        gap = min((d if d is not None else .3) for d in
                  (hb.find_nearest(fr @ v,.3)[3] for v in weapon.local[::3]))
    else:
        gap = min(_signed(hb,fr @ v,.3) for v in weapon.local[::3]) if hb else None
    out['helmet_gap'] = round(gap,4) if gap is not None else None
    wb = weapon.contact(wb,fr)
    for hand in (right, left):
        palm = hand.frame()[0]
        loc, _n, _i, d = wb.find_nearest(palm, 1.0)
        out['palm_gap_' + hand.side] = round(d, 4)
        worst = {}
        for name, pts in hand.cloud.items():
            m = hand.world(hand.arm.pose.bones[name])
            d = min(_signed(wb, m @ p, .05) for p in pts)
            key = name.split('.')[0].replace('finger_', '')
            worst[key] = min(worst.get(key, 0.0), d)
        penetration = min(worst.values())
        if weapon.solid:
            # The continuous glove blends joint weights. Measure its evaluated
            # skin, including soft-web motion between two rigid phalanx clouds.
            penetration = min(0.,min(_signed(wb,p,.05) for p in body.verts['hand'+hand.side]))
        out['glove_penetration_' + hand.side] = round(penetration, 4)
        if os.environ.get('HOLD_DEBUG'):
            print('[hold-debug] penetration', hand.side, {k: round(v, 3) for k, v in worst.items()}, flush=True)
        out['ik_error_' + hand.side] = round(err[hand.side], 4)
        elbow = arm.matrix_world @ arm.pose.bones['forearm.' + hand.side].head
        out['elbow_in_torso_' + hand.side] = _signed(body.parts['torso'], elbow, .5) < 0
        out['curl_' + hand.side] = curls[hand.side]
    ok = (not any(out['overlap_' + p] for p in ('helmet', 'torso', 'pauldron')) and
          out['palm_gap_R'] < .015 and out['palm_gap_L'] < .015 and
          not out['elbow_in_torso_R'] and not out['elbow_in_torso_L'])
    out['ok'] = ok
    if verbose:
        print(f'[hold-check] {rig}/{weapon.id} ' + ' '.join(f'{k}={v}' for k, v in out.items()), flush=True)
    return out
