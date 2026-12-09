"""Heavy brood motion banks (AAA pass). MIT.

The Carrier, Brute and Warden share curve and baking helpers. The Brute bank
contains separate boss takes for the Warden's skull and front-leg skin. Every take the runtime knows that a family does not
re-author is regenerated with the legacy author in `enemy_actions.py` (imported
read-only), so no clip disappears from the bank.

    blender -b -P tools/assets/m10-motion/enemy_heavy.py -- --families=carrier
    node tools/assets/i11-models/compact-motion.mjs tools/assets/m10-motion/.build/raw-heavy

Authoring model
- `Keys`: cubic Hermite channels keyed in frames. Inner keys carry momentum
  (Catmull-Rom tangents) so poses flow through keys instead of easing to a stop.
  Mode 'f' holds (zero tangent), 'x' arrives at full speed and stops dead (an
  impact), 'o' leaves at full speed (a launch).
- Planted contacts are IK targets fixed in armature space; any stance change is a
  discrete `step()` with a lift arc. The body travels over pinned feet.
- `SpiderLimb` IK: the coxa yaws toward the target, then an analytic two-bone solve
  of femur + rigid distal group keeps the knee above the hip line (no flips, no
  knee through the deck).
Coordinates are the imported armature space: FWD +X, UP -Y, SIDE +Z (.L side).
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import math
import sys
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common import import_rig, new_action, key_pose, export_motion, replace_motion_clips, _read_glb
from enemy_actions import Creature, DURATIONS, FAMILY_CLIPS, FWD, UP, SIDE, author as author_legacy
from matron_motion import stamp_extras

ROOT = HERE.parents[2]
FPS = 60


# ---------------------------------------------------------------------------
# Curves
# ---------------------------------------------------------------------------
def clamp01(x):
    return 0. if x < 0 else 1. if x > 1 else x


def minjerk(u):
    u = clamp01(u)
    return u * u * u * (10 - 15 * u + 6 * u * u)


def zero_like(v):
    return v * 0.


class Keys:
    """Hermite channel keyed in frames: [(frame, value[, mode])]."""

    def __init__(self, *keys, loop=None):
        self.k = [(float(k[0]), k[1], k[2] if len(k) > 2 else 'a') for k in keys]
        self.loop = loop

    def _tangents(self, i):
        f, v, mode = self.k[i]
        n = len(self.k)
        prev = self.k[i - 1] if i > 0 else None
        nxt = self.k[i + 1] if i < n - 1 else None
        if self.loop is not None:
            if prev is None: prev = (self.k[-2][0] - self.loop, self.k[-2][1], 'a')
            if nxt is None: nxt = (self.k[1][0] + self.loop, self.k[1][1], 'a')
        if mode == 'f' or prev is None or nxt is None:
            z = zero_like(v)
            if mode == 'x' and prev is not None: return (v - prev[1]) * (2. / (f - prev[0])), z
            if mode == 'o' and nxt is not None: return z, (nxt[1] - v) * (2. / (nxt[0] - f))
            return z, z
        if mode == 'x':
            return (v - prev[1]) * (2. / (f - prev[0])), zero_like(v)
        if mode == 'o':
            return zero_like(v), (nxt[1] - v) * (2. / (nxt[0] - f))
        m = (nxt[1] - prev[1]) * (1. / (nxt[0] - prev[0]))
        return m, m

    def __call__(self, frame):
        k = self.k
        if self.loop is not None:
            frame = k[0][0] + (frame - k[0][0]) % self.loop
        if frame <= k[0][0]: return k[0][1] * 1.
        if frame >= k[-1][0]: return k[-1][1] * 1.
        i = 0
        while k[i + 1][0] < frame: i += 1
        f0, v0, _ = k[i]
        f1, v1, _ = k[i + 1]
        h = f1 - f0
        u = (frame - f0) / h
        m0 = self._tangents(i)[1]
        m1 = self._tangents(i + 1)[0]
        u2, u3 = u * u, u * u * u
        return (v0 * (2 * u3 - 3 * u2 + 1) + m0 * (h * (u3 - 2 * u2 + u))
                + v1 * (-2 * u3 + 3 * u2) + m1 * (h * (u3 - u2)))


def damped(frame, start, freq_hz, decay, amp=1.):
    """Damped oscillation that starts at 0 with full velocity (a jiggle)."""
    if frame <= start: return 0.
    s = (frame - start) / FPS
    return amp * math.sin(math.tau * freq_hz * s) * math.exp(-decay * s)


def lift_profile(u):
    """Swing height: fast peel-off, held carry, decisive plant (0 at both ends)."""
    u = clamp01(u)
    return math.sin(math.pi * u ** .85) ** 1.3


def step(frame, start, length, a, b, lift, out=None):
    """A discrete step from a to b over [start, start+length] with a lift arc."""
    if frame <= start: return a.copy()
    if frame >= start + length: return b.copy()
    u = (frame - start) / length
    p = a.lerp(b, minjerk(u)) + UP * (lift * lift_profile(u))
    if out is not None: p += out * math.sin(math.pi * u)
    return p


# ---------------------------------------------------------------------------
# Heavy creature base: spider-limb IK, pivoted body transforms, deck clamp
# ---------------------------------------------------------------------------
class SkinSupport:
    """Bind-space positions of each rigid skin island for offline deck fitting."""

    def __init__(self, arm, mesh):
        to_arm = np.asarray(arm.matrix_world.inverted_safe() @ mesh.matrix_world)
        vertices = np.empty(3 * len(mesh.data.vertices), dtype=np.float32)
        mesh.data.vertices.foreach_get('co', vertices)
        self.mesh = mesh
        self.vertical = to_arm[1]
        self.evaluated_positions = np.empty_like(vertices)
        points = vertices.reshape(-1, 3) @ to_arm[:3, :3].T + to_arm[:3, 3]
        groups = np.array([max(v.groups, key=lambda g: g.weight).group if v.groups else -1
                           for v in mesh.data.vertices])
        self.by_joint = {g.name: points[groups == g.index] for g in mesh.vertex_groups
                         if np.any(groups == g.index)}

    def animated_floor(self):
        mesh = self.mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        mesh.vertices.foreach_get('co', self.evaluated_positions)
        row = self.vertical
        return -float(np.max(self.evaluated_positions.reshape(-1, 3) @ row[:3]) + row[3])

    def height(self, joint, displacement):
        points = self.by_joint.get(joint)
        if points is None: return float('inf')
        # UP is -Y in armature space. Only the vertical row is needed.
        row = np.asarray(displacement[1])
        return -float(np.max(points @ row[:3]) + row[3])


class HeavyCreature(Creature):
    #: take name -> (method name, frame count); filled by subclasses
    TAKES = {}

    def __init__(self, arm, family):
        super().__init__(arm, family)
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
        self.setup()
        self.reset()

    def setup(self):
        pass

    # -- body ---------------------------------------------------------------
    def frame_about(self, name, pivot, loc=None, pitch=0., roll=0., yaw=0.):
        """Rigidly move `name` and its children: rotate about `pivot`, then translate."""
        if name not in self.m: return Matrix.Identity(4)
        q = Quaternion(UP, yaw) @ Quaternion(SIDE, pitch) @ Quaternion(FWD, roll)
        M = Matrix.Translation(pivot) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pivot)
        if loc is not None: M = Matrix.Translation(loc) @ M
        self.transform(name, M)
        return M

    def turn(self, name, axis, angle, pivot=None):
        if name not in self.m or abs(angle) < 1e-9: return
        p = self.m[name].translation.copy() if pivot is None else pivot
        self.transform(name, Matrix.Translation(p) @ Quaternion(axis, angle).to_matrix().to_4x4() @ Matrix.Translation(-p))

    def frame_axis(self, name, axis):
        """`axis` carried by the current rotation of bone `name` relative to its base pose."""
        q = self.m[name].to_quaternion() @ self.base_matrices[name].to_quaternion().inverted()
        return q @ axis

    # -- limbs --------------------------------------------------------------
    def distal_root(self, bones):
        name = bones[2]
        while self.parent.get(name) not in (bones[1], None):
            name = self.parent[name]
        return name

    def solve(self, chain, target, iterations=0):
        bones = chain['bones']
        if len(bones) < 3: return super().solve(chain, target, iterations or 9)
        tip = lambda: self.m[bones[-1]] @ chain['tip_local']
        # 1. coxa yaw about the body's own vertical, so the leg swings in plan.
        hip = self.m[bones[0]].translation.copy()
        up = self.frame_axis(self.parent[bones[0]], UP) if self.parent[bones[0]] else UP
        fold = getattr(self, 'ventral_fold', 0.) if chain['rest'].z < 0 else 0.
        if fold:
            # Release the coxa away from the rolling thorax before folding
            # the knee. Its next pivot must stay on the outside of the hull.
            first = self.m[bones[1]].translation - hip
            sideward = (-SIDE + UP * .21 + FWD * .10).normalized()
            delta = Quaternion().slerp(first.rotation_difference(sideward), fold)
            self.turn(bones[0], delta.axis, delta.angle, hip)
        flat = lambda v: v - up * v.dot(up)
        a, c = flat(tip() - hip), flat(target - hip)
        if a.length > 1e-6 and c.length > 1e-6:
            angle = math.atan2(a.cross(c).dot(up), a.dot(c))
            angle = max(-.75, min(.75, angle)) * (1 - fold)
            self.turn(bones[0], up, angle, hip)
        # 2. analytic two-bone: femur B->C, rigid distal group C->tip.
        B = self.m[bones[1]].translation.copy()
        C = self.m[bones[2]].translation.copy()
        T = tip()
        l1, l2 = (C - B).length, (T - C).length
        d = target - B
        if d.length < 1e-6: return
        reach = max(abs(l1 - l2) + 1e-3, min(l1 + l2 - 1e-3, d.length))
        direction = d.normalized()
        line = (T - B)
        line = line.normalized() if line.length > 1e-6 else direction
        pole = (C - B) - line * (C - B).dot(line)
        if fold:
            pole = pole.normalized().lerp(UP - SIDE * .25, fold)
        pole -= direction * pole.dot(direction)
        if pole.length < 1e-5:
            pole = up - direction * up.dot(direction)
        along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
        knee = B + direction * along + pole.normalized() * math.sqrt(max(0., l1 * l1 - along * along))
        q1 = (C - B).rotation_difference(knee - B)
        self.turn(bones[1], q1.axis, q1.angle, B)
        C = self.m[bones[2]].translation.copy()
        T = tip()
        q2 = (T - C).rotation_difference(B + direction * reach - C)
        self.turn(self.distal_root(bones), q2.axis, q2.angle, C)
        control = chain['target']
        if control: self.m[control].translation = tip()

    def plant(self, targets=None, floor=None):
        for leg in self.legs:
            target = (targets.get(leg['index'], leg['rest']) if targets else leg['rest']).copy()
            ground = leg['rest'].dot(UP) if floor is None else floor
            if target.dot(UP) < ground:
                target += UP * (ground - target.dot(UP))
            self.solve(leg, target)

    # -- dispatch -----------------------------------------------------------
    def pose(self, action, t, seconds):
        take = self.TAKES.get(action)
        if take is None:
            for key, value in self.TAKES.items():
                if key.endswith('*') and action.startswith(key[:-1]):
                    take = value
                    break
        if take is None or not hasattr(self, 'reach'):
            return Creature.pose(self, action, t, seconds)
        method, frames = take
        self.reset()
        self.ventral_fold = 0.
        targets = {}
        floor = getattr(self, method)(action, t * frames, targets)
        self.plant(targets, floor)
        self.after_plant(action, t * frames)
        self.commit()

    def after_plant(self, action, frame):
        pass


# ---------------------------------------------------------------------------
# Carrier (dragoon skeleton)
# ---------------------------------------------------------------------------
# Fitted, unjittered production base skin: horizontal metres per armature unit.
# Vertical scale is independent, so standing height cannot calibrate gait speed.
CARRIER_METRES_PER_UNIT = .07945
RUN_FRAMES = 36
RUN_DUTY = .67
RUN_TRAVEL = 9.3                       # units of stance travel per contact
RUN_STRIDE = RUN_TRAVEL / RUN_DUTY     # units of ground per cycle
TRIPOD_A = (0, 3, 4)                   # front R, middle L, back R
LEG_LAG = {0: 0., 1: 0., 2: .035, 3: .035, 4: .07, 5: .07}


class CarrierMotion(HeavyCreature):
    TAKES = {
        'm10-idle': ('idle', 192),
        'm10-run': ('run', RUN_FRAMES),
        'm10-windup': ('windup', 40),
        'm10-strike': ('strike', 7),
        'm10-recovery': ('recovery', 30),
        'm10-exposed': ('exposed', 30),
        'm10-feint': ('feint', 15),
        'm10-hit-light-*': ('hit_light', 11),
        'm10-hit-heavy-*': ('hit_heavy', 23),
        'm10-hit-rifle-*': ('hit_rifle', 8),
        'm10-stagger': ('stagger', 43),
        'm10-death-none': ('death', 60),
        'm10-death-acid': ('death', 60),
        'm10-death-burn': ('death', 60),
        'm10-death-arc': ('death', 60),
    }
    SECONDS = {
        'm10-idle': 3.2, 'm10-run': RUN_FRAMES / FPS, 'm10-windup': 40 / FPS, 'm10-strike': 7 / FPS,
        'm10-recovery': 30 / FPS, 'm10-exposed': 30 / FPS, 'm10-feint': 15 / FPS, 'm10-stagger': 43 / FPS,
        **{f'm10-hit-light-{d}': 11 / FPS for d in ('front', 'right', 'back', 'left')},
        **{f'm10-hit-heavy-{d}': 23 / FPS for d in ('front', 'right', 'back', 'left')},
        **{f'm10-hit-rifle-{d}': 8 / FPS for d in ('front', 'right', 'back', 'left')},
        **{f'm10-death-{s}': 1.0 for s in ('none', 'acid', 'burn', 'arc')},
    }
    STRIKE_LUNGE = 1.25                # units of forward thorax travel at contact
    CLAW_REACH = 5.6                   # units the claw tips land ahead of rest

    def setup(self):
        self.fold_angles = {}
        for leg in self.legs:
            self.fit_tip(leg, 'base')
        for arm in self.arms:
            self.fit_tip(arm, 'base')
        self.support = SkinSupport(self.arm, bpy.data.objects['k11-carrier-base'])
        self.pivot_rear = Vector((-2.6, -8.4, 0.))      # rear hips at hip height
        self.pivot_mid = Vector((-.4, -8.6, 0.))
        self.H, self.W = 10.5, 13.6
        self.side_of = {leg['index']: (1. if leg['rest'].z > 0 else -1.) for leg in self.legs}
        self.reach = {a['index']: a['rest'].copy() for a in self.arms}

    # -- shared parts -------------------------------------------------------
    def body(self, loc=Vector(), pitch=0., roll=0., yaw=0., pivot=None):
        self.B = self.frame_about('body', self.pivot_mid if pivot is None else pivot, loc, pitch, roll, yaw)
        return self.B

    def sac(self, pitch=0., yaw=0., squash=0., tip=0.):
        """The brood mantle hangs off the thorax: tail and tail.001 pitch about their joints."""
        self.turn('tail', self.frame_axis('tail', SIDE), pitch)
        self.turn('tail', self.frame_axis('tail', UP), yaw)
        self.turn('tail.001', self.frame_axis('tail.001', SIDE), tip + .45 * pitch)
        if squash:
            self.squash('tail', 1 - squash, 1 + .7 * squash, 1 + .7 * squash)

    def head(self, pitch=0., yaw=0., roll=0., jaw=0., mandible=0.):
        self.turn('head', self.frame_axis('head', SIDE), pitch)
        self.turn('head', self.frame_axis('head', UP), yaw)
        self.turn('head', self.frame_axis('head', FWD), roll)
        self.turn('jaw', self.frame_axis('jaw', SIDE), jaw)
        for name in ('mandible_low', 'mandible_up'):
            for s, suffix in ((-1, 'R'), (1, 'L')):
                n = f'{name}.{suffix}'
                if n in self.m:
                    self.turn(n, self.frame_axis(n, UP), s * mandible)

    def claws(self, targets, open_angle=(0., 0.)):
        """Solve both raptorial forelimbs, then open the claw hooks (rad, + = forward)."""
        for arm in self.arms:
            i = 0 if arm['index'] < 0 else 1
            self.solve(arm, targets[i])
            claw = arm['bones'][-1]
            self.turn(claw, self.frame_axis(claw, SIDE), -open_angle[i])

    def body_point(self, local):
        """A point given in the rest frame, carried by the current body transform."""
        return self.B @ local

    def rest_claws(self):
        return [self.reach[-1].copy(), self.reach[1].copy()]

    # -- idle ---------------------------------------------------------------
    def idle(self, action, f, targets):
        N = 192.
        t = f / N
        breath = math.sin(math.tau * 2 * t - math.pi / 2)            # 2 breaths, low at f0
        breath_sac = math.sin(math.tau * 2 * (t - 8 / N) - math.pi / 2)
        shift = math.sin(math.tau * t)                               # weight shift, 90 deg off breath
        yaw = Keys((0, 0.), (50, .075), (78, .07), (130, -.06), (192, 0.), loop=N)(f)
        scan = Keys((0, 0.), (40, .26), (70, .22), (98, .02), (120, -.20), (150, -.16), (192, 0.), loop=N)(f)
        self.body(UP * (.11 + .11 * breath) + SIDE * .22 * shift + FWD * .05 * math.sin(math.tau * 3 * t),
                  pitch=-.012 * breath, roll=.02 * shift, yaw=yaw)
        self.sac(pitch=.035 * breath_sac - .02 * shift, yaw=-.5 * yaw + .02 * math.sin(math.tau * t + 1.),
                 squash=-.022 * breath_sac)
        self.scale('tail', 1 + .018 * breath_sac)
        flick = max(0., math.sin(math.tau * 4 * t + 1.3)) ** 6
        self.head(pitch=.03 * breath - .02, yaw=scan - .4 * yaw, roll=.03 * math.sin(math.tau * t + 2.),
                  jaw=.05 * (1 + breath), mandible=.05 + .05 * flick + .03 * math.sin(math.tau * 6 * t))
        flexR = math.sin(math.tau * 3 * t)
        flexL = math.sin(math.tau * 2 * t + 1.1)
        claws = self.rest_claws()
        claws[0] += UP * (.35 + .25 * flexR) + FWD * .2 * flexR - SIDE * .15
        claws[1] += UP * (.35 + .25 * flexL) + FWD * .2 * flexL + SIDE * .15
        self.claws(claws, (.12 + .10 * flexR, .12 + .10 * flexL))
        # one probing step per loop on each front leg (lift 6 cm, 14 frames)
        for index, start in ((0, 60), (1, 140)):
            leg = self.legs[index]
            rest = leg['rest']
            probe = rest + FWD * .55 + SIDE * self.side_of[index] * .15
            if start <= f <= start + 14:
                u = (f - start) / 14
                targets[index] = rest.lerp(probe, math.sin(math.pi * u) * .6) + UP * (.75 * lift_profile(u))

    # -- run ----------------------------------------------------------------
    def leg_cycle(self, index, p):
        leg = self.legs[index]
        rest = leg['rest']
        side = self.side_of[index]
        p = (p + (0. if index in TRIPOD_A else .5) - LEG_LAG[index]) % 1.
        if p < RUN_DUTY:
            x = RUN_TRAVEL * (.5 - p / RUN_DUTY)
            return rest + FWD * x
        u = (p - RUN_DUTY) / (1 - RUN_DUTY)
        # Toe velocity matches the stance at both ends of the airborne return.
        x = RUN_STRIDE * (-RUN_DUTY / 2 - (1 - RUN_DUTY) * u + u*u*(3 - 2*u))
        return rest + FWD * x + UP * (1.3 * lift_profile(u)) + SIDE * side * .35 * math.sin(math.pi * u)

    def run_body(self, p):
        """Body channels as functions of the gait phase so the sac can sample them late."""
        low = 2. / RUN_FRAMES + LEG_LAG[2]                   # 2 frames after the tripod lands
        bob = -.5 - .5 * math.cos(math.tau * 2 * (p - low))  # -1 at the low point
        roll = math.cos(math.tau * (p - .12))
        surge = math.sin(math.tau * 2 * (p - low - .08))
        yaw = math.sin(math.tau * (p - .05))
        return bob, roll, surge, yaw

    def run(self, action, f, targets):
        p = f / RUN_FRAMES
        bob, roll, surge, yaw = self.run_body(p)
        self.body(UP * (-.12 + .32 * bob) + FWD * .10 * surge, pitch=.045 + .012 * bob, roll=.040 * roll,
                  yaw=.035 * yaw)
        lag = 4. / RUN_FRAMES
        bob_l, roll_l, _, yaw_l = self.run_body(p - lag)
        self.sac(pitch=-.075 * bob_l - .02, yaw=-.05 * yaw_l, squash=.018 * (bob_l + .5))
        self.turn('tail', self.frame_axis('tail', FWD), -.05 * roll_l)
        self.head(pitch=-.03 - .6 * .012 * bob, yaw=-.6 * .035 * yaw, roll=-.6 * .040 * roll,
                  jaw=.06, mandible=.06 + .04 * math.sin(math.tau * 2 * p + 1.))
        claws = self.rest_claws()
        for i, s in ((0, -1), (1, 1)):
            swing = math.sin(math.tau * (p + (.5 if i else 0.)) - .6)
            claws[i] += UP * (.55 + .12 * bob) + FWD * (.25 * swing - .1) + SIDE * s * (-.1)
        self.claws(claws, (.18, .18))
        for leg in self.legs:
            targets[leg['index']] = self.leg_cycle(leg['index'], p)

    # -- attack -------------------------------------------------------------
    def gather_rest(self, index):
        side = self.side_of[index]
        return self.legs[index]['rest'] + SIDE * side * .85 + (-FWD * .3 if index >= 4 else FWD * .1)

    GATHER = {4: 0, 5: 2, 2: 4, 3: 6}       # rear four step wide, 2 frames apart

    def windup(self, action, f, targets, gather=True):
        pitch = Keys((0, 0.), (6, .02), (14, -.12), (26, -.40), (30, -.42), (36, -.435), (40, -.48, 'f'))(f)
        pitch += math.sin(math.tau * 6 * (f - 30) / FPS) * .006 if 30 <= f <= 40 else 0.
        rise = Keys((0, 0.), (6, -.08), (28, .62), (36, .66), (40, .70, 'f'))(f)
        back = Keys((0, 0.), (6, .05), (30, -.55), (40, -.68, 'f'))(f)
        self.body(UP * rise + FWD * back, pitch=pitch, pivot=self.pivot_rear)
        self.sac(pitch=Keys((0, 0.), (10, .02), (32, -.21), (40, -.24, 'f'))(f),
                 squash=Keys((0, 0.), (30, -.03), (40, -.04, 'f'))(f))
        self.head(pitch=-.55 * pitch + Keys((0, 0.), (30, .06), (40, .08, 'f'))(f),
                  jaw=Keys((0, .04), (26, .28), (40, .36, 'f'))(f),
                  mandible=Keys((0, .04), (24, .42), (36, .46), (40, .55, 'f'))(f))
        # front pair rears high and wide; claws cock high and open
        u = Keys((0, 0.), (6, 0.), (20, .62), (28, 1.0), (36, 1.03), (40, 1.08, 'f'))(f)
        tremble = math.sin(math.tau * 9 * f / FPS) * (.10 if 28 <= f <= 40 else 0.)
        for index in (0, 1):
            leg = self.legs[index]
            side = self.side_of[index]
            raised = self.raised_leg(index)
            peel = clamp01((f - 6) / 6)
            targets[index] = leg['rest'].lerp(raised, u) + UP * (.4 * math.sin(math.pi * peel) * (1 - u)) \
                + UP * tremble * side
        claw_u = Keys((0, 0.), (8, .05), (22, .72), (30, 1.0), (36, 1.02), (40, 1.1, 'f'))(f)
        claws = self.rest_claws()
        for i, s in ((0, -1.), (1, 1.)):
            high = self.raised_claw(i)
            claws[i] = claws[i].lerp(high, claw_u) + UP * tremble * -s
        opening = Keys((0, .05), (22, .45), (30, .61), (36, .63), (40, .80, 'f'))(f)
        self.claws(claws, (opening, opening))
        if gather:
            for index, start in self.GATHER.items():
                targets[index] = step(f, start, 7, self.legs[index]['rest'], self.gather_rest(index), .55)

    def strike_pose(self, f):
        """Strike channels on the 7-frame strike clock (f may run past 7 for the recovery holds)."""
        pitch = Keys((0, -.48), (3, .15, 'x'), (5, .125), (7, .14, 'f'))(f)
        drop = Keys((0, .70), (3, -.66, 'x'), (5, -.56), (7, -.60, 'f'))(f)
        surge = Keys((0, -.68), (3, self.STRIKE_LUNGE, 'x'), (5, self.STRIKE_LUNGE - .08), (7, self.STRIKE_LUNGE, 'f'))(f)
        return pitch, drop, surge

    def strike(self, action, f, targets):
        if f == 0:
            return self.windup(action, 40, targets)
        pitch, drop, surge = self.strike_pose(f)
        self.body(UP * drop + FWD * surge, pitch=pitch, pivot=self.pivot_rear)
        sac_p = Keys((0, -.24), (3, -.12), (5, .16, 'x'), (6, .11), (7, .12, 'f'))(f)
        squash = Keys((0, -.04), (4, 0.), (5, .06, 'x'), (7, .04, 'f'))(f)
        self.sac(pitch=sac_p, squash=squash)
        self.head(pitch=-.55 * pitch + Keys((0, .08), (3, .10), (7, .06))(f),
                  jaw=Keys((0, .36), (2, .40), (3, .05, 'x'), (7, .08))(f),
                  mandible=Keys((0, .55), (2, .60), (3, -.05, 'x'), (7, 0.))(f))
        u = Keys((0, 1.), (3, 0., 'x'), (7, 0., 'f'))(f)
        for index in (0, 1):
            leg = self.legs[index]
            side = self.side_of[index]
            raised = self.raised_leg(index)
            slam = self.slam_spot(index)
            targets[index] = slam.lerp(leg['rest'].lerp(raised, 1.08), u) + FWD * (1.2 * math.sin(math.pi * clamp01(f / 3)) if f < 3 else 0.)
        claws = self.rest_claws()
        cu = Keys((0, 1.), (3, 0., 'x'), (7, 0., 'f'))(f)
        for i, s in ((0, -1.), (1, 1.)):
            high = self.raised_claw(i)
            hit = self.claw_spot(i)
            claws[i] = hit.lerp(claws[i].lerp(high, 1.1), cu) + FWD * (1.8 * math.sin(math.pi * clamp01(f / 3)) if f < 3 else 0.)
        opening = Keys((0, .80), (2, .95), (3, .15, 'x'), (7, -.12, 'f'))(f)
        self.claws(claws, (opening, opening))
        for index in self.GATHER:
            targets[index] = self.gather_rest(index)

    def raised_leg(self, index):
        side = self.side_of[index]
        return self.legs[index]['rest'] + UP * 7.6 + SIDE * side * 5.0 + FWD * 1.6

    def raised_claw(self, i):
        s = -1. if i == 0 else 1.
        return self.rest_claws()[i] + UP * 7.4 + SIDE * s * 2.2 + FWD * .2

    def slam_spot(self, index):
        side = self.side_of[index]
        return self.legs[index]['rest'] + FWD * (.35 * self.W) + SIDE * side * .9

    def claw_spot(self, i):
        s = -1. if i == 0 else 1.
        rest = self.rest_claws()[i]
        spot = rest + FWD * self.CLAW_REACH - SIDE * s * .6
        spot.y = -0.54                                   # sole just above the deck (UP = -Y)
        return spot

    def recovery(self, action, f, targets, stuck=0):
        """Contact hold, then the body backs over pinned rear feet and the front pair walks home."""
        S = stuck                                            # extra frames the claws stay embedded
        pitch0, drop0, surge0 = self.strike_pose(7)
        back = Keys((0, 1.), (3 + S, 1., 'f'), (8 + S, .80), (16 + S * .5, .22), (24, .02), (30, 0., 'f'))(f)
        tug = math.sin(math.pi * clamp01((f - 2) / 8)) * (1 if S else 0)
        bounce = Keys((0, 0.), (26, 0.), (28, .10), (30, 0., 'f'))(f)
        self.body(UP * (drop0 * back + bounce) + FWD * (surge0 * back - .35 * tug), pitch=pitch0 * back - .05 * tug,
                  pivot=self.pivot_rear)
        rebound = damped(f, 12 + S * .5, 3.2, 5.5, .16)
        self.sac(pitch=.12 * back + rebound, squash=.04 * back + .25 * rebound)
        self.head(pitch=-.55 * pitch0 * back + .06 * back + .10 * tug, yaw=.08 * math.sin(math.pi * clamp01((f - 4) / 14)),
                  jaw=.08 * back + .12 * tug, mandible=.10 * math.sin(math.pi * clamp01((f - 3) / 20)))
        # front pair: two discrete steps home (R then L)
        for index, start in ((0, 3 + S), (1, 7 + S)):
            span = 7
            targets[index] = step(f, start, span, self.slam_spot(index), self.legs[index]['rest'], .65)
        # claws: pull free (S frames of tug), lift with an arc, fold back to rest
        claws = self.rest_claws()
        free = Keys((0, 0.), (2 + S, 0., 'f'), (9 + S, .55), (18 + S * .4, .96), (24, 1., 'f'))(f)
        for i, s in ((0, -1.), (1, 1.)):
            hit = self.claw_spot(i)
            arc = UP * (2.2 * math.sin(math.pi * free))
            claws[i] = hit.lerp(claws[i], free) + arc
        opening = Keys((0, -.12), (3 + S, -.14), (12 + S, .25), (22, .08), (30, .05))(f)
        self.claws(claws, (opening, opening))
        # rear four return from the wide brace, one at a time
        for index, start in ((4, 14), (5, 16), (2, 18), (3, 20)):
            targets[index] = step(f, start, 7, self.gather_rest(index), self.legs[index]['rest'], .5)

    def exposed(self, action, f, targets):
        self.recovery(action, f, targets, stuck=4)

    def feint(self, action, f, targets):
        env = Keys((0, 0.), (6, .55), (8, .52), (15, 0., 'f'))(f)
        self.windup(action, 40 * env, targets, gather=False)

    def after_plant(self, action, f):
        if not action.startswith('m10-death-'): return
        # The folded low-side tibiae must lie along the deck. Carry the chest
        # roll only into the hip, then lay the remaining segments on its flank.
        if f < 10:
            self.fold_angles = {}
            return
        for chain in self.legs + self.arms:
            if chain['rest'].z > 0: continue
            root = chain['bones'][0]
            pivot = self.m[root].translation.copy()
            islands = [(n, self.m[n] @ self.rest[n].inverted_safe()) for n in self.children[root]
                       if n in self.support.by_joint]
            def clearance(angle):
                correction = rigid_about(Quaternion(FWD, angle), pivot, pivot)
                return min((self.support.height(n, correction @ matrix) for n, matrix in islands),
                           default=float('inf'))
            # Follow the same bend branch through the roll. Searching on
            # either side of zero independently used to reverse the near
            # upper arm by 131 degrees on adjacent bake keys.
            previous = self.fold_angles.get(root, 0.)
            if clearance(previous) < .07:
                choices = [previous + direction * .045 * j
                           for j in range(1, 76) for direction in (-1, 1)]
                safe = next((v for v in choices if clearance(v) >= .07), previous)
                blocked = previous
            else:
                safe, blocked = previous, 0.
                if clearance(0.) >= .07:
                    safe = 0.
            for _ in range(9):
                mid = .5 * (safe + blocked)
                if clearance(mid) >= .07:
                    safe = mid
                else:
                    blocked = mid
            self.fold_angles[root] = safe
            self.turn(root, FWD, safe, pivot)

    # -- hits (additive deltas from the stand pose; start and end at rest) ---
    @staticmethod
    def push(action):
        direction = action.rsplit('-', 1)[-1]
        return {'front': -FWD, 'back': FWD, 'left': -SIDE, 'right': SIDE}.get(direction, -FWD)

    def flinch(self, v, amount, tilt, drop, sac_amp, f, freq=6.5):
        # tilt the top of the body toward the push direction
        self.body(v * .30 * amount - UP * drop * amount,
                  pitch=tilt * v.x * amount, roll=-tilt * v.z * amount, yaw=.4 * tilt * v.z * amount)
        jiggle = damped(f, 1, freq, 7., sac_amp)
        self.sac(pitch=-.6 * tilt * v.x * amount + jiggle, squash=.8 * jiggle)
        self.head(pitch=1.6 * tilt * v.x * amount, roll=-1.4 * tilt * v.z * amount,
                  jaw=.22 * max(0., amount), mandible=.25 * max(0., amount))
        claws = self.rest_claws()
        for i, s in ((0, -1.), (1, 1.)):
            claws[i] += UP * (.5 * max(0., amount)) - FWD * .3 * max(0., amount) + v * .2 * amount
        self.claws(claws, (.2 * max(0., amount), .2 * max(0., amount)))

    def hit_light(self, action, f, targets):
        a = Keys((0, 0.), (2, 1., 'x'), (5, .55), (8, -.15), (11, 0., 'f'))(f)
        self.flinch(self.push(action), a, .087, .16, .05, f)

    def hit_rifle(self, action, f, targets):
        a = Keys((0, 0.), (1.5, 1., 'x'), (4, .35), (6, -.08), (8, 0., 'f'))(f)
        self.flinch(self.push(action), a * .6, .087, .12, .03, f)

    def hit_heavy(self, action, f, targets):
        v = self.push(action)
        a = Keys((0, 0.), (3, 1., 'x'), (8, .78), (10, .70), (12, .66), (17, .10), (20, -.10), (23, 0., 'f'))(f)
        self.flinch(v, a, .175, .32, .07, f, 7.)
        # the near tripod (the one carrying the hit-side front leg) hops and re-plants by f9
        near = min(self.legs, key=lambda leg: leg['rest'].dot(v))['index']
        tripod = TRIPOD_A if near in TRIPOD_A else tuple(i for i in range(6) if i not in TRIPOD_A)
        for index in tripod:
            rest = self.legs[index]['rest']
            targets[index] = step(f, 3 + (index // 2), 6, rest, rest + v * .35, .55)
            if f > 9 + index // 2:
                targets[index] = step(f, 14 + index // 2, 6, rest + v * .35, rest, .3)

    # -- stagger (poise break) --------------------------------------------------
    def stagger(self, action, f, targets):
        v = -FWD
        a = Keys((0, 0.), (4, 1., 'x'), (12, .92), (22, .75), (32, .25), (40, -.05), (43, 0., 'f'))(f)
        travel = Keys((0, 0.), (4, .55), (14, 1.25), (22, 1.30), (34, .15), (43, 0., 'f'))(f)
        self.body(v * travel - UP * .55 * a + SIDE * .35 * a, pitch=-.24 * a, roll=.14 * a, yaw=-.18 * a)
        jiggle = damped(f, 3, 3.5, 3.5, .22)
        self.sac(pitch=.20 * a + jiggle, yaw=.10 * a, squash=.6 * jiggle)
        self.head(pitch=.30 * a, yaw=.25 * a, jaw=.45 * a, mandible=.55 * a)
        claws = self.rest_claws()
        for i, s in ((0, -1.), (1, 1.)):
            claws[i] += UP * 2.6 * a + SIDE * s * 1.6 * a - FWD * 1.2 * a
        self.claws(claws, (.5 * a, .5 * a))
        back = v * 1.3
        for index in range(6):
            group_b = index not in TRIPOD_A
            rest = self.legs[index]['rest']
            out = SIDE * self.side_of[index] * .5 + (SIDE * .45 if index % 2 else SIDE * .25)
            first = 5 if group_b else 10
            second = 24 if group_b else 29
            mid = step(f, first, 7, rest, rest + back + out, .9)
            targets[index] = mid if f < second else step(f, second, 8, rest + back + out, rest, .7)

    # -- death ------------------------------------------------------------------
    def death(self, action, f, targets):
        style = action[len('m10-death-'):]
        self.ventral_fold = minjerk((f - 10) / 22)
        side = 1.                                           # roll onto the +SIDE flank
        snap = Keys((0, 0.), (3, 1., 'x'), (8, .4), (16, 0.))(f)
        drop = Keys((0, 0.), (4, .05), (10, .55), (16, 1.0, 'x'), (19, .93), (24, 1.0), (44, 1.0), (46, .97), (49, 1.0, 'f'))(f)
        roll = Keys((0, 0.), (16, .02), (24, .45), (34, 1.0, 'x'), (38, .93), (44, 1.0), (60, 1.0, 'f'))(f)
        curl = Keys((0, 0.), (34, 0.), (46, 1.0), (60, 1.0, 'f'))(f)
        if style == 'acid':
            drop *= 1.10
            roll *= .55
        thrash = 0.
        if style == 'burn':
            thrash = Keys((0, 0.), (4, 1.), (22, .9), (34, 0.))(f)
        shudder = 0.
        if style == 'arc':
            shudder = Keys((0, 0.), (2, 1.), (18, 1.), (26, 0.))(f) * math.sin(math.tau * 14 * f / FPS)
        sink = 3.7 * drop + 1.6 * roll
        roll_angle = 1.04 * roll * side
        self.body(-UP * sink - FWD * .4 * snap - SIDE * side * .6 * roll + FWD * .15 * shudder,
                  pitch=-.10 * snap + .12 * drop + .05 * shudder, roll=roll_angle, yaw=.12 * roll - .06 * shudder)
        sac_drag = Keys((0, 0.), (16, .05), (30, .30), (38, .24), (46, .28), (60, .27))(f)
        self.sac(pitch=.25 * snap - .18 * drop + .05 * thrash * math.sin(f * .9),
                 yaw=-sac_drag * side, squash=.05 * drop)
        self.head(pitch=-.35 * snap + .30 * drop, yaw=.20 * roll, roll=.3 * roll,
                  jaw=.35 * snap + .30 * curl, mandible=.40 * snap + .25 * curl)
        # claws: flung up on the snap, then fold under the head
        claws = self.rest_claws()
        for i, s in ((0, -1.), (1, 1.)):
            up = claws[i] + UP * 2.0 * snap + SIDE * s * 1.4 * snap + UP * thrash * 1.5 * math.sin(f * .7 + s)
            folded = self.body_point(self.reach[s] - FWD * 1.0 + UP * 3.0 - SIDE * s * 1.2)
            if s < 0:
                # The low claw folds beside the cheek and slides along the
                # deck instead of crossing underneath the shoulder pivot.
                folded = self.reach[s] - FWD*.85 - SIDE*1.35
                folded.y = -.42
            claws[i] = up.lerp(folded, curl)
        self.claws(claws, (.3 * snap - .4 * curl, .3 * snap - .4 * curl))
        # legs: splay and slip (allowed in death), then curl to the ventral midline, rear pairs first
        for leg in self.legs:
            index = leg['index']
            s = self.side_of[index]
            rest = leg['rest']
            splay = rest + SIDE * s * 2.0 * drop + FWD * (.8 if index < 2 else -.6 if index >= 4 else 0.) * drop
            pair = index // 2
            delay = {2: 0, 1: 2, 0: 4}[pair]
            high = s == side                                # the flank that rolls up into the air
            begin = (20 if high else 34) + delay
            k = Keys((0, 0.), (begin, 0.), (begin + (14 if high else 10), 1.0), (60, 1.0, 'f'))(f)
            femur = self.base_matrices[leg['bones'][1]].translation
            if high:   # dead-bug curl in the air beside the raised flank
                fold = Vector((femur.x + (1.8 if index < 2 else -1.6 if index >= 4 else .2), -6.0, s * 7.8))
            else:      # the loaded flank stays splayed on the deck, tips drawn in a little
                fold = Vector((femur.x + (2.2 if index < 2 else -2.0 if index >= 4 else 0.), -4.2, s * 9.0))
            folded = self.body_point(fold)
            target = splay.lerp(folded, k)
            if thrash:
                target += UP * 2.4 * thrash * max(0., math.sin(f * .8 + index * 1.7))
            if shudder:
                target += UP * .5 * abs(shudder)
            targets[index] = target
        return .25                                          # nothing passes below the deck



# These are the fitted plan scales of the standing skins (metres per armature
# unit, before per-instance size jitter). Vertical fit is independent of plan.
BRUTE_PLAN = .246
WARDEN_PLAN = .3504
BRUTE_CYCLE = 41
BRUTE_STRIDE = 3.9
WARDEN_STRIDE = 2.25 / WARDEN_PLAN
RAM_STRIDE = 1.60 / WARDEN_PLAN


def two_bone(hip, target, pole, upper, lower):
    delta = target - hip
    direction = delta.normalized()
    distance = min(upper + lower - .001, max(abs(upper - lower) + .001, delta.length))
    along = (upper * upper - lower * lower + distance * distance) / (2 * distance)
    normal = pole - direction * direction.dot(pole)
    if normal.length < .0001:
        normal = UP - direction * direction.dot(UP)
    elbow = hip + direction * along + normal.normalized() * math.sqrt(max(0., upper * upper - along * along))
    return elbow, hip + direction * distance


def rigid_about(rotation, source, destination):
    return Matrix.Translation(destination) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-source)


# Forward catch distance, target-pad coordinate and step scale for the three
# native hammer footprints. The tip projects past the IK pad. Measured on the
# baked skin at frame four, with the nominal plan scale for each rank.
HAMMER_CATCH = {
    'base': (5.296, 10.096, 1.),
    'elite': (2.84, 7.61, .52),
    'arrival': (7.585, 12.385, 1.42),
}


class BruteMotion(HeavyCreature):
    """The same skeleton carries two completely different forelimb skins."""
    TAKES = {}
    SECONDS = {}

    def setup(self):
        from common import ASSETS, _hierarchy
        source, _ = _read_glb(ASSETS / 'brute.glb')
        _, _, gltf_world = _hierarchy(source['nodes'])
        to_arm = self.arm.matrix_world.inverted() @ Matrix.Rotation(math.pi / 2, 4, 'X')
        anatomical = {}
        sole = {}
        for i, node in enumerate(source['nodes']):
            extras = node.get('extras', {})
            name = node.get('name')
            if 'k11HeavyPivot' in extras:
                anatomical[name] = to_arm @ gltf_world[i] @ Vector(extras['k11HeavyPivot'])
            if 'k11HeavySole' in extras:
                sole[name] = to_arm @ gltf_world[i] @ Vector(extras['k11HeavySole'])
        # Use the sculpt bind for the new clips. The legacy stand already has an
        # elbow rotation inherited from the single-joint version of the skin.
        self.base_matrices = {n: m.copy() for n, m in self.rest.items()}
        self.reset()
        self.skin = {rank: SkinSupport(self.arm, bpy.data.objects['k11-brute-' + rank])
                     for rank in ('base', 'elite', 'boss')}
        self.chains = []
        self.sole = {}
        for i, arm in enumerate(self.arms):
            side = 2 * i - 1
            claw = arm['bones'][2]
            sh, el, wrist = [anatomical[n] for n in arm['bones']]
            pad = sole[claw]
            self.add_chain('arm', i, arm, sh, el, pad, wrist)
            # The boss front limb and each hind limb are sculpted at different
            # pivots from their legacy leg bones. Solve their physical segments.
            front = self.legs[i]
            self.fit_tip(front, 'boss')
            self.add_chain('front', i, front, sh, el, front['rest'])
            hind = self.legs[i + 2]
            self.fit_tip(hind, 'base')
            hip = Vector((-1.63, -2.77, side * 1.03))
            knee = Vector((-1.26, -2.06, side * 1.96))
            self.add_chain('back', i, hind, hip, knee, hind['rest'])

    def add_chain(self, kind, i, chain, hip, elbow, toe, wrist=None):
        wrist = toe if wrist is None else wrist
        key = (kind, i)
        self.chains.append((key, chain, hip, elbow, wrist, toe))
        self.sole[key] = Vector((toe.x, -.115, toe.z))

    def pose(self, action, t, seconds):
        if not hasattr(self, 'sole') or action not in self.TAKES:
            return Creature.pose(self, action, t, seconds)
        self.reset()
        self.goals = {k: v.copy() for k, v in self.sole.items()}
        self.pad_rot = {0: Quaternion(), 1: Quaternion()}
        self.B = Matrix.Identity(4)
        warden = action.startswith(('m10-warden-', 'm10-ram-', 'm10-wall-'))
        method, frames = self.TAKES[action]
        getattr(self, method)(action, t * frames, warden)
        if method == 'ram':
            # Fit the ranked skull, including the tusks, before solving the
            # limbs. Leave the shoulders low so the gallop retains its drive.
            skin = self.skin['boss']
            for _ in range(18):
                low = min(skin.height(j, self.m[j] @ self.rest[j].inverted_safe())
                          for j in ('head', 'jaw'))
                if low >= .36: break
                self.turn('neck', SIDE, -min(.09, (.37-low)/3.3))
        if method == 'death':
            skin = self.skin['boss' if warden else 'base']
            lowest = min(skin.height(joint, self.m[joint] @ self.rest[joint].inverted_safe())
                         for joint in ('chest', 'tail', 'neck', 'head', 'jaw'))
            lift = max(0., .09 - lowest)
            if lift:
                self.move('chest', UP * lift)
                self.B = Matrix.Translation(UP * lift) @ self.B

        for key, chain, hip, elbow, wrist, toe in self.chains:
            self.place_limb(key, chain, hip, elbow, wrist, toe, warden)
        self.commit()
        if method in ('run', 'ram') or warden and method == 'melee':
            # The full pad is thicker than its rigid joint island. Ground the
            # loaded skin across the uppercut and preserve flight in the ram.
            skin = self.skin['boss' if warden else 'base']
            clearance = skin.animated_floor()
            if method == 'melee':
                lift = .078 - clearance
                if action.endswith('windup'):
                    lift *= minjerk(t*8)
            else:
                floor = .127 if method == 'run' else .083
                lift = max(0., floor - clearance)
            if abs(lift) > .0001:
                self.move('origin', UP*lift)
                self.commit()
        if method == 'death':
            # Once the body has rolled onto its flank, blended flesh rather
            # than one rigid joint supports it. Fit the evaluated source skin
            # while baking so the visible carapace comes to rest on the deck.
            skins = [self.skin['boss']] if warden else [self.skin['base'], self.skin['elite']]
            clearance = min(skin.animated_floor() for skin in skins)
            adjustment = .065 - clearance
            if adjustment < 0: adjustment *= minjerk((t - .32) / .32)
            if abs(adjustment) > .0001:
                self.move('origin', UP * adjustment)
                self.commit()

    def place_limb(self, key, chain, hip, elbow, wrist, toe, boss):
        kind, i = key
        side = 2 * i - 1
        upper, lower = chain['bones'][:2]
        base = self.B @ hip
        if kind != 'arm':
            # Hindlimbs inherit the pelvis plate's small counterrotation.
            parent = self.parent[upper]
            base = self.m[parent] @ self.rest[parent].inverted_safe() @ hip
        goal = self.goals[key]
        rot = self.pad_rot[i] if kind == 'arm' else Quaternion()
        wrist_target = goal - rot @ (toe - wrist)
        l1, l2 = (elbow - hip).length, (wrist - elbow).length
        pole = -FWD * .61 + SIDE * side * .43 - UP * .17 if kind != 'back' else FWD * .65 + SIDE * side * .77
        # A small shoulder glide belongs to the flesh at the thorax socket.
        # It is engaged only at the end of reach, while the sole stays put.
        rests = self.rest
        skins = [self.skin['boss']] if kind == 'front' or (kind == 'back' and boss) else [self.skin['base'], self.skin['elite']]
        # The ankle is rigid with the shin on the two-bone feet. As it rolls,
        # the lowest point on the skin moves along the sole. Re-solve the knee
        # against that support point so no edge of the pad cuts the deck.
        shoulder = base.copy()
        goal_height = goal.dot(UP)
        for _ in range(4):
            delta = wrist_target - shoulder
            extension = max(0., delta.length - (l1 + l2) * .975)
            base = shoulder + delta.normalized() * min(.42 if kind != 'back' else .22, extension)
            joint, end = two_bone(base, wrist_target, pole, l1, l2)
            q_upper = (elbow - hip).rotation_difference(joint - base)
            q_lower = (wrist - elbow).rotation_difference(end - joint)
            upper_delta = rigid_about(q_upper, hip, base)
            lower_delta = rigid_about(q_lower, elbow, joint)
            self.m[upper] = upper_delta @ rests[upper]
            self.m[lower] = lower_delta @ rests[lower]
            low = min(skin.height(lower, lower_delta) for skin in skins)
            if kind == 'arm':
                claw = chain['bones'][2]
                claw_delta = rigid_about(rot, wrist, end)
                self.m[claw] = claw_delta @ rests[claw]
                low = min(low, *(skin.height(claw, claw_delta) for skin in skins))
            correction = goal_height - low
            if abs(correction) < .003: break
            wrist_target += UP * max(-.65, min(.65, correction))
        if chain['target']:
            self.m[chain['target']].translation = end + rot @ (toe - wrist)

    def trunk(self, x=0., z=0., y=0., pitch=0., yaw=0., roll=0., pelvis=0.):
        # x is forward, z is up and y is lateral in this call's body channels.
        self.B = self.frame_about('chest', Vector((-.48, -2.65, 0)),
                                  FWD * x + UP * (z - .27) + SIDE * y,
                                  pitch=pitch, yaw=yaw, roll=roll)
        self.turn('tail', UP, pelvis)

    def face(self, pitch=0., yaw=0., roll=0., jaw=0.):
        self.turn('neck', SIDE, pitch)
        self.turn('neck', UP, yaw)
        self.turn('neck', FWD, roll)
        self.turn('jaw', self.frame_axis('jaw', SIDE), jaw)

    def idle(self, action, f, boss):
        p = f / 192
        breath = .5 - .5 * math.cos(math.tau * p * 2)
        shift = math.sin(math.tau * p)
        scan = Keys((0, 0.), (40, .31), (70, .29), (120, -.21), (158, -.14), (192, 0.), loop=192)(f)
        self.trunk(.04 * math.sin(math.tau * 2 * p), .13 * breath, .115 * shift,
                   pitch=-.048 * breath, roll=.053 * math.sin(math.tau * p - .19),
                   yaw=.042 * shift, pelvis=-.035 * shift)
        toss = math.sin(math.pi * clamp01((f - 93) / 17)) ** 2 if boss else 0
        clack = math.sin(math.tau * clamp01((f - 105) / 14)) ** 2 if boss else 0
        self.face(pitch=.038 * breath - .105 * toss, yaw=scan, roll=-.025 * shift,
                  jaw=.047 + .073 * breath - .095 * clack)
        for i in range(2):
            flex = math.sin(math.pi * clamp01((f - (54 + 88 * i)) / 18)) ** 2
            self.pad_rot[i] = Quaternion(UP, (2 * i - 1) * .10 * flex)
        if boss:
            self.goals['front', 0] += UP * .14 * math.sin(math.pi * clamp01((f - 146) / 8)) ** 1.5

    def cycle(self, phase, stride, duty, lift):
        if phase < duty:
            return FWD * (stride * (.5 * duty - phase))
        u = (phase - duty) / (1 - duty)
        # Match stance velocity at toe-off and at touchdown.
        swing = stride * (-duty / 2 - (1 - duty) * u + u*u*(3 - 2*u))
        return FWD * swing + UP * lift * math.sin(math.pi * u) ** 1.5

    def run(self, action, f, boss):
        p = f / BRUTE_CYCLE
        wave = math.sin(math.tau * p)
        bob = .5 - .5 * math.cos(2 * math.tau * (p - 2 / BRUTE_CYCLE))
        self.trunk(.055 * math.sin(2 * math.tau * p), -.29 + .23 * bob, .08 * wave,
                   pitch=(-.08 if boss else .055) + .024 * wave, yaw=.070 * wave,
                   roll=.075 * math.cos(math.tau * p), pelvis=-.07 * wave)
        self.face(pitch=-.035, yaw=-.044 * math.sin(math.tau * (p - 2 / BRUTE_CYCLE)),
                  roll=-.045 * math.cos(math.tau * p), jaw=.075)
        for (kind, i), target in self.goals.items():
            phase = (p - i * .5 + (.5 if kind == 'back' else 0)) % 1
            target += self.cycle(phase, WARDEN_STRIDE if boss else BRUTE_STRIDE, .61, .47 if kind != 'back' else .33)

    def melee(self, action, f, boss):
        W, R = (40, 28) if boss else (42, 33)
        phase = action.rsplit('-', 1)[-1]
        if phase == 'strike': f += W
        elif phase in ('recovery', 'exposed'): f += W + 7
        # One continuous time line for all three native phase clips.
        attack = clamp01((f - W) / 7)
        recovery = max(0., f - W - 7)
        load = Keys((0, 0.), (6, .05), (W - 12, .87), (W - 5, .92), (W, 1., 'f'),
                    (W + 4, 0., 'x'), (W + 7, 0., 'f'))(f)
        drive = Keys((0, 0., 'f'), (W, 0., 'f'), (W + 4, 1., 'x'), (W + 7, .94, 'f'),
                     (W + 10, .94, 'f'), (W + 19, .54), (W + R + 7, 0., 'f'))(f)
        shake = damped(f, W + 4, 8, 10, .052) * (1 - minjerk(recovery / R))
        # Catch the weight on one pad. The opposite hock repositions before
        # the coil, stays fixed through the strike and steps under in recovery.
        for i in range(2):
            key = ('back', i)
            rest = self.sole[key]
            spread = rest - FWD * (.65 if i == 0 else .19) + SIDE * (2 * i - 1) * .19
            start = 1 + 4 * i
            self.goals[key] = (step(f, start, 7, rest, spread, .26) if recovery < (15-9*i if boss else 13+3*i)
                               else step(recovery, 15-9*i if boss else 13+3*i, 8, spread, rest, .25))
        if boss:
            self.trunk(-.55 * load + .96 * drive, -.53 * load - .21 * drive,
                       pitch=.18 * load - .16 * drive + shake, roll=.04 * load)
            self.face(pitch=.36 * load - .49 * drive, yaw=damped(recovery, 3, 5, 6, .17),
                      jaw=.19 * load + .13 * drive)
            for i in range(2):
                key = ('front', i)
                rest = self.sole[key]
                wide = rest + SIDE * (2*i - 1) * .44
                lead = wide + FWD * (.88 if i == 0 else .65)
                t0 = W - 4 + 3*i
                goal = step(f, 2 + i*4, 8, rest, wide, .25)
                if f >= t0: goal = step(f, t0, 6, wide, lead, .24)
                if recovery >= 6 + 9*i: goal = step(recovery, 6 + 9*i, 8, lead, rest, .21)
                self.goals[key] = goal
            return
        torso = Keys((0, 0.), (6, -.04), (29, -.62), (38, -.70), (W, -.84, 'f'),
                     (W+1, -.76), (W+4, .54), (W+7, .76, 'f'), (W+10, .76, 'f'),
                     (W+21, .29), (W+R+7, 0., 'f'))
        yaw = torso(f)
        rank = action.split('-')[1]
        advance, pad_x, step_scale = HAMMER_CATCH.get(rank, HAMMER_CATCH['base'])
        # Plant the bracing claw forward before impact. One hock catches the
        # body while the other stays back to push the hammer into its sector.
        brace = self.sole['arm', 1]
        lead = brace + FWD*3.0*step_scale
        self.goals['arm', 1] = (step(f, W-8, 8, brace, lead, .65) if recovery < 12
                                else step(recovery, 12, 12, lead, brace, .56))
        for i, start in ((0, W-8), (1, W)):
            rest = self.sole['back', i]
            gathered = rest - FWD*(.65 if i == 0 else .19) + SIDE*(2*i-1)*.19
            caught = rest + FWD*(2.85 if i == 0 else 2.0)*step_scale
            if f >= start:
                self.goals['back', i] = step(f, start, 8, gathered, caught, .42)
                if recovery >= 8+10*i:
                    self.goals['back', i] = step(recovery, 8+10*i, 9, caught, rest, .35)
        # Load the new foothold as it arrives during the final windup. Holding
        # at the native lock carries weight on the brace ready for release.
        catch = minjerk((f - (W-8))/8) * (1.-drive) * (1.-minjerk(recovery/R))
        self.trunk(-.23 * load + advance * (drive + .27*catch), -.36 * load - .58 * drive, .16 * load + .27 * drive,
                   pitch=-.21 * load + .24 * drive + shake, yaw=yaw, roll=-.09 * load + .095 * drive,
                   pelvis=-.48 * yaw)
        self.face(pitch=.055 * load - .035 * drive, yaw=-.63*yaw + .32*(torso(max(0, f-2))-yaw),
                  jaw=.48 * load + .045*drive)
        key = ('arm', 0)
        rest = self.sole[key]
        cock = Vector((-1.70, -4.50, -6.03))
        contact = Vector((pad_x, -.83, -.23))
        cross = Vector((3.67 + 2.73*step_scale, -.28, .77))
        if f <= W:
            goal = rest.lerp(cock, load) + UP * (.48 * math.sin(math.pi * clamp01(load)))
        elif attack <= 4/7:
            u = minjerk((f-W)/4)
            goal = cock.lerp(contact, u) - SIDE * 1.75 * math.sin(math.pi * u) + UP * .27 * math.sin(math.pi*u)
        elif f <= W + 7:
            goal = contact.lerp(cross, minjerk((f-W-4)/3))
        else:
            goal = step(recovery, 4, R-6, cross, rest, .76, -SIDE * .74)
        self.goals[key] = goal
        self.pad_rot[0] = Quaternion(UP, -.64 * load + .45 * drive) @ Quaternion(SIDE, -.47*load + .18*drive)

    def ram(self, action, f, boss):
        if action.endswith('charge'):
            p = f / 30
            wave = math.cos(math.tau * (p - .1))
            self.trunk(.21 + .12 * wave, -.68 - .13 * wave, pitch=.26 + .09 * wave, pelvis=.035*wave)
            self.face(pitch=.26 - .072 * wave, jaw=.07)
            for (kind, i), target in self.goals.items():
                phase = (p - (.45 if kind != 'back' else 0) - i*.08) % 1
                target += self.cycle(phase, RAM_STRIDE, .22, .58 if kind == 'back' else .48)
            return
        if action.endswith('load'):
            lower = minjerk(f / 8)
            pant = .043 * math.sin(math.tau * 4 * f / FPS) * lower
            self.trunk(-.22 * lower, -.64 * lower + pant, pitch=.21*lower)
            self.face(pitch=.24 * lower - pant, jaw=.08 * lower + .6*abs(pant))
            for i in range(2):
                key = ('back',i)
                u = clamp01((f - 9 - 18*i) / 12)
                self.goals[key] += -FWD * .46 * math.sin(math.pi*u)**2 + UP * .20 * math.sin(math.pi*u)
            return
        if action.endswith('brake'):
            # Both forepads dig in ahead of the chest. The hocks take the
            # second load as the head swings up and the forepads step home.
            low = Keys((0, .66), (3, .80, 'x'), (7, .62), (15, .12), (21, 0., 'f'))(f)
            coast = Keys((0, .20), (4, .58, 'x'), (11, -.23), (17, -.08), (21, 0., 'f'))(f)
            pitch = Keys((0, .27), (3, .36), (9, -.15), (16, -.09), (21, 0., 'f'))(f)
            self.trunk(x=coast, z=-low, pitch=pitch, roll=.024*math.sin(math.pi*f/21))
            self.face(pitch=.16*low - .12*math.sin(math.pi*f/21), jaw=.14*low)
            for (kind,i), rest in self.sole.items():
                planted = rest + FWD*(.74 if kind != 'back' else -.50)
                if kind != 'back':
                    self.goals[kind,i] = step(f, 9 + 3*i, 7, planted, rest, .23)
                else:
                    self.goals[kind,i] = step(f, 2 + 3*i, 7, planted, rest, .34)
            return
        recoil = Keys((0, 0.), (4, 0., 'f'), (8, 1., 'x'), (13, .80), (27, .33), (42, .12))(f)
        relax = minjerk(max(0., f - 4) / 38)
        self.trunk(.18 - .44*relax - .46*recoil, -.59*(1-relax)-.26*recoil,
                   pitch=.23*(1-relax)-.29*recoil)
        self.face(pitch=.25*(1-relax) - .40*recoil, yaw=.11 * math.sin(math.tau*1.5*f/FPS)*relax, jaw=.22*recoil)
        for (kind,i), target in self.goals.items():
            span = -.51 if kind == 'back' else .62
            start = (5 if kind=='back' else 0) + 3*i
            self.goals[kind,i] = step(f, start, 8, target, target + FWD*span, .24)

    def hit(self, action, f, boss):
        weight, direction = action.split('-')[-2:]
        span = {'heavy':23, 'light':11, 'rifle':8}[weight]
        peak = 3 if weight == 'heavy' else 2
        a = Keys((0,0.), (peak,1.,'x'), (.5*span,.47), (.80*span,-.11), (span,0.,'f'))(f)
        push = CarrierMotion.push(action)
        tilt = {'heavy':.15,'light':.065,'rifle':.038}[weight] * a
        self.trunk(x=push.x*.08*a, z=-abs(tilt)*.88, y=push.z*.08*a,
                   pitch=push.x*tilt, roll=-push.z*tilt)
        self.face(pitch=push.x*tilt*.62, roll=-push.z*tilt*.66, jaw=.045*a)
        if weight == 'heavy':
            u = clamp01((f-3)/7)
            for kind in ('arm','front'):
                self.goals[kind, int(direction=='right')] += UP*.16*math.sin(math.pi*u)**1.5

    def stagger(self, action, f, boss):
        a = Keys((0,0.), (4,1.,'x'), (10,.81), (17,.26), (21,0.,'f'))(f)
        self.trunk(-.57*a,-.29*a,pitch=-.25*a)
        self.face(pitch=-.10*a,jaw=.29*a)
        for (kind,i), rest in self.sole.items():
            start = (2 if kind == 'back' else 4) + 4*i
            self.goals[kind,i] = step(f,start,6,rest,rest - FWD*.55,.26)

    def death(self, action, f, boss):
        end = 72 if boss else 60
        snap = Keys((0,0.),(3,1.,'x'),(8,.42),(14,0.,'f'))(f)
        buckle = minjerk((f-4)/(17 if boss else 15))
        fall = minjerk((f-12)/(24 if boss else 18))
        roll = minjerk((f-22)/(24 if boss else 22))
        bounce = damped(f,46 if boss else 43,3.8,10,.12) * (1-minjerk((f-48)/(end-48)))
        # Pivot the roll low across the loaded near shoulder instead of
        # spinning the entire skeleton about its bounding-box centre.
        self.B = self.frame_about('chest', Vector((1.28,-1.85,-1.15)),
                                  -FWD*.13*snap - UP*(.27 + .57*buckle + 1.14*fall - bounce),
                                  pitch=-.09*snap + (.47 if boss else .34)*fall,
                                  roll=(-1.36 if boss else -1.12)*roll, yaw=.10*roll)
        cue = action.rsplit('-', 1)[-1]
        tremor = math.sin(f*1.72) * (1-minjerk(f/22)) if cue == 'arc' else 0.
        gasp = math.sin(math.pi*minjerk(f/25)) if cue == 'burn' else 0.
        slump = minjerk(f/20) * (1-minjerk((f-25)/22)) if cue == 'acid' else 0.
        self.face(pitch=.20*fall - .06*roll - .12*gasp + .08*slump + .055*tremor,
                  yaw=-.15*roll + .08*tremor, jaw=.15*snap + .28*minjerk((f-34)/24) + .24*gasp)

        # The skull lands first. As the shoulder catches the weight, the neck
        # yields against the deck, clearing the elite horn and laying the
        # Warden's cheek beside its shoulder.
        self.turn('neck', SIDE, (-.49 if boss else -.18) * roll)
        self.turn('neck', FWD, (.12 if boss else .30) * roll)
        for (kind,i), rest in self.sole.items():
            side = 2*i - 1
            delay = 2*i + (3 if kind == 'back' else 0)
            splay = rest + SIDE*side*(.67 if kind=='back' else .52) + FWD*(.38 if kind!='back' else -.27)
            curled = self.B @ (rest - SIDE*side*.60 + UP*(1.12 if i else .38) - FWD*(.75 if kind!='back' else -.40))
            # The torso rolls past its feet. Keep their settled positions in
            # deck space; rotating them with the chassis kicks the far hock up.
            curled.y = -(.16 if i else .42)
            if kind == 'back':
                curled.x = rest.x - (1.15 if i else .85)
                curled.z = rest.z + side*(1.15 if i else .85)
            target = rest.lerp(splay,buckle).lerp(curled,minjerk((f-25-delay)/21))
            target.y = min(target.y, -.115)
            self.goals[kind,i] = target
        for i in range(2):
            self.pad_rot[i] = Quaternion(FWD, -.81*roll) @ Quaternion(SIDE, .24*fall)


for prefix, boss in [('m10-', False), ('m10-warden-', True)]:
    takes = {'idle': ('idle',192), 'run': ('run',BRUTE_CYCLE), 'windup': ('melee',40 if boss else 42),
             'strike': ('melee',7), 'recovery': ('melee',28 if boss else 33),
             **{f'death-{cue}': ('death',72 if boss else 60) for cue in ('none','burn','arc','acid','kinetic')}}
    for suffix,(method,frames) in takes.items():
        BruteMotion.TAKES[prefix+suffix] = method,frames
for suffix in ('windup', 'strike', 'recovery'):
    for rank in ('elite', 'arrival'):
        BruteMotion.TAKES['m10-'+rank+'-'+suffix] = BruteMotion.TAKES['m10-'+suffix]
for suffix, frames in [('load',51),('charge',30),('brake',21)]:
    BruteMotion.TAKES['m10-ram-'+suffix] = 'ram',frames
BruteMotion.TAKES.update({'m10-wall-stun': ('ram',42), 'm10-stagger': ('stagger',21), 'm10-exposed': ('melee',33)})
for weight, frames in [('light',11), ('heavy',23), ('rifle',8)]:
    for side in ('front','left','right','back'):
        BruteMotion.TAKES[f'm10-hit-{weight}-{side}'] = 'hit',frames
BruteMotion.SECONDS = {k:frames/FPS for k,(_,frames) in BruteMotion.TAKES.items()}


def brute_extras(cls):
    packed = {}
    for name,(method,frames) in cls.TAKES.items():
        boss = name.startswith(('m10-warden-', 'm10-ram-'))
        if method in ('idle','run') or name == 'm10-ram-charge':
            extras = {'m10Cycle': frames}
            if method == 'run' or name == 'm10-ram-charge':
                stride = (RAM_STRIDE if name == 'm10-ram-charge' else WARDEN_STRIDE) if boss else BRUTE_STRIDE
                extras['m10StrideMetres'] = round(stride * (WARDEN_PLAN if boss else BRUTE_PLAN), 4)
            packed[name] = extras
        elif method == 'melee':
            rank = name.split('-')[1]
            advance = HAMMER_CATCH.get(rank, HAMMER_CATCH['base'])[0]
            metres = .96*WARDEN_PLAN if boss else advance*BRUTE_PLAN*(1.3 if rank == 'elite' else 1.)
            packed[name] = {'m10LungeMetres': round(metres, 4)}
            if name.endswith('strike'): packed[name]['m10ImpactSeconds'] = 4/FPS
        elif method == 'death':
            packed[name] = {'m10RagdollHandoff': (52 if boss else 48)/FPS}
        elif method == 'hit':
            packed[name] = {'m10Additive': True}
    return packed


FAMILIES = {'carrier': CarrierMotion, 'brute': BruteMotion}


# ---------------------------------------------------------------------------
# Bank build and extras
# ---------------------------------------------------------------------------
def legacy_takes(family):
    takes = dict(DURATIONS)
    takes.update(FAMILY_CLIPS.get(family, {}))
    for direction in ('front', 'right', 'back', 'left'):
        takes[f'm10-hit-rifle-{direction}'] = .18 if family == 'brute' else 8 / 60
    return takes


def carrier_extras(cls):
    unit = CARRIER_METRES_PER_UNIT
    extras = {
        'm10-idle': {'m10Cycle': 192},
        'm10-run': {'m10Cycle': RUN_FRAMES, 'm10StrideMetres': round(RUN_STRIDE * unit, 4),
                    'm10Contacts': {str(i): [round(((0. if i in TRIPOD_A else .5) + LEG_LAG[i]) % 1, 4),
                                             round(((0. if i in TRIPOD_A else .5) + LEG_LAG[i] + RUN_DUTY) % 1, 4)]
                                    for i in range(6)}},
        'm10-windup': {'m10LungeMetres': round(cls.STRIKE_LUNGE * unit, 4)},
        'm10-strike': {'m10LungeMetres': round(cls.STRIKE_LUNGE * unit, 4), 'm10ImpactSeconds': 3 / FPS},
        'm10-recovery': {'m10LungeMetres': round(cls.STRIKE_LUNGE * unit, 4)},
        'm10-exposed': {'m10LungeMetres': round(cls.STRIKE_LUNGE * unit, 4)},
        'm10-stagger': {'m10Additive': False},
    }
    for weight in ('light', 'heavy', 'rifle'):
        for direction in ('front', 'right', 'back', 'left'):
            extras[f'm10-hit-{weight}-{direction}'] = {'m10Additive': True}
    for style in ('none', 'acid', 'burn', 'arc'):
        extras[f'm10-death-{style}'] = {'m10RagdollHandoff': round(44 / FPS, 4)}
    return extras


EXTRAS = {'carrier': carrier_extras, 'brute': brute_extras}


def author(family, out_dir):
    cls = FAMILIES[family]
    out_dir.mkdir(parents=True, exist_ok=True)
    output = out_dir / f'{family}-motion.glb'
    fallback = [name for name in legacy_takes(family) if name not in cls.SECONDS]
    with TemporaryDirectory(dir=out_dir, prefix=f'.{family}-') as work:
        work = Path(work)
        author_legacy(family, fallback, work)
        arm = import_rig(family)
        creature = cls(arm, family)
        for name, seconds in cls.SECONDS.items():
            new_action(arm, name, seconds)
            frames = round(seconds * FPS)
            for frame in range(frames + 1):
                bpy.context.scene.frame_set(1 + frame)
                creature.pose(name, frame / frames, seconds)
                key_pose(arm, 1 + frame)
            print('HEAVY authored', family, name, round(seconds, 4), flush=True)
        authored = work / 'authored.glb'
        export_motion(arm, authored, list(cls.SECONDS))
        combined = work / output.name
        replace_motion_clips(combined, authored)
        stamp_extras(combined, EXTRAS[family](cls))
        combined.replace(output)
    print('HEAVY wrote', output, flush=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    families = next((a.split('=', 1)[1] for a in args if a.startswith('--families=')), 'carrier').split(',')
    out_dir = next((Path(a.split('=', 1)[1]) for a in args if a.startswith('--out-dir=')),
                   ROOT / 'tools/assets/m10-motion/.build/raw-heavy')
    for family in families:
        author(family, out_dir)
