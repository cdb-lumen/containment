"""Brood carrier: a swollen chamber slung low between six weight-bearing legs. MIT.

Skeleton: retained `dragoon` contract. The chamber rides the `tail` bone, so
the native brood cast rears it over the back and drives it down between the
legs at release; four short petrol ribs (the Matron has six long scutes)
keep its profile distinct beside her. `tail.001` and `tip` carry a tapered
ovipositor with paired ivory valves (`socket_brood`). A domed three-plate
thorax, a broad head with spreading upper and hanging lower mandibles, raised
forelimbs whose hooked claws reach in the strike (`socket_attack` on
`claw.R`), and six double-kneed legs.
"""
import numpy as np

from kit import Body, Host, tube, ellipsoid, plate, claw, eye, unit, blend, mix, smooth
from anatomy import limb, planted

FAMILY = 'carrier'
ASSET = 'dragoon'
RADIUS = 28 * 1.10 / 32
RANKS = ('base', 'elite')


def build(rig, rank):
    W = rig.world('m10-idle', .5)
    J = lambda n: W[n][:3, 3].copy()
    elite = rank == 'elite'
    edge = 'worn' if elite else 'bronze'
    b = Body(f'k11-{FAMILY}-{rank}')
    sockets = []
    X, Y, Z = np.eye(3)

    # ---------------------------------------------------------- thorax
    def thorax_w(p):
        x = p[0]
        if x > 2.2:
            return blend('body.001', 'body', smooth((x - 2.2) / 1.0))
        if x > .2:
            return blend('body.002', 'body.001', smooth((x - .2) / 1.0))
        return blend('tail', 'body.002', smooth((x + 1.9) / 1.2)) if x < -.7 else {'body.002': 1.}
    th = Host((1.10, 0, 10.35), (X, Y, Z), (2.65, 2.35, 1.45))
    ellipsoid(b, th.c - (0, 0, .15), (X, Y, Z), th.r * .97,
              lambda s, ph, p: mix('wine_dk', 'wine', .5 + .5 * np.sin(5 * s)) if np.cos(ph) < -.15 else 'deep',
              'membrane', lambda s, ph, p: thorax_w(p), nu=18, nv=10)
    for s0, s1, bone in [(-.98, -.30, 'body.002'), (-.45, .30, 'body.001'), (.18, .98, 'body')]:
        plate(b, th, s0, s1, 1.30, bone, crown=.16, thick=.15, lift=.04 + .06 * (s0 + 1), n=20, ridge=.14,
              edge=edge, edge_side=-1, edge_mix=.3, shape=3.4)
    for x, side in [(1.4, -1), (1.4, 1), (-.9, -1), (-.9, 1)]:
        s = (x - .95) / 3.15
        plate(b, th, s - .2, s + .2, .32, 'body.001' if x > 0 else 'body.002', crown=.10, thick=.12, lift=.03, n=12,
              phi0=side * 1.55, top='petrol_lo', hi='petrol', edge=edge, edge_side=-1, edge_mix=.4, lite=True)

    # ---------------------------------------------------------- head and mandibles
    hc = np.array((4.95, 0, 10.0))
    hx = unit((1, 0, -.12))
    hz = unit(np.cross(hx, Y))
    ellipsoid(b, hc, (hx, Y, hz), (2.05, 1.75, 1.25), lambda s, ph, p: mix('deep', 'slate', max(0, np.cos(ph))), 'shell',
              lambda s, ph, p: blend('body', 'head', smooth((p[0] - 3.2) / 1.2)), nu=16, nv=9,
              shape=lambda s, ph: 1 - .25 * max(0, s) ** 2)
    hh = Host(hc, (hx, Y, hz), (2.05, 1.75, 1.25))
    plate(b, hh, -.75, .95, 1.22, 'head', crown=.22, thick=.15, lift=.04, n=22, ridge=.2, front=.35, notch=.25,
          edge=edge, edge_side=-1, edge_mix=.45, shape=3.0)
    for side in ('R', 'L'):
        sgn = 1 if side == 'L' else -1
        for k, name in enumerate(('eye_front', 'eye_mid', 'eye_back')):
            p = J(f'{name}.{side}')
            p = np.array((p[0] - .15, sgn * max(abs(p[1]), .55 + .35 * k), p[2] + .35))
            eye(b, p, (1, .45 * sgn, .35), .34 - .05 * k, 'head', n=6)
    if elite:
        eye(b, np.array((5.7, 0, 11.0)), (1, 0, .5), .26, 'head', n=7)
    # Upper mandibles spread sideways; lower mandibles hang as the mouth's cone.
    for side, sgn in (('R', -1), ('L', 1)):
        up0, up1 = J(f'mandible_up.{side}'), J(f'mandible_up.001.{side}')
        tube(b, [up0 - (.3, 0, 0), up0, up1], [.36, .30, .24], ['wine', 'petrol', 'petrol_hi'], 'shell',
             [f'mandible_up.{side}', f'mandible_up.{side}', f'mandible_up.001.{side}'], n=9, samples=4)
        claw(b, [up1, up1 + (.6, sgn * .3, -.3), up1 + (1.3, sgn * .1, -.45), up1 + (1.75, -sgn * .35, -.4)], .26 * (1.15 if elite else 1),
             weight=f'mandible_up.001.{side}', n=8, samples=7, flat=.6)
        lo0, lo1 = J(f'mandible_low.{side}'), J(f'mandible_low.001.{side}')
        tube(b, [lo0, lo1], [.28, .2], ['wine', 'horn'], 'membrane', [f'mandible_low.{side}', f'mandible_low.001.{side}'], n=8, samples=3)
        claw(b, [lo1, lo1 + (.45, -sgn * .1, -.25), lo1 + (.8, -sgn * .3, -.2)], .2, weight=f'mandible_low.001.{side}', n=7, samples=5)
    sockets.append(('socket_prow', 'head', hc + hx * 2.0))

    # ---------------------------------------------------------- forelimbs: raised, with hooked claws
    for side, sgn in (('R', -1), ('L', 1)):
        names = [f'upper_arm.{side}', f'upper_arm.001.{side}', f'upper_arm.002.{side}', f'claw.{side}']
        pts = [J(n) for n in names]
        ellipsoid(b, pts[0], (X, Y, Z), (.55, .5, .5), 'wine', 'membrane', blend('body', names[0], .5), nu=9, nv=5)
        limb(b, pts, [.48, .40, .36, .30], names[:3], n=9, keel=1.0, samples=3, keel_min=2.5, knee_scale=1.2)
        tip = pts[3] + np.array((.15, sgn * .45, -4.2))
        hook = [pts[3], pts[3] + (.55, sgn * .2, -1.4), pts[3] + (.6, sgn * .4, -3.0), tip]
        claw(b, hook, .42 * (1.12 if elite else 1), colour=['petrol', 'horn', 'bone', 'ivory', 'milk'], weight=names[3], n=9,
             samples=8, flat=.55, up=(1, 0, 0))
        for t in ((.4, .65) if not elite else (.35, .55, .75)):
            q = np.asarray(hook[1]) * (1 - t) + tip * t
            claw(b, [q, q + (-.25, 0, -.15), q + (-.5, 0, -.12)], .1, weight=names[3], n=4, samples=3)
        if side == 'R':
            sockets.append(('socket_attack', names[3], tip))

    # ---------------------------------------------------------- brood chamber (tail) and ovipositor (tail.001, tip)
    cc = np.array((-3.75, 0, 8.70))
    cx = unit((1, 0, .34))
    cz = unit(np.cross(cx, Y))
    cr = np.array((3.35, 2.95, 2.70)) * (1.08 if elite else 1.)

    def chamber_w(p):
        u = np.dot(p - cc, cx) / cr[0]
        return blend('tail', 'body.002', smooth((u - .55) / .45) * .7) if u > .55 else {'tail': 1.}
    ellipsoid(b, cc, (cx, Y, cz), cr,
              lambda s, ph, p: mix('grape', 'plum', .30 + .45 * np.cos(7 * s + .8 * np.cos(ph)) ** 2), 'gloss',
              lambda s, ph, p: chamber_w(p), nu=20, nv=11, shape=lambda s, ph: 1 + .04 * np.cos(7 * s) - .06 * max(0, -np.cos(ph)))
    ch = Host(cc, (cx, Y, cz), cr)
    ribs = (-.55, -.12, .30, .66)
    for u in ribs:
        # Short ribs: a petrol band over the top two-thirds only.
        plate(b, ch, u - .10, u + .10, 1.20, chamber_w(ch.at(u, 0)[0]), crown=.05, thick=.16, lift=.02, n=16,
              edge=edge, edge_side=1, edge_mix=.35, shape=4.0, ridge=.10)
    plate(b, ch, .45, .95, .62, 'tail', crown=.16, thick=.14, lift=.10, n=16, ridge=.2, edge=edge, edge_side=-1,
          edge_mix=.4, shape=3.0)
    if elite:
        # Mature rank: two glowing brood vents between the ribs and a crest of hooks.
        for u in (-.33, .09):
            p, n_ = ch.at(u, 0)
            ellipsoid(b, p + n_ * .15, (cx, Y, n_), (.32, .55, .18), 'ember', 'glow', 'tail', nu=8, nv=4)
        for u in ribs:
            p, n_ = ch.at(u, 0)
            base = p + n_ * .35
            claw(b, [base, base + n_ * .45 - cx * .2, base + n_ * .8 - cx * .6], .16, weight='tail', n=6, samples=3)
    # Ovipositor: tapered segments to a valve pair.
    ov = [cc - cx * cr[0] * .82 + cz * .3, J('tail.001') + (-.3, 0, -.9), J('tip') + (-.4, 0, -1.2), J('tip') + (-1.6, 0, -1.9)]
    tube(b, ov, [(.95, 1.05), (.75, .82), (.55, .6), (.38, .42)], ['wine', 'wine_dk', 'wine', 'gum'], 'membrane',
         [blend('tail', 'tail.001', .3), 'tail.001', blend('tail.001', 'tip', .5), 'tip'], n=12, samples=7, round1=1)
    for k in range(3):
        u = .18 + .27 * k
        p = np.asarray(ov[0]) * (1 - u) + np.asarray(ov[-1]) * u
        tube(b, [p - cx * .05, p + cx * .55], [(.95 - .25 * k) * 1.08, (.85 - .25 * k) * 1.05], ['petrol', edge], 'shell',
             'tail.001' if k < 2 else 'tip', n=12, samples=3)
    valve = np.asarray(ov[-1])
    for sgn in (-1, 1):
        claw(b, [valve + (.2, sgn * .3, .1), valve + (-.5, sgn * .45, -.1), valve + (-1.1, sgn * .25, -.45)], .22, weight='tip', n=7,
             samples=5, flat=.6)
    sockets.append(('socket_brood', 'tip', valve + (-.6, 0, -.25)))

    # ---------------------------------------------------------- legs
    for row, parent in (('front', 'body.001'), ('middle', 'body.001'), ('back', 'body.002')):
        for side, sgn in (('R', -1), ('L', 1)):
            names = [f'leg_{row}{k}.{side}' for k in ('', '.001', '.002', '.003', '.004')]
            pts = [J(n) for n in names]
            foot = planted(rig, names[-1], pts[-1], unit(unit(pts[-1] - pts[-2]) + (0, 0, -.6)), minimum=1.2, maximum=4.5)
            ellipsoid(b, pts[0], (X, Y, Z), (.6, .55, .55), 'wine', 'membrane', blend(parent, names[0], .5), nu=9, nv=5)
            limb(b, pts, [.52, .44, .40, .34, .26, .14], names, foot=foot, n=8, keel=1.0, spur=.75 if elite else .5,
                 samples=2, keel_min=2.6, knee_scale=1.22, spur_at=(2,))
    return b, sockets
