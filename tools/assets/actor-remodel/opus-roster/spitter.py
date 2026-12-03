"""Spitter: a double-kneed strider with a throat reservoir and a directional muzzle. MIT.

Skeleton: retained `marauder` contract. The muzzle is a forward bore on the
`jaw` bone (the renderer aims `neck` to put `socket_attack` on target); a
ribbed amber-lime throat reservoir hangs under the neck, blended across
`spine2`, `neck`, `head` and `jaw`, and a glowing duct ties it into the bore,
so the native windup (head tucked low) squeezes it and the strike/melee cone
stretches it. Limbs follow the native W-shaped chains: a low coxal knee, a
high spiked knee, and a long shank to the deck; the forelimbs arch over the
face and end in ivory hooks that reach in the native strike.
"""
import numpy as np

from kit import Body, Host, tube, ellipsoid, plate, claw, eye, unit, blend, mix, smooth
from anatomy import limb, segments, planted

FAMILY = 'spitter'
ASSET = 'marauder'
RADIUS = 18 * 1.25 / 32
RANKS = ('base', 'elite')


def along(points, bones, p):
    """Weight by projection on a polyline of bone heads (soft blend near joints)."""
    pts = [np.asarray(q) for q in points]
    best, wt = 1e9, None
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        d = b - a
        t = np.clip(np.dot(p - a, d) / np.dot(d, d), 0, 1)
        dist = np.linalg.norm(a + d * t - p)
        if dist < best:
            best = dist
            if t < .2 and i > 0:
                wt = blend(bones[i - 1], bones[i], .5 + 2.5 * t)
            elif t > .8 and i < len(bones) - 1:
                wt = blend(bones[i], bones[i + 1], (t - .8) * 2.5)
            else:
                wt = {bones[i]: 1.}
    return wt


def build(rig, rank):
    W = rig.world('m10-idle', .5)
    J = lambda n: W[n][:3, 3].copy()
    elite = rank == 'elite'
    edge = 'worn' if elite else 'bronze'
    b = Body(f'k11-{FAMILY}-{rank}')
    sockets = []
    X, Y, Z = np.eye(3)
    spine_pts = [J('bum') + (-1.1, 0, .05), J('bum'), J('spine'), J('spine1'), J('spine2'), J('neck'), J('head')]
    spine_bones = ['bum', 'bum', 'spine', 'spine1', 'spine2', 'neck', 'head']
    trunk_w = lambda p: along(spine_pts, spine_bones, p)

    # ---------------------------------------------------------- abdomen and trunk
    ab = Host((-1.25, 0, 3.12), (unit((1, 0, .12)), Y, unit((-.12, 0, 1))), (1.08, .84, .70))
    # Taper the gland into the feed duct. Paired lateral scales cradle its
    # lower flanks and leave one uninterrupted amber-lime dome in the top view.
    ellipsoid(b, ab.c, (ab.X, ab.Y, ab.Z), ab.r,
              lambda s, ph, p: mix('a47138', 'd4c768', .5 + .42*np.cos(ph + .8*s)),
              'venom', 'bum', nu=26, nv=16,
              shape=lambda s, ph: (1 - .18*s)*(1 + .07*np.cos(3*ph + 1.4*s)*(1-s*s)))
    for side in (-1, 1):
        for start, end, arc in [(-.83, -.16, .40), (-.34, .41, .32), (.18, .90, .28)]:
            plate(b, ab, start, end, arc, 'bum', phi0=side*(1.15+.18*start), crown=.06,
                  thick=.045, lift=.065, n=16, ridge=.035, edge=edge, edge_side=-1,
                  edge_mix=.35, shape=2.8)
    if elite:
        # Mature rank: a row of swept ivory dorsal spines over abdomen and trunk.
        for s_, h in [(-.62, .42), (-.18, .52), (.28, .46)]:
            p, n_ = ab.at(s_, 0.)
            base = p + n_ * .12
            claw(b, [base, base + n_ * h * .5 + ab.X * -.10, base + n_ * h - ab.X * .32], .11, weight='bum', n=7, samples=5, flat=.55,
                 up=(1, 0, 0))
        for x in (.35, 1.15):
            base = np.array((x, 0, 4.02))
            claw(b, [base, base + (-.08, 0, .2), base + (-.28, 0, .36)], .09, weight='spine' if x < 1 else 'spine1', n=7, samples=5,
                 flat=.55, up=(1, 0, 0))
    # Trunk: core plus three overlapping shields and leg-root pleurae.
    tube(b, [(-.35, 0, 3.32), (.40, 0, 3.52), (1.20, 0, 3.58), (1.95, 0, 3.50)], [(.44, .54), (.50, .62), (.48, .60), (.38, .46)],
         lambda t, a: mix('deep', 'slate', max(0, np.cos(a))) if np.cos(a) > -.3 else mix('wine', 'wine_dk', .4),
         'shell', lambda t, a: trunk_w(np.array((-.35 + 2.3 * t, 0, 3.5))), n=14, samples=7, power=.85, round0=1, round1=1)
    th = Host((.80, 0, 3.50), (X, Y, Z), (1.30, .60, .46))
    for s0, s1, bone in [(-.98, -.25, 'spine'), (-.40, .38, 'spine1'), (.22, .98, 'spine2')]:
        plate(b, th, s0, s1, 1.28, bone, crown=.05, thick=.045, lift=.015 + .02 * (s0 + 1), n=20, ridge=.045,
              edge=edge, edge_side=-1, edge_mix=.32, shape=3.4)
    for x, side in [(.65, -1), (.65, 1), (1.7, -1), (1.7, 1)]:
        s = (x - .80) / 1.35
        plate(b, th, s - .22, s + .22, .34, 'spine' if x < 1 else 'spine2', crown=.03, thick=.035, lift=.01, n=12,
              phi0=side * 1.5, top='petrol_lo', hi='petrol', edge=edge, edge_side=-1, edge_mix=.4, lite=True)

    # ---------------------------------------------------------- neck, throat reservoir, head, muzzle
    neck = [(1.85, 0, 3.50), J('neck') + (0, 0, .08), J('head') + (-.1, 0, .05)]
    tube(b, neck, [(.36, .34), (.30, .28), (.32, .30)], ['slate', 'deep', 'slate'], 'shell',
         lambda t, a: blend('spine2', 'neck', min(1, t * 2)) if t < .5 else blend('neck', 'head', (t - .5) * 2), n=14, samples=6)
    nh = Host(J('neck') + (0, 0, .08), (unit(J('head') - J('spine2')), Y, Z), (.72, .32, .32))
    plate(b, nh, -.9, .9, 1.15, 'neck', crown=.03, thick=.03, n=16, ridge=.03, edge=edge, edge_side=-1, edge_mix=.35, shape=3.0)
    # Throat reservoir: ribbed amethyst sac under the neck, blended head-to-body.
    rc = np.array((2.40, 0, 2.95)) + (0, 0, .0 if not elite else -.02)
    rr = np.array((.84, .80, .59)) * (1.15 if elite else 1.)
    rax = unit((1, 0, -.18))

    def sac_weight(p):
        u = np.dot(p - rc, rax) / rr[0]
        if u < -.35:
            return blend('spine2', 'neck', smooth((u + 1) / .65))
        if u < .35:
            return blend('neck', 'head', smooth((u + .35) / .7) * .6)
        return blend(blend('neck', 'head', .6), 'jaw', smooth((u - .35) / .65) * .7)
    ellipsoid(b, rc, (rax, Y, unit(np.cross(rax, Y))), rr,
              lambda s, ph, p: mix('ad7245', 'c5b45b', .50 + .39 * np.cos(ph + 1.7*s)), 'venom', lambda s, ph, p: sac_weight(p),
              nu=16, nv=11, shape=lambda s, ph: 1 - .20*s + .085*np.cos(3*ph + 2*s)*(1-s*s))
    for u in ((-.49, .24) if not elite else (-.54, -.1, .41)):
        c = rc + rax * rr[0] * u
        k = np.sqrt(max(0, 1 - u * u))
        tube(b, [c + rax * (.16*np.sin(2*a + u)) + Y * rr[1] * k * 1.02 * np.cos(a) + unit(np.cross(rax, Y)) * rr[2] * k * 1.02 * np.sin(a)
                 for a in np.linspace(-.25, np.pi + .25, 9)],
             [.065], ['bronze', 'petrol', 'petrol_hi', 'petrol', 'bronze'], 'shell', sac_weight(c), n=6, samples=9)
    # Skull with a keeled shield; three photophores per side at the bone eye sockets.
    hc = J('head') + (.25, 0, .02)
    hx = unit((1, 0, -.22))
    hz = unit(np.cross(hx, Y))
    ellipsoid(b, hc, (hx, Y, hz), (.62, .46, .42), lambda s, ph, p: mix('deep', 'slate', max(0, np.cos(ph))), 'shell', 'head',
              nu=16, nv=10, shape=lambda s, ph: 1 - .18 * max(0, s) ** 2)
    hh = Host(hc, (hx, Y, hz), (.62, .46, .42))
    plate(b, hh, -.8, .9, 1.15, 'head', crown=.05, thick=.04, lift=.01, n=24, ridge=.05, front=.3, edge=edge,
          edge_side=-1, edge_mix=.45, shape=3.0)
    for side in ('R', 'L'):
        for k, name in enumerate(('eye_h', 'eye_m', 'eye_l')):
            p = J(f'{name}.{side}')
            p = np.array((p[0] - .38, np.sign(p[1] or (1 if side == 'L' else -1)) * max(abs(p[1]), .30), p[2] + .02))
            eye(b, p, (1, .5 * (1 if side == 'L' else -1), .1), .085 - .012 * k, 'head', n=6)
    # Muzzle: forward bore on the jaw with an ivory bell lip and a glowing throat.
    jaw = J('jaw')
    m0, m1 = jaw + (.12, 0, .14), jaw + (1.05, 0, .05)
    bell = 1.18 if elite else 1.
    tube(b, [m0, (m0 * .45 + m1 * .55), m1], [(.30, .32), (.27, .29), (.34 * bell, .36 * bell)],
         ['slate', 'petrol', 'petrol_hi'], 'shell', 'jaw', n=16, samples=6, cap1=False, cap0=True)
    tube(b, [m1 - (.03, 0, 0), m1 + (.06, 0, -.004), m1 + (.02, 0, -.006)],
         [(.36 * bell, .38 * bell), (.32 * bell, .34 * bell), (.24 * bell, .26 * bell)], ['bone', 'ivory', 'horn_dk'], 'horn', 'jaw',
         n=16, cap0=False, cap1=False)
    tube(b, [m1 + (.02, 0, -.006), m1 - (.45, 0, -.03)], [(.24 * bell, .26 * bell), (.14, .15)], ['socket', 'ember'],
         lambda t, a: 'glow' if t > .55 else 'tendon', 'jaw', n=14, cap0=False, cap1=True)
    sockets.append(('socket_attack', 'jaw', m1 - (.12, 0, -.01)))
    # Paired dorsal ducts: the reservoir's glow runs over the neck into the bore (read from overhead).
    for side in (-1, 1):
        duct = [rc + Y * side * rr[1] * .78 + (0, 0, .18), J('neck') + (.25, side * .30, .22), J('head') + (.28, side * .30, .10),
                m0 + (.30, side * .24, .12)]
        tube(b, duct, [.075, .07, .065, .06], ['grape', 'ember', 'ember', 'grape'], 'glow',
             lambda t, a: blend('neck', 'head', smooth(t * 1.5)) if t < .7 else blend('head', 'jaw', smooth((t - .7) / .3)),
             n=7, samples=8)
    # Duct from the reservoir into the base of the bore.
    duct = [rc + rax * rr[0] * .62 - (0, 0, .12), jaw + (-.05, 0, -.18), m0 + (.25, 0, -.24)]
    tube(b, duct, [.11, .10, .09], ['grape', 'ember', 'grape'], 'glow', lambda t, a: blend('head', 'jaw', smooth(t)), n=8,
         samples=6)
    for side in (-1, 1):
        # Ivory baffles flank the lip: the aiming face reads from overhead.
        base = m1 + (-.12, side * .30 * bell, .10)
        claw(b, [base, base + (.12, side * .10, .06), base + (.24, side * .08, -.04)], .06 * bell, weight='jaw', n=7, samples=5, flat=.6)
        if elite:
            base = m1 + (-.25, side * .22, .30)
            claw(b, [base, base + (.08, side * .08, .16), base + (.10, side * .14, .32)], .055, weight='jaw', n=7, samples=5, flat=.6)

    # ---------------------------------------------------------- forelimbs (raised, hooked)
    for side, s in (('R', -1), ('L', 1)):
        names = [f'hand.{side}', f'hand1.{side}', f'hand2.{side}', f'claw.{side}']
        pts = [J(n) for n in names]
        tip = np.array((3.40, s * 1.45, .60))
        ellipsoid(b, pts[0], (X, Y, Z), (.24, .22, .22), 'wine', 'membrane', blend('spine2', names[0], .5), nu=9, nv=5)
        limb(b, pts[:3] + [pts[3]], [.19, .16, .15, .12], names[:3], n=9, keel=1.0, spur=.0, samples=3, keel_min=1.)
        ellipsoid(b, pts[3], (X, Y, Z), (.13, .13, .13), 'wine', 'membrane', blend(names[2], names[3], .5), nu=8, nv=4)
        hook = [pts[3], pts[3] + (tip - pts[3]) * .35 + (.35, 0, .1), pts[3] + (tip - pts[3]) * .75 + (.25, 0, 0), tip]
        claw(b, hook, .17 * (1.12 if elite else 1), colour=['petrol', 'horn', 'bone', 'ivory', 'milk'], weight=names[3], n=8,
             samples=7, flat=.65, up=(1, 0, 0))

    # ---------------------------------------------------------- legs (double-kneed)
    for row in ('m', 'b'):
        for side, s in (('R', -1), ('L', 1)):
            names = [f'leg_{row}{k if k else ""}.{side}' for k in range(8)]
            pts = [J(n) for n in names]
            foot = planted(rig, names[-1], pts[-1], unit(unit(pts[-1] - pts[-2]) + (0, 0, -.8)), minimum=.12, maximum=.5)
            ellipsoid(b, pts[0], (X, Y, Z), (.26, .24, .24), 'wine', 'membrane',
                      blend('spine' if row == 'm' else 'bum', names[0], .5), nu=9, nv=5)
            # Drop the tiny tarsal joints into one claw: m5 -> m7 -> foot.
            chain = pts[:6] + [pts[7]]
            bones = names[:5] + [names[5], names[7]]
            limb(b, chain, [.20, .16, .15, .17, .14, .10, .07, .035], bones, foot=foot, n=8,
                 keel=1.0, spur=.22 if elite else .14, samples=2, keel_min=1.2, knee_scale=1.25, spur_at=(3,) if not elite else (1, 3))
    return b, sockets
