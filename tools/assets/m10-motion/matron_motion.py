"""Brood Matron authored motion: shared choreography and animation-only GLB export. MIT.

Blender -Y is forward, +Z is up. The Matron skeleton (see
`tools/assets/actor-remodel/astra/matron.py`) has identity-aligned bone rests, so
every pose rotation below is expressed in world axes about the bone's head and
translations in the parent's posed frame. `choreograph()` is pure maths and is
also used by the source build to author the embedded clips, keeping both in sync.

    blender -b -t 3 --python-exit-code 1 -P tools/assets/m10-motion/matron_motion.py

writes `.build/raw/matron-motion.glb`: 60 Hz animation-only clips on the shipped
`matron.glb` node hierarchy. `compact-motion.mjs` packs it into
`public/assets/models/motion/`.
"""
from math import sin, cos, pi, tau, sqrt, exp, radians
from pathlib import Path
import json
import struct
from types import SimpleNamespace
from mathutils import Euler, Quaternion, Vector as V

# The authoring table is in the pre-scale sculpt units; `matron.glb` bakes SCALE in.
SCALE = .83
STANCE = .62
STEP_TRAVEL = 1.15 * SCALE
LIFT = .30
# (hip_y, knee_y, toe_y, knee_x, toe_x, knee_z) for coxa/tibia pairs 0..3 (front to rear).
LEG_TABLE = [(-.77, -1.02, -1.38, 1.02, 1.26, 1.18), (-.48, -.57, -.73, 1.23, 1.56, 1.26),
             (-.12, .12, .32, 1.29, 1.59, 1.28), (.15, .63, 1.10, 1.13, 1.40, 1.19)]
MANTLE_HEAD = V((0, -.25 * SCALE, .77 * SCALE))
# name -> (pose source, seconds). `birth` and `brace` stay supported as aliases.
CAST_FRAMES = 79  # 60 load, 3 expel, 2 hold, 14 settle
CLIPS = [('idle', 'idle', 3.0), ('walk', 'walk', .90), ('bite', 'bite', .60),
         ('attack', 'attack', CAST_FRAMES / 60), ('death', 'death', 1.40),
         ('birth', 'attack', CAST_FRAMES / 60), ('brace', 'bite', .60),
         ('brood-deflate', 'brood-deflate', .20),
         *((f'hit-{d}', f'hit-{d}', .30) for d in ('front', 'left', 'right')),
         *((f'turn-{d}', f'turn-{d}', .80) for d in ('left', 'right'))]
BITE_WINDUP, BITE_PEAK, BITE_STRIKE = .38, 20 / 36, .68
STRIDE_METRES = round(STEP_TRAVEL / STANCE, 4)


def rest_legs():
    legs = []
    for side in (-1, 1):
        for i, (hip_y, knee_y, toe_y, kx, tx, kz) in enumerate(LEG_TABLE):
            legs.append(SimpleNamespace(
                side=side, i=i, upper=f'coxa_{side}_{i}', lower=f'tibia_{side}_{i}',
                a=V((side * (.38 + .016 * i) * SCALE, hip_y * SCALE, .78 * SCALE)),
                b=V((side * kx * SCALE, knee_y * SCALE, kz * SCALE)),
                c=V((side * tx * SCALE, toe_y * SCALE, 0))))
    return legs


def ease(x):
    x = max(0., min(1., x))
    return x * x * (3 - 2 * x)


def rise(t, a, b):
    return ease((t - a) / (b - a))


def quat(x=0., y=0., z=0.):
    return Euler((x, y, z)).to_quaternion()


def pose_at_rest(legs):
    return SimpleNamespace(
        loc=V((0, 0, 0)), rot=(0., 0., 0.),                         # mantle
        sac=(0., 0., 0.), sac_scale=(1., 1., 1.),                   # brood_sac
        skull=(0., 0., 0.), skull_loc=V((0, 0, 0)), skull_follow=0.,  # skull; follow cancels body rotation
        valve=0., mandible=0., mandible_pair=None,                  # outward / opening angle, rad
        fold=0., foot={(l.side, l.i): l.c.copy() for l in legs})


def choreograph(action, t, legs):
    """Pose of one cycle fraction t (0..1). Every action starts and ends in a sane
    pose; idle and walk are seamless loops and idle at t=0 is the exact bind pose."""
    p = pose_at_rest(legs)
    foot = p.foot
    if action == 'idle':
        breath = (1 - cos(tau * t)) / 2           # 3 s gravid breath
        wave = (1 - cos(tau * 2 * t)) / 2         # 1.5 s peristaltic wave
        beat = sin(pi * 3 * t) ** 2               # 1 s valve pulse
        sway = sin(tau * t)
        p.loc = V((.012 * sway, 0, .035 * breath))
        p.rot = (.012 * sin(tau * 2 * t), .018 * sway, .02 * sin(tau * t + .5 * sin(tau * 2 * t)))
        p.sac = (.09 * wave + .025 * breath, 0, -.03 * sway)
        p.sac_scale = (1 + .035 * breath + .02 * wave, 1 - .012 * breath, 1 + .04 * breath + .025 * wave)
        p.valve = .05 * beat + .02 * breath
        p.skull = (-.035 * breath + .02 * sin(tau * 2 * t), -.02 * sway, radians(14) * sin(tau * t))
        p.mandible = .05 * (1 - cos(tau * 3 * t)) / 2 + .03 * sin(pi * 6 * t) ** 2
        for side in (-1, 1):
            u = t * 2 - (0 if side > 0 else 1)     # the two forelegs probe in turn
            if 0 <= u < 1:
                poise = sin(pi * u) ** 2
                foot[(side, 0)] += V((side * .055, -.12, .105)) * poise
    elif action == 'walk':
        bob = .045 * ((1 + cos(tau * 2 * t + .6)) / 2 - .5)
        sway = sin(tau * t)
        p.loc = V((-.018 * sway, 0, bob))
        p.rot = (.02 * sin(tau * 2 * t + .4), .065 * sway, .055 * cos(tau * t))
        # The sac trails the thorax: out of phase, heavier on the double beat.
        p.sac = (.07 * sin(tau * 2 * t - 1.2), 0, -.09 * sin(tau * t - .9))
        p.sac_scale = (1 + .01 * sin(tau * 2 * t), 1, 1 + .012 * sin(tau * 2 * t))
        p.skull = (0, 0, .03 * sin(tau * 2 * t))
        p.skull_follow = .85
        p.valve = .03 + .02 * sin(tau * 2 * t)
        p.mandible = .05 + .03 * sin(tau * 2 * t + 1)
        for l in legs:
            phase = (t + l.i * .25 + (.5 if l.side < 0 else 0)) % 1.
            f = foot[(l.side, l.i)]
            if phase < STANCE:
                f.y += STEP_TRAVEL * (phase / STANCE - .5)
            else:
                u = (phase - STANCE) / (1 - STANCE)
                f.y += STEP_TRAVEL * (.5 - u * u * (3 - 2 * u))
                f.z += LIFT * sin(pi * u) ** 1.5
                f.x += l.side * .05 * sin(pi * u)
    elif action.startswith('turn-'):
        # Thirty degrees of actor yaw per pair touchdown (four pairs per cycle).
        sign = 1 if action == 'turn-left' else -1
        for l in legs:
            phase = (t + .25 * l.i + (.5 if l.side < 0 else 0)) % 1
            if phase < STANCE:
                angle = (.5 * STANCE - phase) * radians(120)
            else:
                u = (phase - STANCE) / (1 - STANCE)
                angle = (ease(u) - .5) * STANCE * radians(120)
                foot[l.side, l.i].z += .14 * sin(pi * u) ** 1.5
            v = foot[l.side, l.i]
            angle *= sign
            v.x, v.y = v.x * cos(angle) - v.y * sin(angle), v.x * sin(angle) + v.y * cos(angle)
        p.rot = (.018 * sin(tau * 4 * t), .026 * sin(tau * t), 0)
    elif action == 'bite':
        W, P, S = BITE_WINDUP, BITE_PEAK, BITE_STRIKE
        gather = .92 * rise(t, 0, W * .78) + .08 * rise(t, W * .78, W)
        rear = gather * (1 - rise(t, W, P))
        drive = rise(t, P - 3 / 36, P) * (1 - rise(t, S + .055, 1))
        hold = sin(tau * 5 * t) * rise(t, .26, .31) * (1 - rise(t, W, P))
        snap = rise(t, P - .06, P) * (1 - rise(t, S + .055, .96))
        jostle = sin(tau * 3 * max(0, t - P)) * (1 - rise(t, P, 1))
        p.loc = V((0, .13 * rear - .35 * drive, .12 * rear - .055 * drive))
        p.rot = (-radians(30) * rear + .10 * drive + .014 * hold, 0, 0)
        p.skull = (-.13 * rear + radians(20) * drive, 0, .022 * hold)
        p.skull_loc = V((0, -.045 * drive, 0))
        p.mandible = .80 * gather * (1 - rise(t, P - .07, P)) - .27 * snap
        p.sac = (.18 * rear - .13 * drive + .075 * jostle, 0, 0)
        p.valve = .06 * rear
        for l in legs:
            if l.i >= 2: continue
            start = S + .035 + (.07 if l.side > 0 else 0) + .045 * l.i
            forward = rise(t, W + .025 * l.i, P + .025 * l.i)
            back = rise(t, start, start + .13)
            f = foot[l.side, l.i]
            if l.i == 0:
                f += V((l.side * .40, -.40, .85)) * rear
            else:
                f.z += .14 * sin(pi * forward)
            f.y -= .30 * forward * (1 - back)
            f.z += .13 * sin(pi * back)
    elif action in ('attack', 'brood-deflate'):
        # Keep the native release marker at frame 60; the valves lead the
        # pressure pulse, then the softer sac rebounds behind them.
        f = t * CAST_FRAMES if action == 'attack' else 60
        release = max(0, f - 60)
        load = sin(pi / 2 * min(1., f / 60)) ** 2 * (1 - rise(f, 60, 63))
        squeeze = rise(f, 56, 60) * (1 - rise(f, 60, 63))
        expel = rise(f, 60, 63) * (1 - rise(f, 65, CAST_FRAMES))
        jig = sin(tau * (release - 5) / 5.2) * exp(-.17 * max(0, release - 5)) if release > 5 else 0
        jig *= 1 - rise(f, 75, CAST_FRAMES)
        if action == 'brood-deflate':
            load *= 1 - ease(t)
            squeeze *= 1 - ease(t)
        ripple = sin(tau * 4 * min(f, 60) / 72) * load
        sway = sin(tau * 3 * min(f, 60) / 72) * load
        p.loc = V((.046 * sway, .16 * load - .065 * expel, -.23 * load + .08 * expel))
        p.rot = (.36 * load - .13 * expel, .08 * sway, .055 * sway)
        p.skull = (-.25 * load + .18 * expel, 0, .065 * sway)
        p.sac = (.96 * load - .25 * expel + .12 * ripple + .16 * jig, 0, -.10 * sway)
        girth = .28 * load + .055 * ripple - .11 * expel + .07 * jig
        p.sac_scale = (1 + girth + .045 * squeeze, 1 - .10 * load - .08 * squeeze + .09 * expel,
                       1 + girth + .045 * squeeze)
        p.valve = .75 * load - .56 * squeeze + .90 * expel
        p.mandible = .56 * load + .09 * abs(ripple) - .15 * expel
        for l in legs:
            if l.i == 0:
                foot[l.side, l.i] += V((l.side * .29, -.23, .51)) * load
    elif action.startswith('hit-'):
        f = 18 * t
        sign = {'hit-left': 1, 'hit-right': -1, 'hit-front': .30}[action]
        recoil = rise(f, 0, 3) * (1 - rise(f, 4, 17))
        jig = sin(tau * 6 * .30 * t) * exp(-3.3 * t) * (1 - rise(t, .82, 1))
        p.rot = (-.032 * recoil, sign * radians(4) * recoil, 0)
        p.loc = V((sign * .018, .014, -.013)) * recoil
        p.skull = (-radians(10) * recoil, 0, sign * .07 * recoil)
        p.mandible = .14 * recoil
        p.sac = (.09 * jig, .07 * sign * jig, 0)
        p.sac_scale = (1 + .04 * jig, 1 - .028 * jig, 1 + .04 * jig)
        foot[-1 if sign > 0 else 1, 0].z += .06 * sin(pi * rise(f, 2, 10))
    elif action == 'death':
        f = 84 * t
        collapse = rise(f, 11, 48)
        agony = rise(f, 0, 11) * (1 - collapse)
        shudder = sin(tau * 9 * t) * agony
        bounce = .03 * sin(pi * rise(f, 48, 61))
        p.loc = V((.06 * collapse, .08 * agony - .045 * collapse, .105 * agony - .42 * collapse + bounce))
        p.rot = (-.27 * agony + .055 * collapse + .03 * shudder, .10 * collapse, .04 * collapse)
        p.skull = (-.31 * agony + .16 * collapse, 0, .13 * collapse)
        p.mandible = .50 * agony + .16 * collapse + .16 * rise(f, 70, 84)
        p.sac = (.23 * agony - .26 * collapse + .095 * sin(pi * rise(f, 46, 71)), 0, .095 * collapse)
        p.sac_scale = (1 + .065 * collapse, 1, 1 - .10 * collapse)
        p.valve = .20 * agony + .15 * collapse
        p.fold = collapse
        for l in legs:
            start = 14 + 3 * (3 - l.i) + (1 if l.side < 0 else 0)
            if l.i == 1:  # hold this loaded pair until the sac reaches the deck
                start = 41
            k = rise(f, start, start + 35)
            curl = V((l.side * (.74 + .055 * l.i), l.a.y + (l.c.y - l.a.y) * .45, .11 + .034 * l.i))
            foot[l.side, l.i] = l.c.lerp(curl, k) + V((l.side * .12, 0, .12)) * sin(pi * k)
    else:
        raise ValueError(action)
    return p


def solve_leg(leg, start, foot, fold=0.):
    """Two rigid bones: coxa aims hip->knee, tibia knee->toe. Returns local quaternions."""
    a, b, c = leg.a, leg.b, leg.c
    l1, l2 = (b - a).length, (c - b).length
    delta = foot - start
    reach = min(max(delta.length, abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4)
    direction = delta.normalized()
    foot = start + direction * reach
    along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
    rest_dir = (c - a).normalized()
    pole = (b - a) - rest_dir * (b - a).dot(rest_dir)   # the rest knee bend direction
    pole -= direction * pole.dot(direction)
    pole.normalize()
    circle_center = start + direction * along
    radius = sqrt(max(0., l1 * l1 - along * along))
    if fold > 0 and radius > 1e-5:
        # A knee can lie anywhere on the circle of valid two-link solutions.
        # Take the point on that circle just above the deck. Choosing a
        # fixed outward pole here can flip a tucked knuckle below the belly.
        vertical = V((0, 0, 1)) - direction * direction.z
        horizontal = direction.cross(V((0, 0, 1)))
        if horizontal.length > 1e-5:
            horizontal.normalize()
            if horizontal.y * (leg.i - 1.5) < 0: horizontal.negate()
            vertical.normalize()
            height = .19 + .025 * (leg.i % 2)
            v = max(-1., min(1., (height - circle_center.z) / (radius * vertical.z)))
            folded_pole = vertical * v + horizontal * sqrt(max(0., 1 - v*v))
            # Follow the bend around the circle instead of crossing its centre.
            angle = pole.angle(folded_pole, 0.)
            if pole.cross(folded_pole).dot(direction) < 0: angle = -angle
            bend_sign = 1 if pole.cross(horizontal).dot(direction) >= 0 else -1
            if angle * bend_sign < 0: angle += bend_sign * tau
            pole = Quaternion(direction, angle * fold) @ pole
    knee = circle_center + pole * radius
    q1 = (b - a).rotation_difference(knee - start)
    q2 = (c - b).rotation_difference(foot - knee)
    return q1, q1.inverted() @ q2, start - a, reach


def drive(arm, pose, legs, frame):
    """Write one frame of keys. Returns the largest toe error of the IK solve."""
    bones = arm.pose.bones
    body = quat(*pose.rot)

    def key(name, rotation, location=None, scale=None):
        pb = bones[name]
        pb.rotation_quaternion = rotation
        pb.keyframe_insert('rotation_quaternion', frame=frame)
        if location is not None:
            pb.location = location
            pb.keyframe_insert('location', frame=frame)
        if scale is not None:
            pb.scale = scale
            pb.keyframe_insert('scale', frame=frame)

    key('mantle', body, pose.loc)
    key('brood_sac', quat(*pose.sac), scale=pose.sac_scale)
    follow = Quaternion().slerp(body, pose.skull_follow).inverted() if pose.skull_follow else Quaternion()
    key('skull', follow @ quat(*pose.skull), pose.skull_loc)
    for side in (-1, 1):
        key(f'valve_{side}', quat(0, 0, -side * pose.valve))
        key(f'mandible_{side}', quat(0, 0, side * pose.mandible))
    worst = 0.
    for l in legs:
        start = pose.loc + MANTLE_HEAD + body @ (l.a - MANTLE_HEAD)
        q1, q2, offset, reach = solve_leg(l, start, pose.foot[(l.side, l.i)], pose.fold)
        worst = max(worst, abs(reach - (pose.foot[(l.side, l.i)] - start).length))
        key(l.upper, q1, offset)
        key(l.lower, q2)
    return worst


def author_clip(arm, source, seconds, fps, first_frame=1):
    """Key `source` choreography into the armature's current action, inclusive of t=1."""
    legs = rest_legs()
    count = round(seconds * fps)
    worst = 0.
    for k in range(count + 1):
        worst = max(worst, drive(arm, choreograph(source, k / count, legs), legs, first_frame + k))
    return worst


def _write_glb(path, doc, binary):
    meta = json.dumps(doc, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    binary += b'\0' * (-len(binary) % 4)
    Path(path).write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(meta) + len(binary))
                           + struct.pack('<II', len(meta), 0x4E4F534A) + meta
                           + struct.pack('<II', len(binary), 0x004E4942) + binary)


def stamp_extras(path, extras):
    from common import _read_glb
    doc, binary = _read_glb(path)
    for animation in doc['animations']:
        if animation['name'] in extras:
            animation.setdefault('extras', {}).update(extras[animation['name']])
    _write_glb(path, doc, binary)


def verify_rest(arm, legs):
    """The hard-coded rest table must equal the shipped skeleton's bone heads."""
    expected = {'mantle': MANTLE_HEAD}
    for l in legs:
        expected[l.upper], expected[l.lower] = l.a, l.b
    worst = max((arm.data.bones[n].head_local - v).length for n, v in expected.items())
    assert worst < 2e-3, f'matron.glb rest differs from the authoring table by {worst:.4f} m'
    return worst


def main():
    import sys
    import bpy
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from common import ROOT, ASSETS, import_existing, new_action, export_motion
    arm = import_existing(ASSETS / 'matron.glb')
    for action in list(bpy.data.actions):   # embedded clips share these names
        bpy.data.actions.remove(action)
    legs = rest_legs()
    print('MATRON rest table vs matron.glb: max deviation %.5f m' % verify_rest(arm, legs), flush=True)
    for name, source, seconds in CLIPS:
        new_action(arm, name, seconds, 60)
        worst = author_clip(arm, source, seconds, 60)
        print(f'MATRON {name}: {seconds:.2f}s {round(seconds * 60) + 1} keys, IK reach clamp {worst:.4f} m', flush=True)
    arm.animation_data.action = None
    directory = next((Path(arg.split('=', 1)[1]) for arg in sys.argv if arg.startswith('--out-dir=')),
                     ROOT / 'tools/assets/m10-motion/.build/raw')
    directory.mkdir(parents=True, exist_ok=True)
    output = directory / 'matron-motion.glb'
    export_motion(arm, output, [name for name, _, _ in CLIPS])
    stamp_extras(output, {'walk': {'strideMetres': STRIDE_METRES, 'm10StrideMetres': STRIDE_METRES, 'm10Cycle': 54},
                          'idle': {'m10Cycle': 180}, 'death': {'m10RagdollHandoff': 1.4},
                          **{k: {'m10LungeMetres': .35, 'm10ImpactSeconds': .60 * BITE_PEAK} for k in ('bite', 'brace')},
                          **{k: {'m10Events': {'release': 1.0}} for k in ('attack', 'birth')},
                          **{f'hit-{d}': {'m10Additive': True} for d in ('left', 'right', 'front')},
                          **{f'turn-{d}': {'m10Cycle': 48, 'm10TurnDegrees': 120} for d in ('left', 'right')}})
    print('MATRON strideMetres', STRIDE_METRES, flush=True)


if __name__ == '__main__':
    main()
