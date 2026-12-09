"""Author and bake the marine locomotion set (AAA pass, 2026-12-08).

Run with Blender:
    blender -b -P tools/assets/m10-motion/marine_locomotion.py [-- --clips=m10-run-0,m10-idle]
then package both marine intermediates with `node tools/assets/m10-motion/merge_marine.mjs`.

Everything is authored in runtime metres on an explicit, keyed per-pose model:
  * feet are rigid boots that roll heel->flat->ball about world-fixed pivots on
    the sole plane (source z=0, the true flat sole; the K10 under-boot cone is
    excluded), so a planted boot moves at exactly ground speed;
  * the swing is explicit keyed poses with Hermite tangents and ground-speed
    matched retraction into every touchdown;
  * the pelvis follows a keyed vertical curve (compression in stance, ballistic
    flight), hip yaw/roll/sway, and the chest counter-rotates so the weapon stays
    on the aim; the head is stabilised;
  * the temporary Blender two-bone IK (with pole selection) only solves thigh and
    shin; the ankle is pinned to the shin tip; only original bones ship.

Lanes are game-local: 0=+X forward, 90=right, 180=backwards. Every lane is 32
frames at 60 fps, phase 0 = left-boot touchdown, phase .5 = right-boot touchdown.
Lanes 0/45/90/270/315 are the forward family (hip-turned runs, no crossovers);
lanes 135/180/225 are the controlled backpedal family.

A numeric self-check (per clip: planted-boot slip vs ground speed, minimum sole
height, knee angles at contact / mid-stance / toe-off) is printed to the log.
It is a diagnostic, not a gate.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from bisect import bisect_left
import struct
import subprocess
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[3]
FPS = 60
CYCLE = 32                      # frames per two steps (3.75 steps/s)
NOMINAL_SIM_SPEED = 220.0       # sim units/s; 32 sim units per metre
GROUND_SPEED = NOMINAL_SIM_SPEED / 32    # 6.875 m/s
VPF = GROUND_SPEED / FPS                 # 0.11458 m per frame
STRIDE = GROUND_SPEED * CYCLE / FPS      # 3.667 m per cycle
RUNTIME_HEIGHT = 2.05
EXPECTED_BODY_HEIGHT = 13.5355           # k10-body, stand pose, source units

# Armature space: +X forward, -Y up, -Z right (the importer's Rx(-90)).
UP = Vector((0, -1, 0))
FORWARD = Vector((1, 0, 0))
RIGHT = Vector((0, 0, -1))
D = math.radians


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def smoother(x):
    x = clamp(x)
    return x * x * x * (x * (x * 6 - 15) + 10)


def lerp(a, b, t):
    return a + (b - a) * t


def yawq(heading):
    """Rotation turning FORWARD toward RIGHT by `heading` radians."""
    return Quaternion(UP, -heading)


def pitchq(angle):
    """Positive = nose/toe up (about the lateral axis)."""
    return Quaternion(RIGHT, angle)


def rollq(angle):
    """Positive = top tilts to the right (right hip drops)."""
    return Quaternion(FORWARD, angle)


def hermite(keys, f):
    """keys: [(frame, (values...), (velocities per frame...) | None)].
    Missing tangents use Catmull-Rom finite differences."""
    n = len(keys)
    frames = [k[0] for k in keys]
    vals = [k[1] for k in keys]
    width = len(vals[0])
    tangents = []
    for i, key in enumerate(keys):
        if key[2] is not None:
            tangents.append(key[2])
            continue
        a, b = max(0, i - 1), min(n - 1, i + 1)
        dt = frames[b] - frames[a]
        tangents.append(tuple((vals[b][k] - vals[a][k]) / dt for k in range(width)))
    if f <= frames[0]:
        return tuple(vals[0][k] + tangents[0][k] * (f - frames[0]) for k in range(width))
    if f >= frames[-1]:
        return tuple(vals[-1][k] + tangents[-1][k] * (f - frames[-1]) for k in range(width))
    i = max(j for j in range(n - 1) if frames[j] <= f)
    t0, t1 = frames[i], frames[i + 1]
    span = t1 - t0
    u = (f - t0) / span
    h00 = 2 * u ** 3 - 3 * u ** 2 + 1
    h10 = u ** 3 - 2 * u ** 2 + u
    h01 = -2 * u ** 3 + 3 * u ** 2
    h11 = u ** 3 - u ** 2
    return tuple(h00 * vals[i][k] + h10 * span * tangents[i][k] + h01 * vals[i + 1][k]
                 + h11 * span * tangents[i + 1][k] for k in range(width))


# ---------------------------------------------------------------------------
# Gait families. Positions are metres of the boot's sole centre in the lane's
# travel frame (along = + in the travel direction, relative to the root);
# h = lift of the rolling pivot (heel when toe-up, ball when heel-up);
# pitch in degrees (+ toe up). Frames are local to one boot: contact starts at 0.
# ---------------------------------------------------------------------------
class Family:
    def __init__(self, name, contact, touch_along, contact_pitch, swing, pelvis, bounce_g):
        self.name = name
        self.contact = contact                  # frames in contact
        self.touch_along = touch_along          # sole centre along at touchdown
        self.contact_pitch = contact_pitch      # f -> degrees, f in [0, contact]
        self.swing = swing                      # [(frame, along, h, pitch)] strictly inside the swing
        self.pelvis = pelvis                    # [(frame, height m, vel m/f|None)] for frames 0..contact
        self.bounce_g = bounce_g                # stylised flight gravity, m/frame^2

    def contact_along(self, f):
        return self.touch_along - VPF * f

    def pitch_rate(self, f, e=1e-3):
        return (self.contact_pitch(f + e) - self.contact_pitch(f - e)) / (2 * e)

    def foot(self, f):
        """(along, h, pitch_deg) of one boot at local frame f in [0, CYCLE)."""
        f %= CYCLE
        c = self.contact
        if f <= c:
            return self.contact_along(f), 0.0, self.contact_pitch(f)
        keys = [(c, (self.contact_along(c), 0.0, self.contact_pitch(c)),
                 (-VPF, 0.0, self.pitch_rate(c - 1e-3)))]
        keys += [(k[0], k[1:], None) for k in self.swing]
        keys.append((CYCLE, (self.touch_along, 0.0, self.contact_pitch(0)),
                     (-VPF, -0.004, self.pitch_rate(1e-3))))
        return hermite(keys, f)

    def pelvis_height(self, f):
        """Hip-joint centre height above the deck, half-cycle periodic (16 frames)."""
        f %= CYCLE / 2
        c = self.contact
        end = self.pelvis[-1]
        start = self.pelvis[0]
        if f <= c:
            return hermite([(k[0], (k[1],), None if k[2] is None else (k[2],)) for k in self.pelvis], f)[0]
        # Ballistic flight from toe-off (end) to the next touchdown (start + 16).
        t = f - c
        span = CYCLE / 2 - c
        g = self.bounce_g
        v0 = (start[1] - end[1] + .5 * g * span * span) / span
        return end[1] + v0 * t - .5 * g * t * t

    def flight_velocities(self):
        c = self.contact
        span = CYCLE / 2 - c
        g = self.bounce_g
        v0 = (self.pelvis[0][1] - self.pelvis[-1][1] + .5 * g * span * span) / span
        return v0, v0 - g * span


def fwd_contact_pitch(f):
    # Heel strike 10deg toe-up slapping flat by f2.5; flat; heel peel to 30deg.
    if f < 2.5:
        return 10.0 * (1 - smooth(f / 2.5))
    return -30.0 * smooth((f - 3.5) / 4.5)


def back_contact_pitch(f):
    # Ball touchdown with the heel 12deg up, heel lowers by f2.5, flat toe-off.
    if f < 2.5:
        return -12.0 * (1 - smooth(f / 2.5))
    return 0.0


FWD = Family(
    'forward', 8, .40, fwd_contact_pitch,
    swing=[
        (10, -.575, .035, -44),
        (12, -.510, .130, -55),
        (14, -.310, .235, -58),
        (16, -.165, .255, -49),
        (18, .018, .262, -36),
        (22, .365, .220, -10),
        (25, .555, .164, 3),
        (27, .613, .122, 8),
        (29, .590, .077, 10),
        (31, .503, .022, 10),
    ],
    pelvis=[(0, 1.113, None), (4, 1.078, 0.0), (8, 1.126, None)],
    bounce_g=.0030)

BACK = Family(
    'backpedal', 8, .35, back_contact_pitch,
    swing=[
        (10, -.518, .072, 5),
        (11, -.465, .112, 6),
        (13, -.331, .155, 1),
        (16, -.064, .170, -7),
        (20, .212, .141, -15),
        (24, .388, .099, -16),
        (28, .473, .061, -14),
        (30, .457, .036, -12),
        (31, .430, .018, -12),
    ],
    pelvis=[(0, 1.103, None), (4, 1.079, 0.0), (8, 1.084, None)],
    bounce_g=.0020)


def _finish_pelvis(family):
    # Tangents at touchdown/toe-off continue the ballistic flight.
    up, down = family.flight_velocities()
    k = family.pelvis
    family.pelvis = [(k[0][0], k[0][1], down)] + k[1:-1] + [(k[-1][0], k[-1][1], up)]


_finish_pelvis(FWD)
_finish_pelvis(BACK)

# Lane design: pelvis heading (deg, + right), family, half track width (m),
# chest lean forward/right (deg), pelvis anterior tilt (deg), foot heading mix.
LANES = {
    0:   dict(family=FWD, pelvis=0, track=.095, lean_f=12, lean_r=0, tilt=6, feet=.0),
    45:  dict(family=FWD, pelvis=30, track=.105, lean_f=10, lean_r=4, tilt=5, feet=.55),
    90:  dict(family=FWD, pelvis=55, track=.120, lean_f=5, lean_r=8, tilt=4, feet=.60),
    135: dict(family=BACK, pelvis=-38, track=.115, lean_f=3, lean_r=3, tilt=2, feet=.50),
    180: dict(family=BACK, pelvis=0, track=.105, lean_f=3, lean_r=0, tilt=2, feet=.0),
    225: dict(family=BACK, pelvis=38, track=.115, lean_f=3, lean_r=-3, tilt=2, feet=.50),
    270: dict(family=FWD, pelvis=-55, track=.120, lean_f=5, lean_r=-8, tilt=4, feet=.60),
    315: dict(family=FWD, pelvis=-30, track=.105, lean_f=10, lean_r=-4, tilt=5, feet=.55),
}
SIDES = {'L': 1.0, 'R': -1.0}           # + = left
OFFSET = {'L': 0.0, 'R': .5}

# Idle combat stance (root frame metres: fwd, right). Gun side (R) is the rear foot.
IDLE_FRAMES = 144
IDLE = dict(L=(.155, -.175, D(-12)), R=(-.155, .185, D(25)), pelvis_height=1.122, blade=D(20))
# Per-rig stance deltas (width, stride per boot, metres), half of the former
# runtime stanceFeet corrections so the kit silhouettes keep their character.
RIG_STANCE = {'pyro': (.030, .040), 'cryo': (-.015, .010), 'arc': (.010, -.025), 'breacher': (.025, .035)}


def heading_vec(psi):
    return (math.cos(psi), math.sin(psi))


def left_of(psi):
    return (math.sin(psi), -math.cos(psi))


class State:
    """Everything that defines a pose, as blendable scalars (root frame, metres/radians)."""
    FIELDS = ('px', 'py', 'pz', 'pyaw', 'proll', 'ptilt',
              'cyaw', 'clean_f', 'clean_r', 'croll',
              'hyaw', 'hpitch', 'shp', 'shb', 'landing')
    FOOT = ('x', 'y', 'h', 'pitch', 'yaw', 'knee')

    def __init__(self, **kw):
        for k in self.FIELDS:
            setattr(self, k, kw.get(k, 0.0))
        self.feet = {s: dict(kw.get(s, {})) for s in 'LR'}

    def copy(self):
        s = State(**{k: getattr(self, k) for k in self.FIELDS})
        s.feet = {k: dict(v) for k, v in self.feet.items()}
        return s

    def blend(self, other, t, feet=True):
        out = self.copy()
        for k in self.FIELDS:
            setattr(out, k, lerp(getattr(self, k), getattr(other, k), t))
        if feet:
            for s in 'LR':
                for k in self.FOOT:
                    out.feet[s][k] = lerp(self.feet[s][k], other.feet[s][k], t)
        return out


# ---------------------------------------------------------------------------
# Pose generators (pure functions of time; no Blender access)
# ---------------------------------------------------------------------------
def lane_axes(lane):
    d = D((lane + 180) % 360 - 180)
    t = heading_vec(d)
    cfg = LANES[lane]
    pel = D(cfg['pelvis'])
    left = left_of(pel)
    dot = left[0] * t[0] + left[1] * t[1]
    m = (left[0] - dot * t[0], left[1] - dot * t[1])
    n = math.hypot(*m)
    m = (m[0] / n, m[1] / n)
    if cfg['family'] is FWD:
        foot = pel + cfg['feet'] * (d - pel)
    else:
        back = d - math.pi
        while back - pel > math.pi: back -= 2 * math.pi
        while back - pel < -math.pi: back += 2 * math.pi
        foot = pel + cfg['feet'] * (back - pel)
    return t, m, pel, foot


def cycle_state(lane, phase):
    cfg = LANES[lane]
    fam = cfg['family']
    t, m, pel, foot_heading = lane_axes(lane)
    fwd = fam is FWD
    phase %= 1.0
    s = State()
    for side, sign in SIDES.items():
        f = ((phase - OFFSET[side]) % 1.0) * CYCLE
        along, h, pitch = fam.foot(f)
        # The tracks pass through the anatomical hip in the direction of
        # travel. A turned pelvis staggers the inside and outside contact.
        hip_axis = left_of(pel)
        hip_along = .145 * (hip_axis[0] * t[0] + hip_axis[1] * t[1])
        along += sign * hip_along - (.039 if fwd else .011)
        lateral = sign * cfg['track']
        if f > fam.contact:
            # Swing boot tucks slightly under the hip as it passes.
            u = (f - fam.contact) / (CYCLE - fam.contact)
            lateral -= sign * .018 * math.sin(math.pi * u)
        toe_out = -sign * D(4 if fwd else 6)
        s.feet[side] = dict(x=t[0] * along + m[0] * lateral, y=t[1] * along + m[1] * lateral,
                            h=h, pitch=D(pitch), yaw=foot_heading + toe_out,
                            knee=foot_heading + toe_out * .5)
    gf = phase * CYCLE
    height = fam.pelvis_height(gf)
    mean = sum(fam.pelvis_height(i) for i in range(16)) / 16
    lagged = fam.pelvis_height(gf - 2) - mean
    swing_sign = 1 if fwd else -1
    yaw_osc = -swing_sign * D(8 if fwd else 6) * math.cos(2 * math.pi * (phase - .14))
    roll = D(4 if fwd else 3) * math.cos(2 * math.pi * (phase - .125))
    sway = .02 * math.cos(2 * math.pi * (phase - .125))
    left_p = left_of(pel)
    surge = -.010 * math.sin(4 * math.pi * (phase - .02))
    if not fwd:
        # Move the hips over the pushing forefoot before the backward flight.
        surge -= .065 * math.sin(math.pi * gf / 16) ** 2
    s.px = t[0] * surge + left_p[0] * sway
    s.py = t[1] * surge + left_p[1] * sway
    s.pz = height - .005 * math.cos(2 * math.pi * (phase - .125))
    s.pyaw = pel + yaw_osc
    s.proll = roll
    s.ptilt = D(cfg['tilt'])
    # Counter the advancing hip; let the loaded shoulder arrive two keys
    # after contact. The neck absorbs most of the twist for a stable sight.
    s.landing = math.cos(2 * math.pi * (phase - 2/CYCLE)) * (1 if fwd else .72)
    s.cyaw = -.70 * yaw_osc
    s.clean_f = D(cfg['lean_f']) - D(2.0) * lagged / .035
    s.clean_r = D(cfg['lean_r'])
    s.croll = D(3.8) * s.landing
    s.hyaw = .18 * s.cyaw
    s.hpitch = D(.5) * lagged / .022
    s.shp = .70 * D(cfg['lean_f']) + D(.9) * math.cos(4 * math.pi * (phase - 3/CYCLE))
    s.shb = .015 * math.cos(4 * math.pi * (phase - 15/CYCLE))
    return s


def idle_state(k, rig=None):
    phase = (k % IDLE_FRAMES) / IDLE_FRAMES
    breath = math.sin(2 * math.pi * phase)              # one breath per loop
    shift = math.cos(2 * math.pi * phase)               # one weight shift per loop
    s = State()
    dw, ds = RIG_STANCE.get(rig, (0.0, 0.0))
    for side in 'LR':
        x, y, yaw = IDLE[side]
        if side == 'L':
            x, y = x + ds, y - dw
        else:
            x, y = x - ds, y + dw
        s.feet[side] = dict(x=x, y=y, h=0.0, pitch=0.0, yaw=yaw, knee=yaw * .6 + D(4))
    # 60/40 on the rear (gun-side) boot, swaying +-1 cm once per loop.
    s.px = -.012 + .004 * shift
    s.py = .016 + .010 * shift
    s.pz = IDLE['pelvis_height'] + .005 * breath - .003 * (1 - shift) * .5
    s.pyaw = IDLE['blade'] + D(1.2) * shift
    s.proll = D(1.2) * shift
    s.ptilt = D(4)
    s.cyaw = D(.8) * math.sin(2 * math.pi * phase + .6)
    s.clean_f = D(3) - D(1.2) * breath
    s.clean_r = -D(.6) * shift
    s.croll = -D(.8) * shift
    s.hyaw = D(3.0) * math.sin(2 * math.pi * phase + 1.1) + D(1.0) * math.sin(2 * math.pi * 3 * phase)
    s.hpitch = D(.8) * math.sin(2 * math.pi * phase + 2.3) + D(.4) * breath
    s.shp = D(1.0) + D(.6) * breath
    s.shb = .003 * breath
    return s


def state_rate(fn, t, e=.02):
    a, b = fn(t - e), fn(t + e)
    out = {}
    for k in State.FIELDS:
        out[k] = (getattr(b, k) - getattr(a, k)) / (2 * e)
    for s in 'LR':
        for k in State.FOOT:
            out[s + k] = (b.feet[s][k] - a.feet[s][k]) / (2 * e)
    return out


# ---------------------------------------------------------------------------
# Transitions
# ---------------------------------------------------------------------------
START_FRAMES = 12


def start_plan(lane):
    """Pick the boot that is already ahead along the travel axis: it is the first
    stance boot, world-locked from frame 0; the other boot peels and swings."""
    cfg = LANES[lane]
    fam = cfg['family']
    t, *_ = lane_axes(lane)
    idle = idle_state(0)
    along = {s: idle.feet[s]['x'] * t[0] + idle.feet[s]['y'] * t[1] for s in 'LR'}
    planted = max('LR', key=lambda s: along[s])
    c0 = clamp((fam.touch_along - along[planted]) / VPF, 0.0, fam.contact - 3.0)
    c0 = round(c0)
    phase0 = (OFFSET[planted] + c0 / CYCLE) % 1.0
    return planted, c0, phase0


def start_state(lane, f):
    cfg = LANES[lane]
    fam = cfg['family']
    t, *_ = lane_axes(lane)
    planted, c0, phase0 = start_plan(lane)
    free = 'R' if planted == 'L' else 'L'
    E = START_FRAMES
    idle0 = idle_state(0)
    run = cycle_state(lane, phase0 + f / CYCLE)
    if f >= E - 1:
        return run
    w = smoother(f / 9.0)
    s = idle0.blend(run, w, feet=False)
    # Lean into the run: extra pitch and a forward/down load by f4.
    bell = math.sin(math.pi / 2 * clamp(f / 4)) if f <= 4 else 1 - smoother((f - 4) / (E - 4))
    s.clean_f += D(8) * bell * (1 if fam is FWD else .3)
    s.px += t[0] * .05 * bell
    s.py += t[1] * .05 * bell
    s.pz -= .025 * bell
    # Planted boot: world-locked (moves back at ground speed in the root frame)
    # until the cycle peels it, then eases onto the cycle path.
    p0 = dict(idle0.feet[planted])
    toe_off = fam.contact - c0
    cyc = lambda ff: cycle_state(lane, phase0 + ff / CYCLE).feet[planted]

    def locked(ff):
        foot = dict(p0)
        foot['x'] = p0['x'] - t[0] * VPF * ff
        foot['y'] = p0['y'] - t[1] * VPF * ff
        cf = cyc(ff)
        foot['pitch'] = min(0.0, cf['pitch']) if fam is FWD else 0.0
        foot['h'] = 0.0
        return foot
    if f <= toe_off:
        s.feet[planted] = locked(f)
    else:
        at = locked(toe_off)
        ref = cyc(toe_off)
        decay = 1 - smoother((f - toe_off) / (E - toe_off))
        cur = cyc(f)
        s.feet[planted] = {k: cur[k] + (at[k] - ref[k]) * decay if k in ('x', 'y', 'yaw', 'knee') else cur[k]
                           for k in State.FOOT}
    # Free boot: heel-first peel (ball pivot world-locked for 2 frames), then an
    # explicit swing that lands on the cycle path with the cycle's velocity.
    q0 = idle0.feet[free]
    peel = 2.0
    end = cycle_state(lane, phase0 + E / CYCLE).feet[free]
    rate = state_rate(lambda ff: cycle_state(lane, phase0 + ff / CYCLE), E)
    px = q0['x'] - t[0] * VPF * peel
    py = q0['y'] - t[1] * VPF * peel
    mid = (peel + E) / 2
    mx, my = (px + end['x']) / 2, (py + end['y']) / 2
    mh = max(.16, end['h'] + .08)
    keys = [
        (0, (q0['x'], q0['y'], 0.0, 0.0), (-t[0] * VPF, -t[1] * VPF, 0.0, 0.0)),
        (peel, (px, py, 0.0, D(-24)), (-t[0] * VPF * .6, -t[1] * VPF * .6, .02, D(-6))),
        (mid, (mx, my, mh, D(-40) if fam is FWD else D(4)), None),
        (E, (end['x'], end['y'], end['h'], end['pitch']),
         (rate[free + 'x'], rate[free + 'y'], rate[free + 'h'], rate[free + 'pitch'])),
    ]
    x, y, h, pitch = hermite(keys, min(f, E))
    if f > E:
        cur = cycle_state(lane, phase0 + f / CYCLE).feet[free]
        x, y, h, pitch = cur['x'], cur['y'], cur['h'], cur['pitch']
    if f <= peel:
        x, y = q0['x'] - t[0] * VPF * f, q0['y'] - t[1] * VPF * f
        h = 0.0
        pitch = D(-24) * smooth((f - 1) / (peel - 1))
    w2 = smoother(f / E)
    s.feet[free] = dict(x=x, y=y, h=max(0.0, h), pitch=pitch,
                        yaw=lerp(q0['yaw'], end['yaw'], smoother((f-peel)/(E-peel))), knee=lerp(q0['knee'], end['knee'], w2))
    return s


STOP_FRAMES = 20


def stop_state(lane, first, f, rig=None):
    """`first` boot touches down at frame 0 (entry = its touchdown phase) and
    stays world-locked as the brake; the other boot lands on its idle spot; the
    brake boot then draws/drops back onto its own idle spot. Ends on idle f0."""
    cfg = LANES[lane]
    fam = cfg['family']
    t, *_ = lane_axes(lane)
    other = 'R' if first == 'L' else 'L'
    entry = OFFSET[first]
    E = STOP_FRAMES
    run0 = cycle_state(lane, entry)
    idle = idle_state(0, rig)
    idle_end = idle
    # Pelvis/torso: momentum carries forward and down, rocks back with a small
    # overshoot, settles exactly on idle frame 0.
    w = smoother(clamp((f - 2) / (E - 4)))
    s = run0.blend(idle, w, feet=False)
    carry = (1 - math.exp(-f / 2.2)) * (1 - smooth((f - 4) / 11)) * .085
    back = math.sin(math.pi * clamp((f - 9) / 8)) * -.012
    s.px += t[0] * (carry + back)
    s.py += t[1] * (carry + back)
    dip = math.sin(math.pi * clamp(f / 13)) ** 1.5 * .045
    rebound = math.sin(math.pi * clamp((f - 11) / 7)) * .008
    s.pz += -dip + rebound
    brake = math.sin(math.pi * clamp((f - 1) / 12))
    s.clean_f -= D(9) * brake * (1 if fam is FWD else .4)
    s.proll += D(3) * brake * (1 if first == 'L' else -1) * .5
    if f >= E:
        s = idle_end.copy()
    # Brake boot: world-locked heel->flat roll, then a short draw step to idle.
    b0 = run0.feet[first]
    lift_at, land_at = 10.0, 17.0
    if f <= lift_at:
        foot = dict(b0)
        foot['pitch'] = D(fam.contact_pitch(min(f, 4.0))) if fam is FWD else D(fam.contact_pitch(min(f, 2.5)))
        if fam is FWD and f > 4.0:
            foot['pitch'] = 0.0
        s.feet[first] = foot
    else:
        tgt = idle.feet[first]
        u = (f - lift_at) / (land_at - lift_at)
        keys = [(lift_at, (b0['x'], b0['y'], 0.0), (0, 0, .012)),
                ((lift_at + land_at) / 2, ((b0['x'] + tgt['x']) / 2, (b0['y'] + tgt['y']) / 2, .055), None),
                (land_at, (tgt['x'], tgt['y'], 0.0), (0, 0, -.006))]
        x, y, h = hermite(keys, min(f, land_at))
        pitch = D(-14) * math.sin(math.pi * clamp(u)) * (1 if (tgt['x'] - b0['x']) * t[0] + (tgt['y'] - b0['y']) * t[1] > 0 else -.6)
        w3 = smoother(u)
        s.feet[first] = dict(x=x, y=y, h=max(0.0, h) if f < land_at else 0.0, pitch=pitch if f < land_at else 0.0,
                             yaw=lerp(b0['yaw'], tgt['yaw'], w3), knee=lerp(b0['knee'], tgt['knee'], w3))
    # Other boot: continues its swing from the cycle state and lands on idle.
    o0 = run0.feet[other]
    rate = state_rate(lambda ff: cycle_state(lane, entry + ff / CYCLE), 0)
    tgt = idle.feet[other]
    land = 8.0
    mid_h = max(.10, o0['h'] * .55)
    keys = [(0, (o0['x'], o0['y'], o0['h'], o0['pitch']),
             (rate[other + 'x'] * .55, rate[other + 'y'] * .55, rate[other + 'h'] * .5, rate[other + 'pitch'] * .5)),
            (4.5, ((o0['x'] * .35 + tgt['x'] * .65), (o0['y'] * .35 + tgt['y'] * .65), mid_h, D(-8)), None),
            (land, (tgt['x'], tgt['y'], 0.0, 0.0), (0, 0, -.006, 0))]
    if f < land:
        x, y, h, pitch = hermite(keys, f)
        w4 = smoother(f / land)
        s.feet[other] = dict(x=x, y=y, h=max(0.0, h), pitch=pitch,
                             yaw=lerp(o0['yaw'], tgt['yaw'], w4), knee=lerp(o0['knee'], tgt['knee'], w4))
    else:
        s.feet[other] = dict(tgt)
    if f >= E:
        s.feet = {k: dict(v) for k, v in idle_end.feet.items()}
    return s


REVERSAL_FRAMES = 16


def reversal_state(lane, f):
    """Direction flips 180deg at full speed. The old lane's left boot has just
    touched down: it is world-locked as the braking/pushing boot until the new
    cycle peels it, the pelvis loads down and the torso pitches into the new
    direction, and everything eases onto the new cycle."""
    old = (lane + 180) % 360
    t_new, *_ = lane_axes(lane)
    fam = LANES[lane]['family']
    E = REVERSAL_FRAMES
    old0 = cycle_state(old, 0.0)
    # New-cycle phase where the left boot sits closest to its old touchdown spot.
    best = min(range(CYCLE), key=lambda i: (cycle_state(lane, i / CYCLE).feet['L']['x'] - old0.feet['L']['x']) ** 2
               + (cycle_state(lane, i / CYCLE).feet['L']['y'] - old0.feet['L']['y']) ** 2
               + (0 if cycle_state(lane, i / CYCLE).feet['L']['h'] == 0 else 1))
    phase0 = best / CYCLE
    new = cycle_state(lane, phase0 + f / CYCLE)
    new0 = cycle_state(lane, phase0)
    decay = 1 - smoother(f / E)
    s = new.copy()
    for k in State.FIELDS:
        setattr(s, k, getattr(new, k) + (getattr(old0, k) - getattr(new0, k)) * decay)
    bell = math.sin(math.pi * clamp(f / (E * .8)))
    s.pz -= .045 * bell
    s.clean_f += D(10) * bell * (1 if fam is FWD else .4)
    for side in 'LR':
        cur, a, b = new.feet[side], old0.feet[side], new0.feet[side]
        local = ((phase0 - OFFSET[side]) % 1) * CYCLE
        lift = max(0, fam.contact - local)
        land = min(E, CYCLE - local)
        handoff = 1 - smoother((f - lift) / max(1, land - lift))
        # Constant offsets during support preserve velocity and yaw. All
        # footpath / heading differences disappear while the boot is airborne.
        s.feet[side] = {k: cur[k] + (a[k] - b[k]) * handoff for k in State.FOOT}
        s.feet[side]['h'] = max(0, s.feet[side]['h'])
    return s, phase0


TURN_FRAMES = {90: 24, 180: 32}


def turn_state(direction, degrees, f):
    """Turn in place from the idle stance. Lower body (pelvis + boots) rotates by
    `degrees` toward `direction` (+1 right) about the pivot boot; the chest keeps
    following the pelvis (the runtime aim twist re-targets it)."""
    E = TURN_FRAMES[degrees]
    total = D(degrees) * direction
    idle = idle_state(0)
    pivot = 'R' if direction > 0 else 'L'
    lead = 'L' if pivot == 'R' else 'R'
    if degrees == 90:
        yaw_keys = [(0, (0.0,), (0.0,)), (4, (D(8) / 90 * degrees,), None), (12, (D(60),), None),
                    (20, (D(86),), None), (24, (D(90),), (0.0,))]
        lead_lift, lead_land, trail_lift, trail_land = 4, 12, 12, 20
    else:
        yaw_keys = [(0, (0.0,), (0.0,)), (5, (D(10),), None), (14, (D(100),), None),
                    (22, (D(158),), None), (28, (D(180),), (0.0,)), (32, (D(180),), (0.0,))]
        lead_lift, lead_land, trail_lift, trail_land = 4, 17, 12, 27
    yaw = hermite(yaw_keys, f)[0] * direction
    rot = lambda x, y, a: (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a))
    s = idle.copy()
    root_yaw = total * smooth(f / E)
    s.pyaw = idle.pyaw + yaw - root_yaw
    s.cyaw = idle.cyaw
    s.hyaw = idle.hyaw
    px, py = rot(idle.px, idle.py, yaw)
    toward = idle.feet[pivot]
    load = math.sin(math.pi * clamp(f / E))
    s.px = px + (toward['x'] - px) * .10 * load
    s.py = py + (toward['y'] - py) * .10 * load
    settle = math.sin(math.pi * clamp((f - (E - 4)) / 4))
    s.px, s.py = rot(s.px, s.py, -root_yaw)
    s.pz = idle.pz - .012 * load - .008 * settle
    for side in 'LR':
        x0, y0 = idle.feet[side]['x'], idle.feet[side]['y']
        if side == lead:
            lift, land, height = lead_lift, lead_land, .06
        else:
            lift, land, height = trail_lift, trail_land, .04
        u = clamp((f - lift) / (land - lift))
        a = total * smoother(u)
        x, y = rot(x0, y0, a)
        foot = dict(idle.feet[side])
        foot['x'], foot['y'] = rot(x, y, -root_yaw)
        foot['h'] = height * math.sin(math.pi * u) ** 1.2
        foot['yaw'] = idle.feet[side]['yaw'] + a - root_yaw
        foot['knee'] = idle.feet[side]['knee'] + a - root_yaw
        foot['pitch'] = D(-6) * math.sin(math.pi * u)
        s.feet[side] = foot
    # The graph supplies root_yaw in play. The planted foot stays fixed in world space.
    return s


# ---------------------------------------------------------------------------
# Blender rig
# ---------------------------------------------------------------------------
class Rig:
    def __init__(self, common, source):
        self.arm = common.import_existing(source)
        self.base = common.source_pose(self.arm, 'stand', upper='shotgun_delta', upper_root='ribs')
        arm = self.arm
        bpy.context.view_layer.update()
        self.stand = {b.name: b.matrix.copy() for b in arm.pose.bones}
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in arm.pose.bones}
        self.order = [b.name for b in sorted(arm.pose.bones, key=lambda b: len(b.parent_recursive))]
        # Calibrate against the skinned body only (never the importer's Icosphere,
        # the rig kits or the low LOD): this is what models.ts rig() fits to 2.05 m.
        body = bpy.data.objects['k10-body']
        dg = bpy.context.evaluated_depsgraph_get()
        ev = body.evaluated_get(dg)
        mesh = ev.to_mesh()
        inv = arm.matrix_world.inverted()
        world = [ev.matrix_world @ v.co for v in mesh.vertices]
        groups = {g.index: g.name for g in body.vertex_groups}
        weights = [{groups[g.group]: g.weight for g in v.groups} for v in mesh.vertices]
        ev.to_mesh_clear()
        zs = [p.z for p in world]
        self.body_height = max(zs) - min(zs)
        self.mesh_min = min(zs)
        if abs(self.body_height - EXPECTED_BODY_HEIGHT) > 2e-3:
            print('M10 WARNING body height', self.body_height, 'expected', EXPECTED_BODY_HEIGHT, flush=True)
        self.M = self.body_height / RUNTIME_HEIGHT          # source units per metre
        # Thigh-head centre (pelvis pivot) and the stand pelvis heading.
        tl, tr = self.stand['thigh.L'].translation, self.stand['thigh.R'].translation
        self.pc = (tl + tr) / 2
        v = tl - tr
        self.stand_blade = math.atan2(v.x, v.z)
        self.leg = {}
        for side in 'LR':
            thigh = arm.pose.bones['thigh.' + side]
            shin = arm.pose.bones['shin.' + side]
            self.leg[side] = thigh.length + shin.length
        self.feet = {side: self._foot_geometry(side, world, weights, inv) for side in 'LR'}
        # Weapon grips are additive against m10-ready-shotgun. Use that
        # exact neutral arm chain beneath them, including its solved wrists.
        # Calibration above still uses the original full-height skinned body.
        from marine_actions import ActionAuthor, ready
        author = ActionAuthor(arm)
        reference = ready('shotgun')
        neutral = author.ready_channels(reference)
        author.apply_body(reference, neutral)
        author.pose_arms(reference, neutral, author.world('ribs'))
        bpy.context.view_layer.update()
        for side in 'LR':
            shoulder = arm.pose.bones['shoulder.' + side]
            for bone in (shoulder, *shoulder.children_recursive):
                self.base[bone.name] = bone.matrix_basis.copy()
        common.apply_pose(arm, self.base)
        self.stand = {b.name: b.matrix.copy() for b in arm.pose.bones}
        for obj in bpy.context.scene.objects:
            if obj.type == 'MESH':
                obj.hide_viewport = True
        self._ik()
        self.clamps = 0

    def V(self, fwd, right, up):
        return Vector((fwd * self.M, -up * self.M, -right * self.M))

    def _foot_geometry(self, side, world, weights, inv):
        ma = self.stand['ankle.' + side]
        pts = []
        for p, w in zip(world, weights):
            if w.get('foot.' + side, 0) > .5 and p.z > -.03:     # exclude the under-boot cone
                pts.append(inv @ p)
        heights = sorted(-p.y for p in pts)
        floor = heights[int(len(heights) * .02)]
        sole = [p for p in pts if -p.y < floor + .12]
        # Level the sole plane (least squares height = a x + b z + c).
        n = len(sole)
        sx = sum(p.x for p in sole) / n; sz = sum(p.z for p in sole) / n; sh = sum(-p.y for p in sole) / n
        cxx = sum((p.x - sx) ** 2 for p in sole); czz = sum((p.z - sz) ** 2 for p in sole)
        cxz = sum((p.x - sx) * (p.z - sz) for p in sole)
        cxh = sum((p.x - sx) * (-p.y - sh) for p in sole); czh = sum((p.z - sz) * (-p.y - sh) for p in sole)
        det = cxx * czz - cxz * cxz
        a = (cxh * czz - czh * cxz) / det
        b = (czh * cxx - cxh * cxz) / det
        normal = Vector((-a, -1, -b)).normalized()
        level = normal.rotation_difference(UP)
        # Heading: principal axis of the levelled sole, pointing heel -> toe.
        lv = [level @ (p - ma.translation) for p in sole]
        mx = sum(p.x for p in lv) / n; mz = sum(p.z for p in lv) / n
        xx = sum((p.x - mx) ** 2 for p in lv); zz = sum((p.z - mz) ** 2 for p in lv)
        xz = sum((p.x - mx) * (p.z - mz) for p in lv)
        ang = .5 * math.atan2(2 * xz, xx - zz)
        axis = Vector((math.cos(ang), 0, math.sin(ang)))
        shin_tip = level @ (self.arm.pose.bones['shin.' + side].tail - ma.translation)
        tip_proj = (shin_tip - Vector((mx, 0, mz))).dot(axis)
        # The ankle joint sits over the rear half of the boot.
        if tip_proj > 0:
            axis = -axis
        heading = math.atan2(-axis.z, axis.x)
        neutral = yawq(-heading) @ level
        rot_stand = ma.to_quaternion()
        N = neutral @ rot_stand
        # Neutral-frame offsets from the ankle bone head.
        allp = [neutral @ (p - ma.translation) for p in pts]
        sole_y = sorted(p.y for p in allp)[int(len(allp) * .995)]      # y down: largest = lowest
        soleN = [p for p in allp if p.y > sole_y - .12]
        cx = sum(p.x for p in soleN) / len(soleN); cz = sum(p.z for p in soleN) / len(soleN)
        C = Vector((cx, sole_y, cz))
        # Support envelope of the rigid outsole. At any boot pitch its deepest
        # point touches the floor. Integrating its depth over pitch gives the
        # horizontal travel of a rolling boot whose contact patch is stationary.
        # Only vertices on the lower convex hull can contribute to the envelope.
        hull = []
        for x, y in sorted(set((p.x - cx, p.y - sole_y) for p in allp)):
            while len(hull) >= 2:
                (ax, ay), (bx, by) = hull[-2:]
                if (bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0:
                    break
                hull.pop()
            hull.append((x, y))
        def depth(pitch):
            sn, cs = math.sin(pitch), math.cos(pitch)
            return max(y * cs - x * sn for x, y in hull)
        step = D(.25)
        angles = [i * step for i in range(-360, 361)]
        depths = [depth(a) for a in angles]
        rolls = [0.0]
        for lo, hi in zip(depths, depths[1:]):
            rolls.append(rolls[-1] - step * (lo + hi) / 2)
        zero = rolls[360]
        inv_ma = ma.inverted()
        geom = dict(N=N, A0=-C, tip_local=inv_ma @ self.arm.pose.bones['shin.' + side].tail,
                    scale=ma.to_scale(), sample=[inv_ma @ p for p in pts],
                    radius=max((p - ma.translation).length for p in pts) / self.M,
                    angles=angles, rolls=[v - zero for v in rolls], depth=depth)
        print(f'M10 foot {side}: heading {math.degrees(heading):.1f}deg, '
              f'{len(soleN)} sole vertices, {len(hull)} support hull points', flush=True)
        return geom

    def _ik(self):
        arm = self.arm
        self.targets, self.poles, self.constraints = {}, {}, []
        for side in 'LR':
            shin = arm.pose.bones['shin.' + side]
            target = bpy.data.objects.new('M10_foot_IK.' + side, None)
            pole = bpy.data.objects.new('M10_knee_pole.' + side, None)
            bpy.context.collection.objects.link(target)
            bpy.context.collection.objects.link(pole)
            target.location = arm.matrix_world @ shin.tail
            pole.location = arm.matrix_world @ (shin.head + FORWARD * 6)
            c = shin.constraints.new('IK')
            c.name = 'M10 planted foot solve'
            c.target = target
            c.pole_target = pole
            c.chain_count = 2
            c.use_stretch = False
            c.iterations = 200
            knee = shin.head.copy()
            best = (float('inf'), 0)
            for angle in (0, math.pi / 2, -math.pi / 2, math.pi):
                c.pole_angle = angle
                bpy.context.view_layer.update()
                ev = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
                err = (ev.pose.bones[shin.name].head - knee).length
                if err < best[0]:
                    best = (err, angle)
            c.pole_angle = best[1]
            self.targets[side], self.poles[side] = target, pole
            self.constraints.append(c)

    # -- pose construction ------------------------------------------------
    def foot_matrix(self, side, foot):
        g = self.feet[side]
        ryaw = yawq(foot['yaw'])
        rp = pitchq(foot['pitch'])
        pitch = foot['pitch']
        i = min(len(g['angles']) - 1, max(1, bisect_left(g['angles'], pitch)))
        mix = (pitch - g['angles'][i-1]) / (g['angles'][i] - g['angles'][i-1])
        roll = lerp(g['rolls'][i-1], g['rolls'][i], mix)
        # One tenth of a millimetre accommodates float/packing interpolation.
        contact = self.V(foot['x'], foot['y'], foot['h'] + foot.get('pad', 0) + .0001)
        contact += ryaw @ Vector((roll, -g['depth'](pitch), 0))
        r = ryaw @ rp
        head = contact + r @ g['A0']
        return Matrix.LocRotScale(head, r @ g['N'], g['scale'])

    def solve(self, s):
        """Return armature-space matrices for every bone for State s."""
        arm = self.arm
        st = self.stand
        mats = {}
        # Pelvis.
        rd = yawq(s.pyaw) @ rollq(s.proll) @ pitchq(-s.ptilt) @ yawq(-self.stand_blade)
        target = self.V(s.px, s.py, 0) + Vector((0, -s.pz * self.M, 0))
        hips = Matrix.Translation(target) @ rd.to_matrix().to_4x4() @ Matrix.Translation(-self.pc) @ st['hips']
        # Chest and head deltas relative to the stand (aim) orientation.
        lean = Quaternion(RIGHT, -s.clean_f) @ rollq(s.clean_r)
        dr = yawq(s.cyaw) @ lean @ rollq(s.croll)
        ds = rd.slerp(dr, .55)
        dh = yawq(s.hyaw) @ pitchq(s.hpitch)
        dn = dr.slerp(dh, .5)

        def rigid(name, parent_new):
            p = self.parent[name]
            return parent_new @ st[p].inverted() @ st[name]

        def rotated(name, delta, parent_new):
            m = rigid(name, parent_new)
            r = (delta @ st[name].to_quaternion())
            return Matrix.LocRotScale(m.translation, r, st[name].to_scale())

        # Feet and IK.
        ankles = {side: self.foot_matrix(side, s.feet[side]) for side in 'LR'}
        bpy.context.view_layer.update()
        origin = arm.pose.bones['origin']
        origin.matrix_basis = self.base['origin'].copy()
        for name in ('thigh.L', 'thigh.R', 'shin.L', 'shin.R'):
            arm.pose.bones[name].matrix_basis = self.base[name].copy()
        bpy.context.view_layer.update()
        # Keep the contact boot on the deck even at extreme diagonal reaches.
        # Lower the hip only as much as the planted support requires. Airborne
        # boots can recover upward while keeping their authored horizontal arc.
        lower = 0.0
        for side in 'LR':
            if s.feet[side]['h'] > 1e-6:
                continue
            tip = ankles[side] @ self.feet[side]['tip_local']
            hip = hips @ st['hips'].inverted() @ st['thigh.' + side].translation
            reach = tip - hip
            limit = .993 * self.leg[side]
            vertical = math.sqrt(max(0, limit * limit - reach.x**2 - reach.z**2))
            lower = max(lower, reach.y - vertical)
        hips.translation -= UP * lower
        arm.pose.bones['hips'].matrix = hips
        for side in 'LR':
            tip = ankles[side] @ self.feet[side]['tip_local']
            hip_head = hips @ st['hips'].inverted() @ st['thigh.' + side].translation
            reach = tip - hip_head
            limit = (.988 if s.feet[side]['h'] > .005 else .997) * self.leg[side]
            if reach.length > limit:
                vertical = math.sqrt(max(0, limit * limit - reach.x**2 - reach.z**2))
                lift = max(0, reach.y - vertical)
                ankles[side].translation += UP * lift
                tip += UP * lift
                self.clamps += 1
            knee_dir = FORWARD * math.cos(s.feet[side]['knee']) + RIGHT * math.sin(s.feet[side]['knee'])
            pole = (hip_head + tip) / 2 + knee_dir * 8.0
            self.targets[side].location = arm.matrix_world @ tip
            self.poles[side].location = arm.matrix_world @ pole
        bpy.context.view_layer.update()
        ev = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        for name in ('thigh.L', 'thigh.R', 'shin.L', 'shin.R'):
            mats[name] = ev.pose.bones[name].matrix.copy()
        for name in self.order:
            if name in mats:
                continue
            p = self.parent[name]
            if name == 'origin':
                mats[name] = st[name].copy()
            elif name == 'hips':
                mats[name] = hips
            elif name in ('ankle.L', 'ankle.R'):
                side = name[-1]
                m = ankles[side].copy()
                shin_tail = mats['shin.' + side] @ Vector((0, arm.pose.bones['shin.' + side].length, 0))
                m.translation = shin_tail - m.to_3x3() @ self.feet[side]['tip_local']
                mats[name] = m
            elif p == 'origin':
                mats[name] = st[name].copy()
            elif name == 'spine':
                mats[name] = rotated(name, ds, mats[p])
            elif name == 'ribs':
                mats[name] = rotated(name, dr, mats[p])
            elif name == 'neck':
                mats[name] = rotated(name, dn, mats[p])
            elif name == 'head':
                mats[name] = rotated(name, dh, mats[p])
            elif name in ('shoulder.L', 'shoulder.R'):
                load = s.landing if name.endswith('.R') else -s.landing
                mats[name] = rotated(name, dr @ pitchq(s.shp - D(4) * load), mats[p])
                mats[name].translation += (UP * (s.shb - .021 * load) - FORWARD * (.027 * load)) * self.M
            else:
                mats[name] = rigid(name, mats[p])
        return mats


# ---------------------------------------------------------------------------
# Recording, self-check and export
# ---------------------------------------------------------------------------
class Recorder:
    def __init__(self, common, rig):
        self.common = common
        self.rig = rig
        self.names = []
        self.extras = {}
        self.report = {}

    def record(self, name, frames, state_fn, extras, root_velocity=(0.0, 0.0), loop=False, metrics=None):
        rig, arm, common = self.rig, self.rig.arm, self.common
        arm.animation_data_create()
        arm.animation_data.action = None
        for c in rig.constraints:
            c.mute = False
        states = [state_fn(tick) for tick in range(frames + 1)]
        for side in 'LR':
            # Linear interpolation of a rotating ankle travels along a chord.
            # Bound its deviation from the true rolling arc by the sagitta,
            # so the rendered outsole clears the deck between baked keys too.
            after = [state_fn(frames + 1)] if name.startswith('m10-start-') else []
            for a, b in zip(states, states[1:] + after):
                fa, fb = a.feet[side], b.feet[side]
                qa = yawq(fa['yaw']) @ pitchq(fa['pitch'])
                qb = yawq(fb['yaw']) @ pitchq(fb['pitch'])
                angle = 2 * math.acos(clamp(abs(qa.dot(qb)), 0, 1))
                pad = rig.feet[side]['radius'] * (1 - math.cos(angle / 2))
                for foot in (fa, fb):
                    foot['pad'] = max(foot.get('pad', 0.0), pad - foot['h'])
            if loop:
                pad = max(states[0].feet[side]['pad'], states[-1].feet[side]['pad'])
                states[0].feet[side]['pad'] = states[-1].feet[side]['pad'] = pad
        sampled = [rig.solve(s) for s in states]
        for c in rig.constraints:
            c.mute = True
        common.new_action(arm, name, frames / FPS, FPS)
        bones = arm.pose.bones
        for tick, mats in enumerate(sampled):
            bpy.context.scene.frame_set(tick + 1)
            for pb in (bones[n] for n in rig.order):
                if pb.parent:
                    pb.matrix_basis = pb.bone.convert_local_to_pose(
                        mats[pb.name], pb.bone.matrix_local, parent_matrix=mats[pb.parent.name],
                        parent_matrix_local=pb.parent.bone.matrix_local, invert=True)
                else:
                    pb.matrix_basis = pb.bone.convert_local_to_pose(mats[pb.name], pb.bone.matrix_local, invert=True)
            # The remaining joints follow their parent with a constant local
            # transform. Key that transform once, including non-bind ready poses.
            animated = ('hips', 'spine', 'ribs', 'neck', 'head', 'shoulder.L', 'shoulder.R',
                        'thigh.L', 'shin.L', 'ankle.L', 'thigh.R', 'shin.R', 'ankle.R')
            common.key_pose(arm, tick + 1, None if tick == 0 else animated)
        self.names.append(name)
        self.extras[name] = extras
        self.check(name, sampled, states, root_velocity, loop, metrics)

    def check(self, name, sampled, states, root_velocity, loop, metrics):
        rig = self.rig
        M = rig.M
        vx, vy = root_velocity
        n = len(sampled) - 1
        sole = {}
        for side in 'LR':
            g = rig.feet[side]
            pts = []
            for tick, mats in enumerate(sampled):
                m = mats['ankle.' + side]
                world = []
                t = tick / FPS
                turn = D(self.extras[name].get('m10TurnDegrees', 0)) * smooth(tick / n)
                sn, cs = math.sin(turn), math.cos(turn)
                for p in g['sample']:
                    q = m @ p
                    fwd, up, right = q.x / M, -q.y / M, -q.z / M
                    world.append((cs * fwd - sn * right + vx*t, sn * fwd + cs * right + vy*t, up))
                pts.append(world)
            sole[side] = pts
        min_h = min(p[2] for side in 'LR' for frame in sole[side] for p in frame)
        slip = 0.0
        stance_speeds = []
        planted_frames = {'L': [], 'R': []}
        for side in 'LR':
            for i in range(n):
                a, b = sole[side][i], sole[side][i + 1]
                if states[i].feet[side]['h'] > 1e-6 or states[i+1].feet[side]['h'] > 1e-6:
                    continue
                planted_frames[side].append(i)
                k = min(range(len(a)), key=lambda k: a[k][2] + b[k][2])
                sp = math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]) * FPS
                slip = max(slip, sp)
                stance_speeds.append(math.hypot((b[k][0]-a[k][0])*FPS-vx, (b[k][1]-a[k][1])*FPS-vy))
        knees = {}
        for side in 'LR':
            vals = []
            for mats in sampled:
                th, sh = mats['thigh.' + side], mats['shin.' + side]
                ta, sa = th.to_3x3() @ Vector((0, 1, 0)), sh.to_3x3() @ Vector((0, 1, 0))
                vals.append(math.degrees(ta.angle(sa)))
            knees[side] = vals
        speed = math.hypot(vx, vy)
        line = f'M10 CHECK {name}: groundSpeed {speed:.3f}m/s maxPlantedSlip {slip:.3f}m/s minSoleHeight {min_h * 100:.2f}cm'
        if metrics:
            stance_speeds.sort()
            measured = stance_speeds[len(stance_speeds)//2]
            self.extras[name]['m10MeasuredStanceMetresPerSecond'] = round(measured, 5)
            line += f' measuredStance {measured:.4f}m/s ' + metrics(knees, planted_frames)
        print(line, flush=True)
        self.report[name] = dict(slip=slip, min_sole=min_h)


def cycle_metrics(lane):
    fam = LANES[lane]['family']

    def fmt(knees, planted):
        metrics = []
        for side in 'LR':
            start = round(CYCLE * OFFSET[side])
            angles = [knees[side][(i + start) % CYCLE] for i in range(CYCLE)]
            metrics.append(f'knee{side} contact {angles[0]:.1f} mid {angles[fam.contact//2]:.1f} '
                           f'toeOff {angles[fam.contact]:.1f} swingMax {max(angles[fam.contact:]):.1f} '
                           f'contactIntervals {len(planted[side])}')
        return ' '.join(metrics)
    return fmt


def main():
    sys.path.insert(0, str(Path(__file__).parent))
    import common
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=ROOT / 'public/assets/models/marine.glb')
    bank = ROOT / 'tools/assets/m10-motion/.build/marine-locomotion-motion.glb'
    parser.add_argument('--out', type=Path)
    parser.add_argument('--clips', default='', help='Comma-separated take names')
    subset = parser.add_mutually_exclusive_group()
    subset.add_argument('--cycles-only', action='store_true')
    subset.add_argument('--stops-only', action='store_true')
    parser.add_argument('--directions', help='Comma-separated lane headings in degrees')
    parser.add_argument('--install', action='store_true', help='Merge both complete banks, compact and install')
    args = parser.parse_args(argv)
    only = {c for c in args.clips.split(',') if c}
    directions = {int(d) for d in args.directions.split(',')} if args.directions else set(LANES)
    partial = bool(only or args.directions or args.cycles_only or args.stops_only)
    args.out = args.out or (bank.with_name('marine-locomotion-subset.glb') if partial else bank)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    if partial and args.out.resolve() == bank.resolve():
        parser.error('Write a subset to a separate --out path; --install merges it into the bank.')
    if partial and args.install and not bank.exists():
        parser.error('A full locomotion intermediate is required for a selective install.')
    def want(name):
        if only and name not in only:
            return False
        kind = name.split('-')[1]
        if args.cycles_only and kind != 'run' or args.stops_only and kind != 'stop':
            return False
        if args.directions:
            return kind in ('run', 'start', 'stop', 'reversal') and int(name.split('-')[2]) in directions
        return True

    rig = Rig(common, args.source)
    rec = Recorder(common, rig)
    sole_offset = (0.0 - rig.mesh_min) / rig.M
    print(f'M10 calibration: k10-body {rig.body_height:.4f} su -> {rig.M:.4f} su/m; '
          f'under-boot cone {sole_offset * 100:.1f} cm below the sole plane; legs '
          f'{rig.leg["L"] / rig.M:.3f}/{rig.leg["R"] / rig.M:.3f} m', flush=True)
    common_extras = dict(fps=FPS, nominalSimulationSpeed=NOMINAL_SIM_SPEED, sourceStandingHeight=rig.body_height,
                         runtimeStandingHeight=RUNTIME_HEIGHT, m10SoleOffsetMetres=round(sole_offset, 4),
                         m10Author='marine_locomotion.py AAA pass')

    def contacts(fam):
        c = fam.contact / CYCLE
        return {'L': [0.0, round(c, 4)], 'R': [.5, round(.5 + c, 4)]}

    # Idle (default + per-rig stance variants).
    for rig_name in [None] + list(RIG_STANCE):
        name = 'm10-idle' if rig_name is None else f'm10-idle-{rig_name}'
        if want(name):
            rec.record(name, IDLE_FRAMES, lambda k, r=rig_name: idle_state(k, r),
                       dict(common_extras, loop=True, m10Layer='full', m10Rig=rig_name or 'default'), loop=True)
    # Run lanes.
    for lane, cfg in LANES.items():
        name = f'm10-run-{lane}'
        if not want(name):
            continue
        t, m, pel, _ = lane_axes(lane)
        rec.record(name, CYCLE, lambda k, lane=lane: cycle_state(lane, k / CYCLE),
                   dict(common_extras, loop=True, gameDirectionDegrees=lane, m10Cycle=CYCLE,
                        m10StrideMetres=STRIDE, strideMetres=STRIDE,
                        nominalSourceUnitsPerSecond=GROUND_SPEED * rig.M,
                        m10Contacts=contacts(cfg['family']), m10Family=cfg['family'].name,
                        m10PelvisYawDegrees=cfg['pelvis']),
                   root_velocity=(t[0] * GROUND_SPEED, t[1] * GROUND_SPEED), loop=True, metrics=cycle_metrics(lane))
    # Starts.
    for lane, cfg in LANES.items():
        name = f'm10-start-{lane}'
        if not want(name):
            continue
        t, *_ = lane_axes(lane)
        planted, c0, phase0 = start_plan(lane)
        rec.record(name, START_FRAMES, lambda k, lane=lane: start_state(lane, k),
                   dict(common_extras, loop=False, gameDirectionDegrees=lane, m10EntryPhase=phase0,
                        m10ExitPhase=(phase0 + START_FRAMES / CYCLE) % 1, m10FirstStance=planted,
                        m10Contacts=contacts(cfg['family'])),
                   root_velocity=(t[0] * GROUND_SPEED, t[1] * GROUND_SPEED))
    # Stops (phase-specific: L/R = the boot that plants first).
    for lane, cfg in LANES.items():
        for first in 'LR':
            name = f'm10-stop-{lane}-{first}'
            entry = OFFSET[first]
            ex = dict(common_extras, loop=False, gameDirectionDegrees=lane, m10EntryPhase=entry,
                      m10EntryWindow=[(entry - .25) % 1, (entry + .25) % 1], m10PlantFirst=first)
            for kit in [None, *RIG_STANCE]:
                clip = f'{name}-{kit}' if kit else name
                if want(clip):
                    rec.record(clip, STOP_FRAMES,
                               lambda k, lane=lane, first=first, kit=kit: stop_state(lane, first, k, kit),
                               dict(ex, m10Rig=kit or 'default'))
            if first == 'L' and want(f'm10-stop-{lane}'):
                rec.record(f'm10-stop-{lane}', STOP_FRAMES,
                           lambda k, lane=lane: stop_state(lane, 'L', k), dict(ex, m10AliasOf=name))
    # Reversals (optional; the new direction is in the name).
    for lane, cfg in LANES.items():
        name = f'm10-reversal-{lane}'
        if not want(name):
            continue
        t, *_ = lane_axes(lane)
        _, phase0 = reversal_state(lane, 0)
        rec.record(name, REVERSAL_FRAMES, lambda k, lane=lane: reversal_state(lane, k)[0],
                   dict(common_extras, loop=False, gameDirectionDegrees=lane, m10EntryPhase=0.0,
                        m10EntryLane=(lane + 180) % 360,
                        m10ExitPhase=round((phase0 + REVERSAL_FRAMES / CYCLE) % 1, 4)),
                   root_velocity=(t[0] * GROUND_SPEED, t[1] * GROUND_SPEED))
    # Turn in place (optional, new): lower body turns, runtime keeps the aim.
    for degrees in (90, 180):
        for direction, tag in ((-1, 'L'), (1, 'R')):
            name = f'm10-turn-{tag}{degrees}'
            if not want(name):
                continue
            rec.record(name, TURN_FRAMES[degrees], lambda k, d=direction, g=degrees: turn_state(d, g, k),
                       dict(common_extras, loop=False, m10TurnDegrees=degrees * direction, m10Layer='full'))

    worst = max((r['slip'] for r in rec.report.values()), default=0)
    print(f'M10 SUMMARY clips {len(rec.names)} worstPlantedSlip {worst:.3f}m/s '
          f'minSole {min((r["min_sole"] for r in rec.report.values()), default=0) * 100:.2f}cm reachClamps {rig.clamps}',
          flush=True)
    for bone in rig.arm.pose.bones:
        for c in list(bone.constraints):
            if c.name == 'M10 planted foot solve':
                bone.constraints.remove(c)
    pending = args.out.with_suffix('.pending.glb')
    common.export_motion(rig.arm, pending, rec.names)
    data = pending.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + length])
    for clip in document['animations']:
        # Children are baked against the same source stand origin as actions.
        # The actor captures that basis on load and on every pooled reset.
        clip['channels'] = [ch for ch in clip['channels']
                            if document['nodes'][ch['target']['node']]['name'] != 'origin']
        clip['extras'] = {**clip.get('extras', {}), **rec.extras.get(clip['name'], {})}
    metadata = json.dumps(document, separators=(',', ':')).encode()
    metadata += b' ' * ((-len(metadata)) % 4)
    remainder = data[20 + length:]
    pending.write_bytes(struct.pack('<III', 0x46546C67, 2, 20 + len(metadata) + len(remainder)) +
                        struct.pack('<II', len(metadata), 0x4E4F534A) + metadata + remainder)
    pending.replace(args.out)
    print('M10 locomotion written', args.out, 'clips', len(rec.names), flush=True)
    if args.install:
        if partial:
            common.replace_motion_clips(bank, args.out)
        source = bank if partial else args.out
        subprocess.run(['node', str(Path(__file__).with_name('merge_marine.mjs')),
                        f'--locomotion={source}'], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
