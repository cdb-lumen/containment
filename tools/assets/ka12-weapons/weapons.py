"""Original Containment KA12 arsenal, MIT.

Rebuild shipping GLBs + review renders (keep -t 3 bounded alongside sibling tasks):
  blender -b -t 3 -P tools/assets/ka12-weapons/weapons.py -- --round=3
  node tools/assets/ka12-weapons/pack.mjs

Coordinates and muzzle frames retain the established marine attachment contract:
  +x = weapon left (marine chest / support-hand side)
  -x = weapon right (ejection / studio presentation side)
  +h = weapon up
  +f = weapon forward (toward muzzle)
"""
import json
import math
import struct
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools/assets/k10-marine'))
from render_device import choose_render_device

OUT = ROOT / ('public/assets/models' if '--ship-raw' in sys.argv else 'artifacts/nextgen/ka12-final/weapons/models')
OUT.mkdir(parents=True, exist_ok=True)
ROUND = int(next((x.split('=')[1] for x in sys.argv if x.startswith('--round=')), '3'))
ART = ROOT / f'artifacts/nextgen/ka12-final/weapons/round-{ROUND}'
ART.mkdir(parents=True, exist_ok=True)

CLI_THREADS = 3
for idx, arg in enumerate(sys.argv):
    if arg == '-t' and idx + 1 < len(sys.argv):
        try:
            CLI_THREADS = max(1, min(3, int(sys.argv[idx + 1])))
        except ValueError:
            pass

MUZZLES = {
    'pistol': (-.005494060646449406, .005808352723576965, .5036645815229867),
    'rifle': (.0014545085086955553, .05942706372364458, .7237608740884591),
    'shotgun': (.0013561080597542428, .0974400030600058, .870512414880701),
    'plasma': (.0010457294056839272, .0970380869088818, .9437194257579368),
    'rocket': (-.004246423192267871, .1375766392171818, .7139129861427921),
}

EJECTIONS = {
    'pistol': (-.048, .044, .082),
    'rifle': (-.058, .072, .065),
    'shotgun': (-.082, .112, .145),
    'plasma': (-.088, .105, .175),
    'rocket': (-.004246423192267871, .1375766392171818, -.885),
}

PALETTE = {
    # HERO14 value hierarchy: crisp light dorsal shrouds, mid-grey receivers,
    # gunmetal barrels/magazines, dark polymer grips, and restrained accents.
    'ivory': (.53, .57, .60, 1),
    'plate': (.37, .41, .45, 1),
    'steel': (.24, .28, .32, 1),
    'graphite': (.115, .13, .15, 1),
    'amber': (.95, .58, .06, 1),
    'cyan': (.10, .74, .89, 1),
    'port': (.010, .015, .020, 1),
    'core': (.04, .76, .98, 1),
    'heat': (.95, .27, .04, 1),
}

parts = []
mats = {}


def xyz(v):
    """Attachment-local (x, height, forward) -> Blender Z-up (x, -forward, height)."""
    return (v[0], -v[2], v[1])


def material(name, color):
    m = bpy.data.materials.new(name)
    m.diffuse_color = color
    m.use_nodes = True
    node = m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = color
    if name == 'graphite':
        node.inputs['Roughness'].default_value = .78
        node.inputs['Metallic'].default_value = .04
    elif name == 'steel':
        node.inputs['Roughness'].default_value = .40
        node.inputs['Metallic'].default_value = .45
    elif name == 'port':
        node.inputs['Roughness'].default_value = .92
        node.inputs['Metallic'].default_value = .0
    else:
        node.inputs['Roughness'].default_value = .58
        node.inputs['Metallic'].default_value = .24
    if name in ('core', 'heat', 'cyan'):
        strength = 2.6 if name in ('core', 'heat') else 1.1
        node.inputs['Emission Color'].default_value = color
        node.inputs['Emission Strength'].default_value = strength
    return m


def _link_mesh_object(name, vertices, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)
    return obj


def finish(obj, name, zone, bevel=.008):
    obj.name = name
    obj.data.name = name
    obj.data.materials.clear()
    obj.data.materials.append(mats[zone])
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel and bevel > 0:
        for poly in obj.data.polygons:
            poly.use_smooth = True
        mod = obj.modifiers.new('Machined edge radii', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
        mod.affect = 'EDGES'
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(32)
        mod.use_clamp_overlap = True
        mod.harden_normals = True
    obj.select_set(False)
    parts.append(obj)
    return obj


def box(name, p, s, zone='plate', bevel=.006, tilt=0, yaw=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(p))
    obj = bpy.context.object
    obj.dimensions = (s[0], s[2], s[1])
    if tilt:
        obj.rotation_euler.x = math.radians(tilt)
    if yaw:
        obj.rotation_euler.z = math.radians(yaw)
    return finish(obj, name, zone, bevel)


def cylinder(name, p, radius, length, zone='steel', vertices=12, axis='forward', bevel=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=xyz(p))
    obj = bpy.context.object
    if axis == 'forward':
        obj.rotation_euler.x = math.pi / 2
    elif axis == 'side':
        obj.rotation_euler.y = math.pi / 2
    b = min(.005, radius * .14) if bevel is None else bevel
    if not b:
        for poly in obj.data.polygons:
            poly.use_smooth = len(poly.vertices) == 4
    return finish(obj, name, zone, b)


def frustum(name, p, r_back, r_front, length, wall=0.0, zone='steel', vertices=16, bevel=.004, bore=True):
    """Clean quad-manifold tapered cylinder or hollow flared cone/venturi (no booleans)."""
    f0 = p[2] - length * .5
    f1 = p[2] + length * .5
    verts = []
    faces = []
    if wall <= 0:
        for f, r in ((f0, r_back), (f1, r_front)):
            for i in range(vertices):
                a = 2 * math.pi * i / vertices
                verts.append(xyz((p[0] + math.cos(a) * r, p[1] + math.sin(a) * r, f)))
        faces.append(tuple(reversed(range(vertices))))
        faces.append(tuple(range(vertices, 2 * vertices)))
        for i in range(vertices):
            j = (i + 1) % vertices
            faces.append((i, j, vertices + j, vertices + i))
    else:
        rb_in = max(.004, r_back - wall)
        rf_in = max(.004, r_front - wall)
        for f, r in ((f0, r_back), (f1, r_front), (f0, rb_in), (f1, rf_in)):
            for i in range(vertices):
                a = 2 * math.pi * i / vertices
                verts.append(xyz((p[0] + math.cos(a) * r, p[1] + math.sin(a) * r, f)))
        n = vertices
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
            faces.append((2 * n + j, 2 * n + i, 3 * n + i, 3 * n + j))
            faces.append((j, i, 2 * n + i, 2 * n + j))
            faces.append((n + i, n + j, 3 * n + j, 3 * n + i))
        if bore:
            fm = p[2] - length * .18 if r_front >= r_back else p[2] + length * .18
            rm = (rb_in + rf_in) * .48
            cylinder(name + ' dark throat', (p[0], p[1], fm), rm, .016, 'port', vertices, 'forward', bevel=0)
    obj = _link_mesh_object(name, verts, faces)
    return finish(obj, name, zone, bevel)


def ring(name, p, radius, wall, length, zone='steel', vertices=14, bore=True, bevel=.004):
    """All-quad manifold hollow barrel/collar ring with optional recessed dark bore."""
    return frustum(name, p, radius, radius, length, wall=wall, zone=zone, vertices=vertices, bevel=bevel, bore=bore)


def profile(name, outline, width, zone='plate', x=0.0, bevel=.008):
    """Extrude a side-view (f, h) polygon symmetrically across width at x."""
    n = len(outline)
    vertices = [xyz((x + side * width * .5, h, f)) for side in (-1, 1) for f, h in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    obj = _link_mesh_object(name, vertices, faces)
    return finish(obj, name, zone, bevel)


def top_profile(name, outline, height, thickness, zone='plate', bevel=.008):
    """Extrude a plan-view (f, x) polygon vertically across thickness at height."""
    n = len(outline)
    vertices = [xyz((x, height + side * thickness * .5, f)) for side in (-1, 1) for f, x in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    obj = _link_mesh_object(name, vertices, faces)
    return finish(obj, name, zone, bevel)


def radial_fin(name, cy, angle_rad, outline_fr, thickness=.014, zone='plate', bevel=.0025):
    """Extrude a radial (f, r) strake around barrel axis (0, cy) at angle_rad."""
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)
    tx, ty = -sa, ca
    n = len(outline_fr)
    vertices = [
        xyz((ca * r + side * tx * thickness * .5, cy + sa * r + side * ty * thickness * .5, f))
        for side in (-1, 1)
        for f, r in outline_fr
    ]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    obj = _link_mesh_object(name, vertices, faces)
    return finish(obj, name, zone, bevel)


def frame_loop(name, outer, inner, width, zone='plate', x=0.0, bevel=.006):
    """All-quad manifold extrusion with an open interior window (outer & inner same vertex count & winding)."""
    assert len(outer) == len(inner), f'{name}: outer ({len(outer)}) != inner ({len(inner)})'
    n = len(outer)
    verts = []
    for side in (-1, 1):
        px = x + side * width * .5
        for f, h in outer:
            verts.append(xyz((px, h, f)))
        for f, h in inner:
            verts.append(xyz((px, h, f)))
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
        faces.append((2 * n + j, 2 * n + i, 3 * n + i, 3 * n + j))
        faces.append((i, 2 * n + i, 2 * n + j, j))
        faces.append((n + j, n + i, 3 * n + i, 3 * n + j))
    obj = _link_mesh_object(name, verts, faces)
    return finish(obj, name, zone, bevel)


def screw(f, h, x, r=.011):
    cylinder('Captive hex fastener', (x, h, f), r, .008, 'steel', 6, 'side', bevel=0)
    box('Fastener recess', (x + (.004 if x > 0 else -.004), h, f), (.003, .0035, r * 1.15), 'port', 0)


def picatinny(name, f0, f1, h, width=.052, teeth=8, zone='graphite'):
    """Crisp machined Picatinny dorsal rail with cross-slots."""
    outline = [(f0, h), (f1, h), (f1, h + .012)]
    span = f1 - f0
    pitch = span / teeth
    tooth_len = pitch * .58
    for i in range(teeth):
        ft1 = f1 - i * pitch - pitch * .08
        ft0 = ft1 - tooth_len
        outline.extend([(ft1, h + .012), (ft1, h + .024), (ft0, h + .024), (ft0, h + .012)])
    outline.append((f0, h + .012))
    return profile(name, outline, width, zone, bevel=.002)


def tactical_grip(f=-.12, h=-.045, width=.076, drop=.295, guard_front=.115, zone='graphite', panel_zone='plate'):
    """Ergonomic 18-deg swept pistol grip, textured side scales, undercut trigger guard, and curved trigger."""
    g_pts = [
        (f - .105, h + .018),
        (f + .055, h + .012),
        (f + .046, h - .055),
        (f + .030, h - .115),
        (f + .012, h - .175),
        (f - .012, h - .240),
        (f - .032, h - drop),
        (f - .152, h - drop - .008),
        (f - .168, h - drop + .035),
        (f - .132, h - .180),
        (f - .102, h - .075),
        (f - .122, h - .015),
    ]
    profile('Ergonomic angled pistol grip', g_pts, width, zone, bevel=.011)

    p_pts = [
        (f - .078, h - .048),
        (f + .022, h - .045),
        (f - .012, h - .225),
        (f - .118, h - .232),
        (f - .102, h - .135),
    ]
    for side in (-1, 1):
        sx = side * (width * .5 + .003)
        profile('Grip palm swell insert', p_pts, .010, panel_zone, sx, bevel=.003)
        screw(f - .045, h - .082, side * (width * .5 + .008), r=.009)
        for i in range(4):
            dy = i * .034
            dx = i * .010
            rib = [
                (f - .088 - dx, h - .112 - dy),
                (f + .004 - dx, h - .094 - dy),
                (f - .001 - dx, h - .107 - dy),
                (f - .093 - dx, h - .125 - dy),
            ]
            profile('Grip traction serration', rib, .006, 'steel', side * (width * .5 + .008), bevel=0)

    collar = [
        (f - .162, h - drop + .018),
        (f - .022, h - drop + .022),
        (f - .015, h - drop - .010),
        (f - .170, h - drop - .016),
    ]
    profile('Flared magwell grip collar', collar, width + .014, panel_zone, bevel=.004)

    g_outer = [
        (f + .032, h - .005),
        (guard_front + .025, h - .005),
        (guard_front + .035, h - .065),
        (guard_front + .005, h - .142),
        (f + .048, h - .148),
        (f + .022, h - .095),
    ]
    g_inner = [
        (f + .052, h - .024),
        (guard_front + .002, h - .024),
        (guard_front + .010, h - .065),
        (guard_front - .012, h - .120),
        (f + .058, h - .124),
        (f + .044, h - .085),
    ]
    frame_loop('Undercut trigger guard', g_outer, g_inner, .034, 'steel', bevel=.004)

    trig = [
        (f + .088, h - .018),
        (f + .112, h - .018),
        (f + .102, h - .068),
        (f + .114, h - .104),
        (f + .096, h - .110),
        (f + .080, h - .072),
    ]
    profile('Curved match trigger', trig, .016, 'ivory', bevel=.0025)


def ambi_controls(f_sel=-.145, h_sel=-.018, half_w=.056):
    """Ambidextrous fire-selector levers with amber index bars."""
    for side in (-1, 1):
        sx = side * (half_w + .005)
        cylinder('Selector drum', (sx, h_sel, f_sel), .014, .011, 'steel', 8, 'side', bevel=0)
        lever = [
            (f_sel - .012, h_sel + .008),
            (f_sel + .036, h_sel - .012),
            (f_sel + .031, h_sel - .026),
            (f_sel - .016, h_sel - .006),
        ]
        profile('Safety selector lever', lever, .009, 'amber', sx + side * .006, bevel=.0015)


def pistol():
    """Heavy tactical sci-fi service sidearm with match compensator, slide serrations, rail, and detachable mag."""
    mz = MUZZLES['pistol']  # (-.005494, .005808, .503665)

    frame_pts = [
        (-.252, -.022),
        (-.215, .012),
        (.360, .012),
        (.364, -.024),
        (.355, -.068),
        (.135, -.068),
        (.095, -.052),
        (-.205, -.052),
        (-.248, -.038),
    ]
    profile('Pistol lower alloy frame', frame_pts, .080, 'plate', bevel=.006)

    for i, rf in enumerate((.185, .245, .305)):
        box(f'Underbarrel rail lug {i}', (0, -.076, rf), (.068, .018, .038), 'graphite', .002)
    box('Underbarrel rail spine', (0, -.068, .245), (.054, .010, .185), 'steel', 0)

    # Flush-fitted reciprocating slide meeting the front match compensator cleanly
    slide_pts = [
        (-.242, .010),
        (-.210, .068),
        (.358, .068),
        (.362, .054),
        (.362, -.024),
        (-.225, -.024),
    ]
    profile('Reciprocating combat slide', slide_pts, .090, 'graphite', bevel=.006)

    hood_pts = [
        (-.195, .052),
        (-.165, .084),
        (.342, .084),
        (.360, .068),
        (.360, .040),
        (-.195, .040),
    ]
    profile('Chamfered dorsal slide deck', hood_pts, .072, 'ivory', bevel=.005)

    box('Ejection port dark chamber', (-.034, .046, .082), (.028, .034, .108), 'port', 0)
    cylinder('Chambered pistol barrel hood', (mz[0], .038, .082), .025, .104, 'steel', 10, 'forward', bevel=0)
    box('External claw extractor', (-.045, .040, .002), (.008, .012, .058), 'steel', 0)

    for side in (-1, 1):
        sx = side * .047
        for i in range(5):
            sf = -.185 + i * .026
            rib = [(sf, .016), (sf + .013, .016), (sf + .026, .064), (sf + .013, .064)]
            profile('Rear slide cocking serration', rib, .006, 'steel', sx, bevel=.001)
        for i in range(4):
            sf = .205 + i * .025
            rib = [(sf, .016), (sf + .012, .016), (sf + .024, .062), (sf + .012, .062)]
            profile('Front press-check serration', rib, .006, 'steel', sx, bevel=.001)
        box('Takedown catch lever', (side * .044, -.028, .125), (.008, .016, .052), 'steel', .0015)

    hammer = [(-.258, .022), (-.222, .025), (-.218, .062), (-.248, .072), (-.265, .052)]
    profile('Skeletonized combat hammer', hammer, .024, 'steel', bevel=.003)

    # Flush match muzzle compensator with top blowholes & side gas ports
    comp_pts = [
        (.365, .082),
        (.462, .076),
        (.496, .050),
        (.496, -.042),
        (.458, -.068),
        (.365, -.068),
    ]
    profile('Match muzzle compensator', comp_pts, .088, 'steel', bevel=.006)
    for side in (-1, 1):
        for pf in (.398, .442):
            box('Compensator side gas port', (side * .042, .024, pf), (.014, .026, .024), 'port', 0)
        profile('Compensator cheek bevel', [(.376, -.058), (.455, -.058), (.484, -.032), (.478, -.005), (.376, -.005)], .010, 'plate', side * .045, bevel=.002)
    for pf in (.400, .444):
        box('Compensator top blowhole port', (0, .078, pf), (.038, .012, .022), 'port', 0)

    ring('Crowned pistol barrel muzzle', (mz[0], mz[1], .482), .030, .009, .043, 'graphite', 14, bore=True, bevel=.0025)
    cylinder('Recoil spring guide rod', (0, -.036, .476), .013, .036, 'ivory', 10, 'forward', bevel=.0015)

    # Dorsal sight rail + elevated combat tritium sights
    picatinny('Pistol dorsal sight rib', -.115, .215, .083, width=.038, teeth=5, zone='graphite')
    rear_s = [(-.205, .083), (-.145, .083), (-.152, .125), (-.198, .125)]
    for side in (-1, 1):
        profile('Winged rear sight ear', rear_s, .016, 'steel', side * .022, bevel=.002)
        box('Rear tritium dot', (side * .022, .109, -.206), (.008, .008, .004), 'cyan', 0)
    box('Rear sight base', (0, .092, -.175), (.058, .018, .054), 'graphite', .002)

    front_s = [(.412, .076), (.466, .072), (.458, .122), (.430, .124)]
    profile('Ramped front sight blade', front_s, .018, 'steel', bevel=.002)
    box('Front cyan sight insert', (0, .108, .430), (.012, .016, .018), 'cyan', .001)

    tactical_grip(f=-.115, h=-.050, width=.074, drop=.295, guard_front=.118, zone='graphite', panel_zone='plate')
    ambi_controls(f_sel=-.185, h_sel=-.018, half_w=.040)

    mag_heel = [
        (-.282, -.350),
        (-.130, -.346),
        (-.112, -.382),
        (-.135, -.396),
        (-.295, -.392),
    ]
    profile('Detachable magazine baseplate heel', mag_heel, .082, 'steel', bevel=.005)
    box('Magazine floorplate lock tab', (0, -.394, -.205), (.036, .008, .055), 'amber', .001)


def rifle():
    """Tactical assault carbine: skeletonized buttstock, curved magazine, ventilated handguard, foregrip, holo optic, fluted brake."""
    mz = MUZZLES['rifle']  # (.001455, .059427, .723761)

    upper_pts = [
        (-.365, .012),
        (-.325, .128),
        (-.275, .142),
        (.192, .142),
        (.208, .108),
        (.208, .012),
    ]
    profile('Rifle upper receiver', upper_pts, .106, 'plate', bevel=.007)

    dorsal_pts = [
        (-.310, .102),
        (-.270, .144),
        (.185, .144),
        (.202, .106),
        (-.310, .106),
    ]
    profile('Upper receiver alloy crown', dorsal_pts, .094, 'ivory', bevel=.005)

    lower_pts = [
        (-.355, .016),
        (.192, .016),
        (.175, -.128),
        (-.015, -.118),
        (-.055, -.068),
        (-.295, -.062),
        (-.355, -.028),
    ]
    profile('Rifle lower receiver & magwell', lower_pts, .096, 'graphite', bevel=.006)

    magwell = [(-.022, -.088), (.182, -.098), (.176, -.136), (-.028, -.124)]
    profile('Flared tactical magwell', magwell, .108, 'plate', bevel=.005)

    for side in (-1, 1):
        cheek = [(-.295, .028), (-.255, .092), (.150, .092), (.172, .048), (.132, .018), (-.265, .018)]
        profile('Receiver structural rib plate', cheek, .012, 'plate', side * .054, bevel=.003)
        screw(-.255, .052, side * .058, r=.010)
        screw(.122, .052, side * .058, r=.010)

    box('Rifle ejection port', (-.048, .072, .065), (.024, .038, .125), 'port', 0)
    box('Rifle bolt carrier group', (-.042, .072, .065), (.016, .028, .112), 'steel', .002)
    profile('Angled brass deflector', [(-.018, .052), (.002, .052), (-.005, .094), (-.024, .090)], .022, 'steel', -.058, bevel=.003)
    box('Charging handle slot', (.048, .096, .105), (.020, .018, .135), 'port', 0)
    box('Non-reciprocating charging handle', (.072, .096, .145), (.038, .016, .026), 'ivory', .003)

    # Skeletonized tactical buttstock
    st_outer = [
        (-.855, .112),
        (-.465, .118),
        (-.345, .095),
        (-.345, -.052),
        (-.445, -.072),
        (-.785, -.162),
        (-.855, -.155),
    ]
    st_inner = [
        (-.775, .062),
        (-.485, .068),
        (-.425, .052),
        (-.425, -.018),
        (-.485, -.032),
        (-.745, -.098),
        (-.775, -.088),
    ]
    frame_loop('Skeletonized tactical buttstock', st_outer, st_inner, .086, 'plate', bevel=.006)
    profile('Buttstock diagonal brace web', [(-.645, -.068), (-.605, -.058), (-.525, .068), (-.565, .068)], .052, 'steel', bevel=.004)
    cheek_riser = [(-.795, .102), (-.485, .108), (-.465, .138), (-.515, .148), (-.785, .142)]
    profile('Sculpted cheek comb riser', cheek_riser, .102, 'ivory', bevel=.005)
    butt_pad = [(-.898, .105), (-.848, .118), (-.848, -.162), (-.895, -.172), (-.912, -.125), (-.912, .065)]
    profile('Ribbed rubber recoil buttpad', butt_pad, .114, 'graphite', bevel=.007)

    tactical_grip(f=-.145, h=-.058, width=.076, drop=.292, guard_front=.052, zone='graphite', panel_zone='plate')
    ambi_controls(f_sel=-.155, h_sel=-.016, half_w=.048)

    # Curved 30-round magazine with recessed dark PMAG ammo-window + amber round stack & lower grip ribs
    mag_pts = [
        (.002, -.115),
        (.162, -.122),
        (.178, -.225),
        (.208, -.335),
        (.238, -.418),
        (.102, -.442),
        (.058, -.345),
        (.022, -.228),
    ]
    profile('Curved 30-round rifle magazine', mag_pts, .076, 'steel', bevel=.006)
    mag_plate = [(.092, -.428), (.246, -.405), (.256, -.432), (.098, -.458)]
    profile('Ranger magazine floorplate', mag_plate, .086, 'graphite', bevel=.004)
    for side in (-1, 1):
        sx = side * .040
        box('Mag ammo window bezel', (side * .038, -.225, .102), (.008, .088, .028), 'port', 0, tilt=-13)
        box('Mag visible brass stack', (side * .040, -.225, .102), (.005, .070, .014), 'amber', 0, tilt=-13)
        for i in range(2):
            y0 = -.305 - i * .048
            f_off = .038 + i * .016
            rib = [(.038 + f_off, y0), (.152 + f_off, y0 - .008), (.156 + f_off, y0 - .020), (.042 + f_off, y0 - .012)]
            profile('Magazine stiffener rib', rib, .006, 'graphite', sx, bevel=0)

    # Barrel nut step + free-floating fluted barrel + ventilated M-LOK handguard
    cylinder('Handguard barrel nut collar', (mz[0], mz[1], .205), .046, .028, 'steel', 14, 'forward', bevel=.002)
    cylinder('Free-floating heavy barrel', (mz[0], mz[1], .435), .031, .45, 'steel', 14, 'forward', bevel=0)
    cylinder('Gas block & piston tube', (mz[0], .102, .515), .018, .085, 'graphite', 10, 'forward', bevel=.002)

    box('Handguard dark thermal core', (0, .058, .382), (.082, .098, .332), 'port', 0)
    hg_upper = [(.212, .078), (.228, .138), (.535, .138), (.558, .098), (.558, .078)]
    profile('Ventilated upper handguard cowl', hg_upper, .104, 'ivory', bevel=.005)
    hg_lower = [(.212, .038), (.548, .038), (.532, -.036), (.220, -.042)]
    profile('Lower M-LOK handguard cage', hg_lower, .100, 'plate', bevel=.005)
    for pf in (.226, .304, .382, .460, .538):
        box('Handguard vertical vent stanchion', (0, .058, pf), (.106, .056, .022), 'plate', .0025)

    # Angled tactical foregrip & palm saddle
    afg_pts = [
        (.255, -.035),
        (.515, -.032),
        (.528, -.072),
        (.485, -.088),
        (.425, -.082),
        (.378, -.168),
        (.318, -.175),
        (.288, -.095),
        (.248, -.075),
    ]
    profile('Angled tactical foregrip & palm saddle', afg_pts, .078, 'graphite', bevel=.006)
    for i in range(3):
        yf = -.095 - i * .022
        box('Foregrip traction rib', (0, yf, .342), (.084, .009, .058), 'steel', 0)

    # Exposed fluted barrel section (.555..628) + 2-chamber ported muzzle brake (.628..7238)
    for a_deg in range(0, 360, 60):
        ar = math.radians(a_deg)
        cylinder('Barrel flute rib', (mz[0] + math.cos(ar) * .030, mz[1] + math.sin(ar) * .030, .592), .006, .072, 'graphite', 6, 'forward', bevel=0)
    brake_pts = [
        (.626, mz[1] + .042),
        (.712, mz[1] + .038),
        (.712, mz[1] - .038),
        (.626, mz[1] - .042),
    ]
    profile('Ported tactical muzzle brake', brake_pts, .078, 'steel', bevel=.004)
    for pf in (.650, .684):
        box('Muzzle brake baffle port', (0, mz[1], pf), (.084, .034, .016), 'port', 0)
    ring('Crowned rifle muzzle face', (mz[0], mz[1], .708), .039, .012, .031, 'graphite', 14, bore=True, bevel=.0025)

    # Full-length Picatinny rail + backup iron sights + rugged holo reflex optic
    picatinny('Full-length Picatinny top rail', -.295, .532, .142, width=.052, teeth=13, zone='graphite')
    for sx in (-1, 1):
        profile('Rear iron sight ear', [(-.292, .165), (-.252, .165), (-.258, .212), (-.286, .212)], .012, 'steel', sx * .020, bevel=.002)
        profile('Front sight protective wing', [(.485, .165), (.528, .165), (.522, .215), (.495, .215)], .012, 'steel', sx * .020, bevel=.002)
    box('Front sight cyan post', (0, .195, .508), (.010, .032, .010), 'cyan', 0)

    box('Holo optic rail clamp base', (0, .178, -.045), (.082, .026, .165), 'graphite', .003)
    box('Optic QD throw lever', (-.046, .178, -.045), (.012, .016, .068), 'amber', .002)
    for side in (-1, 1):
        pillar = [(-.122, .188), (.032, .188), (.018, .268), (-.108, .268)]
        profile('Holo optic armored side hood', pillar, .014, 'plate', side * .038, bevel=.003)
    top_arch = [(-.108, .254), (.018, .254), (.010, .272), (-.100, .272)]
    profile('Holo optic top protective roof', top_arch, .090, 'ivory', bevel=.003)
    box('Holo reflex cyan glass lens', (0, .226, -.038), (.062, .054, .006), 'cyan', 0)


def shotgun():
    """Heavy twin-bore combat breacher shotgun: angled solid stock, pistol grip, drum/tube receiver, top vented heat-shield, ribbed pump."""
    mz = MUZZLES['shotgun']  # (.001356, .097440, .870512)

    stock_pts = [
        (-.755, .105),
        (-.485, .118),
        (-.305, .105),
        (-.285, -.052),
        (-.385, -.068),
        (-.565, -.125),
        (-.745, -.178),
        (-.768, -.155),
    ]
    profile('Solid angled breacher buttstock', stock_pts, .104, 'plate', bevel=.008)
    for side in (-1, 1):
        inlay = [(-.695, .045), (-.435, .055), (-.415, -.025), (-.685, -.105)]
        profile('Buttstock recessed grip panel', inlay, .010, 'graphite', side * .053, bevel=.003)
        screw(-.445, .018, side * .058, r=.010)
    comb = [(-.715, .098), (-.425, .108), (-.395, .134), (-.695, .128)]
    profile('Shotgun padded cheek comb', comb, .114, 'graphite', bevel=.005)
    pad = [(-.805, .098), (-.750, .110), (-.742, -.182), (-.798, -.190), (-.818, -.140), (-.818, .055)]
    profile('Heavy ribbed shotgun recoil pad', pad, .122, 'graphite', bevel=.007)

    # Split upper breech + dark lower trigger/drum chassis + sculpted flank armor plate
    rec_upper = [
        (-.305, .105),
        (-.245, .182),
        (.245, .182),
        (.295, .142),
        (.295, .012),
        (-.295, .012),
    ]
    profile('Heavy breacher upper breech', rec_upper, .148, 'plate', bevel=.007)
    rec_lower = [
        (-.295, .016),
        (.295, .016),
        (.290, -.058),
        (-.290, -.058),
    ]
    profile('Shotgun lower trigger chassis', rec_lower, .138, 'graphite', bevel=.006)
    rec_crown = [(-.225, .148), (-.195, .186), (.235, .186), (.275, .148)]
    profile('Receiver dorsal crown plate', rec_crown, .126, 'ivory', bevel=.005)

    for side in (-1, 1):
        flank = [(-.255, .035), (-.215, .088), (.015, .088), (.038, .052), (.015, .028), (-.235, .028)]
        profile('Receiver side reinforcement rib', flank, .012, 'steel', side * .076, bevel=.0025)
        screw(-.225, .058, side * .080, r=.010)

    # Right-side (-x) recessed twin breech port + oversized amber charging handle; left-side (+x) 4-shell saddle
    box('Twin breech ejection port', (-.066, .118, .125), (.026, .048, .155), 'port', 0)
    box('Heavy twin-lug bolt carrier', (-.058, .118, .125), (.016, .038, .140), 'steel', .002)
    cylinder('Combat charging stem', (-.086, .118, .165), .012, .042, 'steel', 8, 'side', bevel=0)
    box('Oversized knurled charging handle', (-.106, .118, .165), (.028, .022, .044), 'amber', .003)

    box('Side-saddle shell rack backing', (.078, .072, -.035), (.012, .072, .225), 'graphite', .003)
    for i, sf in enumerate((-.115, -.062, -.009, .044)):
        cylinder(f'Spare shotshell hull {i}', (.092, .068, sf), .015, .074, 'graphite', 8, 'up', bevel=0)
        cylinder(f'Spare shotshell brass head {i}', (.092, .108, sf), .016, .020, 'amber', 8, 'up', bevel=0)

    tactical_grip(f=-.135, h=-.052, width=.082, drop=.298, guard_front=.068, zone='graphite', panel_zone='plate')
    ambi_controls(f_sel=-.155, h_sel=-.018, half_w=.070)

    # Rugged rotary drum magazine housing ahead of trigger guard
    neck = [(.088, -.052), (.288, -.052), (.275, -.145), (.102, -.145)]
    profile('Rotary drum feed throat', neck, .128, 'steel', bevel=.005)
    cylinder('Rugged rotary drum magazine', (0, -.185, .192), .098, .186, 'graphite', 14, 'forward', bevel=.005)
    for df in (.102, .282):
        cylinder('Drum armored endplate', (0, -.185, df), .102, .016, 'plate', 14, 'forward', bevel=.003)
    for a_deg in range(0, 360, 45):
        ar = math.radians(a_deg)
        box('Drum flute rib', (math.cos(ar) * .097, -.185 + math.sin(ar) * .097, .192), (.012, .012, .152), 'steel', 0)
    box('Drum shell counter indicator', (-.098, -.165, .192), (.010, .016, .095), 'amber', .001)

    # Heavy twin-bore barrels + sculpted hexagonal barrel clamp + crenellated breacher chokes
    for side in (-1, 1):
        bx = mz[0] + side * .056
        cylinder('Heavy parallel shotgun barrel', (bx, mz[1], .535), .049, .50, 'steel', 14, 'forward', bevel=0)
        ring('Crenellated breacher muzzle choke', (bx, mz[1], .822), .057, .016, .097, 'graphite', 14, bore=True, bevel=.003)
        for pf in (.802, .836):
            box('Choke recoil port', (bx + side * .052, mz[1], pf), (.016, .024, .018), 'port', 0)
    cylinder('Underbarrel pump guide tube', (0, .008, .535), .034, .49, 'steel', 12, 'forward', bevel=0)

    clamp_pts = [
        (.700, -.116),
        (.738, -.116),
        (.738, .116),
        (.700, .116),
    ]
    top_profile('Sculpted twin-barrel yoke clamp', clamp_pts, .072, .096, 'plate', bevel=.005)

    # Top ventilated heat-shield with 6 deep cooling vents + ghost-ring sights
    box('Heat-shield dark vent liner', (0, .148, .505), (.154, .024, .465), 'port', 0)
    hs_pts = [(.255, .132), (.275, .176), (.735, .176), (.758, .142), (.758, .126), (.255, .126)]
    for side in (-1, 1):
        profile('Heat-shield flank skirt', hs_pts, .024, 'ivory', side * .080, bevel=.004)
    for pf in (.282, .362, .442, .522, .602, .682, .742):
        box('Heat-shield ventilated bridge', (0, .168, pf), (.182, .018, .044), 'ivory', .003)

    picatinny('Shotgun breech optic rail', -.215, .185, .184, width=.056, teeth=7, zone='graphite')
    for side in (-1, 1):
        profile('Ghost-ring rear ear', [(-.212, .206), (-.172, .206), (-.178, .242), (-.206, .242)], .012, 'steel', side * .022, bevel=.002)
    profile('Raised sight rib', [(.265, .176), (.742, .176), (.732, .196), (.275, .196)], .042, 'graphite', bevel=.002)
    box('Shotgun cyan breacher bead', (0, .202, .712), (.020, .014, .028), 'cyan', .001)

    # Under-barrel pump action with 7 tactile corncob grip ribs
    pump_core = [(.345, .032), (.655, .032), (.638, -.092), (.605, -.112), (.385, -.112), (.352, -.085)]
    profile('Under-barrel pump action body', pump_core, .142, 'graphite', bevel=.006)
    for i in range(7):
        pf = .378 + i * .040
        rib = [(pf - .011, .028), (pf + .011, .028), (pf + .011, -.120), (pf - .011, -.120)]
        profile(f'Pump tactile grip rib {i}', rib, .156, 'plate' if i in (0, 6) else 'graphite', bevel=.002)
    for side in (-1, 1):
        box('Pump action slide bar', (side * .058, .012, .325), (.012, .018, .120), 'steel', 0)


def plasma():
    """Magnetic containment plasma rifle: buttstock, pistol grip, foregrip, split twin rails, recessed cyan coils, side capacitor cells, heat-sink fins."""
    mz = MUZZLES['plasma']  # (.001046, .097038, .943719)

    st_outer = [
        (-.595, .118),
        (-.365, .132),
        (-.235, .112),
        (-.235, -.055),
        (-.325, -.072),
        (-.535, -.148),
        (-.595, -.142),
    ]
    st_inner = [
        (-.525, .068),
        (-.375, .078),
        (-.305, .062),
        (-.305, -.018),
        (-.365, -.032),
        (-.495, -.088),
        (-.525, -.082),
    ]
    frame_loop('Plasma skeletonized buttstock', st_outer, st_inner, .088, 'plate', bevel=.006)
    comb = [(-.555, .112), (-.335, .124), (-.315, .152), (-.545, .142)]
    profile('Plasma insulated cheek comb', comb, .104, 'ivory', bevel=.005)
    pad = [(-.628, .112), (-.588, .122), (-.588, -.148), (-.625, -.156), (-.642, -.112), (-.642, .072)]
    profile('Plasma recoil buttpad', pad, .114, 'graphite', bevel=.006)

    rec_pts = [
        (-.255, .115),
        (-.195, .168),
        (.185, .168),
        (.245, .128),
        (.225, -.058),
        (-.045, -.072),
        (-.245, -.055),
    ]
    profile('Plasma containment receiver', rec_pts, .136, 'graphite', bevel=.008)
    for side in (-1, 1):
        shell = [(-.215, .042), (-.165, .138), (.155, .138), (.195, .085), (.155, -.025), (-.185, -.028)]
        profile('Receiver ceramic shield plate', shell, .016, 'plate', side * .070, bevel=.004)

    tactical_grip(f=-.105, h=-.048, width=.074, drop=.255, guard_front=.068, zone='graphite', panel_zone='plate')

    fg_pts = [
        (.155, -.045),
        (.355, -.042),
        (.368, -.082),
        (.325, -.098),
        (.288, -.208),
        (.222, -.215),
        (.192, -.105),
        (.148, -.082),
    ]
    profile('Plasma insulated foregrip', fg_pts, .078, 'graphite', bevel=.006)
    for i in range(3):
        box(f'Plasma foregrip grip rib {i}', (0, -.118 - i * .026, .248), (.084, .009, .058), 'plate', 0)

    # Side capacitor cells with cyan charge bars & amber release latches
    for side in (-1, 1):
        cx = side * .098
        cylinder('Side capacitor cell canister', (cx, .052, -.055), .036, .245, 'steel', 12, 'forward', bevel=.003)
        for cf in (-.168, .058):
            cylinder('Capacitor end collar', (cx, .052, cf), .040, .022, 'graphite', 12, 'forward', bevel=.002)
        box('Capacitor cyan charge strip', (cx + side * .026, .058, -.055), (.018, .016, .165), 'core', .001)
        box('Capacitor release latch', (cx, .088, -.155), (.024, .014, .032), 'amber', .002)

    # Dorsal heat-sink fins + hooded plasma sight
    box('Heat-sink dark plenum core', (0, .168, .125), (.092, .036, .215), 'port', 0)
    for i in range(6):
        ff = .035 + i * .036
        fin = [(ff, .155), (ff + .018, .155), (ff + .006, .224), (ff - .012, .224)]
        profile(f'Plasma radiator heat-sink fin {i}', fin, .122, 'ivory' if i % 2 == 0 else 'steel', bevel=.002)

    for side in (-1, 1):
        profile('Plasma optic hood ear', [(-.155, .168), (-.035, .168), (-.048, .238), (-.142, .238)], .014, 'plate', side * .038, bevel=.003)
    profile('Plasma optic top bridge', [(-.142, .226), (-.048, .226), (-.055, .242), (-.135, .242)], .090, 'ivory', bevel=.003)
    box('Plasma holographic HUD window', (0, .202, -.095), (.062, .042, .008), 'core', 0)

    # Sleek tapered magnetic rail transition yoke + split twin acceleration rails
    yoke_side = [(.175, .025), (.215, .152), (.285, .165), (.315, .125), (.295, .025), (.225, .005)]
    profile('Magnetic rail transition yoke', yoke_side, .222, 'plate', bevel=.006)

    for side in (-1, 1):
        rx = side * .086
        u_rail = [
            (.225, .132),
            (.285, .176),
            (.785, .172),
            (.922, .148),
            (.944, .118),
            (.895, .112),
            (.245, .112),
        ]
        profile('Upper magnetic acceleration rail', u_rail, .038, 'ivory', rx, bevel=.004)
        l_rail = [
            (.225, .078),
            (.895, .078),
            (.944, .072),
            (.922, .042),
            (.785, .022),
            (.285, .018),
            (.225, .052),
        ]
        profile('Lower magnetic acceleration rail', l_rail, .038, 'plate', rx, bevel=.004)
        for bf in (.545, .815):
            box('Rail clamp strut', (rx, mz[1], bf), (.044, .135, .032), 'graphite', .003)
        box('Muzzle arc emitter electrode', (side * .058, mz[1], .885), (.014, .034, .105), 'core', .0015)

    # Recessed glowing cyan plasma conduit + 6 toroidal magnetic induction coils
    cylinder('Recessed plasma core conduit', (mz[0], mz[1], .555), .028, .56, 'core', 14, 'forward', bevel=0)
    ring('Rear ceramic containment stop', (mz[0], mz[1], .285), .068, .018, .034, 'steel', 14, bore=False, bevel=.0025)
    ring('Forward magnetic focus nozzle', (mz[0], mz[1], .835), .068, .018, .040, 'steel', 14, bore=True, bevel=.0025)
    for i, cf in enumerate((.365, .450, .535, .620, .705, .785)):
        ring(f'Magnetic induction collar {i}', (mz[0], mz[1], cf), .062, .013, .020, 'graphite', 12, bore=False, bevel=.0015)
        ring(f'Glowing cyan plasma coil {i}', (mz[0], mz[1], cf), .049, .013, .030, 'core', 12, bore=False, bevel=0)


def rocket():
    """Shoulder-fired heavy guided launcher: flared rear exhaust venturi, armored chassis, top carry handle, offset cyan smart-optic, dual grips, reinforced blast collar."""
    mz = MUZZLES['rocket']  # (-.004246, .137577, .713913)
    cy = mz[1]

    ring('Primary shoulder launch tube', (0, cy, -.015), .116, .022, 1.18, 'steel', 18, bore=True, bevel=.004)

    # Constricted throat + flared conical rear exhaust venturi + flush tapered radial strakes
    ring('Venturi nozzle throat', (0, cy, -.615), .102, .020, .075, 'graphite', 18, bore=False, bevel=.003)
    frustum('Flared rear exhaust venturi', (0, cy, -.772), .182, .102, .256, wall=.024, zone='graphite', vertices=18, bevel=.004, bore=True)
    ring('Venturi aft bumper lip', (0, cy, -.892), .186, .026, .024, 'steel', 18, bore=False, bevel=.003)

    strake_fr = [(-.882, .178), (-.652, .103), (-.658, .122), (-.876, .196)]
    for a_deg in range(30, 360, 60):
        radial_fin('Venturi radial cooling strake', cy, math.radians(a_deg), strake_fr, thickness=.014, zone='plate', bevel=.002)

    ring('Rear thermal blast interlock ring', (0, cy, -.568), .128, .014, .024, 'heat', 18, bore=False, bevel=.002)
    box('Breech interlock housing', (0, cy + .128, -.485), (.092, .042, .118), 'graphite', .004)
    profile('Amber breech arming paddle', [(-.532, cy + .148), (-.445, cy + .148), (-.432, cy + .176), (-.522, cy + .176)], .054, 'amber', bevel=.003)

    # Reinforced stepped front blast collar
    ring('Front thermal ready ring', (0, cy, .562), .132, .014, .022, 'heat', 18, bore=False, bevel=.002)
    frustum('Reinforced front blast shroud', (0, cy, .622), .132, .158, .105, wall=.028, zone='ivory', vertices=18, bevel=.004, bore=False)
    ring('Heavy muzzle blast bumper collar', (mz[0], cy, .688), .162, .034, .051, 'graphite', 18, bore=True, bevel=.004)
    for side in (-1, 1):
        box('Warhead retention latch', (side * .156, cy, .628), (.022, .036, .068), 'amber', .0025)

    # Armored receiver chassis saddle
    dorsal_saddle = [(-.445, cy + .095), (-.405, cy + .132), (.405, cy + .132), (.445, cy + .095)]
    profile('Launcher dorsal armor deck', dorsal_saddle, .148, 'ivory', bevel=.005)
    for side in (-1, 1):
        cheek = [
            (-.445, cy + .085),
            (-.395, cy + .112),
            (.395, cy + .112),
            (.445, cy + .075),
            (.445, cy - .075),
            (.395, cy - .105),
            (-.395, cy - .105),
            (-.445, cy - .075),
        ]
        profile('Armored launcher flank shell', cheek, .024, 'plate', side * .118, bevel=.005)
        box('Longitudinal service channel', (side * .131, cy + .005, .0), (.008, .038, .72), 'graphite', 0)
        screw(-.345, cy + .065, side * .134, r=.011)
        screw(.345, cy + .065, side * .134, r=.011)

    for bf in (-.425, .025, .425):
        ring('Chassis shock clamp band', (0, cy, bf), .136, .022, .036, 'graphite', 18, bore=False, bevel=.003)

    # Contoured padded shoulder saddle
    cradle = [(-.565, .028), (-.215, .028), (-.205, -.042), (-.265, -.058), (-.385, -.035), (-.505, -.062), (-.575, -.038)]
    profile('Contoured shoulder rest saddle', cradle, .148, 'plate', bevel=.006)
    pad_arc = [
        (-.568, -.032),
        (-.495, -.058),
        (-.385, -.030),
        (-.265, -.054),
        (-.210, -.038),
        (-.215, -.072),
        (-.275, -.086),
        (-.385, -.062),
        (-.502, -.088),
        (-.578, -.062),
    ]
    profile('Rubberized shoulder pad cushion', pad_arc, .158, 'graphite', bevel=.005)

    # Dual grips + trigger guard
    rail_box = [(-.215, .032), (.415, .032), (.395, -.028), (-.205, -.028)]
    profile('Lower fire-control rail housing', rail_box, .092, 'plate', bevel=.005)
    tactical_grip(f=-.105, h=-.022, width=.076, drop=.275, guard_front=.072, zone='graphite', panel_zone='plate')

    fg_pts = [
        (.235, -.022),
        (.355, -.022),
        (.345, -.062),
        (.325, -.078),
        (.308, -.280),
        (.238, -.286),
        (.248, -.082),
        (.228, -.058),
    ]
    profile('Forward launcher support grip', fg_pts, .074, 'graphite', bevel=.006)
    profile('Forward grip base cap', [(.228, -.274), (.318, -.270), (.322, -.296), (.225, -.300)], .084, 'plate', bevel=.004)
    for i in range(4):
        box(f'Launcher foregrip rib {i}', (0, -.112 - i * .036, .282), (.080, .010, .062), 'steel', 0)

    # Top carry handle + offset cyan smart-optic pod
    ch_outer = [(-.185, cy + .128), (.265, cy + .128), (.225, cy + .238), (-.145, cy + .238)]
    ch_inner = [(-.125, cy + .142), (.205, cy + .142), (.182, cy + .202), (-.102, cy + .202)]
    frame_loop('Launcher top carry handle', ch_outer, ch_inner, .054, 'plate', bevel=.005)
    for i in range(5):
        box(f'Carry handle grip rib {i}', (0, cy + .222, -.065 + i * .052), (.060, .040, .022), 'graphite', .0015)

    ox = -.172
    oy = cy + .082
    box('Smart-optic cantilever bracket', (-.128, oy - .028, .035), (.068, .036, .145), 'steel', .003)
    pod_pts = [(-.135, oy - .048), (-.115, oy + .062), (.195, oy + .062), (.225, oy + .035), (.225, oy - .038), (.195, oy - .055)]
    profile('Offset smart-optic sensor pod', pod_pts, .096, 'graphite', ox, bevel=.005)
    profile('Smart-optic protective sunshade', [(.165, oy + .066), (.238, oy + .066), (.232, oy + .048), (.165, oy + .048)], .102, 'ivory', ox, bevel=.003)
    ring('Smart-optic objective bezel', (ox, oy + .006, .222), .034, .008, .018, 'steel', 14, bore=False, bevel=.002)
    cylinder('Smart-optic cyan objective lens', (ox, oy + .006, .226), .026, .008, 'cyan', 14, 'forward', bevel=0)
    cylinder('Laser rangefinder sub-lens', (ox - .028, oy - .032, .224), .010, .010, 'amber', 10, 'forward', bevel=0)
    box('Smart-optic rear cyan HUD ocular', (ox, oy + .008, -.134), (.058, .042, .008), 'cyan', 0)
    box('Smart-optic top lock switch', (ox, oy + .066, .025), (.036, .012, .052), 'amber', .002)


def bake_and_join(name):
    """Round-3 pipeline: 1-seg gameplay mesh + 3-seg high-poly exploded tangent normal, Cycles AO & curvature."""
    high_parts = []
    for part_index, obj in enumerate(parts):
        offsets = obj.data.attributes.new('k10ExplodedBake', 'FLOAT', 'POINT')
        for value in offsets.data:
            value.value = part_index * 3.0
        high = obj.copy()
        high.data = obj.data.copy()
        bpy.context.collection.objects.link(high)
        for mod in high.modifiers:
            if mod.type == 'BEVEL':
                mod.segments = 3
        high_parts.append(high)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in high_parts:
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active = high_parts[0]
    bpy.ops.object.join()
    high = bpy.context.object
    high.name = f'{name}-rounded-edge-bake-source'
    high.data.name = f'{name}-rounded-edge-bake-source'
    high.hide_render = True

    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = f'{name}-ka12-arsenal'
    obj.data.name = f'{name}-ka12-arsenal'

    obj.data.calc_loop_triangles()
    count = len(obj.data.loop_triangles)
    if count > 7800:
        dec = obj.modifiers.new('Gameplay triangle budget', 'DECIMATE')
        dec.ratio = 7600 / count
        bpy.ops.object.modifier_apply(modifier=dec.name)

    for index, mat in enumerate(obj.data.materials):
        if mat is None:
            obj.data.materials[index] = mats['graphite']

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(65), island_margin=.016)
    bpy.ops.object.mode_set(mode='OBJECT')

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_render_device(scene)
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = CLI_THREADS
    scene.cycles.samples = 24
    scene.cycles.bake_type = 'DIFFUSE'
    scene.render.bake.margin = 4
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True

    images = {}
    bake_passes = [('base', 'DIFFUSE'), ('ao', 'AO'), ('normal', 'NORMAL'), ('curvature', 'EMIT')]
    if name in ('plasma', 'rocket'):
        bake_passes.append(('emission', 'EMIT'))

    for label, bake_type in bake_passes:
        image = bpy.data.images.new(f'{name}-{label}', width=512, height=512, alpha=False)
        if label not in ('base', 'emission'):
            image.colorspace_settings.name = 'Non-Color'
        for mat in obj.data.materials:
            nodes = mat.node_tree.nodes
            tex = nodes.new('ShaderNodeTexImage')
            tex.image = image
            nodes.active = tex
            if label == 'curvature':
                geo = nodes.new('ShaderNodeNewGeometry')
                emit = nodes.new('ShaderNodeEmission')
                mat.node_tree.links.new(geo.outputs['Pointiness'], emit.inputs['Color'])
                mat.node_tree.links.new(emit.outputs[0], nodes.get('Material Output').inputs['Surface'])
            elif label == 'emission':
                emit = nodes.new('ShaderNodeEmission')
                if mat.name.startswith('core'):
                    ecol = PALETTE['core']
                elif mat.name.startswith('heat'):
                    ecol = PALETTE['heat']
                elif mat.name.startswith('cyan'):
                    ecol = (.06, .52, .68, 1)
                else:
                    ecol = (0, 0, 0, 1)
                emit.inputs['Color'].default_value = ecol
                mat.node_tree.links.new(emit.outputs[0], nodes.get('Material Output').inputs['Surface'])

        if label == 'normal':
            for target in (obj, high):
                offsets = target.data.attributes['k10ExplodedBake'].data
                for vertex, offset in zip(target.data.vertices, offsets):
                    vertex.co.x += offset.value
                target.data.update()
            high.hide_render = False
            high.select_set(True)
            bpy.context.view_layer.objects.active = obj
            scene.render.bake.use_selected_to_active = True
            scene.render.bake.cage_extrusion = .007
            scene.render.bake.max_ray_distance = .018

        bpy.ops.object.bake(type=bake_type)

        if label == 'normal':
            for target in (obj, high):
                offsets = target.data.attributes['k10ExplodedBake'].data
                for vertex, offset in zip(target.data.vertices, offsets):
                    vertex.co.x -= offset.value
                target.data.update()
            high.hide_render = True
            high.select_set(False)
            scene.render.bake.use_selected_to_active = False
        images[label] = image

    bpy.data.objects.remove(high, do_unlink=True)
    if 'k10ExplodedBake' in obj.data.attributes:
        obj.data.attributes.remove(obj.data.attributes['k10ExplodedBake'])

    base = list(images['base'].pixels[:])
    ao = list(images['ao'].pixels[:])
    curve = list(images['curvature'].pixels[:])
    for i in range(0, len(base), 4):
        luma = .2126 * base[i] + .7152 * base[i + 1] + .0722 * base[i + 2]
        if luma > .025:
            edge = max(-1.0, min(1.0, (curve[i] - 0.5) * 5.2))
            gain = (.74 + .26 * ao[i]) * (1.0 + .15 * edge)
            for c in range(3):
                base[i + c] = min(1.0, max(0.0, base[i + c] * gain))
    images['base'].pixels[:] = base

    for label, image in images.items():
        image.filepath_raw = str(ART / f'{name}-{label}.png')
        image.file_format = 'PNG'
        image.save()

    final = bpy.data.materials.new(f'K10-{name}-baked-zones')
    final.use_nodes = True
    nodes = final.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .62
    shader.inputs['Metallic'].default_value = .22

    tex = nodes.new('ShaderNodeTexImage')
    tex.image = images['base']
    final.node_tree.links.new(tex.outputs['Color'], shader.inputs['Base Color'])

    normal = nodes.new('ShaderNodeTexImage')
    normal.image = images['normal']
    normalmap = nodes.new('ShaderNodeNormalMap')
    normalmap.inputs['Strength'].default_value = .82
    final.node_tree.links.new(normal.outputs['Color'], normalmap.inputs['Color'])
    final.node_tree.links.new(normalmap.outputs['Normal'], shader.inputs['Normal'])

    if 'emission' in images:
        emissive = nodes.new('ShaderNodeTexImage')
        emissive.image = images['emission']
        final.node_tree.links.new(emissive.outputs['Color'], shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value = 2.5

    obj.data.materials.clear()
    obj.data.materials.append(final)
    for poly in obj.data.polygons:
        poly.material_index = 0
    obj['authorship'] = 'Original Containment KA12 artwork, MIT'
    return obj


def socket(name, position):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = xyz(position)
    return obj


def retain_socket_precision(path, positions):
    """Blender stores transforms as float32; keep the glTF JSON socket translations exact."""
    data = path.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + length])
    for node in document['nodes']:
        if node['name'] in positions:
            node['translation'] = list(positions[node['name']])
    encoded = json.dumps(document, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    tail = data[20 + length:]
    path.write_bytes(
        struct.pack('<4sII', b'glTF', 2, 20 + len(encoded) + len(tail))
        + struct.pack('<I4s', len(encoded), b'JSON')
        + encoded
        + tail
    )


def camera_at(position, target, scale, roll_z=0.0):
    cam = bpy.data.objects.new('Review camera', bpy.data.cameras.new('Review camera'))
    bpy.context.collection.objects.link(cam)
    cam.location = position
    quat = (Vector(target) - cam.location).to_track_quat('-Z', 'Y')
    if roll_z:
        quat = quat @ Matrix.Rotation(roll_z, 3, 'Z').to_quaternion()
    cam.rotation_euler = quat.to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = scale
    bpy.context.scene.camera = cam
    return cam


def render(name):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_render_device(scene)
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = CLI_THREADS
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (.055, .072, .088, 1)
        bg.inputs[1].default_value = 1.0
    else:
        scene.world.color = (.055, .072, .088)
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x = 1050
    scene.render.resolution_y = 700
    scene.render.resolution_percentage = 100

    lights = []
    for p, power, size, col in [
        ((-2.5, -2.2, 3.8), 520, 2.8, (1.0, .97, .93)),
        ((2.8, 1.4, 2.4), 340, 2.2, (.78, .88, 1.0)),
        ((0.0, 2.8, -1.8), 160, 2.5, (.65, .78, .88)),
    ]:
        ldata = bpy.data.lights.new('Studio softbox', 'AREA')
        light = bpy.data.objects.new('Studio softbox', ldata)
        bpy.context.collection.objects.link(light)
        light.location = p
        light.rotation_euler = (Vector((0, 0, -.05)) - light.location).to_track_quat('-Z', 'Y').to_euler()
        ldata.energy = power
        ldata.shape = 'DISK'
        ldata.size = size
        ldata.color = col
        lights.append(light)

    centers = {
        'pistol': (0, -.12, -.09),
        'rifle': (0, .06, -.06),
        'shotgun': (0, -.04, -.02),
        'plasma': (0, -.16, .01),
        'rocket': (0, .08, .04),
    }
    scales = {
        'pistol': {'three-quarter': 1.05, 'side': 1.02, 'top': 0.96},
        'rifle': {'three-quarter': 1.88, 'side': 1.92, 'top': 1.88},
        'shotgun': {'three-quarter': 1.92, 'side': 1.96, 'top': 1.94},
        'plasma': {'three-quarter': 1.85, 'side': 1.88, 'top': 1.84},
        'rocket': {'three-quarter': 1.95, 'side': 1.96, 'top': 1.92},
    }
    tgt = centers[name]
    views = [
        ('three-quarter', (-2.6, -2.6, 2.15), 0.0),
        ('side', (-3.2, tgt[1], tgt[2] + .02), 0.0),
        ('top', (0.0, tgt[1], 4.0), -math.pi / 2),
    ]
    for label, pos, roll in views:
        if '--beauty-only' in sys.argv and label != 'three-quarter':
            continue
        cam = camera_at(pos, tgt, scales[name][label], roll_z=roll)
        scene.render.filepath = str(ART / f'{name}-{label}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam, do_unlink=True)

    for light in lights:
        ldata = light.data
        bpy.data.objects.remove(light, do_unlink=True)
        bpy.data.lights.remove(ldata)


manifest = {
    'license': 'MIT',
    'originalGeometry': True,
    'round': ROUND,
    'textureSize': [512, 512],
    'weapons': {},
}

only = next((x.split('=', 1)[1] for x in sys.argv if x.startswith('--only=')), None)

for name, m in MUZZLES.items():
    if only and name != only:
        continue
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for datablock in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for item in list(datablock):
            if item.users == 0:
                datablock.remove(item)

    parts = []
    mats = {k: material(k, v) for k, v in PALETTE.items()}
    globals()[name]()

    if '--forms' in sys.argv:
        total_tris = 0
        total_verts = 0
        deps = bpy.context.evaluated_depsgraph_get()
        for p_obj in parts:
            ev = p_obj.evaluated_get(deps)
            me = ev.to_mesh()
            me.calc_loop_triangles()
            total_tris += len(me.loop_triangles)
            total_verts += len(me.vertices)
            ev.to_mesh_clear()
        manifest['weapons'][name] = {'triangles': total_tris, 'vertices': total_verts, 'parts': len(parts)}
        print(f'KA12 FORMS {name}: parts={len(parts)} tris={total_tris} verts={total_verts}', flush=True)
        render(name)
        continue

    obj = bake_and_join(name)
    ej = EJECTIONS[name]
    muzzle = socket('muzzle', m)
    eject = socket('ejection', ej)

    bpy.ops.object.select_all(action='DESELECT')
    for x in (obj, muzzle, eject):
        x.select_set(True)
    bpy.context.view_layer.objects.active = obj
    glb_path = OUT / f'{name}.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format='GLB',
        use_selection=True,
        export_animations=False,
        export_extras=True,
        export_copyright='Containment contributors, original KA12 arsenal geometry and textures, MIT',
    )
    retain_socket_precision(glb_path, {'muzzle': m, 'ejection': ej})
    obj.data.calc_loop_triangles()
    manifest['weapons'][name] = {
        'triangles': len(obj.data.loop_triangles),
        'vertices': len(obj.data.vertices),
        'muzzle': list(m),
        'ejection': list(ej),
        'bytes': glb_path.stat().st_size,
        'materials': 1,
        'embeddedTextures': ['base', 'normal'] + (['emission'] if name in ('plasma', 'rocket') else []),
        'bakes': ['AO', 'geometric curvature', 'tangent normal'],
        'normalDetail': 'Three-segment rounded machined edges projected onto one-segment gameplay bevels, selected-to-active exploded tangent-space bake.',
    }
    print(f"KA12 BAKED {name}: tris={manifest['weapons'][name]['triangles']} verts={manifest['weapons'][name]['vertices']} bytes={manifest['weapons'][name]['bytes']}", flush=True)
    render(name)

(ART / ('forms-manifest.json' if '--forms' in sys.argv else 'manifest.json')).write_text(json.dumps(manifest, indent=2) + '\n')
print(json.dumps(manifest, indent=2))
