"""Brute and Warden: knuckle-walking forequarters with shoulder clubs; the Warden's ram. MIT.

Skeleton: retained `tyrant` contract. The native M10 gait walks the four legs
(`leg/foot.front|back`): the forelegs end in heavy knuckle fists that take
the weight under massive forequarters. Both clubs are rigid on their
shoulder fulcrums, as the M10 club swing poses them: the right club rises
overhead in the windup and slams ahead; its arc around a clear wine shoulder
ball leaves the chest front open for the wrist to pass. Club heads hang about
2.2 units up at idle because the native run lowers the shoulders by about 2.

Warden (`k11-brute-boss`): a crescent frontal shield on the forequarters,
wider than the body, around a glowing chest core that the long ram-head
covers from overhead; when the head turns aside at a wall (runtime recoil
pivots it at the collar, bind (3.10, 0, 3.26)) the core is exposed. The ivory
ram boss glows (`_K11REGION.x`) during the charge. The lower jaw is authored
on the runtime recoil hinge (bind (3.90, 0, 3.50), 6 degrees at rest, 76 at
stun), so a wall drop opens a glowing maw.
"""
import numpy as np

from kit import Body, Host, tube, ellipsoid, plate, claw, eye, unit, blend, mix, smooth
from anatomy import limb, planted

FAMILY = 'brute'
ASSET = 'tyrant'
RADIUS = 28 / 32 * 33 / 28 * 1.3     # runtime: fit to 28/32 then rescaled to the native 33 px x family 1.3
RANKS = ('base', 'elite', 'boss')
LOW_RANKS = ('base', 'elite')
REF = ('m10-idle', 0.)
BOSS_RADIUS = 64 / 32
RANK_SCALE = {'boss': 3.5}            # body (legs, clubs) ~0.89 x the 2 m guardian collider; ram projects ahead
HINGE = np.array((3.90, 0., 3.50))
COLLAR = np.array((3.10, 0., 3.26))


def rot_y(deg, pivot):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    m = np.eye(4)
    m[:3, :3] = [[c, 0, s], [0, 1, 0], [-s, 0, c]]
    m[:3, 3] = pivot - m[:3, :3] @ pivot
    return m


def build(rig, rank):
    W = rig.world(*REF)
    J = lambda n: W[n][:3, 3].copy()
    elite, boss = rank == 'elite', rank == 'boss'
    edge = 'worn' if (elite or boss) else 'bronze'
    b = Body(f'k11-{FAMILY}-{rank}')
    sockets = []
    X, Y, Z = np.eye(3)
    S = {rig.names[j]: m for j, m in zip(rig.joints, rig.skinning(*REF))}
    bind_to_ref = lambda bone, p: (S[bone] @ np.array([*p, 1.]))[:3]

    # ---------------------------------------------------------- forequarters and hindquarters
    def torso_w(p):
        x = p[0]
        return blend('tail', 'chest', smooth((x + .55) / .9))
    fq = Host((.40, 0, 3.95), (X, Y, Z), (1.45, 1.30, 1.20))
    ellipsoid(b, fq.c - (0, 0, .1), (X, Y, Z), fq.r * .96,
              lambda s, ph, p: mix('wine_dk', 'wine', .4 + .4 * np.sin(6 * s)) if np.cos(ph) < -.25 else 'deep', 'membrane',
              lambda s, ph, p: torso_w(p), nu=18, nv=11, shape=lambda s, ph: 1 + .06 * max(0, np.cos(ph)) * (1 - s * s))
    hq = Host((-1.15, 0, 2.85), (unit((1, 0, .25)), Y, unit((-.25, 0, 1))), (1.10, .92, .74))
    ellipsoid(b, hq.c, (hq.X, hq.Y, hq.Z), hq.r * .96,
              lambda s, ph, p: mix('wine_dk', 'wine', .5) if np.cos(ph) < -.25 else 'deep', 'membrane',
              lambda s, ph, p: torso_w(p), nu=16, nv=9)
    # Mantle: two broad overlapping shields over the shoulder hump, keeled.
    for s0, s1, ph in [(-.95, .05, 1.40), (-.20, .92, 1.30)]:
        plate(b, fq, s0, s1, ph, 'chest', crown=.05, thick=.10, lift=.02 + .05 * (s0 + 1), n=24, ridge=.16,
              edge=edge, edge_side=-1, edge_mix=.35, shape=3.8)
    for s0, s1 in [(-.95, -.15), (-.40, .55)]:
        plate(b, hq, s0, s1, 1.35, 'tail', crown=.04, thick=.08, lift=.02 + .04 * (s0 + 1), n=22, ridge=.12,
              edge=edge, edge_side=-1, edge_mix=.35, shape=3.4)
    if elite or boss:
        for s_, h in [(-.55, .55), (-.15, .7), (.25, .6)]:
            p, n_ = fq.at(s_, 0)
            base = p + n_ * .2
            claw(b, [base, base + n_ * h * .5 - X * .12, base + n_ * h - X * .4], .16, weight='chest', n=7, samples=5, flat=.55,
                 up=(1, 0, 0))

    # ---------------------------------------------------------- shoulder fulcrums and clubs
    club_tips = {}
    for side, sgn in (('r', -1), ('l', 1)):
        sh = J(f'shoulder.{side}') + (0, sgn * .12, 0)
        bone = f'shoulder.{side}'
        # Pauldron arch on the chest over a clear wine shoulder ball.
        pa = Host(sh + (0, 0, .25), (X, Y * sgn, Z), (.62, .55, .52))
        plate(b, pa, -.9, .9, 1.35, 'chest', crown=.04, thick=.09, lift=.02, n=18, phi0=sgn * .35, ridge=.12,
              edge=edge, edge_side=-1, edge_mix=.45, shape=3.0)
        ellipsoid(b, sh, (X, Y, Z), (.40, .40, .40), 'wine', 'membrane', blend('chest', bone, .5), nu=11, nv=6)
        big = 1.12 if (elite or boss) else 1.   # the Warden resolves club sockets through _elite
        elbow = sh + np.array((.62, sgn * .80, -.70))
        wrist = sh + np.array((1.70, sgn * .78, -1.25))
        head = sh + np.array((2.20, sgn * .66, -1.30))
        # Upper arm and club forearm: one rigid arc on the fulcrum.
        tube(b, [sh, (sh + elbow) / 2 + (0, sgn * .05, .1), elbow], [.34, .38, .32], ['petrol', 'petrol_hi', 'wine'],
             'shell', bone, n=12, samples=5)
        ellipsoid(b, elbow, (X, Y, Z), (.30, .30, .30), 'wine', 'membrane', bone, nu=9, nv=5)
        tube(b, [elbow, (elbow + wrist) / 2 + (0, sgn * .1, .06), wrist],
             [(.34 * big, .30 * big), (.44 * big, .38 * big), (.50 * big, .44 * big)], ['petrol_lo', 'petrol', 'petrol_hi'],
             'shell', bone, n=14, samples=6, power=.8)
        # Forearm plate catching the light along the club.
        ch = Host((elbow + wrist) / 2 + (0, 0, .12), (unit(wrist - elbow), unit(np.cross(Z, unit(wrist - elbow))), Z),
                  (np.linalg.norm(wrist - elbow) * .55, .40 * big, .36 * big))
        plate(b, ch, -.9, .95, 1.25, bone, crown=.07, thick=.07, n=18, ridge=.08, edge=edge, edge_side=1, edge_mix=.35, shape=3.4)
        # Club head: a heavy knuckled mass with ivory hard points.
        ellipsoid(b, head, (unit(head - elbow), Y, Z), (.55 * big, .52 * big, .48 * big),
                  lambda s, ph, p: mix('petrol', 'petrol_hi', max(0, np.cos(ph))) if s < .4 else mix('bone', 'horn', .5), 'shell',
                  bone, nu=14, nv=8, shape=lambda s, ph: 1 + .12 * np.cos(4 * ph) * max(0, s))
        fwd = unit(head - elbow)
        for k, (dy, dz) in enumerate([(-.28, .18), (0, .26), (.28, .18), (-.14, -.18), (.14, -.18)]):
            base = head + fwd * .38 * big + Y * dy * big + Z * dz * big
            claw(b, [base, base + fwd * .22 * big + Z * dz * .3, base + fwd * .42 * big + Z * dz * .5], (.12 if k < 3 else .09) * big,
                 weight=bone, n=7, samples=4)
        if elite or boss:
            base = head + Z * .45 * big - fwd * .1
            claw(b, [base, base + Z * .35 + fwd * .1, base + Z * .65 - fwd * .15], .14 * big, weight=bone, n=7, samples=5)
        club_tips[side] = head + fwd * .82 * big
    sockets.append(('socket_club', 'shoulder.r', club_tips['r']))
    sockets.append(('socket_attack', 'shoulder.r', club_tips['r']))

    # ---------------------------------------------------------- legs: knuckle forelegs, hoofed hind legs
    for row, sgn_side in (('front', ('r', 'l')), ('back', ('r', 'l'))):
        for side in sgn_side:
            sgn = -1 if side == 'r' else 1
            hip, knee = J(f'leg.{row}.{side}'), J(f'foot.{row}.{side}')
            axis = unit(W[f'foot.{row}.{side}'][:3, 1])
            foot = planted(rig, f'foot.{row}.{side}', knee, axis, ref=REF, minimum=.5)
            hip = hip + (0, sgn * .15, .25)
            r0, r1 = (.50, .42) if row == 'front' else (.42, .34)
            ellipsoid(b, hip, (X, Y, Z), (r0 * 1.1, r0, r0), 'wine', 'membrane', blend('tail', f'leg.{row}.{side}', .5), nu=10, nv=5)
            tube(b, [hip, (hip + knee) / 2 + (0, 0, .15), knee], [r0, r0 * 1.12, r1], ['petrol_lo', 'petrol', 'petrol_hi'],
                 'shell', f'leg.{row}.{side}', n=12, samples=5)
            th = Host((hip + knee) / 2 + (0, 0, .15), (unit(knee - hip), unit(np.cross(Z, unit(knee - hip))), Z),
                      (np.linalg.norm(knee - hip) * .55, r0, r0))
            plate(b, th, -.9, .9, 1.2, f'leg.{row}.{side}', crown=.06, thick=.06, n=16, ridge=.05, edge=edge, edge_side=1,
                  edge_mix=.35, shape=3.2, lite=True)
            ellipsoid(b, knee, (X, Y, Z), (r1 * 1.05,) * 3, 'wine', 'membrane',
                      blend(f'leg.{row}.{side}', f'foot.{row}.{side}', .5), nu=10, nv=5)
            if row == 'front':
                # Forearm to a heavy knuckle fist: the forequarters take the weight here.
                wrist = foot + (0, 0, .55)
                tube(b, [knee, (knee + wrist) / 2, wrist], [(r1, r1), (r1 * 1.05, r1 * .95), (r1 * .9, r1 * .85)],
                     ['petrol', 'petrol_hi', 'petrol_lo'], 'shell', f'foot.front.{side}', n=12, samples=5)
                fist = foot + (.08, 0, .30)
                ellipsoid(b, fist, (unit(foot - knee + (0, 0, 1.2)), Y, Z), (.42, .46, .34),
                          lambda s, ph, p: mix('petrol_lo', 'petrol', max(0, np.cos(ph))), 'shell', f'foot.front.{side}', nu=12, nv=7)
                for k, dy in enumerate((-.24, -.08, .08, .24)):
                    base = fist + (.28, dy, -.12)
                    claw(b, [base, base + (.16, dy * .2, -.08), base + (.24, dy * .3, -.20)], .10, weight=f'foot.front.{side}', n=6,
                         samples=4, colour=['horn_dk', 'horn', 'bone', 'ivory', 'milk'])
                ellipsoid(b, fist + (-.05, 0, -.22), (X, Y, Z), (.34, .38, .1), 'horn_dk', 'tendon', f'foot.front.{side}', nu=10, nv=4)
            else:
                limb(b, [knee, foot], [r1, .18], [f'foot.back.{side}'], foot=None, n=11, knuckles=False, samples=4)
                claw(b, [foot + (.25, 0, .25), foot + (.32, 0, .1), foot + (.2, 0, -.02), foot + (.05, 0, -.06)], .20,
                     weight=f'foot.back.{side}', n=8, samples=6, flat=1.3)

    # ---------------------------------------------------------- head
    if not boss:
        hc = J('head') + (.55, 0, -.28)
        hx = unit((1, 0, -.35))
        hz = unit(np.cross(hx, Y))
        ellipsoid(b, hc, (hx, Y, hz), (.80, .68, .55), lambda s, ph, p: mix('deep', 'slate', max(0, np.cos(ph))), 'shell', 'head',
                  nu=16, nv=9)
        hh = Host(hc, (hx, Y, hz), (.80, .68, .55))
        plate(b, hh, -.6, .95, 1.30, 'head', crown=.04, thick=.08, lift=.03, n=22, ridge=.12, front=.35, notch=.2,
              edge=edge, edge_side=-1, edge_mix=.45, shape=3.0)
        # Heavy brow over four small amber eyes.
        for sgn in (-1, 1):
            tube(b, [hh.at(.2, sgn * .65)[0] + hz * .12, hh.at(.55, sgn * .55)[0] + hz * .14, hh.at(.8, sgn * .32)[0] + hz * .08],
                 [(.08, .12), (.10, .14), (.06, .08)], ['petrol', 'petrol_hi', edge], 'shell', 'head', n=8, samples=5)
            for s_, ph, r in [(.62, .78, .085), (.40, .92, .07)]:
                p, n_ = hh.at(s_, sgn * ph)
                eye(b, p + n_ * .02, n_ + hx * .6, r, 'head', n=7)
            if elite:
                base = hh.at(-.1, sgn * .6)[0] + hz * .15
                claw(b, [base, base + (-.1, sgn * .25, .35), base + (-.45, sgn * .4, .55)], .14, weight='head', n=7, samples=6)
        # Lower jaw with upturned ivory tusks.
        jc = J('jaw') + (.70, 0, -.70)
        ellipsoid(b, jc, (hx, Y, hz), (.50, .44, .24), 'wine', 'membrane', 'jaw', nu=12, nv=6)
        for sgn in (-1, 1):
            base = jc + hx * .30 + Y * sgn * .30
            claw(b, [base, base + (.12, sgn * .08, .18), base + (.15, sgn * .12, .42)], .12 * (1.2 if elite else 1), weight='jaw',
                 n=7, samples=5)
        sockets.append(('socket_prow', 'head', hc + hx * .75))
    else:
        warden_head(b, rig, S, bind_to_ref, edge, sockets)
    return b, sockets


def warden_head(b, rig, S, bind_to_ref, edge, sockets):
    """Ram-head, frontal crescent shield, exposed core and recoil-hinged maw (boss rank)."""
    X, Y, Z = np.eye(3)
    # --- crescent frontal shield on the forequarters (chest-rigid), wider than the body
    sh = Host((1.15, 0, 3.85), (X, Y, Z), (1.25, 2.45, 1.40))
    for sgn in (-1, 1):
        plate(b, sh, .28, .97, .62, 'chest', crown=.06, thick=.16, lift=.08, n=26, phi0=sgn * .98, ridge=.16,
              edge='ivory', edge_side=1, edge_mix=.55, shape=3.6, top='petrol', hi='petrol_hi', edge_finish='horn')
        p, n_ = sh.at(.90, sgn * 1.45)
        claw(b, [p + n_ * .15, p + n_ * .4 + X * .15, p + n_ * .62 + X * .42], .14, weight='chest', n=7, samples=5)
    # --- neck sleeve from the chest to the collar, then the long ram-skull (bind space -> reference)
    def head_body():
        h = Body('warden-head')
        neck = [(.85, 0, 4.05), (1.9, 0, 3.95), (2.8, 0, 3.55), (3.2, 0, 3.45)]
        tube(h, neck, [(.62, .66), (.58, .62), (.55, .58), (.56, .6)], ['deep', 'slate', 'deep', 'slate'], 'shell',
             lambda t, a: blend('neck', 'head', smooth((t - .3) / .6)), n=14, samples=7)
        nh = Host((2.05, 0, 3.95), (unit((1, 0, -.3)), Y, unit((.3, 0, 1))), (1.25, .62, .56))
        nw = lambda p: blend('neck', 'head', smooth((p[0] - 1.6) / 1.2))
        # Exposed heart: an ember slot along the nape between two parted plate rows. It flares with the
        # runtime stun/charge glow (_K11REGION.x) and reads from overhead while the skull is turned away.
        h.region = (1., 0.)
        tube(h, [nh.at(-.85, 0)[0] + nh.Z * .02, nh.at(0, 0)[0] + nh.Z * .06, nh.at(.85, 0)[0] + nh.Z * .02],
             [(.10, .16), (.14, .22), (.10, .16)], ['ember', 'amber', 'ember'], 'glow', lambda t, a: nw(nh.at(-.85 + 1.7 * t, 0)[0]),
             n=10, samples=7)
        h.region = (0., 0.)
        for sgn in (-1, 1):
            for s0, s1 in [(-.95, -.25), (-.4, .35), (.2, .95)]:
                plate(h, nh, s0, s1, .62, nw, crown=.04, thick=.09, lift=.02 + .03 * (s0 + 1), n=16, ridge=.06, phi0=sgn * .78,
                      edge='worn', edge_side=-1, edge_mix=.35, shape=3.4)
        sc = np.array((4.15, 0, 3.95))
        sx = unit((1, 0, -.18))
        sz = unit(np.cross(sx, Y))
        ellipsoid(h, sc, (sx, Y, sz), (1.25, .95, .72), lambda s, ph, p: mix('deep', 'slate', max(0, np.cos(ph))), 'shell', 'head',
                  nu=18, nv=10, shape=lambda s, ph: 1 - .2 * max(0, s) ** 3)
        sk = Host(sc, (sx, Y, sz), (1.25, .95, .72))
        plate(h, sk, -.85, .9, 1.30, 'head', crown=.12, thick=.10, lift=.03, n=26, ridge=.14, edge='worn',
              edge_side=-1, edge_mix=.4, shape=3.0)
        for sgn in (-1, 1):
            for s_, ph, r in [(.35, 1.05, .11), (.05, 1.15, .09)]:
                p, n_ = sk.at(s_, sgn * ph)
                eye(h, p + n_ * .02, n_ + sx * .5, r, 'head', n=7)
            # Horns sweep back from the brow: the heading from overhead.
            base = sk.at(-.15, sgn * .7)[0] + sz * .2
            claw(h, [base, base + (-.3, sgn * .4, .4), base + (-.9, sgn * .6, .55), base + (-1.4, sgn * .55, .45)], .18, weight='head',
                 n=8, samples=7)
        # Load-bearing ram boss: ivory, glows when charged.
        h.region = (1., 0.)
        rc = sc + sx * 1.15 + sz * .05
        ellipsoid(h, rc, (sx, Y, sz), (.42, .78, .62), lambda s, ph, p: mix('bone', 'ivory', .5 + .5 * s), 'horn', 'head',
                  nu=16, nv=8, shape=lambda s, ph: 1 + .08 * np.cos(3 * ph))
        h.region = (0., 0.)
        for sgn in (-1, 1):
            base = rc + Y * sgn * .55 + sz * .2
            claw(h, [base, base + sx * .3 + Y * sgn * .15, base + sx * .55 + Y * sgn * .1 - sz * .1], .16, weight='head', n=7, samples=5)
        return h

    def jaw_body():
        # Authored closed in bind space; the runtime adds 6 degrees at rest, 76 at a wall.
        j = Body('warden-jaw')
        jc = np.array((4.55, 0, 3.05))
        jx = unit((1, 0, .12))
        jz = unit(np.cross(jx, Y))
        ellipsoid(j, jc, (jx, Y, jz), (1.05, .78, .34), lambda s, ph, p: mix('deep', 'petrol', max(0, -np.cos(ph))), 'shell', 'jaw',
                  nu=16, nv=8)
        jh = Host(jc, (jx, Y, -jz), (1.05, .78, .34))
        plate(j, jh, -.8, .95, 1.25, 'jaw', crown=.06, thick=.08, n=20, ridge=.06, edge='worn', edge_side=1, edge_mix=.4, shape=3.2)
        # Maw bed: glows, faces up inside the mouth, exposed when the jaw drops.
        j.region = (1., 0.)
        ellipsoid(j, jc + jz * .22 + jx * .1, (jx, Y, jz), (.82, .55, .12), lambda s, ph, p: mix('ember', 'amber', .5 + .5 * s), 'glow',
                  'jaw', nu=14, nv=5)
        j.region = (0., 0.)
        for sgn in (-1, 1):
            for k in range(3):
                base = jc + jx * (.15 + .3 * k) + Y * sgn * (.62 - .1 * k) + jz * .2
                claw(j, [base, base + jz * .2, base + jz * .32 + jx * .05], .07, weight='jaw', n=5, samples=3)
        return j
    hb = head_body()
    for i, (p, w) in enumerate(zip(hb.P, hb.W)):
        bone = max(w, key=w.get)
        hb.P[i] = bind_to_ref(bone, p)
    b.merge(hb)
    jb = jaw_body()
    undo = np.linalg.inv(rot_y(6., HINGE))
    for i, p in enumerate(jb.P):
        q = (undo @ np.array([*p, 1.]))[:3]
        jb.P[i] = bind_to_ref('jaw', q)
    b.merge(jb)
    tip = (rot_y(0, HINGE) @ np.array((5.6, 0, 3.95, 1.)))[:3]
    sockets.append(('socket_ram', 'head', bind_to_ref('head', tip)))
    sockets.append(('socket_prow', 'head', bind_to_ref('head', tip)))
