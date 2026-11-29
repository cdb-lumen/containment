"""Swarm crawler: a low petrol wedge with a forward biting end and a narrow tail. MIT.

Skeleton: retained `dretch` contract. Native M10 bite: the head lunges to the
deck, the left mandible (`antenna_left0`) scythes across the mouth and the
narrow abdomen (`tail`) arcs over the back like a whip. Six arched legs keep
open ground under the belly. Authored at m10-idle 0.5 s in skeleton units.
"""
import numpy as np

from kit import Body, Host, tube, ellipsoid, plate, claw, eye, unit, blend, mix
from anatomy import limb, segments, planted

FAMILY = 'crawler'
ASSET = 'dretch'
RADIUS = 14 * 1.25 / 32
RANKS = ('base', 'elite')
LEGS = [(0, -1), (1, -1), (2, -1), (5, 1), (4, 1), (3, 1)]


def build(rig, rank):
    W = rig.world('m10-idle', .5)
    J = lambda n: W[n][:3, 3].copy()
    elite = rank == 'elite'
    edge = 'worn' if elite else 'bronze'
    b = Body(f'k11-{FAMILY}-{rank}')
    sockets = []

    # ---------------------------------------------------------- cephalothorax
    # Wedge core: broad behind the leg roots, narrowing to a pale rostrum.
    core = [(-.24, .49), (-.10, .505), (.06, .515), (.22, .515), (.38, .505), (.52, .49), (.62, .475)]
    rad = [(.080, .125), (.115, .200), (.130, .235), (.125, .228), (.105, .180), (.075, .118), (.040, .062)]
    chest_w = lambda t, a: blend('tail', 'chest', min(1, max(0, (t - .02) / .10))) if t < .12 else {'chest': 1.}
    tube(b, [(x, 0, z) for x, z in core], rad,
         lambda t, a: mix('deep', 'slate', max(0, np.cos(a))) if np.cos(a) > -.3 else mix('wine_dk', 'deep', .4),
         'shell', chest_w, n=16, samples=9, power=.82, round0=2, round1=2)
    # Soft wine underside between the leg roots, ribbed like the Matron's sac.
    ellipsoid(b, (.16, 0, .425), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (.34, .17, .07),
              lambda s, ph, p: mix('wine', 'plum', .2 + .25 * max(0, np.cos(11 * s))), 'membrane', 'chest', nu=14, nv=9)
    host = Host((.19, 0, .47), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (.47, .245, .115))
    # Thoracic shield over the leg roots (wear on its rear lip, over the waist).
    plate(b, host, -.96, .20, 1.30, 'chest', crown=.026, thick=.022, lift=.004, n=26, taper=.30, point=.30,
          edge=edge, edge_side=-1, edge_mix=.35, ridge=.014, shape=2.8)
    # Forward head shield lapping onto it: a faceted prow, two planes meeting at a keel.
    plate(b, host, -.04, .97, 1.12, 'chest', crown=.024, thick=.024, lift=.022, n=28, front=.58, ridge=.034,
          edge=edge, edge_side=-1, edge_mix=.45, shape=3.0)
    surface = lambda s, ph, h: (lambda p, n: p + n * h)(*host.at(s, ph))
    # Brow ridges hood the photophores and give the face a heading from above.
    for side in (-1, 1):
        brow = [surface(.50, side * .62, .060), surface(.66, side * .56, .062), surface(.80, side * .42, .052)]
        tube(b, brow, [(.016, .026), (.020, .030), (.010, .016)], ['petrol', 'petrol_hi', edge], 'shell', 'chest',
             n=8, samples=6, up=(0, 0, 1))
    # Pleural flanges over each coxa.
    for x, side in [(.27, -1), (.08, -1), (-.08, -1), (.27, 1), (.08, 1), (-.08, 1)]:
        s = (x - .19) / .47
        plate(b, host, s - .17, s + .17, .32, 'chest', crown=.014, thick=.016, lift=.006, n=14, lite=True,
              phi0=side * 1.45, top='petrol_lo', hi='petrol', edge=edge, edge_side=-1, edge_mix=.4)
    # Rostrum: the warm ivory wedge tip that names the heading.
    claw(b, [(.57, 0, .52), (.64, 0, .512), (.70, 0, .497), (.745, 0, .475)], .036, flat=1.6, weight='chest', n=8)
    # Photophores: concentrated amber pairs under the brows, set into the shield face.
    eyes = [(.86, .40, .030), (.74, .62, .026)]
    if elite:
        eyes.append((.60, .78, .021))
    for s_, ph, r in eyes:
        for side in (-1, 1):
            p, nrm = host.at(s_, side * ph)
            eye(b, p + nrm * .045, nrm + np.array((.6, 0, 0)), r, 'chest')
    # ---------------------------------------------------------- mandibles
    scale = 1.18 if elite else 1.
    for side, bone, palp in ((-1, 'antenna_right0', 'antenna_right1'), (1, 'antenna_left0', 'antenna_left1')):
        root = np.array((.56, side * .085, .47))
        ellipsoid(b, root, ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (.048, .042, .038), 'wine', 'membrane',
                  blend('chest', bone, .6), nu=8, nv=4)
        path = [root, (.645, side * .158, .468), (.77, side * .172 * scale, .462), (.865, side * .12 * scale, .456),
                (.915 + .03 * (scale - 1), side * .045, .452)]
        claw(b, path, .040 * scale, colour=['horn_dk', 'horn', 'bone', 'ivory', 'milk'], weight=bone, n=9, samples=10,
             flat=.68, up=(0, 0, 1))
        if elite:
            for t in (.35, .55, .72):
                base = np.array(path[1]) * (1 - t) + np.array(path[3]) * t
                inward = unit(np.array((.4, -side, 0)))
                claw(b, [base, base + inward * .03, base + inward * .055], .012, weight=bone, n=5, samples=3)
        if side == 1:
            sockets.append(('socket_attack', bone, np.array(path[-1])))
        p0 = np.array((.53, side * .05, .44))
        tube(b, [p0, (.60, side * .07, .40), (.645, side * .065, .355)], [.015, .013, .008],
             ['wine', 'horn', 'bone'], 'horn', palp, n=6, samples=4, tip1=True)

    # ---------------------------------------------------------- abdomen
    line = [(-.19, 0, .50), (-.35, 0, .525), (-.52, 0, .55), (-.69, 0, .56), (-.84, 0, .552)]
    widths = [.150, .172, .152, .120, .080]
    heights = [.098, .115, .106, .086, .058]
    bones = [lambda t, a: blend('chest', 'tail', min(1., t * 1.5)), 'tail', 'tail', 'tail']
    segments(b, line, widths, heights, bones, n=16, edge=edge, keel=.10 if elite else .05)
    # Hooked ivory tail spine: the narrow rear point.
    claw(b, [(-.83, 0, .555), (-.92, 0, .55), (-.98, 0, .53), (-1.02, 0, .495)], .042, flat=.8, weight='tail', n=8)
    sockets.append(('socket_tail', 'tail', np.array((-1.02, 0, .495))))
    sockets.append(('socket_prow', 'chest', np.array((.745, 0, .475))))
    if elite:
        # Mature rank: dorsal hooks on each tergite and forward-swept brow horns.
        for x, z, h in [(-.35, .645, .075), (-.52, .66, .08), (-.69, .645, .062)]:
            claw(b, [(x + .03, 0, z - .025), (x - .005, 0, z + h * .6), (x - .05, 0, z + h)], .024, weight='tail', n=6,
                 samples=4)
        for side in (-1, 1):
            base = np.array((.43, side * .08, .59))
            claw(b, [base, base + (.07, side * .045, .085), base + (.17, side * .08, .125), base + (.28, side * .085, .12)],
                 .033, weight='chest', n=8, samples=8)

    # ---------------------------------------------------------- legs
    for leg, side in LEGS:
        hip, knee = J(f'leg{leg}_upper'), J(f'leg{leg}_lower')
        foot = planted(rig, f'leg{leg}_lower', knee, unit(W[f'leg{leg}_lower'][:3, 1]))
        hip_out = hip + unit(knee - hip) * .04
        ellipsoid(b, hip_out, (unit(knee - hip), (0, 1, 0), (0, 0, 1)), (.062, .062, .056), 'wine', 'membrane',
                  blend('chest', f'leg{leg}_upper', .5), nu=9, nv=5)
        limb(b, [hip_out, knee], [.056, .044, .016], [f'leg{leg}_upper', f'leg{leg}_lower'], foot=foot,
             n=10, keel=1.0 if not elite else 1.3, spur=.055 if elite else 0., up=(0, 0, 1), samples=5)
    return b, sockets
