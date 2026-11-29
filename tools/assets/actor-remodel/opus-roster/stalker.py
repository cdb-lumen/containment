"""Stalker: lean raptorial hunter whose folded blades reach down the lunge. MIT.

Skeleton: retained `basilisk` contract. The native M10 strike swings each
`claw` bone forward from the wrist, so the scythe blades are authored folded
back along the forelimb at idle and unfold down the line of the lunge; the
shoulder (`arm_up`) and elbow (`arm_mid`) carry them through recovery. Four
long walking legs with high knees, a raised neck and wedge head, and an arched
wasp abdomen whose sting hangs at the rear.
"""
import numpy as np

from kit import Body, Host, tube, ellipsoid, plate, claw, eye, unit, blend, mix
from anatomy import limb, segments, planted

FAMILY = 'stalker'
ASSET = 'basilisk'
RADIUS = 17 * 1.2 / 32
RANKS = ('base', 'elite')


def build(rig, rank):
    W = rig.world('m10-idle', .5)
    J = lambda n: W[n][:3, 3].copy()
    axis = lambda n, k=1: unit(W[n][:3, k])
    elite = rank == 'elite'
    edge = 'worn' if elite else 'bronze'
    b = Body(f'k11-{FAMILY}-{rank}')
    sockets = []
    X, Y, Z = np.eye(3)

    # ---------------------------------------------------------- thorax
    tw = lambda t, a: blend('torso', 'chest', min(1, max(0, (t - .55) / .3)))
    tube(b, [(-.42, 0, 1.31), (-.20, 0, 1.30), (.05, 0, 1.29), (.28, 0, 1.30), (.44, 0, 1.36)],
         [(.13, .15), (.16, .19), (.16, .20), (.14, .17), (.11, .13)],
         lambda t, a: mix('deep', 'slate', max(0, np.cos(a))) if np.cos(a) > -.25 else mix('wine_dk', 'wine', .3),
         'shell', tw, n=16, samples=8, power=.85, round0=2, round1=1)
    host = Host((.0, 0, 1.30), (X, Y, Z), (.50, .185, .155))
    # One long, lean dorsal shield with a waist groove, then lateral pleurae.
    plate(b, host, -.97, .05, 1.28, 'torso', crown=.036, thick=.026, lift=.004, n=22, ridge=.018,
          taper=.10, point=.12, edge=edge, edge_side=-1, edge_mix=.35, shape=3.4)
    plate(b, host, -.10, .97, 1.20, lambda p: tw(min(1, max(0, (p[0] + .42) / .86)), 0), crown=.026, thick=.022,
          lift=.016, n=22, ridge=.022, front=.25, edge=edge, edge_side=-1, edge_mix=.35, shape=3.4)
    # Prothoracic saddle where the raptorial arms hang: broad shoulders on a lean back.
    saddle = Host((.42, 0, 1.36), (X, Y, Z), (.16, .17, .14))
    plate(b, saddle, -.9, .95, 1.55, 'chest', crown=.03, thick=.022, lift=.01, n=20, ridge=.02, edge=edge,
          edge_side=-1, edge_mix=.45, shape=3.0)
    for side in (-1, 1):
        plate(b, host, -.70, .70, .36, 'torso', crown=.010, thick=.014, lift=.004, n=12, lite=True, phi0=side * 1.55,
              top='petrol_lo', hi='petrol', edge=edge, edge_side=-1, edge_mix=.4, shape=3.6)
    # Ribbed wine underside.
    ellipsoid(b, (.0, 0, 1.19), (X, Y, Z), (.42, .12, .07),
              lambda s, ph, p: mix('wine', 'plum', .2 + .25 * max(0, np.cos(13 * s))), 'membrane', 'torso', nu=12, nv=9)

    # ---------------------------------------------------------- neck and head
    neck = [(.38, 0, 1.36), J('neck_lo') + (.02, 0, .02), J('neck_hi') + (.03, 0, .02), J('head') + (.01, 0, -.02)]
    tube(b, neck, [(.085, .095), (.075, .085), (.065, .075), (.07, .08)],
         ['wine', 'wine_dk', 'wine', 'wine_dk'], 'membrane', ['chest', 'neck_lo', 'neck_hi', 'head'], n=10, samples=8)
    # Plated nape: three short collar scutes up the neck.
    for p0, p1, bone in [(neck[0], neck[1], 'neck_lo'), (neck[1], neck[2], 'neck_hi'), (neck[2], neck[3], 'neck_hi')]:
        d = np.asarray(p1) - np.asarray(p0)
        back = unit(np.cross(d, Y)) * -1
        c = (np.asarray(p0) + np.asarray(p1)) / 2 - back * .02
        h = Host(c, (unit(d), Y, -back), (np.linalg.norm(d) * .62, .08, .075))
        plate(b, h, -.95, .95, 1.45, bone, crown=.014, thick=.014, n=10, lite=True, edge=edge, edge_side=-1, edge_mix=.3, phi0=0.)
    hf = axis('head', 1)                       # head forward (down the bite line)
    hu = unit(np.cross(np.cross(hf, Z), hf) * -1) if np.cross(hf, Z)[1] < 0 else unit(np.cross(np.cross(hf, Z), hf))
    hu = hu if hu[2] > 0 else -hu
    hs = unit(np.cross(hu, hf))
    hc = J('head') + hf * .20 + hu * .02
    ellipsoid(b, hc, (hf, hs, hu), (.30, .135, .11), lambda s, ph, p: mix('deep', 'slate', max(0, np.cos(ph))),
              'shell', 'head', nu=14, nv=9, shape=lambda s, ph: 1 - .35 * max(0, s) ** 2)
    hh = Host(hc, (hf, hs, hu), (.30, .135, .11))
    plate(b, hh, -.85, .96, 1.05, 'head', crown=.018, thick=.016, lift=.006, n=22, front=.6, ridge=.022,
          edge=edge, edge_side=-1, edge_mix=.45, shape=3.0)
    for s_, ph, r in [(-.25, .95, .038), (.15, 1.05, .030)] + ([(.45, 1.12, .022)] if elite else []):
        for side in (-1, 1):
            p, n_ = hh.at(s_, side * ph)
            eye(b, p + n_ * .018, n_ + hf * .4, r, 'head')
    if elite:
        # Mature hood: a flared crest behind the eyes.
        for side in (-1, 1):
            base = hc - hf * .15 + hu * .07 + hs * side * .05
            claw(b, [base, base - hf * .10 + hu * .10 + hs * side * .07, base - hf * .22 + hu * .14 + hs * side * .10],
                 .035, weight='head', n=7, samples=6, flat=.6)
    # Jaw and mandibles.
    jaw = J('jaw')
    jf = axis('jaw', 1)
    ellipsoid(b, jaw + jf * .16 - hu * .01, (jf, hs, hu), (.15, .075, .045), 'wine', 'membrane', 'jaw', nu=10, nv=6)
    for side, bone in ((-1, 'mandible.R'), (1, 'mandible.L')):
        root = J(bone) + hs * side * -.02
        claw(b, [root, root + jf * .07 + hs * side * .025, root + jf * .13 - hs * side * .01, root + jf * .16 - hs * side * .05],
             .026, weight=bone, n=7, samples=6, flat=.75)

    # ---------------------------------------------------------- raptorial forelimbs
    for side, s in (('R', -1), ('L', 1)):
        sh, el, wr = J(f'arm_up.{side}'), J(f'arm_mid.{side}'), J(f'claw.{side}')
        sh = sh + np.array((0, s * .06, -.02))
        ellipsoid(b, sh, (X, Y, Z), (.07, .07, .07), 'wine', 'membrane', blend('neck_lo', f'arm_up.{side}', .5), nu=9, nv=5)
        # Femur (down) and tibia (up): plated, keeled, with a membrane elbow.
        limb(b, [sh, el, wr], [.072, .062, .050], [f'arm_up.{side}', f'arm_mid.{side}'], n=10, keel=1.1, up=(s * .3, 0, 1),
             samples=5, knee_scale=1.2)
        ellipsoid(b, wr, (X, Y, Z), (.048, .048, .048), 'wine', 'membrane', blend(f'arm_mid.{side}', f'claw.{side}', .5),
                  nu=8, nv=4)
        # Scythe folded back along the limb at idle: unfolds forward in the strike.
        tip = sh + np.array((-.30, s * .30, -.24))
        mid = wr + (tip - wr) * .5 + np.array((0, s * .05, -.09))
        length = 1.18 if elite else 1.
        blade = [wr, wr + (mid - wr) * .55 + (0, 0, -.02), mid, wr + (tip - wr) * length + (0, 0, .03 * (length - 1))]
        blade_up = unit(np.cross(unit(tip - wr), Y * s)) * -1
        claw(b, blade, .072 * (1.1 if elite else 1), colour=['horn_dk', 'horn', 'bone', 'ivory', 'milk'],
             weight=f'claw.{side}', n=9, samples=8, flat=.42, up=Y * s)
        # Serrated inner edge: ivory teeth along the underside.
        teeth = (.3, .5, .7) if not elite else (.22, .36, .5, .64, .78)
        for t in teeth:
            q = np.asarray(blade[0]) * (1 - t) + np.asarray(blade[-1]) * t + (0, 0, -.05 * (1 - t) - .02)
            claw(b, [q + (0, 0, .015), q + (-.02, 0, -.03), q + (-.05, 0, -.05)], .010 + .004 * (1 - t), weight=f'claw.{side}',
                 n=5, samples=3)
        if elite:
            spur = np.asarray(blade[1])
            claw(b, [spur, spur + (.05, s * .03, .07), spur + (.03, s * .05, .14)], .022, weight=f'claw.{side}', n=6, samples=4)
        if side == 'R':
            sockets.append(('socket_attack', 'claw.R', np.asarray(blade[-1])))

    # ---------------------------------------------------------- abdomen
    line = [(-.36, 0, 1.36), (-.60, 0, 1.60), (-.86, 0, 1.74), (-1.10, 0, 1.73), (-1.30, 0, 1.60), (-1.44, 0, 1.40)]
    bw = lambda t, a: blend('torso', 'big_butt', min(1, t * 1.8))
    segments(b, line, [.13, .17, .19, .17, .13, .08], [.11, .14, .155, .14, .11, .07],
             [bw, 'big_butt', blend('big_butt', 'mid_butt', .5), 'mid_butt', blend('mid_butt', 'sting', .4)],
             n=14, edge=edge, keel=.12 if elite else .05)
    sting = [(-1.42, 0, 1.44), (-1.52, 0, 1.24), (-1.53, 0, 1.04), (-1.47, 0, .90)]
    claw(b, sting, .055, colour=['petrol_lo', 'horn', 'bone', 'ivory', 'milk'], weight='sting', n=8, samples=8, flat=.9)
    sockets.append(('socket_tail', 'sting', np.asarray(sting[-1])))
    if elite:
        for x, z in [(-.60, 1.75), (-.86, 1.91), (-1.10, 1.89)]:
            claw(b, [(x + .02, 0, z - .02), (x - .02, 0, z + .07), (x - .07, 0, z + .11)], .026, weight='big_butt' if x > -1 else 'mid_butt',
                 n=6, samples=4)

    # ---------------------------------------------------------- legs
    for front in ('front', 'back'):
        for side, s in (('R', -1), ('L', 1)):
            names = [f'leg_{front}_{k}.{side}' for k in ('up', 'up1', 'mid', 'lo', 'lo1')]
            pts = [J(n) for n in names]
            pts[0] = pts[0] + np.array((0, s * .04, 0))
            foot = planted(rig, names[-1], pts[-1], unit(pts[-1] - pts[-2]), minimum=.09)
            ellipsoid(b, pts[0], (X, Y, Z), (.075, .07, .07), 'wine', 'membrane', blend('torso', names[0], .5), nu=9, nv=5)
            limb(b, pts, [.074, .066, .055, .040, .028, .013], names, foot=foot, n=8, keel=1.0 if not elite else 1.3,
                 spur=.07 if elite else .0, samples=3, up=(0, 0, 1), keel_min=.45, spur_at=(2,))
    return b, sockets
