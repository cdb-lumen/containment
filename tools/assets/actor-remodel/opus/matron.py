"""Opus candidate: Brood Matron. Original MIT model, rig and motion.

  blender -b -P tools/assets/actor-remodel/opus/matron.py                 # build + export matron.glb
  blender -b -P tools/assets/actor-remodel/opus/matron.py -- --review     # + studio/game review renders

Authoring frame: Blender metres, Z up, the animal faces -Y (glTF +Z after export), origin on the
deck at the centre of the planted-leg ring. Every surface is generated analytically below; legs are
solved with an analytic two-bone IK per frame and baked to plain FK keys, so the GLB carries no
constraints, drivers or helper objects.
"""
import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector as V, Matrix, Quaternion

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit
from kit import lin, mix, smooth, TAU

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = kit.HERE
OUT_GLB = HERE / 'matron.glb'
WORK = kit.ROOT / 'artifacts/actor-remodel/opus/matron'
FPS = 50   # every native phase mark (0.66 / 0.78 / 1.28 s) lands on a frame

# ---- palette -----------------------------------------------------------------------------------
PAL = kit.Palette()
CARAPACE = PAL.add('carapace', .54, .08)
MEMBRANE = PAL.add('membrane', .46, 0)
SAC = PAL.add('sac', .50, 0)
BRONZE = PAL.add('bronze', .48, .60)
IVORY = PAL.add('ivory', .64, .02)
AMBER = PAL.add('amber', .30, 0, (1.0, .52, .08))
VENT = PAL.add('vent', .34, 0)

C_TOP, C_MID, C_UNDER, C_CREST = lin(0x274449), lin(0x172d33), lin(0x0b171c), lin(0x416a6b)
BR, BR_EDGE = lin(0x7c5a2e), lin(0xb08a52)
IV, IV_ROOT = lin(0xd6c49c), lin(0x93805b)
WINE, WINE_DARK = lin(0x5a2034), lin(0x2e0e1b)
SAC_MID, SAC_LIGHT, SAC_DARK = lin(0x5f2c66), lin(0x83508a), lin(0x2e1036)
AMB = lin(0xffa83c)


def carapace(n, crest=0.0):
    up = max(-1.0, min(1.0, n.z))
    c = mix(C_UNDER, C_MID, smooth(-.7, .1, up))
    c = mix(c, C_TOP, smooth(.1, .8, up))
    return mix(c, C_CREST, crest)


# ---- layout ------------------------------------------------------------------------------------
THORAX = dict(c=V((0, -.47, .98)), r=V((.56, .74, .40)))
HEAD = dict(c=V((0, -1.33, .93)), r=V((.33, .35, .27)))
ABD_PATH = [V((0, .10, .98)), V((0, .55, 1.13)), V((0, 1.05, 1.20)), V((0, 1.52, 1.13)), V((0, 1.90, .99))]
ABD_W, ABD_H = .80, .72
RIBS = [.17, .29, .41, .53, .65, .77, .87]


def abd_radius(t):
    """Gravid abdomen half-width / half-height at spine parameter t (0 petiole, 1 vent)."""
    body = math.sin(math.pi * (.035 + .93 * t)) ** .62
    neck = smooth(0, .16, t)
    k = (.20 + .80 * neck) * body
    pinch = sum(math.exp(-((t - r) / .022) ** 2) for r in RIBS)
    k *= 1 - .055 * pinch
    return ABD_W * k + .05 * (1 - neck), ABD_H * k + .05 * (1 - neck)


ABD_SPINE = kit.catmull(ABD_PATH, 10)
ABD_FR = kit.frames(ABD_SPINE, (0, 0, 1))


def abd_frame(t):
    x = t * (len(ABD_SPINE) - 1)
    i = min(int(x), len(ABD_SPINE) - 2)
    f = x - i
    p = ABD_SPINE[i].lerp(ABD_SPINE[i + 1], f)
    tan, u, v = [a.lerp(b, f).normalized() for a, b in zip(ABD_FR[i], ABD_FR[i + 1])]
    return p, tan, u, v


def abd_point(t, a, out=0.0):
    p, tan, u, v = abd_frame(t)
    rw, rh = abd_radius(t)
    k = 1 + .13 * max(0.0, -math.cos(a)) ** 2      # gravid: the belly hangs below the hoops
    q = p + u * ((rh * k + out) * math.cos(a)) + v * ((rw * k + out) * math.sin(a))
    n = (u * (math.cos(a) / (rh * k)) + v * (math.sin(a) / (rw * k))).normalized()
    return q, n


# Legs: (coxa y, foot tip x/y, knee height). Side L = +X (the animal faces -Y).
LEG_DEF = [(-.88, (1.26, -1.58), 1.52), (-.62, (1.78, -.70), 1.46), (-.35, (1.82, .38), 1.42), (-.08, (1.42, 1.26), 1.36)]
LEGS = []
for i, (cy, tip, kz) in enumerate(LEG_DEF):
    for s, side in ((1, 'L'), (-1, 'R')):
        C = V((s * .40, cy, .86))
        F = V((s * tip[0], tip[1], 0.0))
        d = (F - C).to_2d().to_3d()
        lh = d.length
        d.normalize()
        H = C + d * .17 + V((0, 0, .07))
        K = C + d * (.52 * lh)
        K.z = kz
        A = C + d * (.90 * lh)
        A.z = .31
        LEGS.append(dict(i=i + 1, s=s, side=side, C=C, H=H, K=K, A=A, F=F, d=d, lh=lh,
                         name=f'{i + 1}_{side}'))


def mirror(p, s):
    return V((p[0] * s, p[1], p[2]))


# ---- skeleton ----------------------------------------------------------------------------------
def bone_list():
    b = [('root', (0, 0, 0), (0, -.45, 0), None, 0),
         ('body', (0, -.08, .97), (0, -1.02, 1.0), 'root', 0),
         ('head', (0, -1.08, .95), (0, -1.58, .95), 'body', 0),
         ('abdomen_1', ABD_PATH[0], (0, .72, 1.17), 'body', 0),
         ('abdomen_2', (0, .72, 1.17), (0, 1.38, 1.18), 'abdomen_1', 0),
         ('abdomen_3', (0, 1.38, 1.18), (0, 1.86, 1.01), 'abdomen_2', 0),
         ('vent', (0, 1.86, 1.01), (0, 2.12, .93), 'abdomen_3', 0)]
    for s, side in ((1, 'L'), (-1, 'R')):
        b.append((f'mandible_{side}', mirror((.15, -1.56, .80), s), mirror((.21, -1.92, .73), s), 'head', 0))
        b.append((f'palp_{side}', mirror((.085, -1.52, .73), s), mirror((.15, -1.84, .54), s), 'head', 0))
    for L in LEGS:
        n = L['name']
        b += [(f'coxa_{n}', L['C'], L['H'], 'body', 0), (f'femur_{n}', L['H'], L['K'], f'coxa_{n}', 0),
              (f'tibia_{n}', L['K'], L['A'], f'femur_{n}', 0), (f'tarsus_{n}', L['A'], L['F'], f'tibia_{n}', 0)]
    return b


# ---- geometry ----------------------------------------------------------------------------------
def build(b):
    W = lambda name: (lambda *a: {name: 1.0})

    def abd_weight(t):
        w1 = 1 - smooth(.30, .44, t)
        w3 = smooth(.62, .76, t)
        w2 = max(0.0, 1 - w1 - w3)
        w = {'abdomen_1': w1, 'abdomen_2': w2, 'abdomen_3': w3}
        if t < .06:
            w = {'body': 1 - t / .06, 'abdomen_1': t / .06}
        return {k: v for k, v in w.items() if v > .001}

    # -- abdomen membrane: gravid sac between hoops
    with b.mark('abdomen sac'):
        def sac_col(t, a, q, n):
            rib = max(math.exp(-((t - r) / .03) ** 2) for r in RIBS)
            belly = smooth(.1, -.8, math.cos(a))
            c = mix(SAC_MID, SAC_LIGHT, .55 * belly + .25 * (1 - rib))
            c = mix(c, SAC_DARK, .65 * rib)
            if t < .07 or t > .97:
                c = mix(c, WINE, .7)
            return c
        b.sweep(ABD_SPINE, 30, lambda t, a: (
            (abd_radius(t)[1] * (1 + .13 * max(0.0, -math.cos(a)) ** 2)),
            (abd_radius(t)[0] * (1 + .13 * max(0.0, -math.cos(a)) ** 2))),
            sac_col, lambda t, q: abd_weight(t), lambda t, a: SAC, caps=(True, False), up=(0, 0, 1))
    # -- hoops (segmental ribs) with bronze terminals, and shingled dorsal scutes
    with b.mark('abdomen hoops'):
        for k, tr in enumerate(RIBS):
            span = math.radians(118 - 6 * abs(k - 3))
            pts = [abd_point(tr, -span + 2 * span * j / 17, .018)[0] for j in range(18)]
            w = abd_weight(tr)

            def rib_r(t, a, k=k):
                swell = .55 + .45 * math.sin(math.pi * t) ** .5
                return (.066 * swell, .046 * swell)

            def rib_col(t, a, q, n):
                end = smooth(.86, .95, abs(2 * t - 1))
                return mix(carapace(n, .25 * max(0, n.z)), BR, end)
            p0, tan, u, v = abd_frame(tr)
            b.sweep(pts, 7, rib_r, rib_col, lambda t, q, w=w: w,
                    lambda t, a: BRONZE if abs(2 * t - 1) > .9 else CARAPACE, up=tuple(tan))
        for k, tr in enumerate(RIBS[:-1]):
            w = abd_weight(tr + .04)
            half = .055 + .01 * math.sin(math.pi * (k + .5) / 6)

            def scute(u, v, tr=tr, half=half):
                t = tr + .012 + (v + 1) * half
                a = u * .52
                q, n = abd_point(t, a, .045 + .055 * (1 - u * u) * (.6 + .4 * (v + 1) / 2))
                return q, n

            def scute_col(rho, u, v, p, n):
                return mix(carapace(n, .55 * (1 - abs(u)) ** 3), BR, smooth(.80, .93, rho))
            b.shell(scute, 4, 18, .03, scute_col, lambda p, w=w: w,
                    lambda rho, u, v: BRONZE if rho > .9 else CARAPACE, shape=3.0, rim=(.90, .965))
    # -- spiracle collars along the flanks, between hoops
    with b.mark('spiracles'):
        for s in (1, -1):
            for k in range(5):
                t = (RIBS[k + 1] + RIBS[k + 2]) / 2
                a = s * math.radians(98)
                q, n = abd_point(t, a, .0)
                rot = n.to_track_quat('Y', 'Z').to_matrix().to_4x4()
                w = abd_weight(t)
                b.ellipsoid(q, (.055, .028, .085), rot, 8, 4, lambda la, lo, p, nn: BR, lambda p, w=w: w,
                            lambda la, lo: BRONZE)
                b.ellipsoid(q + n * .022, (.03, .012, .058), rot, 6, 3, lambda la, lo, p, nn: WINE_DARK,
                            lambda p, w=w: w, lambda la, lo: VENT)
    # -- brood vent: the weapon end. Bronze trumpet lip, wine dome, five ivory hooks.
    with b.mark('brood vent'):
        p, tan, u, v = abd_frame(.985)
        ax = (V((0, 2.10, .92)) - p).normalized()
        trumpet = [p - ax * .06, p + ax * .05, p + ax * .12, p + ax * .16]

        def tr_r(t, a):
            r = .13 + .10 * smooth(.25, 1, t) ** 1.4
            return (r * .92, r)

        def tr_col(t, a, q, n):
            return mix(WINE, mix(BR, BR_EDGE, smooth(.75, 1, t)), smooth(.2, .6, t))
        b.sweep(trumpet, 12, tr_r, tr_col, lambda t, q: {'vent': 1.0},
                lambda t, a: BRONZE if t > .35 else MEMBRANE, caps=(False, False), up=tuple(u), per=3)
        b.ellipsoid(p + ax * .08, (.15, .10, .14), ax.to_track_quat('Y', 'Z').to_matrix().to_4x4(), 10, 5,
                    lambda la, lo, q, n: mix(WINE_DARK, SAC_LIGHT, smooth(-.2, .9, la)),
                    W('vent'), lambda la, lo: VENT)
        for k in range(5):
            a = math.radians(-100 + 50 * k)
            radial = (u * math.cos(a) + v * math.sin(a)).normalized()
            base = p + ax * .12 + radial * .19
            pts = [base, base + radial * .09 + ax * .06, base + radial * .15 + ax * .13 + u * .02,
                   base + radial * .13 + ax * .21 + u * .08]
            b.sweep(pts, 7, lambda t, a2: .045 * (1 - t) ** .8 + .002,
                    lambda t, a2, q, n: mix(BR, IV, smooth(.12, .3, t)) if t < .3 else mix(IV, IV_ROOT, .25 * (1 - t)),
                    lambda t, q: {'vent': 1.0}, lambda t, a2: IVORY if t > .2 else BRONZE, per=3,
                    up=tuple(u))
    # -- petiole: a ringed wine waist
    with b.mark('petiole'):
        pts = [V((0, -.02, .97)), V((0, .08, .98)), V((0, .19, 1.0))]
        b.sweep(pts, 12, lambda t, a: .27 - .06 * math.sin(math.pi * t),
                lambda t, a, q, n: mix(WINE, BR, smooth(.08, 0, abs(t - .5) - .32)),
                lambda t, q: {'body': 1 - t, 'abdomen_1': t}, lambda t, a: MEMBRANE, caps=(False, False), per=3)
    # -- thorax core and shingled mantle shields
    tc, trr = THORAX['c'], THORAX['r']

    def thorax_pt(y, a, off):
        k = max(1e-3, 1 - ((y - tc.y) / trr.y) ** 2) ** .5
        p = V((trr.x * k * math.sin(a), y, tc.z + trr.z * k * math.cos(a)))
        g = V((p.x / trr.x ** 2, (p.y - tc.y) / trr.y ** 2, (p.z - tc.z) / trr.z ** 2)).normalized()
        return p + g * off, g
    with b.mark('thorax core'):
        b.ellipsoid(tc, trr, None, 22, 12, lambda la, lo, p, n: mix(WINE_DARK, C_MID, smooth(-.3, .5, n.z)),
                    lambda p: {'body': 1.0}, lambda la, lo: MEMBRANE)
    with b.mark('mantle shields'):
        for k, (yc, off, half, wide) in enumerate([(-.10, .035, .29, 1.00), (-.47, .065, .30, 1.08), (-.84, .095, .27, 1.02)]):
            def shield(u, v, yc=yc, off=off, half=half, wide=wide):
                y = yc + v * half
                a = u * wide
                keel = .075 * (1 - min(1, abs(u) * 1.6)) ** 2 * (1 - .4 * v)
                lift = off + .05 * (1 - u * u) + .05 * smooth(-.2, 1, v)     # rear edge rides over the next band
                return thorax_pt(y, a, lift + keel)

            def shield_col(rho, u, v, p, n, k=k):
                crest = .6 * max(0.0, 1 - abs(u) * 3) ** 2
                c = carapace(n, crest)
                rear = smooth(.25, 1, v)
                return mix(c, mix(BR, BR_EDGE, .3), smooth(.80 - .1 * rear, .92 - .06 * rear, rho))
            b.shell(shield, 4, 22, .04, shield_col, lambda p: {'body': 1.0},
                    lambda rho, u, v: BRONZE if rho > .88 else CARAPACE, shape=3.2, rim=(.90, .965),
                    taper=lambda v: 1 - .08 * v, grooves=(.66, .76), groove_depth=.006)
            for s in (1, -1):
                base, n = thorax_pt(yc + .08, s * (wide - .08), off + .03)
                tipd = (V((s, .45, -.05))).normalized()
                pts = [base - tipd * .03, base + tipd * .14, base + tipd * .26 + V((0, .05, .02))]
                b.sweep(pts, 6, lambda t, a: .055 * (1 - t) ** .9 + .002,
                        lambda t, a, q, n: mix(BR, IV, smooth(.15, .4, t)), lambda t, q: {'body': 1.0},
                        lambda t, a: IVORY if t > .3 else BRONZE, per=3)
    # -- head: petrol cranium, ivory face shield, swept horns, amber ocelli, mandibles, palps
    hc, hr = HEAD['c'], HEAD['r']

    def head_pt(az, el, off):
        d = V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        p = hc + V((hr.x * d.x, hr.y * d.y, hr.z * d.z))
        g = V(((p.x - hc.x) / hr.x ** 2, (p.y - hc.y) / hr.y ** 2, (p.z - hc.z) / hr.z ** 2)).normalized()
        return p + g * off, g
    with b.mark('head'):
        b.ellipsoid(hc, hr, None, 18, 10, lambda la, lo, p, n: carapace(n), lambda p: {'head': 1.0},
                    lambda la, lo: CARAPACE)
        b.ellipsoid(V((0, -1.58, .76)), (.15, .10, .09), None, 10, 5, lambda la, lo, p, n: WINE,
                    lambda p: {'head': 1.0}, lambda la, lo: MEMBRANE)

        def face(u, v):
            az, el = u * 1.0, .38 + v * .62
            keel = .05 * max(0.0, 1 - abs(u) * 2.4) ** 2
            return head_pt(az, el, .035 + .03 * (1 - u * u) + keel)

        def face_col(rho, u, v, p, n):
            return mix(mix(IV, IV_ROOT, .35 * smooth(.2, 1, -v)), BR, smooth(.84, .95, rho))
        b.shell(face, 4, 24, .035, face_col, lambda p: {'head': 1.0},
                lambda rho, u, v: BRONZE if rho > .9 else IVORY, shape=2.6, rim=(.90, .965),
                taper=lambda v: .78 + .22 * v, grooves=(.74,), groove_depth=.005)
        for s in (1, -1):
            base, n = head_pt(s * .62, .95, .03)
            pts = [base - V((0, 0, .03)), base + V((s * .06, .10, .16)), base + V((s * .17, .30, .36)),
                   base + V((s * .24, .55, .45)), base + V((s * .25, .74, .44))]
            b.sweep(pts, 9, lambda t, a: .085 * (1 - t) ** .85 + .002,
                    lambda t, a, q, n: mix(BR, mix(IV, IV_ROOT, .3 * t), smooth(.06, .16, t)),
                    lambda t, q: {'head': 1.0}, lambda t, a: IVORY if t > .1 else BRONZE, per=3)
            for j, (az, el, r) in enumerate([(.30, .10, .054), (.50, .28, .046), (.66, .46, .038)]):
                q, n = head_pt(s * az, el, .035)
                rot = n.to_track_quat('Y', 'Z').to_matrix().to_4x4()
                b.ellipsoid(q - n * .005, (r * 1.45, r * .7, r * 1.45), rot, 8, 4, lambda la, lo, p, nn: C_UNDER,
                            lambda p: {'head': 1.0}, lambda la, lo: CARAPACE)
                b.ellipsoid(q + n * .012, (r, r * .9, r), rot, 8, 5, lambda la, lo, p, nn: AMB,
                            lambda p: {'head': 1.0}, lambda la, lo: AMBER)
            m = f'mandible_{"L" if s > 0 else "R"}'
            pts = [mirror((.14, -1.52, .82), s), mirror((.20, -1.66, .80), s), mirror((.26, -1.84, .74), s),
                   mirror((.18, -2.00, .70), s), mirror((.045, -2.03, .72), s)]
            b.sweep(pts, 9, lambda t, a: (.050 * (1 - t) ** .7 + .002, .085 * (1 - t) ** .8 + .003),
                    lambda t, a, q, n: mix(BR, mix(IV, IV_ROOT, .2), smooth(.06, .2, t)),
                    lambda t, q, m=m: {m: 1.0}, lambda t, a: IVORY if t > .12 else BRONZE, per=3)
            for j in range(3):
                f = .38 + .17 * j
                c = V(kit.catmull(pts, 8)[int(f * 32)])
                inward = V((-s, -.2, 0)).normalized()
                b.sweep([c, c + inward * .07 + V((0, -.02, 0))], 5, lambda t, a: .026 * (1 - t) + .001,
                        lambda t, a, q, n: IV, lambda t, q, m=m: {m: 1.0}, lambda t, a: IVORY)
            pl = f'palp_{"L" if s > 0 else "R"}'
            pts = [mirror((.085, -1.50, .74), s), mirror((.10, -1.70, .62), s), mirror((.15, -1.84, .52), s),
                   mirror((.17, -1.90, .53), s)]
            b.sweep(pts, 7, lambda t, a: .045 * (1 - .55 * t),
                    lambda t, a, q, n: IV if t > .85 else mix(carapace(n), C_UNDER, .3),
                    lambda t, q, pl=pl: {pl: 1.0}, lambda t, a: IVORY if t > .85 else CARAPACE, per=3)
    # -- legs: armoured femur with keel + flexor tendon, flanged knee, tapered tibia, ivory tarsal claw
    for L in LEGS:
        n_ = L['name']
        cox, fem, tib, tar = (f'{k}_{n_}' for k in ('coxa', 'femur', 'tibia', 'tarsus'))
        C, H, K, A, F, d, s = L['C'], L['H'], L['K'], L['A'], L['F'], L['d'], L['s']
        out = d.cross(V((0, 0, 1))) * s  # horizontal, perpendicular to the leg plane
        with b.mark('legs'):
            b.sweep([C - d * .05, C + d * .06 + V((0, 0, .03)), H], 9, lambda t, a: .15 - .03 * t,
                    lambda t, a, q, n: mix(carapace(n), BR, smooth(.6, .9, t)), lambda t, q, c=cox: {c: 1.0},
                    lambda t, a: BRONZE if t > .7 else CARAPACE, per=2)
            mid = H.lerp(K, .5) + V((0, 0, .08)) + d * .03
            femur_pts = [H - (K - H).normalized() * .06, H.lerp(mid, .5), mid, K]

            def fem_r(t, a):
                r = .105 + .055 * math.sin(math.pi * min(1, t * 1.15)) ** .8 - .02 * t
                r *= 1 + .07 * (math.exp(-((t - .72) / .02) ** 2) + math.exp(-((t - .80) / .02) ** 2))
                keel = 1 + .22 * max(0.0, math.cos(a)) ** 8
                return (r * keel, r * .80)

            def fem_col(t, a, q, n):
                crest = .55 * max(0.0, math.cos(a)) ** 10
                ridge = math.exp(-((t - .72) / .025) ** 2) + math.exp(-((t - .80) / .025) ** 2)
                c = mix(carapace(n, crest), BR, .45 * min(1.0, ridge) * max(0.0, math.cos(a)) ** 2)
                return mix(c, BR, smooth(.88, .97, t))
            b.sweep(femur_pts, 9, fem_r, fem_col, lambda t, q, f=fem: {f: 1.0},
                    lambda t, a: BRONZE if t > .93 else CARAPACE, per=3, up=tuple(V((0, 0, 1)) + d * .3))
            # Flexor tendon along the inner underside of the femur.
            under = ((K - H).cross(out) * s).normalized()
            tpts = [H + under * .09 + d * .03, H.lerp(K, .5) + under * .13, K + under * .07 - (K - H).normalized() * .08]
            b.sweep(tpts, 5, lambda t, a: .030 - .01 * abs(t - .5),
                    lambda t, a, q, n: mix(WINE, WINE_DARK, .3), lambda t, q, f=fem: {f: 1.0},
                    lambda t, a: MEMBRANE, per=3)
            # Knee: the femur's distal flange hoods the joint on the extensor side, over a wine membrane.
            kd = (K - H).normalized()
            hood_up = tuple(V((0, 0, 1)) + d * .4)
            b.sweep([K - kd * .16, K - kd * .05, K + kd * .05], 10,
                    lambda t, a: (.088 + .03 * t) * (1 + .45 * t * max(0.0, math.cos(a)) ** 2),
                    lambda t, a, q, n: mix(carapace(n), mix(BR, BR_EDGE, .5 * t), smooth(.35, .85, t)),
                    lambda t, q, f=fem: {f: 1.0}, lambda t, a: BRONZE if t > .6 else CARAPACE,
                    caps=(False, False), per=2, up=hood_up)
            b.ellipsoid(K, (.085, .085, .085), None, 8, 5, lambda la, lo, p, n: WINE,
                        lambda p, f=fem, tb=tib: {f: .5, tb: .5}, lambda la, lo: MEMBRANE)
            spur_dir = (kd * .85 + V((0, 0, .45)) + out * .15).normalized()
            sb = K + V((0, 0, .09)) + kd * .02
            b.sweep([sb, sb + spur_dir * .09, sb + spur_dir * .17 + V((0, 0, -.015))], 6,
                    lambda t, a: .042 * (1 - t) + .002, lambda t, a, q, n: mix(BR, IV, smooth(.1, .4, t)),
                    lambda t, q, f=fem: {f: 1.0}, lambda t, a: IVORY if t > .3 else BRONZE, per=2)
            # Tibia: long taper; two growth ridges below the knee carry the wear; small ankle cuff.
            td = (A - K).normalized()
            tmid = K.lerp(A, .45) + out * .05

            def tib_r(t, a):
                ridge = .14 * (math.exp(-((t - .10) / .018) ** 2) + math.exp(-((t - .17) / .018) ** 2))
                return (.084 - .042 * t) * (1 + ridge) * (1 + .10 * max(0.0, math.cos(a)) ** 6)

            def tib_col(t, a, q, n):
                ridge = math.exp(-((t - .10) / .02) ** 2) + math.exp(-((t - .17) / .02) ** 2)
                c = mix(carapace(n, .25 * max(0.0, math.cos(a)) ** 8), BR, smooth(.9, .99, t))
                return mix(c, BR, .55 * min(1.0, ridge))
            b.sweep([K - td * .02, K.lerp(tmid, .5), tmid, A], 8, tib_r, tib_col,
                    lambda t, q, tb=tib: {tb: 1.0}, lambda t, a: BRONZE if t > .95 else CARAPACE, per=4,
                    up=tuple(out))
            b.ellipsoid(A, (.055, .055, .055), None, 6, 4, lambda la, lo, p, n: WINE,
                        lambda p, tb=tib, tr=tar: {tb: .5, tr: .5}, lambda la, lo: MEMBRANE)
            fd = (F - A).normalized()
            b.sweep([A - fd * .03, A.lerp(F, .45) + out * .02, F], 7, lambda t, a: .056 * (1 - t) ** .75 + .002,
                    lambda t, a, q, n: mix(mix(BR, IV, smooth(.08, .25, t)), IV_ROOT, .25 * t),
                    lambda t, q, tr=tar: {tr: 1.0}, lambda t, a: IVORY if t > .15 else BRONZE, per=3)
    return b


# ---- motion ------------------------------------------------------------------------------------
def rot(ax, ang):
    return Matrix.Rotation(ang, 3, ax)


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def pulse(t, a, b_):
    """0 -> 1 -> 0 bump over [a, b]."""
    if t <= a or t >= b_:
        return 0.0
    return math.sin(math.pi * (t - a) / (b_ - a))


class Pose:
    def __init__(self):
        self.fk = {}     # bone -> (R3 armature axes, translation, local scale)
        self.feet = {}   # leg -> (foot tip, ankle offset)

    def set(self, bone, R=None, t=(0, 0, 0), s=(1, 1, 1)):
        self.fk[bone] = (R or Matrix.Identity(3), V(t), V(s))


def solve(arm, pose, rest, parents, topo):
    posed, basis = {}, {}
    for name in topo:
        R0 = rest[name]
        Rr = R0.to_3x3()
        if name in pose.fk:
            R, t, sc = pose.fk[name]
            bm = Matrix.Translation(Rr.transposed() @ t) @ (Rr.transposed() @ R @ Rr).to_4x4() @ Matrix.Diagonal((*sc, 1))
        else:
            bm = Matrix.Identity(4)
        p = parents[name]
        posed[name] = R0 @ bm if p is None else posed[p] @ rest[p].inverted() @ R0 @ bm
        basis[name] = bm
    for L in LEGS:
        n = L['name']
        cox, fem, tib, tar = (f'{k}_{n}' for k in ('coxa', 'femur', 'tibia', 'tarsus'))
        Hp = posed[cox] @ V((0, (L['H'] - L['C']).length, 0))
        foot, off = pose.feet.get(n, (L['F'], L['A'] - L['F']))
        off = off.normalized() * (L['A'] - L['F']).length     # the tarsus keeps its length
        Ap = foot + off
        l1, l2 = (L['K'] - L['H']).length, (L['A'] - L['K']).length
        dv = Ap - Hp
        dist = max(abs(l1 - l2) + 1e-3, min(l1 + l2 - 1e-3, dv.length))
        if abs(dv.length - dist) > 1e-6:   # out of reach: move the ankle, keep the tarsus direction
            Ap = Hp + dv.normalized() * dist
            foot = Ap - off
        dn = (Ap - Hp).normalized()
        hint_rest = L['K'] + V((0, 0, .6)) + L['d'] * .25
        hint = posed['body'] @ rest['body'].inverted() @ hint_rest
        bend = hint - Hp
        bend = (bend - dn * bend.dot(dn)).normalized()
        a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
        h = math.sqrt(max(0.0, l1 * l1 - a * a))
        Kp = Hp + dn * a + bend * h
        n_rest = (L['K'] - L['H']).cross(L['A'] - L['H']).normalized()
        n_pose = (Kp - Hp).cross(Ap - Hp).normalized()

        def aim(bone, head, tail, head_r, tail_r):
            y0 = (tail_r - head_r).normalized()
            x0 = (n_rest - y0 * n_rest.dot(y0)).normalized()
            y1 = (tail - head).normalized()
            x1 = (n_pose - y1 * n_pose.dot(y1)).normalized()
            B0 = Matrix((x0, y0, x0.cross(y0))).transposed()
            B1 = Matrix((x1, y1, x1.cross(y1))).transposed()
            R1 = B1 @ B0.transposed() @ rest[bone].to_3x3()
            return Matrix.Translation(head) @ R1.to_4x4()
        posed[fem] = aim(fem, Hp, Kp, L['H'], L['K'])
        posed[tib] = aim(tib, Kp, Ap, L['K'], L['A'])
        posed[tar] = aim(tar, Ap, foot, L['A'], L['F'])
        for bone, par in ((fem, cox), (tib, fem), (tar, tib)):
            basis[bone] = (posed[par] @ rest[par].inverted() @ rest[bone]).inverted() @ posed[bone]
    return basis


X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def leg_by(name):
    return next(L for L in LEGS if L['name'] == name)


def mandibles(p, open_, droop=0.0):
    p.set('mandible_L', rot(Z, -open_) @ rot(X, droop))
    p.set('mandible_R', rot(Z, open_) @ rot(X, droop))


def clip_idle(t):
    T = 2.4
    w = TAU * t / T
    p = Pose()
    p.set('body', rot(Y, .012 * math.sin(w + 1)) @ rot(X, .01 * math.sin(w)), (0, 0, .018 * math.sin(w)))
    p.set('head', rot(Z, .07 * math.sin(w)) @ rot(X, .035 * math.sin(2 * w + .5)))
    breath = math.sin(2 * w)
    p.set('abdomen_1', rot(X, .035 * math.sin(w + .8)) @ rot(Z, .02 * math.sin(w + 2)))
    p.set('abdomen_2', rot(X, -.02 * math.sin(w + 1.4)), s=(1 + .03 * breath, 1, 1 + .03 * breath))
    p.set('abdomen_3', rot(X, .02 * math.sin(w + 2.0)))
    p.set('vent', s=(1 + .05 * math.sin(2 * w + 1), 1, 1 + .05 * math.sin(2 * w + 1)))
    mandibles(p, .05 + .07 * max(0.0, math.sin(2 * w)) ** 3)
    p.set('palp_L', rot(X, .12 * max(0.0, math.sin(2 * w + 1)) ** 2))
    p.set('palp_R', rot(X, .12 * max(0.0, math.sin(2 * w + 2.2)) ** 2))
    tap = pulse(t, .9, 1.55)
    L = leg_by('1_L')
    p.feet['1_L'] = (L['F'] + V((0, 0, .20 * tap)) + L['d'] * .06 * tap, L['A'] - L['F'])
    return p


WALK_T, WALK_SPEED, DUTY = .8, 2.375, .5


def clip_walk(t):
    T = WALK_T
    w = TAU * t / T
    p = Pose()
    p.set('body', rot(Y, .028 * math.sin(w)) @ rot(Z, .02 * math.sin(w + .5)) @ rot(X, -.03),
          (0, 0, -.03 * math.cos(2 * w) - .02))
    p.set('head', rot(Y, -.02 * math.sin(w)) @ rot(Z, -.015 * math.sin(w + .5)) @ rot(X, .03))
    p.set('abdomen_1', rot(Z, -.055 * math.sin(w - .9)) @ rot(X, .025 * math.cos(2 * w - 1)))
    p.set('abdomen_2', rot(Z, -.035 * math.sin(w - 1.5)) @ rot(X, .015 * math.cos(2 * w - 1.6)))
    p.set('abdomen_3', rot(Z, -.03 * math.sin(w - 2.0)))
    mandibles(p, .06 + .03 * math.sin(2 * w))
    p.set('palp_L', rot(X, .08 * math.sin(w)))
    p.set('palp_R', rot(X, -.08 * math.sin(w)))
    travel = WALK_SPEED * DUTY * T
    for L in LEGS:
        group = 0 if (L['i'] % 2 == 1) == (L['side'] == 'L') else 1
        ph = (t / T + group * .5 + .06 * (4 - L['i'])) % 1.0
        fwd = V((0, -1, 0))
        if ph < DUTY:      # stance: foot slides back at ground speed
            k = ph / DUTY
            off = fwd * (travel * (.5 - k))
            lift = 0.0
        else:              # swing: lift and return forward
            k = (ph - DUTY) / (1 - DUTY)
            e = ease(k)
            off = fwd * (travel * (-.5 + e))
            lift = .30 * math.sin(math.pi * k) ** .8
        p.feet[L['name']] = (L['F'] + off + V((0, 0, lift)), L['A'] - L['F'] + V((0, 0, .06 * lift)))
    return p


def clip_attack(t):
    """One-second brood cast: brace, rear and pump; the heave and vent burst land on t = 1.0."""
    p = Pose()
    brace = ease(t / .18)
    gather = ease((t - .10) / .55)
    release = ease((t - .80) / .20)
    pumps = pulse(t, .30, .48) * .6 + pulse(t, .50, .70) * 1.0
    p.set('body', rot(X, .15 * gather * (1 - release) - .06 * release),
          (0, .05 * gather - .12 * release, -.12 * brace + .05 * gather - .05 * release))
    p.set('head', rot(X, .30 * gather * (1 - .7 * release)) @ rot(Z, .06 * math.sin(TAU * t * 2.5) * gather))
    p.set('abdomen_1', rot(X, .46 * gather * (1 - release) - .08 * release))
    s2 = 1 + .08 * pumps - .08 * release
    p.set('abdomen_2', rot(X, -.10 * gather + .06 * release), s=(s2, 1 - .04 * pumps, s2))
    p.set('abdomen_3', rot(X, -.34 * gather + .22 * release))
    flare = 1 + .35 * gather + .35 * pulse(t, .62, .82) + .55 * release
    p.set('vent', s=(flare, 1 + .25 * release, flare))
    mandibles(p, .05 + .42 * gather * (1 - .75 * release))
    p.set('palp_L', rot(X, -.40 * gather) @ rot(Z, -.25 * gather))
    p.set('palp_R', rot(X, -.40 * gather) @ rot(Z, .25 * gather))
    for L in LEGS:
        foot, off = L['F'], L['A'] - L['F']
        if L['i'] == 1:
            raise_ = ease((t - .18) / .32) * (1 - ease((t - .80) / .12))
            foot = foot + V((0, 0, .72 * raise_)) + L['d'] * .18 * raise_ + V((0, -.16, 0)) * ease((t - .80) / .12)
            off = off.lerp(L['d'] * .10 + V((0, 0, .30)), raise_)
        elif L['i'] == 4:
            foot = foot + L['d'] * .14 * brace
        elif L['i'] == 3:
            foot = foot + L['d'] * .06 * brace
        p.feet[L['name']] = (foot, off)
    return p


BITE = (.66, .78, 1.28)


def clip_bite(t):
    """Native melee profile: wind-up 0-0.66 s, strike 0.66-0.78 s (contact), recovery to 1.28 s."""
    wu, st, end = BITE
    p = Pose()
    if t < wu:
        k, lunge, snap = ease(t / wu), 0.0, 0.0
    elif t < st:
        k, lunge, snap = 1 - ease((t - wu) / (st - wu)), ease((t - wu) / (st - wu)), ease((t - wu) / (st - wu))
    else:
        r = ease((t - st) / (end - st))
        k, lunge, snap = 0.0, 1 - r, 1 - r
    p.set('body', rot(X, .12 * k - .07 * lunge), (0, .13 * k - .30 * lunge, .05 * k - .05 * lunge))
    p.set('head', rot(X, .24 * k - .20 * lunge) @ rot(Z, .04 * math.sin(TAU * t * 3) * k))
    p.set('abdomen_1', rot(X, -.10 * k + .08 * lunge))
    p.set('abdomen_2', rot(X, .04 * lunge))
    mandibles(p, .06 + .46 * k - .14 * snap * (1 - k), -.08 * k)
    p.set('palp_L', rot(X, -.30 * k))
    p.set('palp_R', rot(X, -.30 * k))
    for L in LEGS:
        foot, off = L['F'], L['A'] - L['F']
        if L['i'] == 1:
            foot = foot + V((0, 0, .32 * k)) + L['d'] * .05 * k + V((0, -.20, 0)) * lunge
        p.feet[L['name']] = (foot, off)
    return p


def clip_death(t):
    """Recoil, legs give, body settles on the deck, then the dying curl. Ends grounded."""
    p = Pose()
    hit = pulse(t, 0, .40)
    fall = ease((t - .22) / .70)
    bounce = .03 * pulse(t, .90, 1.15)
    curl = ease((t - .85) / .95)
    p.set('body', rot(X, .12 * hit - .04 * fall) @ rot(Y, .10 * fall),
          (0, .05 * hit, .07 * hit - .40 * fall + bounce))
    p.set('head', rot(X, .30 * hit - .26 * fall) @ rot(Z, .10 * fall))
    p.set('abdomen_1', rot(X, -.10 * hit + .13 * fall) @ rot(Z, .06 * fall))
    deflate = 1 - .07 * curl
    p.set('abdomen_2', rot(X, .05 * fall), s=(deflate, 1, deflate))
    p.set('abdomen_3', rot(X, .10 * fall))
    p.set('vent', s=(1 - .2 * curl, 1, 1 - .2 * curl))
    mandibles(p, .05 + .35 * hit + .14 * fall, .10 * fall)
    p.set('palp_L', rot(X, .5 * fall))
    p.set('palp_R', rot(X, .4 * fall))
    for L in LEGS:
        F, C, d = L['F'], L['C'], L['d']
        splay = F + d * (.22 * fall) + V((0, 0, .10 * hit))
        tuck = C + d * (.66 * L['lh'])
        tuck.z = .03
        lean = 1.0 if L['side'] == 'R' else .8
        foot = splay.lerp(tuck, curl * lean)
        foot.z = max(foot.z, .02)
        off = (L['A'] - L['F']).lerp(-d * .06 + V((0, 0, .31)), curl)
        p.feet[L['name']] = (foot, off)
    return p


CLIPS = [('idle', clip_idle, 2.4), ('walk', clip_walk, WALK_T), ('attack', clip_attack, 1.0),
         ('bite', clip_bite, BITE[2]), ('death', clip_death, 2.0)]


# ---- assembly ----------------------------------------------------------------------------------
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    WORK.mkdir(parents=True, exist_ok=True)
    images = PAL.images('matron', WORK / 'palette')
    b = build(kit.Builder(PAL))
    print('MATRON TRIANGLES', b.tris(), json.dumps(b.parts), flush=True)
    obj = b.to_object('matron_body')
    # Brood-vent emission mask for integration (_VENT 0..1): vent dome/trumpet 1, spiracle slits .6.
    zone = obj.data.attributes['zone']
    names = list(PAL.zones)
    vmask = obj.data.attributes.new('_VENT', 'FLOAT', 'POINT')
    for poly in obj.data.polygons:
        if names[zone.data[poly.index].value] == VENT:
            for vi in poly.vertices:
                vmask.data[vi].value = 1.0 if obj.data.vertices[vi].co.y > 1.7 else .6
    obj.data.attributes.remove(obj.data.attributes['zone'])
    ao = kit.bake_ao(obj, distance=.55, samples=int(next((a.split('=')[1] for a in ARGS if a.startswith('--ao=')), 96)))
    kit.apply_ao(obj, ao, lo=.30, gamma=.9)
    obj.data.materials.clear()
    mat = kit.palette_material('matron', PAL, images, emit_strength=4.0)
    mat.use_backface_culling = True
    obj.data.materials.append(mat)

    arm = kit.armature('matron_rig', bone_list())
    obj.parent = arm
    mod = obj.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    # Sockets: plain nodes under bones, positioned at rest.
    sockets = {'jaw_socket': ('head', V((0, -2.00, .73))), 'brood_socket': ('vent', V((0, 2.04, .95))),
               'crown_socket': ('head', V((0, -1.05, 1.80)))}
    for name, (bone, loc) in sockets.items():
        e = bpy.data.objects.new(name, None)
        e.empty_display_size = .1
        scene.collection.objects.link(e)
        e.parent = arm
        e.parent_type = 'BONE'
        e.parent_bone = bone
        e.matrix_world = Matrix.Translation(loc)

    rest = {bn.name: bn.matrix_local.copy() for bn in arm.data.bones}
    parents = {bn.name: (bn.parent.name if bn.parent else None) for bn in arm.data.bones}
    topo = []
    while len(topo) < len(rest):
        for n_, p_ in parents.items():
            if n_ not in topo and (p_ is None or p_ in topo):
                topo.append(n_)
    rec = kit.Recorder(arm)
    report = {}
    for name, fn, dur in CLIPS:
        frames_ = round(dur * FPS)
        for f in range(frames_ + 1):
            basis = solve(arm, fn(f / FPS), rest, parents, topo)
            rec.clips.setdefault(name, []).append({k: v for k, v in basis.items()})
        report[name] = {'seconds': dur, 'frames': frames_ + 1}
    actions = rec.write(FPS)
    # Grounding receipt: lowest skinned vertex per clip (sampled every 3rd frame).
    dg = bpy.context.evaluated_depsgraph_get()
    for act in actions:
        arm.animation_data.action = act
        lo, hi = 9.0, 0.0
        n = len(rec.clips[act.name])
        for f in list(range(0, n, 3)) + [n - 1]:
            scene.frame_set(f)
            ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
            me = ev.to_mesh()
            zs = [v.co.z for v in me.vertices]
            ev.to_mesh_clear()
            lo, hi = min(lo, min(zs)), max(hi, max(zs))
        report[act.name].update(minZ=round(lo, 3), maxZ=round(hi, 3))
        arm.animation_data.action = None
    scene.frame_set(0)
    # Export: armature + skin + sockets.
    for o in scene.objects:
        o.select_set(o in (arm, obj) or o.name.endswith('_socket'))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=str(OUT_GLB), export_format='GLB', use_selection=True,
                              export_yup=True, export_texcoords=True, export_normals=True,
                              export_tangents=False, export_materials='EXPORT',
                              export_vertex_color='MATERIAL', export_attributes=True,
                              export_skins=True, export_all_influences=False,
                              export_animations=True, export_animation_mode='ACTIONS',
                              export_force_sampling=True, export_frame_step=1,
                              export_anim_slide_to_zero=True, export_def_bones=False,
                              export_optimize_animation_size=True, export_extras=True,
                              export_cameras=False, export_lights=False)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'matron.blend'))
    report['triangles'] = b.tris()
    report['parts'] = b.parts
    report['bones'] = len(arm.data.bones)
    report['vertices'] = len(obj.data.vertices)
    report['glb_bytes'] = OUT_GLB.stat().st_size
    print('MATRON REPORT', json.dumps(report), flush=True)
    (WORK / 'report.json').write_text(json.dumps(report, indent=1))
    if '--review' in ARGS:
        review(arm, obj, actions)


def review(arm, obj, actions):
    scene = bpy.context.scene
    cam, floor, lights = kit.studio()
    out = WORK / 'review'
    by = {a.name: a for a in actions}
    poses = [('idle', 'idle', 0), ('stride', 'walk', 10), ('cast', 'attack', 36), ('release', 'attack', 50),
             ('bite', 'bite', 36), ('death', 'death', 100)]
    views = {'front34': ((.85, -1.0, .55), 8.6, 50), 'rear34': ((-.9, 1.0, .62), 8.6, 50),
             'side': ((1.0, 0.02, .18), 9.0, 50), 'game': ((.28, -.62, 1.25), 13.0, 50)}
    sel = [v for v in ARGS if v.startswith('--views=')]
    names = sel[0].split('=')[1].split(',') if sel else list(views)
    files = []
    for label, clip, frame in poses:
        arm.animation_data.action = by[clip]
        scene.frame_set(frame)
        for vname in names:
            d, dist, lens = views[vname]
            kit.aim(cam, (0, .05, .85), d, dist, lens)
            res = (960, 720) if vname != 'game' else (960, 540)
            path = kit.render(out / f'{label}-{vname}.png', res, samples=40)
            files.append(str(path))
    arm.animation_data.action = None
    (out / 'files.json').write_text(json.dumps(files))
    print('MATRON REVIEW', out, flush=True)


main()
