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
from math import sin, cos, pi, tau, sqrt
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
CLIPS = [('idle', 'idle', 3.0), ('walk', 'walk', .90), ('bite', 'bite', .60),
         ('attack', 'attack', 1.20), ('death', 'death', 1.40),
         ('birth', 'attack', 1.20), ('brace', 'bite', .60)]
RELEASE = 30 / 36
BITE_WINDUP, BITE_PEAK, BITE_STRIKE = .38, .55, .68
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
        foot={(l.side, l.i): l.c.copy() for l in legs})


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
        p.skull = (-.035 * breath + .02 * sin(tau * 2 * t), -.02 * sway, .12 * sin(tau * t + .5 * sin(tau * 2 * t)))
        p.mandible = .05 * (1 - cos(tau * 3 * t)) / 2 + .03 * sin(pi * 6 * t) ** 2
        for side in (-1, 1):
            u = t * 2 - (0 if side > 0 else 1)     # the two forelegs probe in turn
            if 0 <= u < 1:
                poise = sin(pi * u) ** 2
                foot[(side, 0)] += V((side * .03, -.05, .05)) * poise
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
    elif action == 'bite':
        W, P, S = BITE_WINDUP, BITE_PEAK, BITE_STRIKE
        rear = rise(t, 0, W) * (1 - rise(t, W, P))
        lunge = rise(t, W, P) * (1 - rise(t, S, 1.0))
        flare = rise(t, 0, W) * (1 - rise(t, W, W + .05))
        snap = rise(t, W, W + .05) * (1 - rise(t, S, .80))
        jostle = rise(t, P, .75) * (1 - rise(t, .75, 1.0))
        p.loc = V((0, .20 * rear - .06 * lunge, .14 * rear - .04 * lunge))
        p.rot = (-.24 * rear + .08 * lunge, 0, 0)
        p.skull = (-.28 * rear + .18 * lunge, 0, 0)
        p.skull_loc = V((0, -.04 * lunge, 0))
        p.mandible = .55 * flare - .30 * snap
        p.sac = (.14 * rear - .10 * lunge + .07 * jostle, 0, 0)
        p.sac_scale = (1 + .02 * rear, 1, 1 + .03 * rear)
        p.valve = .06 * rear
        for l in legs:
            s, f = l.side, foot[(l.side, l.i)]
            if l.i == 0:     # foreleg rears high and wide, then slams in
                f += V((s * .20, -.26, .44)) * rear + V((-s * .14, -.12, 0)) * lunge
            elif l.i == 1:
                f += V((s * .08, -.08, .15)) * rear + V((-s * .04, -.06, 0)) * lunge
            else:            # the rear four brace wide
                f.x += s * .14 * (rear + .5 * lunge)
                if l.i == 3: f.y += .05 * rear
    elif action == 'attack':
        if t <= RELEASE:
            load, recoil = sin(pi / 2 * t / RELEASE) ** 2, 0.
        else:
            u = (t - RELEASE) / (1 - RELEASE)
            load, recoil = (1 - u) ** 2, sin(pi * u)
        ripple = sin(tau * 4 * t) * load
        sway = sin(tau * 3 * t) * load
        p.loc = V((.07 * sway, .22 * load - .22 * recoil, -.30 * load + .20 * recoil))
        p.rot = (.42 * load - .34 * recoil, .11 * sway, .08 * sway)
        p.skull = (-.28 * load + .26 * recoil, 0, .08 * sway)
        p.sac = (1.02 * load - .42 * recoil + .20 * ripple, 0, -.14 * sway)
        p.sac_scale = (1 + .32 * load - .16 * recoil + .09 * ripple,
                       1 - .10 * load + .10 * recoil,
                       1 + .32 * load - .16 * recoil + .09 * ripple)
        p.valve = .82 * load + .18 * recoil
        p.mandible = .65 * load + .15 * abs(ripple) - .20 * recoil
        for l in legs:
            s, f = l.side, foot[(l.side, l.i)]
            if l.i == 0:     # forelegs rear high & wide flanking the head
                f += V((s * .34, -.28, .56)) * load + V((0, -.08, .12)) * abs(ripple)
            else:            # middle/rear legs splay wide under the heaving sac
                f.x += s * .28 * load
                if l.i == 1: f.y -= .06 * load
                if l.i == 3: f.y += .10 * load
    elif action == 'death':
        rearing = rise(t, 0, .18)
        collapse = rise(t, .18, .80)
        agony = rearing * (1 - collapse)
        shudder = sin(tau * 9 * t) * agony
        bounce = sin(pi * rise(t, .80, 1.0)) * .03
        p.loc = V((0, .10 * agony - .08 * collapse, .12 * agony - .42 * collapse + bounce))
        p.rot = (-.30 * agony + .08 * collapse + .03 * shudder, .12 * collapse, .05 * collapse + .03 * shudder)
        p.skull = (-.35 * agony + .30 * collapse, 0, .14 * collapse)
        p.skull_loc = V((0, -.06 * collapse, 0))
        p.mandible = .50 * agony + .25 * collapse
        p.sac = (.25 * agony - .10 * collapse, 0, .05 * collapse)
        p.sac_scale = (1 - .04 * collapse, 1, 1 - .05 * collapse)
        p.valve = .20 * agony + .15 * collapse
        for l in legs:
            s, f = l.side, foot[(l.side, l.i)]
            k = rise(t, .17 + .02 * (3 - l.i) + (.01 if s < 0 else 0), .86)
            curl = V((s * (.50 + .03 * l.i), l.a.y + (l.c.y - l.a.y) * .35, .96 + .06 * (l.i % 2)))
            f.x += (curl.x - f.x) * k + s * .12 * sin(pi * k)
            f.y += (curl.y - f.y) * k
            f.z += (curl.z - f.z) * k + .25 * sin(pi * k)
    else:
        raise ValueError(action)
    return p


def solve_leg(leg, start, foot):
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
    if pole.length < 1e-5: pole = V((0, 0, 1)) - direction * direction.z
    knee = start + direction * along + pole.normalized() * sqrt(max(0, l1 * l1 - along * along))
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
        q1, q2, offset, reach = solve_leg(l, start, pose.foot[(l.side, l.i)])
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
    output = ROOT / 'tools/assets/m10-motion/.build/raw/matron-motion.glb'
    export_motion(arm, output, [name for name, _, _ in CLIPS])
    stamp_extras(output, {'walk': {'strideMetres': STRIDE_METRES}})
    print('MATRON strideMetres', STRIDE_METRES, flush=True)


if __name__ == '__main__':
    main()
