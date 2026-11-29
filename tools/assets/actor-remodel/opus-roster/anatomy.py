"""Shared Brood anatomy on top of kit.py: jointed limbs, telescoping segments. MIT."""
import numpy as np

from kit import tube, ellipsoid, claw, unit, blend, smooth, tint, mix


def joint_blend(bones, t_joints, t, width=.05):
    """Weight along a limb whose joints sit at parameters t_joints (len = len(bones)-1)."""
    for i, tj in enumerate(t_joints):
        if t < tj - width:
            return {bones[i]: 1.}
        if t <= tj + width:
            return blend(bones[i], bones[i + 1], smooth((t - (tj - width)) / (2 * width)))
    return {bones[-1]: 1.}


def limb(body, joints, radii, bones, foot=None, n=9, membrane='wine', shell=('petrol_lo', 'petrol', 'petrol_hi'),
         tip=('horn', 'bone', 'ivory'), knuckles=True, spur=0., keel=0., up=(0, 0, 1), samples=4,
         knee_scale=1.15, dark_end=True, flat=1., keel_min=0., spur_at=None):
    """Armoured segments between joints, flexion membranes at each joint and a hard tip.

    joints: list of points (hip, knee, ..., ankle); foot: final contact point.
    radii: radius at each joint (len(joints) or len+1 with the foot).
    bones: one bone per segment (len(joints)-1 or len(joints) when foot is given).
    """
    pts = list(map(np.asarray, joints)) + ([np.asarray(foot)] if foot is not None else [])
    segs = len(pts) - 1
    radii = list(radii) + [radii[-1] * .5] * (len(pts) - len(radii))
    for i in range(segs):
        a, b = pts[i], pts[i + 1]
        ra, rb = radii[i], radii[i + 1]
        bone = bones[min(i, len(bones) - 1)]
        prev = bones[max(0, i - 1)]
        last = i == segs - 1
        d = b - a
        L = np.linalg.norm(d)
        # Sleeve slightly inset from each joint so the membrane shows at the bend.
        s0 = a + d * min(.35, ra * .55 / max(L, 1e-6))
        s1 = b - d * (min(.3, rb * .5 / max(L, 1e-6)) if not last or foot is None else 0)
        mid = (s0 + s1) / 2 + unit(np.cross(d, np.cross(up, d))) * 0 if False else (s0 + s1) / 2
        belly = 1.08
        if last and foot is not None:
            # Tapering shank into a hard tarsal blade on the deck.
            u = s0 + (s1 - s0) * .62
            tube(body, [s0, (s0 + u) / 2, u], [(ra * flat, ra), (ra * belly * .96 * flat, ra * belly * .96), (rb * 1.4 * flat, rb * 1.4)],
                 [shell[0], shell[1], shell[2] if not dark_end else 'deep'], 'shell', bone, n=n, up=up, samples=samples)
            claw(body, [u - (s1 - s0) * .04, u + (s1 - s0) * .14, u + (s1 - s0) * .26, s1], rb * 1.45,
                 colour=list(tip) + ['milk'], weight=bone, n=max(6, n - 2), samples=5, up=up)
        else:
            tube(body, [s0, (s0 * .55 + s1 * .45), s1], [(ra * flat, ra), (ra * belly * flat, ra * belly * 1.02), (rb * flat, rb)],
                 list(shell), 'shell', bone, n=n, up=up, samples=samples)
            if keel and L >= keel_min:
                # Raised dorsal flange catches the light along the segment.
                side = unit(np.cross(d, up))
                top = unit(np.cross(side, d))
                k0, k1 = s0 + top * ra * .55, s1 + top * rb * .55
                tube(body, [k0, (k0 + k1) / 2 + top * keel * ra, k1], [(ra * .32, ra * .55), (ra * .38, ra * .6), (rb * .25, rb * .4)],
                     ['bronze', 'petrol_hi', 'bronze'], 'shell', bone, n=6, up=top, samples=3)
        if i > 0 and knuckles:
            # Flexion membrane between the two armoured segments.
            r = radii[i] * knee_scale
            ellipsoid(body, a, (unit(d), unit(np.cross(d, up)), unit(np.cross(np.cross(d, up), d))),
                      (r * .95, r, r), lambda s, ph, p: mix(membrane, 'wine_dk', .5 + .5 * np.cos(ph)) if True else membrane,
                      'membrane', blend(prev, bone, .5), nu=max(6, n - 2), nv=4)
            if spur and (spur_at is None or i in spur_at):
                side = unit(np.cross(d, up))
                top = unit(np.cross(side, d))
                base = a + top * r * .7 - unit(d) * r * .2
                claw(body, [base, base + top * spur * .5 - unit(d) * spur * .25, base + top * spur - unit(d) * spur * .55],
                     r * .45, weight=prev, n=6, samples=4)
    return pts


def segments(body, centre_line, widths, heights, bones, n=14, edge='bronze', membrane='wine', wrap=1.38,
             crown=.10, overlap=.30, sternite=True, keel=0., core=True):
    """Telescoping tergites along a centre line (abdomens, necks, tails).

    A continuous wine membrane core runs the whole line; each segment carries a
    near-cylindrical petrol band cut from a long host, so the abdomen reads as
    overlapping armour rings rather than beads. The trailing lip of each band
    overlaps the next and carries the worn bronze; a darker sternite closes
    the belly. bones: per segment, str or f(t, a) with t local to the segment.
    """
    from kit import Host, plate
    pts = [np.asarray(p, float) for p in centre_line]
    count = len(pts) - 1

    def seg_weight(i, t):
        bone = bones[i]
        return bone(t, 0.) if callable(bone) else {bone: 1.} if isinstance(bone, str) else bone
    if core:
        # Membrane core: weight follows the owning segment along the line.
        def core_weight(t, a):
            s = min(t * count, count - 1e-6)
            i = int(s)
            return seg_weight(i, s - i)
        tube(body, pts, [(heights[i] * .80, widths[i] * .82) for i in range(len(pts))], membrane, 'membrane',
             core_weight, n=n - 2, samples=max(6, 3 * count + 1), up=(0, 0, 1), round0=1, round1=1)
    hosts = []
    for i in range(count):
        a, b = pts[i], pts[i + 1]
        d = b - a
        L = np.linalg.norm(d)
        X = unit(d)
        side = unit(np.cross((0, 0, 1), X)) if abs(X[2]) < .95 else np.array((0, 1., 0))
        Z = unit(np.cross(X, side))
        w = max(widths[i], widths[i + 1])
        h = max(heights[i], heights[i + 1])
        mid = (a + b) / 2
        reach = L * .5 * (1 + overlap)
        span = 2.6 * reach
        host = Host(mid + X * reach * .15, (X, side, Z), (span, w * .9, h * .9))
        lo, hi = (-reach * 1.0) / span - .15 * reach / span, (reach * 1.0) / span - .15 * reach / span
        wfn = lambda p, i=i, a=a, X=X, L=L: seg_weight(i, float(np.clip(np.dot(p - a, X) / L, 0, 1)))
        plate(body, host, lo, hi, wrap, wfn, crown=h * crown, thick=h * .17, lift=h * .03, n=n + 2,
              top='petrol', hi='petrol_hi', edge=edge, edge_side=1, edge_mix=.22, ridge=keel * h, shape=4.2)
        if sternite:
            plate(body, host, lo * .9, hi * .9, .95, wfn, crown=h * .04, thick=h * .10, lift=-h * .02, n=max(8, n - 4),
                  phi0=np.pi, top='under', hi='slate', edge='wine_dk', edge_side=1, shape=3.4, lite=True)
        hosts.append(host)
    return hosts


def band_colour(t, ang, colours):
    """Petrol crown, darker flank, worn bronze trailing lip."""
    up = np.cos(ang)
    base = mix('petrol_lo', 'petrol_hi', max(0, up) ** 1.5) if up > -.2 else mix('deep', 'petrol_lo', (up + 1) / .8)
    if t > .86:
        return mix(base, colours.get('edge', 'bronze'), .75)
    return base


def planted(rig, bone, origin, direction, clips=(('m10-idle', 9), ('stand', 5), ('m10-run', 9), ('m10-waiting', 5)),
            ground=0., ref=('m10-idle', .5), minimum=0., maximum=None):
    """Distance along `direction` from `origin` (reference pose) to a contact point on `bone`
    whose lowest position over the sampled native clips touches `ground`."""
    idx = {rig.names[j]: k for k, j in enumerate(rig.joints)}[bone]
    Sref = rig.skinning(*ref)[idx]
    inv = np.linalg.inv(Sref)
    frames = []
    for clip, count in clips:
        if clip not in rig.clips:
            continue
        d = rig.duration(clip)
        for t in np.linspace(0, d, count):
            frames.append(rig.skinning(clip, t)[idx] @ inv)
    o = np.array([*origin, 1.])
    dv = np.array([*direction, 0.])
    a = np.array([(M @ o)[2] for M in frames])
    b = np.array([(M @ dv)[2] for M in frames])
    lo, hi = 0., 20.
    for _ in range(60):
        L = (lo + hi) / 2
        if (a + b * L).min() > ground:
            lo = L
        else:
            hi = L
    if maximum is not None:
        L = min(L, maximum)
    return np.asarray(origin) + np.asarray(direction) * max(L, minimum)
