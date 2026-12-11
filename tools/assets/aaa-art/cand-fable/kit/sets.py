"""Sets: what the subject stands in (original MIT code).

``stage``  a designed product backdrop built around the subject and squared to the camera:
           wet deck with panel seams, a display plinth, a ribbed bulkhead with light strips.
``breach`` the title corridor: dark hull, a torn pressure bulkhead backlit through haze.
``none``   transparent cut-outs.
"""
import math
import random

import bpy
from mathutils import Matrix, Vector as V

from . import core, materials, props
from .core import SET, EMITTER, SUBJECT


def build(spec, ctx):
    kind = spec.get('kind', 'none')
    if kind == 'none':
        if spec.get('shadow'):
            # Transparent cut-out with a soft contact shadow: a shadow-catcher deck under the subject.
            c, R = ctx['centre'], ctx['radius']
            o = core.box('shadow catcher', (c.x, c.y, ctx['lo'].z - .01 * R), (9 * R, 9 * R, .02 * R),
                         materials.pbr('catcher', '#101820', roughness=.6), bevel=0)
            o.is_shadow_catcher = True
            o['kitCatcher'] = True
        return
    BUILDERS[kind](ctx, **{k: v for k, v in spec.items() if k != 'kind'})


def _panel_deck(name, colour='#0c141a', panel=.6, rough=(.10, .38), scale=5.0, seam=.012):
    """Wet steel deck with a panel grid (brick texture seams: darker, rougher, recessed)."""
    mat = materials.deck(name, colour, rough, scale=scale, bump=.03)
    nt = mat.node_tree
    N, Lk = nt.nodes, nt.links
    bs = nt.nodes['Principled BSDF']
    coord = N.new('ShaderNodeTexCoord')
    brick = N.new('ShaderNodeTexBrick')
    brick.offset = 0.0
    brick.inputs['Scale'].default_value = 1.0
    brick.inputs['Mortar Size'].default_value = seam
    brick.inputs['Mortar Smooth'].default_value = .2
    brick.inputs['Brick Width'].default_value = panel * 2
    brick.inputs['Row Height'].default_value = panel
    brick.inputs['Color1'].default_value = (1, 1, 1, 1)
    brick.inputs['Color2'].default_value = (.82, .82, .82, 1)
    brick.inputs['Mortar'].default_value = (.0, .0, .0, 1)
    Lk.new(coord.outputs['Object'], brick.inputs['Vector'])
    mix = N.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    mix.inputs[6].default_value = bs.inputs['Base Color'].default_value
    Lk.new(brick.outputs['Color'], mix.inputs[7])
    Lk.new(mix.outputs[2], bs.inputs['Base Color'])
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .6
    bump.inputs['Distance'].default_value = .004
    Lk.new(brick.outputs['Color'], bump.inputs['Height'])
    old = bs.inputs['Normal'].links[0].from_node
    Lk.new(bump.outputs['Normal'], old.inputs['Normal'])
    return mat


def stage(ctx, strip='#59d7ff', accent=None, wall=4.2, tray=None, strip_height=1.9,
          floor_colour='#0c141a', panel=None, strip_power=10.0, items=(), wall_glow=60.0, glow_at=(0, 1.0), stencil=None):
    """Product backdrop sized in subject radii and squared to the camera's ground direction."""
    cam, c, R = ctx['cam'], ctx['centre'], ctx['radius']
    z0 = ctx['lo'].z
    fwd = cam.matrix_world.to_3x3() @ V((0, 0, -1))
    f = V((fwd.x, fwd.y, 0)).normalized()
    r = V((-f.y, f.x, 0)) * -1          # screen right on the ground
    yaw = math.degrees(math.atan2(f.y, f.x)) - 90
    base = V((c.x, c.y, z0))

    def at(right, forward, up):
        return base + r * right * R + f * forward * R + V((0, 0, up * R))

    if tray:
        # A raised display plinth under the subject (bevelled slab + inset rubber mat).
        th = tray.get('height', .12) * R
        steel = materials.pbr('plinth steel', '#1a252d', metallic=.9, roughness=.32)
        materials.edge_wear(steel, radius=.006 * R, colour='#aebdc6', amount=.7, grime=.3, scale=30 / R)
        materials.bevel(steel, .004 * R)
        mat_rubber = materials.deck('plinth top', '#05090c', rough=(.08, .26), scale=6 / R, bump=.015)
        w, d = tray.get('size', (2.6, 1.5))
        o = core.box('plinth', base + V((0, 0, -th / 2)), (w * R, d * R, th), steel, bevel=.02 * R, segments=3)
        o.rotation_euler.z = math.radians(yaw)
        o = core.box('plinth mat', base + V((0, 0, .002 * R)), ((w - .18) * R, (d - .18) * R, .008 * R), mat_rubber, bevel=.003 * R)
        o.rotation_euler.z = math.radians(yaw)
        lip = materials.emitter('plinth lip', accent or strip, 6.0)
        o = core.box('plinth lip', base + V((0, 0, -th * .55)) - f * (d * R / 2 + .002 * R), ((w - .5) * R, .006 * R, .012 * R), lip, bevel=0, index=EMITTER)
        o.rotation_euler.z = math.radians(yaw)
        z_floor = z0 - th
    else:
        z_floor = z0
    floor = core.box('stage deck', (c.x, c.y, z_floor - .05 * R), (60 * R, 60 * R, .1 * R),
                     _panel_deck('stage deck', floor_colour, panel=(panel or .9) * R, scale=4 / R), bevel=0)
    floor.rotation_euler.z = math.radians(yaw)

    wall_mat = materials.pbr('stage bulkhead', '#101a22', metallic=.75, roughness=.42)
    rib_mat = materials.pbr('stage rib', '#18252e', metallic=.85, roughness=.34)
    wz = z_floor - z0

    def wbox(name, right, forward, up, size, mat, index=SET, bevel=.02):
        o = core.box(name, at(right, forward, up) + V((0, 0, wz)), tuple(s * R for s in size), mat, bevel=bevel * R, index=index)
        o.rotation_euler.z = math.radians(yaw)
        return o
    wbox('bulkhead', 0, wall, 4, (40, .3, 8), wall_mat, bevel=0)
    for i in range(-9, 10):
        wbox(f'rib {i}', i * 1.9 + .6, wall - .3, 4, (.34, .4, 8), rib_mat)
    wbox('wainscot', 0, wall - .26, .55, (40, .28, 1.1), rib_mat)
    wbox('lintel', 0, wall - .3, strip_height + .5, (40, .5, .22), rib_mat)
    glow = materials.emitter('stage strip', strip, strip_power)
    for i in range(-9, 10):
        wbox(f'strip {i}', i * 1.9 - .35, wall - .2, strip_height, (1.25, .05, .07), glow, index=EMITTER, bevel=0)
    if accent:
        warm = materials.emitter('stage accent', accent, strip_power * .9)
        for i in (-3, 2, 6):
            wbox(f'accent {i}', i * 1.9 + .6, wall - .52, .82, (.12, .05, .3), warm, index=EMITTER, bevel=0)
    # pipes along the wall for horizontal rhythm
    pipe = materials.pbr('stage pipe', '#0d151b', metallic=.9, roughness=.3)
    for h, rad in ((1.25, .05), (1.4, .03)):
        o = core.cylinder(f'pipe {h}', at(0, wall - .5, h) + V((0, 0, wz)), rad * R, 40 * R, pipe, rot=(0, 90, 0), verts=16)
        o.rotation_euler.z = math.radians(yaw)

    if stencil:
        # painted stencil on the bulkhead: large, out of focus, ties the card to the ship's signage
        paint = materials.pbr('stencil paint', stencil.get('colour', accent or strip), roughness=.6)
        sx, su = stencil.get('at', (1.6, 1.0))
        hgt = stencil.get('size', .8) * R
        o = core.label(stencil['text'], tuple(at(sx, wall - .16, su) + V((0, 0, wz))), hgt, paint,
                       rot=(90, 0, yaw), extrude=.002 * R, spacing=1.08)
        bar = stencil.get('bar', True)
        if bar:
            wbox('stencil bar', sx, wall - .16, su - stencil.get('size', .8) * .78, (stencil.get('size', .8) * 2.6, .01, .06), paint, bevel=0)
            for k in range(6):
                o = wbox(f'hazard {k}', sx - stencil.get('size', .8) * 1.9 - k * .16, wall - .16, su, (.07, .01, stencil.get('size', .8) * .9), paint, bevel=0)
                o.rotation_euler.y = math.radians(28)
    if wall_glow:
        # a pool of light on the bulkhead behind the subject: separates its dark edges from the dark wall
        from . import lights
        lights.area('wall glow', tuple(at(glow_at[0], wall - 1.3, glow_at[1]) + V((0, 0, wz))),
                    tuple(at(glow_at[0], wall, glow_at[1]) + V((0, 0, wz))), wall_glow * R * R, 1.4 * R, strip, spread=120)
    for item in items:
        item = dict(item)
        kind = item.pop('prop')
        pos = item.pop('at')          # (right, toward-camera, up) in radii from the subject's base
        spin = item.pop('yaw', 0.0)
        p = base + r * pos[0] * R - f * pos[1] * R + V((0, 0, (pos[2] if len(pos) > 2 else 0) * R))
        props.build(kind, loc=tuple(p), yaw=yaw + spin, **item)


def breach(ctx, depth=5.6, u=.47, hole=(2.7, 3.0), actors=(), back='#bfe9ff', back_power=5200.0,
           haze_density=.014, haze_colour='#7fc4e6', practical='#ff8a2a', practical_power=1100.0,
           left_wall=4.6, right_wall=1.9, seed=11, hero='hero', shaft_power=9000.0,
           haze_start=1.4, haze_width=5.2, haze_shift=.6, front_fill=28.0, fill='#2b5d78', fill_power=60.0,
           embers=46, foreground=True):
    """Title corridor, squared to the camera and anchored on the hero's feet.

    Coordinates are (right, forward, up) in metres from the hero: the torn pressure
    bulkhead stands ``depth`` metres ahead with its hole centred at screen ``u``;
    the chamber behind it is the light source, so everything that comes through is
    a rim-lit silhouette in haze. ``actors`` are creature specs with ``at`` = (right
    of the hole centre, forward, up) and ``yaw`` relative to facing the camera.
    """
    from bpy_extras.object_utils import world_to_camera_view
    from . import assets, lights
    scene, cam = ctx['scene'], ctx['cam']
    subject = ctx['subjects'][hero]
    lo, hi = core.bounds(subject.points(4))
    base = V(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    fwd = cam.matrix_world.to_3x3() @ V((0, 0, -1))
    f = V((fwd.x, fwd.y, 0)).normalized()
    r = V((f.y, -f.x, 0))
    yaw = math.atan2(f.y, f.x) - math.pi / 2
    rng = random.Random(seed)

    def at(right, forward, up=0.0):
        return base + r * right + f * forward + V((0, 0, up))

    def rbox(name, right, forward, up, size, mat, bevel=.02, index=SET, rot=0.0):
        o = core.box(name, at(right, forward, up), size, mat, bevel=bevel, index=index)
        o.rotation_euler.z = yaw + math.radians(rot)
        return o

    # where does screen column ``u`` meet the bulkhead plane?
    def right_at(u_target, forward):
        a = world_to_camera_view(scene, cam, at(0, forward, 1.5)).x
        b = world_to_camera_view(scene, cam, at(1, forward, 1.5)).x
        return (u_target - a) / (b - a)
    hx = right_at(u, depth)

    hull = materials.pbr('hull dark', '#0b1218', metallic=.8, roughness=.42)
    rib = materials.pbr('hull rib', '#16222b', metallic=.85, roughness=.32)
    materials.bevel(rib, .01)
    torn = materials.pbr('torn steel', '#1d2830', metallic=.95, roughness=.36)
    cable = materials.pbr('cable', '#07090b', roughness=.6)
    deck = _panel_deck('corridor deck', '#0a1116', panel=1.0, rough=(.06, .34), scale=2.2, seam=.014)

    floor = core.box('deck', at(0, 6, -.05), (40, 40, .1), deck, bevel=0)
    floor.rotation_euler.z = yaw
    rbox('ceiling', 0, 6, 3.75, (40, 40, .2), hull, bevel=0)
    # side walls: left one is the quiet UI zone (plain, ribs only), right one hugs the hero
    for side, x in ((-1, hx - left_wall), (1, hx + right_wall + 2.2)):
        rbox(f'wall {side}', x + side * .2, 4, 1.9, (.4, 30, 3.8), hull, bevel=0)
        for k in range(-3, 9):
            rbox(f'wall rib {side} {k}', x, k * 1.6, 1.9, (.22, .3, 3.8), rib)
        rbox(f'wall rail {side}', x - side * .08, 4, 1.05, (.1, 30, .16), rib)
    for k in range(-2, 8):
        rbox(f'ceiling rib {k}', hx, k * 1.45, 3.5, (16, .26, .34), rib)
    for i in range(3):
        x = hx + 1.1 + i * .22
        t = core.tube(f'conduit {i}', [tuple(at(x, -3, 3.26)), tuple(at(x, 1, 3.22)), tuple(at(x - .05, depth, 3.2))], .035, rib)

    # the torn bulkhead: ring of quads from an irregular hole outline to far outside the frame
    n = 44
    w, h = hole
    inner, outer = [], []
    for i in range(n):
        a = math.tau * i / n
        jag = 1 + .13 * math.sin(i * 1.7 + seed) + .08 * math.cos(i * 3.1) + rng.uniform(-.09, .09)
        x = math.cos(a) * w / 2 * jag
        z = max(0.0, h * .46 + math.sin(a) * h / 2 * jag * 1.02)
        inner.append((x, z))
        outer.append((math.cos(a) * 14, h * .46 + math.sin(a) * 9))
    wall_obj = []
    for i in range(n):
        j = (i + 1) % n
        a, b, c, d = inner[i], inner[j], outer[i], outer[j]
        pts = [tuple(at(hx + p[0], depth, p[1])) for p in (c, d, b, a)]
        wall_obj.append(core.poly(f'bulkhead {i}', pts, [(0, 1, 2, 3)], hull, thickness=.16))
        if a[1] > .2 and b[1] > .2 and i % 2 == 0:
            # torn flange curling toward the camera, bright bare metal that catches the back light
            mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            nx, nz = mx, mz - h * .46
            ln = max(.1, math.hypot(nx, nz))
            cl = rng.uniform(.10, .24)
            tipx, tipz = mx - nx / ln * cl * .5, mz - nz / ln * cl * .5
            ex, ez = (b[0] - a[0]) * .3, (b[1] - a[1]) * .3
            pts = [tuple(at(hx + a[0], depth - .05, a[1])), tuple(at(hx + b[0], depth - .05, b[1])),
                   tuple(at(hx + tipx + ex, depth - .2 - cl, tipz + ez)), tuple(at(hx + tipx - ex, depth - .2 - cl, tipz - ez))]
            core.poly(f'flange {i}', pts, [(0, 1, 2, 3)], torn, thickness=.035)
    # frame ribs on the bulkhead face, so the wall is not a blank plane
    for x in (-3.4, -2.3, 2.3, 3.4):
        rbox(f'bulkhead rib {x}', hx + x, depth - .14, 1.9, (.2, .2, 3.8), rib)
    rbox('bulkhead lintel', hx, depth - .14, 3.25, (9, .2, .3), rib)
    for k, x in enumerate((-.9, .3, 1.0)):
        core.tube(f'cable {k}', [tuple(at(hx + x, depth - .1, 3.4)), tuple(at(hx + x - .1, depth - .3, 2.95)),
                                tuple(at(hx + x + .08, depth - .42, 2.5 - .12 * k))], .024, cable)
    # debris on the deck in front of the hole
    for k in range(9):
        rbox(f'shard {k}', hx + rng.uniform(-1.6, 1.6), depth - rng.uniform(.5, 2.4), .012,
             (rng.uniform(.12, .4), rng.uniform(.08, .25), .024), torn, bevel=.004, rot=rng.uniform(0, 180))

    # the chamber beyond: a bright far wall and a hard shaft toward the camera
    glow = materials.emitter('chamber glow', back, 5.5)
    rbox('chamber wall', hx, depth + 7.5, 2.2, (12, .2, 7), hull, bevel=0)
    rbox('chamber light', hx + .2, depth + 7.3, 1.9, (2.6, .05, 2.4), glow, bevel=0, index=EMITTER)
    for x in (-2.9, 2.9):
        rbox(f'chamber side {x}', hx + x, depth + 4, 1.9, (.3, 8, 3.8), hull, bevel=0)
        for k in range(4):
            rbox(f'chamber rib {x} {k}', hx + x * .93, depth + 1.2 + k * 1.7, 1.9, (.24, .28, 3.8), rib)
    lights.area('breach back', at(hx, depth + 6.4, 2.3), at(hx, depth - 2, .9), back_power, 2.6, back, spread=70)
    lights.spot('breach shaft', at(hx + .3, depth + 5.2, 2.9), at(hx + .9, depth - 3.5, .2), shaft_power, back, angle=46, radius=.25)
    lights.area('breach floor wash', at(hx, depth + 1.0, 2.6), at(hx + .4, depth - 2.5, 0), back_power * .12, 1.6, back)
    # warm practical: emergency lamp on the right wall above the hero's shoulder line
    lamp = materials.emitter('emergency lamp', practical, 28.0)
    px = hx + right_wall + 1.95
    rbox('lamp housing', px, 1.5, 2.55, (.16, .42, .26), rib)
    rbox('lamp lens', px - .09, 1.5, 2.55, (.04, .32, .16), lamp, bevel=.01, index=EMITTER)
    lights.area('practical key', at(px - .4, 1.3, 2.5), tuple(base + V((0, 0, 1.5))), practical_power, .5, practical)
    lights.area('practical wall spill', at(px - .5, 1.5, 2.5), at(px, 3.5, 1.2), practical_power * .25, .6, practical)

    # low cold fill on the hero's camera side and a warm glint on the brood's fronts
    lights.area('hero fill', at(-1.6, -2.2, 1.9), tuple(base + V((0, 0, 1.4))), fill_power, 2.4, fill)
    lights.area('brood front', at(hx + 1.7, depth - 3.2, .9), at(hx, depth - .4, 1.2), front_fill, 1.2, practical)

    # embers shaken loose from the torn plating: short hot streaks drifting down through the shafts
    if embers:
        hot = materials.emitter('ember', '#ff8a2a', 60.0)
        for k in range(embers):
            ang = rng.uniform(-math.pi * .62, math.pi * .62)     # right of the hole only: the UI side stays quiet
            rad = rng.uniform(.45, 1.15)
            p = at(hx + math.cos(ang) * w / 2 * rad, depth - rng.uniform(.15, 3.2), max(.05, h * .46 + math.sin(ang) * h / 2 * rad))
            ln = rng.uniform(.015, .06)
            q = p + V((0, 0, -ln)) + r * rng.uniform(-.02, .02) - f * rng.uniform(0, .02)
            core.tube(f'ember {k}', [tuple(p), tuple(q)], rng.uniform(.0035, .008), hot, index=EMITTER)
    if foreground:
        # near, out-of-focus cabling in the top right corner: a third depth layer in front of the hero
        cr, cu, cf = (cam.matrix_world.to_3x3() @ V(a) for a in ((1, 0, 0), (0, 1, 0), (0, 0, -1)))
        origin = cam.matrix_world.translation
        for k, (x0, x1, sag, d) in enumerate(((.10, .62, .16, 1.05), (.30, .70, .10, 1.2), (-.62, -.30, .08, 1.15))):
            pts = []
            for t in (0, .25, .5, .75, 1):
                x = x0 + (x1 - x0) * t
                y = .37 - sag * math.sin(t * math.pi) + (.06 if x0 < 0 else 0) * (1 - t)
                pts.append(tuple(origin + cf * d + cr * x * d + cu * y * d))
            core.tube(f'foreground cable {k}', pts, .016 + .004 * k, cable)

    # creatures coming through
    for i, a in enumerate(actors):
        a = dict(a)
        pos = a.pop('at')
        turn = a.pop('yaw', 0.0)
        finish = a.pop('finish', {})
        a['kind'] = a.pop('creature')
        c = assets.creature(loc=tuple(at(hx + pos[0], depth + pos[1], pos[2] if len(pos) > 2 else 0)),
                            yaw=math.degrees(yaw) + 180 + turn, index=a.pop('index', SET), **a)
        for m in c.materials():
            materials.creature_finish(m, **finish)
        ctx['subjects'][f'actor{i}'] = c

    # haze: one uneven volume from behind the camera to the chamber
    # haze: one uneven volume around the breach and the hero; the left UI zone stays clear air
    # (it starts beyond the hero, so the foreground figure stays crisp and dark against it)
    v0, v1 = haze_start, depth + 7.4
    vol = core.box('haze', at(hx + haze_shift, (v0 + v1) / 2, 1.86), (haze_width, v1 - v0, 3.7), materials.haze('breach haze', haze_colour, haze_density), bevel=0)
    vol.rotation_euler.z = yaw
    vol.pass_index = SET
    vol['kitVolume'] = True
    vol.visible_shadow = False
    ctx['breach'] = {'hx': hx, 'at': at}


BUILDERS = {'stage': stage, 'breach': breach}
