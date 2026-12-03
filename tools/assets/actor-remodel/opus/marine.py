"""Opus candidate: playable salvage marine, shared human base + four rig outfits. Original MIT geometry.

  blender -b -P tools/assets/actor-remodel/opus/marine.py               # build + export marine.glb
  blender -b -P tools/assets/actor-remodel/opus/marine.py -- --review   # + posed review renders with weapons

Skeleton, inverse binds and the 17 legacy clips come untouched from
tools/assets/k10-marine/marine-contract.glb (Unvanquished-derived, CC BY-SA; separate notice) and are
appended to by tools/assets/k10-marine/contract.export_marine, exactly as the shipping K12 marine.
Meshes: `k10-body` (shared human base) and `k10-rig-{breacher,cryo,pyro,arc}` (one visible at a time).

Design frame: metres, Z up, the marine faces +Y, his right hand is +X. The contract's source frame is
D = (x, y, z) -> (-6.8 y, 6.8 x, 6.8 z). Colour lives in vertex colours (zone x baked AO); per-zone
roughness/metalness/emission come from a 16 px palette atlas addressed by flat UVs.
"""
import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector as V, Matrix

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit
from kit import lin, mix, smooth, TAU
sys.path.insert(0, str(kit.ROOT / 'tools/assets/k10-marine'))
import contract

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT_GLB = HERE / 'marine.glb'
WORK = kit.ROOT / 'artifacts/actor-remodel/opus/marine'
S = 6.8
D = Matrix(((0, -S, 0, 0), (S, 0, 0, 0), (0, 0, S, 0), (0, 0, 0, 1)))
Di = D.inverted()
RIGS = ('breacher', 'cryo', 'pyro', 'arc')

# ---- palette: one shared roughness / metal / emission vocabulary for body and every rig -------
PAL = kit.Palette()
PLATE = PAL.add('plate', .50, .04)
EDGE = PAL.add('edge', .34, .55)
SUIT = PAL.add('suit', .82, 0)
METAL = PAL.add('metal', .38, .72)
RUBBER = PAL.add('rubber', .90, 0)
VISOR = PAL.add('visor', .10, .25)
LAMP = PAL.add('lamp', .2, 0, (.30, .92, 1.0))
AMBERL = PAL.add('amber_lamp', .2, 0, (1.0, .62, .20))
ACCENT = PAL.add('accent', .46, .04)
GLOW = {r: PAL.add('glow_' + r, .2, 0, e) for r, e in (('breacher', (1.0, .80, .30)), ('cryo', (.45, .88, 1.0)),
                                                       ('pyro', (1.0, .50, .16)), ('arc', (.78, .62, 1.0)))}

C_PLATE, C_PLATE_LO, C_EDGE = lin(0xd8dde0), lin(0x4a5864), lin(0xf2f7fa)
C_SUIT, C_SUIT_RIB = lin(0x2c3239), lin(0x1b2026)
C_METAL, C_METAL_DK = lin(0x575d63), lin(0x34393e)
C_RUBBER, C_VISOR = lin(0x1c1e20), lin(0x0b1519)
C_LAMP, C_AMBER = lin(0x8ff0ff), lin(0xffb860)
C_ACCENT = {'breacher': lin(0xe5a639), 'cryo': lin(0x4cc9f0), 'pyro': lin(0xf26a2e), 'arc': lin(0x9c7cff)}
C_ACCENT_DK = {k: tuple(c * .55 for c in v) for k, v in C_ACCENT.items()}


def plate_col(edge_from=.86, base=None, lo=None):
    """Painted ceramic: slightly darker toward the rim, a worn bright bevel that catches deck light."""
    base, lo = base or C_PLATE, lo or C_PLATE_LO

    def f(rho, u, v, p, n):
        c = mix(base, lo, .35 * smooth(.45, edge_from, rho))
        return mix(c, C_EDGE, smooth(edge_from + .04, .985, rho)) if rho <= 1.0 else mix(C_METAL_DK, C_SUIT, .5)
    return f


def plate_zone(edge_from=.86):
    return lambda rho, u, v: EDGE if rho > edge_from + .08 else PLATE


# ---- skeleton --------------------------------------------------------------------------------
def load_joints():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(contract.CONTRACT))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.animation_data_clear()
    J = {b.name: (Di @ (arm.matrix_world @ b.head_local), Di @ (arm.matrix_world @ b.tail_local))
         for b in arm.data.bones}
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    return J


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


class Envelope:
    """Smooth envelope weights against capsules; each part names its candidate bones."""

    def __init__(self, J):
        j = lambda n: J[n][0]
        self.caps = {
            'hips': (V((0, .02, .97)), V((0, .04, 1.16)), .15), 'spine': (j('spine'), J['spine'][1], .14),
            'ribs': (j('ribs'), J['ribs'][1], .16), 'neck': (j('neck'), V((0, .02, 1.80)), .055),
            'head': (V((0, .03, 1.80)), V((0, .03, 2.0)), .12)}
        for s in 'LR':
            self.caps.update({
                f'shoulder.{s}': (j(f'shoulder.{s}'), J[f'shoulder.{s}'][1], .05),
                f'upper_arm.{s}': (j(f'upper_arm.{s}'), J[f'upper_arm.{s}'][1], .05),
                f'forearm.{s}': (j(f'forearm.{s}'), J[f'forearm.{s}'][1], .045),
                f'hand.{s}': (j(f'hand.{s}'), j(f'finger_middle.01.{s}'), .035),
                f'thigh.{s}': (j(f'thigh.{s}'), J[f'thigh.{s}'][1], .08),
                f'shin.{s}': (j(f'shin.{s}'), J[f'shin.{s}'][1], .055),
                f'foot.{s}': (j(f'ankle.{s}'), J[f'toe.{s}'][1], .05)})

    def __call__(self, p, bones, power=4.0, keep=3):
        ws = []
        for bn in bones:
            a, b, r = self.caps[bn]
            d = max(0.0, seg_dist(p, a, b) - r) + .012
            ws.append((bn, d ** -power))
        ws.sort(key=lambda x: -x[1])
        ws = ws[:keep]
        tot = sum(w for _, w in ws)
        return {bn: w / tot for bn, w in ws if w / tot > .02}


# ---- analytic surfaces ------------------------------------------------------------------------
TORSO = [  # z, half-width, half-depth, centre y
    (.94, .126, .106, .000), (.99, .176, .126, .004), (1.06, .192, .132, .006), (1.13, .182, .126, .012),
    (1.22, .168, .122, .020), (1.32, .188, .136, .024), (1.42, .218, .152, .030), (1.52, .228, .154, .026),
    (1.60, .222, .142, .014), (1.655, .166, .112, .004), (1.70, .076, .070, .006)]


def torso_sec(z):
    z = max(TORSO[0][0], min(TORSO[-1][0], z))
    for (z0, *a), (z1, *b) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            t = smooth(0, 1, (z - z0) / (z1 - z0))
            return [x + (y - x) * t for x, y in zip(a, b)]
    return TORSO[-1][1:]


SUPER = 2.5


def torso_base(z, th):
    """Superelliptic torso section point; th = 0 faces front (+Y), +pi/2 is the marine's right (+X)."""
    rx, ry, cy = torso_sec(z)
    s, c = math.sin(th), math.cos(th)
    k = (abs(s) ** SUPER + abs(c) ** SUPER) ** (-1 / SUPER)
    return V((rx * k * s, cy + ry * k * c, z))


def normal_of(fn, a, b, h=1e-3):
    p = fn(a, b)
    da = fn(a + h, b) - fn(a - h, b)
    db = fn(a, b + h) - fn(a, b - h)
    return p, da, db


def torso_surf(z, th, off=0.0):
    p = torso_base(z, th)
    dz = torso_base(z + 1e-3, th) - torso_base(z - 1e-3, th)
    dt = torso_base(z, th + 1e-3) - torso_base(z, th - 1e-3)
    n = dt.cross(dz).normalized()
    if n.dot(p - V((0, torso_sec(z)[2], z))) < 0:
        n = -n
    return p + n * off, n


class Limb:
    """Frame along a bone: s in [0, 1] from a to b; theta 0 = front (+Y projected), +pi/2 = outward."""

    def __init__(self, a, b, side, radius):
        self.a, self.b, self.r = V(a), V(b), radius
        self.ax = (self.b - self.a).normalized()
        f = V((0, 1, 0)) - self.ax * self.ax.y
        self.f = f.normalized()
        o = self.ax.cross(self.f)
        self.o = o if o.x * side >= 0 else -o

    def base(self, s, th):
        return self.a + (self.b - self.a) * s + (self.f * math.cos(th) + self.o * math.sin(th)) * self.r(s, th)

    def surf(self, s, th, off=0.0):
        p = self.base(s, th)
        n = (self.f * math.cos(th) + self.o * math.sin(th))
        return p + n * off, n


class Ball:
    """Sphere-ish cap around a joint: direction from (front, out, up) basis by azimuth/elevation."""

    def __init__(self, c, front, out, r):
        self.c, self.f, self.o, self.r = V(c), V(front).normalized(), V(out).normalized(), r
        self.u = self.f.cross(self.o).normalized()
        if self.u.z < 0:
            self.u = -self.u

    def surf(self, az, el, off=0.0, r=None):
        d = (self.f * (math.cos(az) * math.cos(el)) + self.o * (math.sin(az) * math.cos(el)) + self.u * math.sin(el))
        return self.c + d * ((r or self.r) + off), d


# ---- body ----------------------------------------------------------------------------------------
def build_body(b, J, env):
    TORSO_B = ['hips', 'spine', 'ribs', 'neck', 'shoulder.L', 'shoulder.R', 'thigh.L', 'thigh.R']
    # Pressure suit: torso loft with corrugated waist, neck, arms and legs with corrugated joints.
    with b.mark('suit'):
        zs = [.94 + (1.70 - .94) * i / 26 for i in range(27)]
        path = [V((0, torso_sec(z)[2], z)) for z in zs]

        def tr(t, a):
            z = zs[0] + (zs[-1] - zs[0]) * t
            rx, ry, _ = torso_sec(z)
            k = (abs(math.sin(a)) ** SUPER + abs(math.cos(a)) ** SUPER) ** (-1 / SUPER)
            rib = 1 - .035 * (.5 + .5 * math.cos(TAU * (z - 1.16) / .035)) * smooth(.06, 0, abs(z - 1.20) - .04)
            return (ry * k * rib, rx * k * rib)

        def suit_col(t, a, q, n):
            z = q.z
            rib = smooth(.06, 0, abs(z - 1.20) - .04)
            return mix(C_SUIT, C_SUIT_RIB, .5 * rib)
        b.sweep(path, 24, tr, suit_col, lambda t, q: env(q, TORSO_B), lambda t, a: SUIT, caps=(True, False),
                up=(0, 1, 0))
        # Neck seal.
        b.sweep([V((0, .0, 1.62)), V((0, .01, 1.72)), V((0, .02, 1.80))], 12,
                lambda t, a: .066 * (1 - .06 * (.5 + .5 * math.cos(TAU * t * 4))),
                lambda t, a, q, n: C_SUIT_RIB, lambda t, q: env(q, ['ribs', 'neck', 'head']), lambda t, a: SUIT,
                per=3, up=(0, 1, 0))
        for s, side in ((1, 'R'), (-1, 'L')):
            sh, ua, fa, ha = (J[f'{k}.{side}'][0] for k in ('shoulder', 'upper_arm', 'forearm', 'hand'))
            el = fa
            path = [V((s * .11, -.02, 1.60)), ua, ua.lerp(el, .5), el, el.lerp(ha, .5), ha + (ha - el).normalized() * .01]

            def arm_r(t, a, el=el):
                r = .084 - .032 * t
                rib = smooth(.09, 0, abs(t - .58) - .03)
                return r * (1 - .05 * rib * (.5 + .5 * math.cos(TAU * t * 30)))
            arm_b = [f'shoulder.{side}', f'upper_arm.{side}', f'forearm.{side}', f'hand.{side}', 'ribs']
            b.sweep(path, 12, arm_r, lambda t, a, q, n: mix(C_SUIT, C_SUIT_RIB, smooth(.09, 0, abs(t - .58) - .03)),
                    lambda t, q, ab=arm_b: env(q, ab), lambda t, a: SUIT, per=4, up=(0, 1, 0))
            th, kn, an = J[f'thigh.{side}'][0], J[f'shin.{side}'][0], J[f'shin.{side}'][1]
            path = [V((s * .085, .0, 1.06)), th, th.lerp(kn, .5), kn, kn.lerp(an, .45), an + V((0, 0, .04))]

            def leg_r(t, a):
                r = .116 - .056 * t + .014 * math.sin(math.pi * smooth(.55, .85, t))
                rib = smooth(.07, 0, abs(t - .55) - .025) * max(0.0, -math.cos(a))
                return r * (1 - .06 * rib * (.5 + .5 * math.cos(TAU * t * 34)))
            leg_b = ['hips', f'thigh.{side}', f'shin.{side}', f'foot.{side}']
            b.sweep(path, 14, leg_r, lambda t, a, q, n: C_SUIT, lambda t, q, lb=leg_b: env(q, lb),
                    lambda t, a: SUIT, caps=(False, True), per=4, up=(0, 1, 0))

    # Torso plates: chest, two abdominal bands, back, collar, belt, codpiece, seat, tassets.
    def tshell(name, z0, z1, th0, th1, off, bones, bulge=None, rings=4, around=24, shape=3.2, taper=None,
               grooves=(), col=None, edge=.86):
        def surf(u, v):
            z = z0 + (z1 - z0) * (v + 1) / 2
            th = th0 + (th1 - th0) * (u + 1) / 2
            extra = bulge(u, v) if bulge else 0.0
            return torso_surf(z, th, off + extra)
        with b.mark(name):
            b.shell(surf, rings, around, .022, col or plate_col(edge), lambda p: env(p, bones), plate_zone(edge),
                    shape=shape, taper=taper, grooves=grooves, rim=(.90, .965))
    rad = math.radians
    tshell('chest', 1.33, 1.648, rad(-100), rad(100), .036, ['ribs'],
           bulge=lambda u, v: .024 * (1 - u * u) * (1 - .6 * abs(v)) + .014 * max(0.0, 1 - abs(u) * 4) ** 2,
           taper=lambda v: .84 + .16 * (v + 1) / 2, grooves=(.80,), around=28)
    tshell('abdomen bands', 1.235, 1.35, rad(-82), rad(82), .034, ['spine'],
           bulge=lambda u, v: .014 * (1 - u * u) + .012 * smooth(-1, 1, v))
    tshell('abdomen bands', 1.14, 1.255, rad(-84), rad(84), .030, ['spine', 'hips'],
           bulge=lambda u, v: .014 * (1 - u * u))
    tshell('back plate', 1.29, 1.656, rad(180 - 102), rad(180 + 102), .034, ['ribs'],
           bulge=lambda u, v: .020 * (1 - u * u), grooves=(.82,), around=28)
    tshell('codpiece', .955, 1.09, rad(-34), rad(34), .028, ['hips'], bulge=lambda u, v: .024 * (1 - u * u),
           taper=lambda v: .62 + .38 * (v + 1) / 2)
    tshell('seat plate', .975, 1.10, rad(180 - 55), rad(180 + 55), .028, ['hips'], bulge=lambda u, v: .018 * (1 - u * u))
    with b.mark('collar'):
        loop = [torso_surf(1.668, TAU * i / 28, .060)[0] + V((0, 0, .0)) for i in range(29)]
        b.sweep(loop, 8, lambda t, a: (.042, .030), lambda t, a, q, n: mix(C_PLATE, C_EDGE, smooth(.3, .9, n.z)),
                lambda t, q: env(q, ['ribs', 'neck']), lambda t, a: EDGE if math.cos(a) > .5 else PLATE,
                caps=(False, False), up=(0, 0, 1))
    with b.mark('belt'):
        loop = [torso_surf(1.105, TAU * i / 32, .020)[0] for i in range(33)]
        b.sweep(loop, 6, lambda t, a: (.028, .012), lambda t, a, q, n: C_RUBBER,
                lambda t, q: env(q, ['hips', 'spine']), lambda t, a: RUBBER, caps=(False, False), up=(0, 0, 1))
        p, n = torso_surf(1.105, 0, .036)
        b.ellipsoid(p, (.048, .014, .034), Matrix.Rotation(math.pi / 2, 4, 'Z'), 10, 5,
                    lambda la, lo, q, nn: C_METAL, lambda q: {'hips': 1.0}, lambda la, lo: METAL)
        for th in (rad(128), rad(-128)):
            p, n = torso_surf(1.10, th, .045)
            rot = n.to_track_quat('Y', 'Z').to_matrix().to_4x4()
            b.ellipsoid(p, (.060, .030, .048), rot, 10, 5, lambda la, lo, q, nn: mix(C_SUIT, C_METAL_DK, .3),
                        lambda q: {'hips': 1.0}, lambda la, lo: SUIT,
                        squash=lambda la, lo: (abs(math.cos(lo)) ** 4 + abs(math.sin(lo)) ** 4) ** -.25)

    # Arms: right pauldron (the left one belongs to each rig), rerebraces, elbow cops, vambraces, gloves.
    for s, side in ((1, 'R'), (-1, 'L')):
        ua0, ua1 = J[f'upper_arm.{side}']
        fa0, fa1 = J[f'forearm.{side}']
        ha = J[f'hand.{side}'][0]
        upper = Limb(ua0, ua1, s, lambda u, t: .084 - .020 * u)
        fore = Limb(fa0, ha, s, lambda u, t: .066 - .012 * u)
        if side == 'R':
            with b.mark('pauldron R'):
                ball = Ball(ua0 + V((s * .030, 0, .020)), (0, 1, 0), (s, 0, 0), .128)

                def cap(u, v, ball=ball):
                    return ball.surf(u * 1.35, .18 + (v + 1) * .58, .020 + .016 * (1 - u * u))
                b.shell(cap, 4, 26, .024, plate_col(), lambda p, sd=side: {f'shoulder.{sd}': 1.0},
                        plate_zone(), shape=2.6, grooves=(.80,))

                def lame(u, v, ball=ball):
                    return ball.surf(u * 1.15, -.50 + (v + 1) * .34, .012)
                b.shell(lame, 3, 22, .018, plate_col(), lambda p, sd=side: {f'upper_arm.{sd}': 1.0},
                        plate_zone(), shape=3.0)
        with b.mark('arm plates'):
            def rere(u, v, upper=upper):
                return upper.surf(.30 + (v + 1) * .25, math.pi / 2 + u * 1.65, .018 + .010 * (1 - u * u))
            b.shell(rere, 3, 20, .016, plate_col(), lambda p, sd=side: {f'upper_arm.{sd}': 1.0}, plate_zone(),
                    shape=3.0)
            cop = Ball(fa0 + V((0, -.014, .0)), (0, -1, 0), (s, 0, 0), .070)

            def elbow(u, v, cop=cop):
                return cop.surf(u * .95, v * .85, .006 + .010 * (1 - u * u) * (1 - v * v))
            b.shell(elbow, 3, 20, .016, plate_col(), lambda p, sd=side: {f'upper_arm.{sd}': .45, f'forearm.{sd}': .55},
                    plate_zone(), shape=2.4)

            def vamb(u, v, fore=fore):
                return fore.surf(.08 + (v + 1) * .43, math.pi / 2 + u * 2.05, .022 + .012 * (1 - u * u) + .012 * smooth(.2, 1, v))
            b.shell(vamb, 3, 24, .020, plate_col(), lambda p, sd=side: {f'forearm.{sd}': 1.0}, plate_zone(),
                    shape=3.4, grooves=(.78,), taper=lambda v: .92 + .08 * v)
        build_glove(b, J, side, s)
    # Legs: tassets, cuisses, knee cops, greaves, boots.
    for s, side in ((1, 'R'), (-1, 'L')):
        th0, th1 = J[f'thigh.{side}']
        sh0, sh1 = J[f'shin.{side}']
        thigh = Limb(th0, th1, s, lambda u, t: .114 - .030 * u)
        shin = Limb(sh0, sh1, s, lambda u, t: .098 - .010 * u + .014 * math.sin(math.pi * min(1, u * 1.6)))
        with b.mark('leg plates'):
            def tasset(u, v, thigh=thigh):
                return thigh.surf(.0 + (v + 1) * .17, math.radians(72) + u * .95, .046 + .012 * (1 - u * u))
            b.shell(tasset, 3, 20, .018, plate_col(), lambda p, sd=side: {f'thigh.{sd}': .7, 'hips': .3}, plate_zone(),
                    shape=3.2)

            def cuisse(u, v, thigh=thigh):
                return thigh.surf(.14 + (1 - v) * .29, u * 1.55, .022 + .014 * (1 - u * u))
            b.shell(cuisse, 3, 22, .018, plate_col(), lambda p, sd=side: {f'thigh.{sd}': 1.0}, plate_zone(),
                    shape=3.2, grooves=(.78,), taper=lambda v: .88 + .12 * v)
            knee = Ball(sh0 + V((0, .020, .01)), (0, 1, 0), (s, 0, 0), .095)

            def kcop(u, v, knee=knee):
                return knee.surf(u * 1.05, v * .80, .012 + .014 * (1 - u * u) * (1 - v * v))
            b.shell(kcop, 3, 22, .02, plate_col(), lambda p, sd=side: {f'shin.{sd}': .8, f'thigh.{sd}': .2},
                    plate_zone(), shape=2.2)

            def greave(u, v, shin=shin):
                keel = .010 * max(0.0, 1 - abs(u) * 3.5) ** 2
                return shin.surf(.08 + (1 - v) * .425, u * 1.85, .020 + .012 * (1 - u * u) + keel)
            b.shell(greave, 3, 26, .018, plate_col(), lambda p, sd=side: {f'shin.{sd}': 1.0}, plate_zone(),
                    shape=3.4, grooves=(.80,), taper=lambda v: .80 + .20 * (v + 1) / 2)

            def calf(u, v, shin=shin):
                return shin.surf(.22 + (1 - v) * .20, math.pi + u * .95, .016 + .010 * (1 - u * u))
            b.shell(calf, 2, 18, .014, plate_col(), lambda p, sd=side: {f'shin.{sd}': 1.0}, plate_zone(), shape=3.0)
        build_boot(b, J, side, s)
    build_helmet(b, J)


def build_glove(b, J, side, s):
    h0 = J[f'hand.{side}'][0]
    k0 = J[f'finger_middle.01.{side}'][0]
    hand_b = f'hand.{side}'
    with b.mark('gloves'):
        ax = (k0 - h0).normalized()
        width = (J[f'finger_index.01.{side}'][0] - J[f'finger_pinky.01.{side}'][0]).normalized()
        thick = ax.cross(width).normalized()
        R = Matrix((thick, ax, width)).transposed().to_4x4()
        c = h0.lerp(k0, .55)
        b.ellipsoid(c, (.030, .066, .056), R, 12, 7, lambda la, lo, q, n: C_SUIT, lambda q: {hand_b: 1.0},
                    lambda la, lo: SUIT)
        # Back-of-hand plate faces outward from the palm.
        outward = thick if thick.x * s > 0 else -thick
        hb = Ball(c, ax, outward, .040)

        def back(u, v):
            return (c + outward * (.026 + .008 * (1 - u * u)) + ax * (v * .052) + width * (u * .048), outward)
        b.shell(back, 2, 18, .010, plate_col(), lambda q: {hand_b: 1.0}, plate_zone(), shape=3.6)
        for fn, r in (('finger_index', .0150), ('finger_middle', .0155), ('finger_ring', .0148),
                      ('finger_pinky', .0136), ('thumb', .0165)):
            bones = [f'{fn}.0{i}.{side}' for i in (1, 2, 3)]
            pts = [J[bn][0] for bn in bones] + [J[bones[-1]][1] + (J[bones[-1]][1] - J[bones[-1]][0]) * .25]
            if fn == 'thumb':
                pts = [J[hand_b][0].lerp(pts[0], .55)] + pts
            lens = [(pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)]
            total = sum(lens)

            def fw(t, q, pts=pts, bones=bones):
                best = min(range(3), key=lambda i: seg_dist(q, J[bones[i]][0], J[bones[i]][1] if i < 2 else pts[-1]))
                return {bones[best]: 1.0}
            b.sweep(pts, 7, lambda t, a, r=r: r * (1.0 - .18 * t) * (1 + .12 * max(0.0, math.cos(a))),
                    lambda t, a, q, n: C_SUIT if t < .78 else mix(C_METAL_DK, C_SUIT, .3), fw,
                    lambda t, a: SUIT, per=2, up=tuple(outward))
        # Knuckle guard.
        kn = J[f'finger_middle.01.{side}'][0]
        b.ellipsoid(kn + outward * .024 - ax * .004, (.018, .012, .056), R, 10, 4,
                    lambda la, lo, q, n: C_METAL, lambda q: {hand_b: 1.0}, lambda la, lo: METAL)


def build_boot(b, J, side, s):
    ank = J[f'ankle.{side}'][0]
    ball = J[f'foot.{side}'][0]
    tip = J[f'toe.{side}'][1]
    foot_b, shin_b = f'foot.{side}', f'shin.{side}'
    x = ball.x
    heel_y, toe_y = ank.y - .092, tip.y - .005
    with b.mark('boots'):
        pts = [V((x - s * .006, heel_y, .028)), V((x, ball.y - .06, .028)), V((x + s * .008, ball.y + .06, .028)),
               V((tip.x, toe_y - .01, .030))]

        def sole_r(t, a):
            w = .071 + .013 * math.sin(math.pi * min(1, t * 1.25))
            k = (abs(math.cos(a)) ** 4 + abs(math.sin(a)) ** 4) ** -.25
            return (.028 * k, w * k)
        b.sweep(pts, 14, sole_r, lambda t, a, q, n: C_RUBBER if n.z < .5 else mix(C_METAL_DK, C_RUBBER, .5),
                lambda t, q: {foot_b: 1.0}, lambda t, a: RUBBER, per=3, up=(0, 0, 1))
        upper = [V((tip.x, toe_y - .04, .066)), V((x, ball.y + .02, .088)), V((x - s * .004, ball.y - .09, .118)),
                 V((ank.x, ank.y - .02, .170)), V((ank.x, ank.y - .02, .245))]

        def up_r(t, a):
            w = .066 + .016 * smooth(0, .4, t)
            h = .032 + .045 * smooth(.0, .6, t)
            return (h if t < .6 else w * 1.02, w)
        b.sweep(upper, 12, up_r, lambda t, a, q, n: mix(C_SUIT, C_SUIT_RIB, .3),
                lambda t, q: {foot_b: 1.0} if q.z < .2 else {foot_b: .5, shin_b: .5}, lambda t, a: SUIT,
                caps=(True, False), per=3, up=(0, 0, 1))
        # Toe cap and heel counter: ceramic plates; ankle hinge discs: metal.
        toe = Ball(V((tip.x, ball.y + .07, .045)), (0, 1, 0), (s, 0, 0), .075)

        def tcap(u, v):
            p, n = toe.surf(u * 1.25, .10 + (v + 1) * .45, .006)
            return p, n
        b.shell(tcap, 3, 20, .014, plate_col(), lambda q: {foot_b: 1.0}, plate_zone(), shape=2.6)
        heel = Ball(V((x, heel_y + .055, .075)), (0, -1, 0), (-s, 0, 0), .072)

        def hcap(u, v):
            return heel.surf(u * 1.15, -.15 + (v + 1) * .40, .006)
        b.shell(hcap, 3, 18, .014, plate_col(), lambda q: {foot_b: 1.0}, plate_zone(), shape=2.8)
        for side_k in (1, -1):
            c = V((ank.x + side_k * .078, ank.y - .01, .135))
            b.sweep([c - V((side_k * .008, 0, 0)), c + V((side_k * .012, 0, 0))], 12, lambda t, a: .030 - .006 * t,
                    lambda t, a, q, n: C_METAL, lambda t, q: {foot_b: 1.0}, lambda t, a: METAL, per=1,
                    up=(0, 1, 0))
        loop = [V((ank.x + math.sin(TAU * i / 20) * .085, ank.y - .02 + math.cos(TAU * i / 20) * .081, .252))
                for i in range(21)]
        b.sweep(loop, 6, lambda t, a: (.022, .011), lambda t, a, q, n: mix(C_PLATE, C_EDGE, smooth(.2, .9, n.z)),
                lambda t, q: {shin_b: 1.0}, lambda t, a: PLATE, caps=(False, False), up=(0, 0, 1))


def build_helmet(b, J):
    c = V((0, .018, 1.866))
    R = V((.140, .164, .146))
    SQ = 2.7

    def dome(az, el, off=0.0):
        ce, se = math.cos(el), math.sin(el)
        k = (abs(ce) ** SQ + abs(se) ** SQ) ** (-1 / SQ)       # boxier crown and cheeks
        d = V((math.sin(az) * ce * k, math.cos(az) * ce * k, se * k))
        p = c + V((R.x * d.x, R.y * d.y, R.z * d.z))
        g = V((d.x / R.x, d.y / R.y, d.z / R.z)).normalized()
        return p + g * off, g
    H = {'head': 1.0}
    with b.mark('helmet'):
        first_face = len(b.faces)
        rows = []
        for i in range(15):
            el = -math.pi / 2 + math.pi * i / 14
            rows.append([b.v(dome(TAU * j / 24, el)[0], mix(C_PLATE, C_PLATE_LO, .45 * smooth(.3, -.8, math.sin(el))), H)
                         for j in range(24)])
        for i in range(14):
            for j in range(24):
                k = (j + 1) % 24
                b.f((rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j]), PLATE)
        if b.outward_faces:
            b.reverse_faces_since(first_face)

        # Brow peak: a heavy forward-jutting V plate, the helmet's heading from every angle.
        def brow(u, v):
            az = u * 1.38
            front = math.cos(az) ** 2
            low = smooth(.1, -1, v)
            el = .26 + (v + 1) * .50 - .14 * max(0.0, 1 - abs(u) * 1.8) * low
            return dome(az, el, .018 + .070 * front * low ** 1.3 + .010 * (1 - u * u))
        b.shell(brow, 4, 30, .024, plate_col(.82), lambda q: H, plate_zone(.82), shape=2.2, grooves=(.72,))

        # Visor: recessed smoked glass under the peak, one cyan slit.
        def visor(u, v):
            az = u * 1.16
            el = -.02 + (v + 1) * .16
            return dome(az, el, .010 + .012 * math.cos(az))
        b.shell(visor, 2, 22, .010, lambda rho, u, v, p, n: C_VISOR, lambda q: H,
                lambda rho, u, v: VISOR, shape=4.0, rim=(.92, .97))
        slit = [dome(math.radians(a), .14, .026)[0] for a in range(-56, 57, 8)]
        b.sweep(slit, 6, lambda t, a: (.007, .004), lambda t, a, q, n: C_LAMP, lambda t, q: H,
                lambda t, a: LAMP, up=(0, 0, 1))

        # Cheek guards, split at a rebreather chin with three grille bars.
        for sgn in (1, -1):
            def cheek(u, v, sgn=sgn):
                az = sgn * (.86 + u * .58)
                el = -.46 + v * .40
                return dome(az, el, .020 + .014 * (1 - u * u) + .012 * smooth(.6, -1, u * sgn * 0 + u))
            b.shell(cheek, 3, 20, .018, plate_col(), lambda q: H, plate_zone(), shape=3.0)

        def chin(u, v):
            az = u * .42
            el = -.66 + (v + 1) * .27
            return dome(az, el, .036 + .012 * (1 - u * u))
        b.shell(chin, 2, 18, .018, plate_col(.86, C_METAL, C_METAL_DK), lambda q: H, lambda rho, u, v: METAL, shape=3.0)
        for k in range(3):
            g = [dome(math.radians(a), -.56 + k * .08, .058)[0] for a in range(-18, 19, 9)]
            b.sweep(g, 5, lambda t, a: (.007, .005), lambda t, a, q, n: C_METAL_DK, lambda t, q: H,
                    lambda t, a: METAL, up=(0, 1, 0))

        # Dorsal keel from the peak over the crown to the regulator: heading from above.
        crest = [dome(0, e, .010)[0] for e in (1.05, 1.30, 1.52)] + [dome(math.pi, e, .010)[0] for e in (1.30, 1.0, .68, .42)]
        b.sweep(crest, 8, lambda t, a: (.016, .034 * (1 - .30 * t)), lambda t, a, q, n: mix(C_PLATE, C_EDGE, max(0.0, math.cos(a))),
                lambda t, q: H, lambda t, a: EDGE if math.cos(a) > .4 else PLATE, per=3, up=(0, 0, 1))

        # Rear: flared neck guard, regulator block with twin amber lamps (the readable back).
        def guard(u, v):
            az = math.pi + u * 1.15
            el = -.70 + (v + 1) * .40
            return dome(az, el, .022 + .034 * smooth(.2, -1, v))
        b.shell(guard, 3, 24, .018, plate_col(), lambda q: H, plate_zone(), shape=3.0)
        p, n = dome(math.pi, .24, .045)
        rot = n.to_track_quat('Y', 'Z').to_matrix().to_4x4()
        b.ellipsoid(p, (.064, .028, .044), rot, 12, 5, lambda la, lo, q, nn: C_METAL, lambda q: H,
                    lambda la, lo: METAL, squash=lambda la, lo: (abs(math.cos(lo)) ** 4 + abs(math.sin(lo)) ** 4) ** -.25)
        for k in (-1, 1):
            q, n = dome(math.pi + k * .24, .25, .072)
            b.ellipsoid(q, (.012, .009, .012), None, 6, 4, lambda la, lo, qq, nn: C_AMBER, lambda qq: H,
                        lambda la, lo: AMBERL)
        for k in (1, -1):
            q, n = dome(k * math.pi / 2, -.08, .0)
            b.sweep([q, q + n * .030], 14, lambda t, a: .044 - .010 * t,
                    lambda t, a, qq, nn: C_METAL if t < .8 else C_METAL_DK, lambda t, qq: H,
                    lambda t, a: METAL, per=1, up=(0, 0, 1))


# ---- rigs ---------------------------------------------------------------------------------------
def accent_col(rig, edge=.86):
    return plate_col(edge, C_ACCENT[rig], C_ACCENT_DK[rig])


def accent_zone(edge=.86):
    return lambda rho, u, v: EDGE if rho > edge + .08 else ACCENT


def dominant_pauldron(b, J, rig):
    """Left (leading, support-side) pauldron in the rig accent: shared family, rig-specific profile."""
    ua0 = J['upper_arm.L'][0]
    # Rigid parts avoid linear-blend collapse when the support arm crosses the chest:
    # the cap rides the clavicle, the lames ride the upper arm beneath it.
    W = lambda p: {'shoulder.L': 1.0}
    WL = lambda p: {'upper_arm.L': 1.0}
    WS = lambda t, q: {'shoulder.L': 1.0}
    big = {'breacher': .175, 'cryo': .160, 'pyro': .165, 'arc': .160}[rig]
    ball = Ball(ua0 + V((-.040, 0, .030)), (0, 1, 0), (-1, 0, 0), big)
    with b.mark('pauldron'):
        def cap(u, v):
            lift = {'breacher': .030 * (1 - u * u), 'cryo': .014, 'pyro': .020 * (1 - u * u) + .018 * smooth(0, 1, -v),
                    'arc': .016}[rig]
            if rig == 'breacher':
                lift += .036 * (1 - v) + .022 * u
            return ball.surf(u * 1.36, .12 + (v + 1) * .62, .018 + lift)
        b.shell(cap, 4, 28, .030, accent_col(rig), W, accent_zone(), shape=2.4, grooves=(.80,))
        n_lames = 3 if rig == 'breacher' else 2
        for k in range(n_lames):
            def lame(u, v, k=k):
                return ball.surf(u * (1.20 - .08 * k), -.18 - .28 * k + (v + 1) * .18, .014 - .004 * k)
            b.shell(lame, 2, 22, .02, accent_col(rig), WL, accent_zone(), shape=3.0)
        if rig == 'cryo':      # radiator fins
            for k in range(3):
                az = -.45 + .45 * k
                base, n = ball.surf(az, .85, .040)
                fin = [base, base + n * .055 + V((0, 0, .02))]
                b.sweep(fin, 4, lambda t, a: (.040 * (1 - .4 * t), .006), lambda t, a, q, nn: C_METAL,
                        WS, lambda t, a: METAL, per=1, up=(0, 1, 0))
        if rig == 'pyro':      # heat-shield flap flaring off the shoulder
            def flap(u, v):
                return ball.surf(u * .95, -.05 + (v + 1) * .30, .060 + .045 * smooth(-1, 1, -v))
            b.shell(flap, 2, 20, .016, plate_col(.86, C_METAL, C_METAL_DK), W, lambda rho, u, v: METAL, shape=3.0)
        if rig == 'arc':       # insulator stack
            for k in range(3):
                base, n = ball.surf(0.0, .95, .045 + k * .022)
                b.sweep([base - n * .006, base + n * .006], 14, lambda t, a, k=k: .042 - .009 * k,
                        lambda t, a, q, nn: mix(C_ACCENT_DK['arc'], C_METAL_DK, .5), WS, lambda t, a: METAL, per=1,
                        up=(0, 1, 0))
        if rig == 'breacher':  # raised rim ridge (impact face)
            ridge = [ball.surf(math.radians(a), .30, .060)[0] for a in range(-70, 71, 10)]
            b.sweep(ridge, 6, lambda t, a: (.012, .016), lambda t, a, q, nn: C_EDGE, WS, lambda t, a: EDGE,
                    up=(0, 0, 1))


def back_anchor(z, th=math.pi, off=.03):
    return torso_surf(z, th, off)


def build_rig(b, J, rig):
    dominant_pauldron(b, J, rig)
    RIBS = {'ribs': 1.0}
    acc, acc_dk = C_ACCENT[rig], C_ACCENT_DK[rig]
    with b.mark('equipment'):
        back, n = back_anchor(1.47, math.pi, .055)
        # Shared harness frame: a dark yoke plate on the back plate.
        def yoke(u, v):
            z = 1.36 + (v + 1) * .13
            th = math.pi + u * .70
            return torso_surf(z, th, .052)
        b.shell(yoke, 2, 18, .02, plate_col(.86, C_METAL, C_METAL_DK), lambda p: RIBS, lambda rho, u, v: METAL,
                shape=3.6)
        if rig == 'breacher':
            # Hydraulic ram accumulator: two stacked accent pressure cylinders across the back on a dark cradle.
            for k, z in enumerate((1.40, 1.535)):
                y = back.y - .078
                pts = [V((-.18, y, z)), V((.18, y, z))]
                b.sweep(pts, 16, lambda t, a: .060 * (1 - .22 * smooth(.9, 1, abs(2 * t - 1))),
                        lambda t, a, q, nn: C_METAL_DK if abs(abs(2 * t - 1) - .62) < .05 else acc,
                        lambda t, q: RIBS, lambda t, a: METAL if abs(abs(2 * t - 1) - .62) < .05 else ACCENT,
                        per=4, up=(0, 0, 1))
                for e in (-1, 1):
                    b.ellipsoid(V((e * .185, y, z)), (.050, .028, .050), Matrix.Rotation(math.pi / 2, 4, 'Z'), 12, 5,
                                lambda la, lo, q, nn: C_METAL, lambda q: RIBS, lambda la, lo: METAL)
            b.ellipsoid(V((.0, back.y - .03, 1.465)), (.10, .045, .12), None, 14, 6,
                        lambda la, lo, q, nn: C_METAL_DK, lambda q: RIBS, lambda la, lo: METAL,
                        squash=lambda la, lo: (abs(math.cos(lo)) ** 4 + abs(math.sin(lo)) ** 4) ** -.25)
            # Breaching shield on the support forearm: broad accent face, dark rim, impact studs.
            fa0, ha = J['forearm.L'][0], J['hand.L'][0]
            fore = Limb(fa0, ha, -1, lambda u, t: .058 - .012 * u)

            def shield(u, v):
                return fore.surf(.10 + (v + 1) * .42, math.pi / 2 + u * 1.15, .052 + .012 * (1 - u * u))
            b.shell(shield, 3, 24, .02, accent_col(rig, .84), lambda p: {'forearm.L': 1.0}, accent_zone(.84),
                    shape=4.0, grooves=(.74,))
        elif rig == 'cryo':
            # Twin dewars standing above the shoulders, manifold, and a coolant line to the firing wrist.
            for e in (-1, 1):
                x, y = e * .105, back.y - .085
                pts = [V((x, y, 1.20)), V((x, y, 1.50)), V((x, y, 1.84))]
                b.sweep(pts, 14, lambda t, a: .064 * (1 - .5 * smooth(.92, 1.0, t)) * (1 - .4 * smooth(.08, 0, t)),
                        lambda t, a, q, nn: acc if t > .66 else (C_EDGE if abs(t - .30) < .03 or abs(t - .48) < .03 else mix(C_METAL, C_PLATE, .35)),
                        lambda t, q: RIBS, lambda t, a: ACCENT if t > .66 else METAL, per=4, up=(0, 1, 0))
                b.ellipsoid(V((x, y, 1.865)), (.020, .018, .020), None, 8, 4, lambda la, lo, q, nn: C_LAMP,
                            lambda q: RIBS, lambda la, lo: GLOW[rig])
            b.ellipsoid(V((0, back.y - .06, 1.30)), (.14, .05, .055), None, 14, 6, lambda la, lo, q, nn: C_METAL_DK,
                        lambda q: RIBS, lambda la, lo: METAL,
                        squash=lambda la, lo: (abs(math.cos(lo)) ** 4 + abs(math.sin(lo)) ** 4) ** -.25)
            ua0, fa0 = J['upper_arm.R'][0], J['forearm.R'][0]
            hR = J['hand.R'][0]
            hose = [V((.16, back.y - .06, 1.30)), V((.25, -.15, 1.36)), V((.335, -.115, 1.38)),
                    fa0 + V((.005, -.075, -.01)), fa0.lerp(hR, .55) + V((.035, -.04, 0)), hR + V((.01, -.035, .02))]

            def hose_w(t, q):
                if t < .22:
                    return {'ribs': 1.0}
                if t < .45:
                    return {'ribs': max(0.0, 1 - (t - .22) / .23), 'upper_arm.R': min(1.0, (t - .22) / .23)}
                if t < .62:
                    return {'upper_arm.R': max(0.0, 1 - (t - .45) / .17), 'forearm.R': min(1.0, (t - .45) / .17)}
                return {'forearm.R': 1.0}
            b.sweep(hose, 7, lambda t, a: .019, lambda t, a, q, nn: mix(C_RUBBER, acc_dk, .35 * (1 if (t * 18) % 2 < 1 else 0)),
                    hose_w, lambda t, a: RUBBER, per=4, up=(0, 0, 1))
            # Wrist cuff weighted wholly to hand.R (runtime coolant-grip anchor).
            loop = [hR + V((math.cos(TAU * i / 14) * .050, math.sin(TAU * i / 14) * .050, .0)) for i in range(15)]
            b.sweep(loop, 6, lambda t, a: (.016, .012), lambda t, a, q, nn: acc, lambda t, q: {'hand.R': 1.0},
                    lambda t, a: ACCENT, caps=(False, False), up=(0, 0, 1))
        elif rig == 'pyro':
            # Squat fuel drum low across the back, end caps in the accent, two angled heat stacks.
            y = back.y - .095
            pts = [V((-.20, y, 1.30)), V((.20, y, 1.30))]
            b.sweep(pts, 18, lambda t, a: .095 * (1 - .3 * smooth(.88, 1, abs(2 * t - 1))),
                    lambda t, a, q, nn: acc if abs(2 * t - 1) > .78 or abs(2 * t - 1) < .30 else (C_EDGE if abs(abs(2 * t - 1) - .38) < .04 else mix(C_METAL, C_METAL_DK, .4 * (1 - nn.z))),
                    lambda t, q: RIBS, lambda t, a: ACCENT if abs(2 * t - 1) > .78 or abs(2 * t - 1) < .30 else METAL,
                    per=4, up=(0, 0, 1))
            for e in (-1, 1):
                b.ellipsoid(V((e * .205, y, 1.30)), (.080, .030, .080), Matrix.Rotation(math.pi / 2, 4, 'Z'), 14, 5,
                            lambda la, lo, q, nn: acc, lambda q: RIBS, lambda la, lo: ACCENT)
                stack = [V((e * .10, y - .02, 1.38)), V((e * .17, y - .05, 1.55)), V((e * .23, y - .06, 1.72))]
                b.sweep(stack, 10, lambda t, a: .030 + .012 * smooth(.7, 1, t),
                        lambda t, a, q, nn: C_METAL_DK if t < .85 else C_EDGE, lambda t, q: RIBS,
                        lambda t, a: METAL, per=3, up=(0, 1, 0))
                b.ellipsoid(stack[-1] + V((0, 0, .004)), (.030, .010, .030), None, 10, 3, lambda la, lo, q, nn: C_AMBER,
                            lambda q: RIBS, lambda la, lo: GLOW[rig])
            b.ellipsoid(V((0, back.y - .04, 1.47)), (.09, .04, .07), None, 12, 5, lambda la, lo, q, nn: C_METAL_DK,
                        lambda q: RIBS, lambda la, lo: METAL)
        elif rig == 'arc':
            # Capacitor mast: base housing, a spine column and three induction rings rising past the helmet.
            y = back.y - .085
            b.ellipsoid(V((0, y + .02, 1.40)), (.13, .055, .10), None, 14, 6,
                        lambda la, lo, q, nn: C_ACCENT['arc'] if nn.z > .55 else C_METAL_DK,
                        lambda q: RIBS, lambda la, lo: METAL,
                        squash=lambda la, lo: (abs(math.cos(lo)) ** 4 + abs(math.sin(lo)) ** 4) ** -.25)
            for side in (-1, 1):
                base = V((side * .069, y, 1.41))
                tip = V((side * .225, y - .12, 1.99))
                axis = (tip - base).normalized()
                lateral = axis.cross(V((0, 1, 0))).normalized()
                rear = axis.cross(lateral)
                b.sweep([base, tip], 12, lambda t, a: .045 - .017 * t,
                        lambda t, a, q, nn: C_METAL, lambda t, q: RIBS, lambda t, a: METAL,
                        per=3, up=(0, 1, 0))
                for t in (.37, .57, .77):
                    center = base.lerp(tip, t)
                    radius = .084 - .024 * t
                    loop = [center + radius * (lateral * math.cos(TAU*i/16) + rear * math.sin(TAU*i/16))
                            for i in range(17)]
                    b.sweep(loop, 6, lambda t, a: .018, lambda t, a, q, nn: acc,
                            lambda t, q: RIBS, lambda t, a: ACCENT, per=1, caps=(False, False), up=axis)
                b.ellipsoid(tip, (.032, .032, .032), None, 10, 5, lambda la, lo, q, nn: acc,
                            lambda q: RIBS, lambda la, lo: GLOW[rig])
            # Discharge cable down the support arm.
            fa0, hL = J['forearm.L'][0], J['hand.L'][0]
            cable = [V((-.13, y + .02, 1.36)), V((-.26, -.12, 1.40)), V((-.33, -.10, 1.36)), fa0 + V((-.01, -.07, -.02)),
                     fa0.lerp(hL, .6) + V((-.04, -.03, 0))]

            def cw(t, q):
                if t < .3:
                    return {'ribs': 1.0}
                if t < .55:
                    return {'ribs': max(0.0, 1 - (t - .3) / .25), 'upper_arm.L': min(1.0, (t - .3) / .25)}
                if t < .7:
                    return {'upper_arm.L': max(0.0, 1 - (t - .55) / .15), 'forearm.L': min(1.0, (t - .55) / .15)}
                return {'forearm.L': 1.0}
            b.sweep(cable, 6, lambda t, a: .015, lambda t, a, q, nn: mix(C_RUBBER, acc_dk, .3), cw,
                    lambda t, a: RUBBER, per=4, up=(0, 0, 1))


# ---- assembly -------------------------------------------------------------------------------------
def make_objects(J):
    env = Envelope(J)
    objs, receipts = {}, {}
    body = kit.Builder(PAL, outward_faces='--candidate' not in ARGS)
    build_body(body, J, env)
    objs['k10-body'] = body.to_object('k10-body')
    receipts['k10-body'] = {'triangles': body.tris(), 'parts': body.parts}
    for rig in RIGS:
        rb = kit.Builder(PAL, outward_faces=body.outward_faces)
        build_rig(rb, J, rig)
        name = 'k10-rig-' + rig
        objs[name] = rb.to_object(name)
        receipts[name] = {'triangles': rb.tris(), 'parts': rb.parts}
    # _RIG_PAINT: 1 on accent faces that the runtime paints with the rig colour (upper-arm pauldron only);
    # backpack and forearm accents stay 0 so their vertex colour survives the equipment rule.
    names = list(PAL.zones)
    for name, o in objs.items():
        mesh = o.data
        paint = mesh.attributes.new('rig_paint', 'FLOAT', 'FACE')
        uv = mesh.uv_layers.active
        accent_uv = PAL.uv(ACCENT)
        for poly in mesh.polygons:
            u = uv.data[poly.loop_indices[0]].uv
            is_accent = abs(u[0] - accent_uv[0]) < 1e-4 and abs(u[1] - accent_uv[1]) < 1e-4
            vg = o.vertex_groups
            top = max(mesh.vertices[poly.vertices[0]].groups, key=lambda g: g.weight, default=None)
            bone = vg[top.group].name if top else ''
            paint.data[poly.index].value = 1.0 if (is_accent and bone.startswith(('upper_arm', 'shoulder'))) else 0.0
    return objs, receipts


def main():
    J = load_joints()
    scene = bpy.context.scene
    WORK.mkdir(parents=True, exist_ok=True)
    images = PAL.images('marine', WORK / 'palette')
    objs, receipts = make_objects(J)
    ao_samples = int(next((a.split('=')[1] for a in ARGS if a.startswith('--ao=')), 96))
    body = objs['k10-body']
    for name, o in objs.items():
        for other in objs.values():
            other.hide_render = not (other is o or (other is body))
        ao = kit.bake_ao(o, distance=.18, samples=ao_samples)
        kit.apply_ao(o, ao, lo=.42, gamma=.9)
    for o in objs.values():
        o.hide_render = False
        o.data.materials.clear()
    mat = kit.palette_material('opus-marine', PAL, images, emit_strength=3.0)
    mat.use_backface_culling = True
    for o in objs.values():
        o.data.materials.append(mat)
    # Export through the retained-skeleton writer (source Z-up frame).
    material = {'name': 'opus-marine', 'extras': {'k10Original': True, 'opusCandidate': True},
                'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 1.0, 'roughnessFactor': 1.0,
                                         'metallicRoughnessTexture': {'index': 1}},
                'emissiveTexture': {'index': 0}, 'emissiveFactor': [1, 1, 1],
                'extensions': {'KHR_materials_emissive_strength': {'emissiveStrength': 3.0}}}
    order = ['k10-body'] + ['k10-rig-' + r for r in RIGS]
    for n in order:
        objs[n].data.transform(D)
        objs[n].data.update()
    contract.export_marine([objs[n] for n in order], OUT_GLB, material=material, images=images)
    for n in order:
        objs[n].data.transform(Di)
        objs[n].data.update()
    zs = [v.co.z for v in body.data.vertices]
    xs = [v.co.x for v in body.data.vertices]
    ys = [v.co.y for v in body.data.vertices]
    report = {'meshes': receipts, 'body_bounds_m': {'x': [round(min(xs), 3), round(max(xs), 3)],
                                                     'y': [round(min(ys), 3), round(max(ys), 3)],
                                                     'z': [round(min(zs), 3), round(max(zs), 3)]},
              'body_plus_largest_rig': receipts['k10-body']['triangles'] + max(receipts['k10-rig-' + r]['triangles'] for r in RIGS),
              'glb_bytes': OUT_GLB.stat().st_size}
    print('MARINE REPORT', json.dumps(report), flush=True)
    (WORK / 'report.json').write_text(json.dumps(report, indent=1))
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'marine.blend'))
    if '--review' in ARGS:
        import marine_review
        marine_review.review(objs, J, ARGS)


main()
