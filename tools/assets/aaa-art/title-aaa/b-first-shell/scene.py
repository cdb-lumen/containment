"""First shell: a low-angle Cycles key art of the game's Breacher firing into a Brute.

blender -b -t 3 --python-exit-code 1 -P scene.py -- <variant> [--rough] [--plates] [--width N] [--samples N]
"""
import argparse
import json
import math
import random
import sys
from pathlib import Path
sys.dont_write_bytecode = True
SELF = Path(__file__).resolve().parent
ROOT = SELF.parents[4]
sys.path.insert(0, str(SELF.parents[1] / 'cand-astra'))
sys.path.insert(0, str(SELF))
import studio
from studio import *
SELF = Path(__file__).resolve().parent
ROOT = SELF.parents[4]
OUT = ROOT / 'artifacts/nextgen/aaa-art/title-aaa/b-first-shell'
studio.OUT = OUT
import cast as cast_module
cast_module.OUT = OUT
from cast import broken_lock, hero
from bpy_extras.object_utils import world_to_camera_view
from brood import creature
import lookdev

parser = argparse.ArgumentParser()
parser.add_argument('variant')
parser.add_argument('--rough', action='store_true')
parser.add_argument('--plates', action='store_true')
parser.add_argument('--width', type=int)
parser.add_argument('--samples', type=int)
parser.add_argument('--name')
parser.add_argument('--only', nargs='*')
parser.add_argument('--border', type=float, nargs=4, help='x0 x1 y0 y1, top-left origin: render a crop')
parser.add_argument('--hide', nargs='*', default=[], help='diagnostic: hide objects whose names start with these')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
book = json.loads((SELF / 'shots.json').read_text())
spec = {**book['base'], **book['variants'][args.variant]}
for key in ('camera', 'hero', 'lights', 'flash'):
    spec[key] = {**book['base'].get(key, {}), **book['variants'][args.variant].get(key, {})}
width = args.width or (960 if args.rough else 2560)
height = round(width * 9 / 16)
samples = args.samples or (8 if args.rough else spec['samples'])
scene = init(spec, width, height, samples)
scene.cycles.volume_bounces = 1
scene.cycles.volume_step_rate = 4 if args.rough else 1.5
scene.world.node_tree.nodes['Background'].inputs[1].default_value = spec.get('world', .015)
cam = camera(scene, spec['camera'])
cam.data.sensor_fit = 'HORIZONTAL'
bpy.context.view_layer.update()
raw = OUT / 'work' / ('rough' if args.rough else 'final')
raw.mkdir(parents=True, exist_ok=True)
MENU = (.03, .37, .25, .72)  # x0, x1, y0, y1 from the top-left corner


def frame_xy(p):
    v = world_to_camera_view(scene, cam, V(p))
    return (v.x, 1 - v.y, v.z)


def in_menu(p, pad=.0):
    x, y, z = frame_xy(p)
    return z > 0 and MENU[0] - pad < x < MENU[1] + pad and MENU[2] - pad < y < MENU[3] + pad


def at_frame(x, y, depth):
    """World point at frame position x, y (top-left origin) and camera depth."""
    corners = cam.data.view_frame(scene=scene)
    lo, hi = corners[2], corners[0]
    p = V((lo.x + (hi.x - lo.x) * x, lo.y + (hi.y - lo.y) * (1 - y), lo.z))
    return cam.matrix_world @ (p * (depth / -p.z))


def tag(objs, plate):
    for o in objs:
        o['plate'] = plate


def new_objects(fn, *a, **k):
    before = set(bpy.data.objects)
    result = fn(*a, **k)
    return result, [o for o in set(bpy.data.objects) - before]


def glow(name, color, power, fade=True, core='fff3d6'):
    """Emission that fades to transparent towards the object's local +Z tip / outer radius."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*rgb(core), 1)
    ramp.color_ramp.elements[1].color = (*rgb(color), 1)
    ramp.color_ramp.elements[1].position = .55
    nt.links.new(sep.outputs['Z'], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs['Color'])
    strength = nt.nodes.new('ShaderNodeMapRange')
    strength.inputs['From Min'].default_value = 0
    strength.inputs['From Max'].default_value = 1
    strength.inputs['To Min'].default_value = power
    strength.inputs['To Max'].default_value = power * .08 if fade else power
    nt.links.new(sep.outputs['Z'], strength.inputs['Value'])
    nt.links.new(strength.outputs[0], em.inputs['Strength'])
    alpha = nt.nodes.new('ShaderNodeMapRange')
    alpha.inputs['From Min'].default_value = .35
    alpha.inputs['From Max'].default_value = 1
    alpha.inputs['To Min'].default_value = 0
    alpha.inputs['To Max'].default_value = 1 if fade else 0
    nt.links.new(sep.outputs['Z'], alpha.inputs['Value'])
    nt.links.new(alpha.outputs[0], mix.inputs[0])
    nt.links.new(em.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m


def spindle(name, base, direction, length, radius, material, profile=(.35, 1, .75, .32, 0), sides=10):
    """A flame tongue: unit length along local Z, scaled into place."""
    verts, faces = [], []
    n = len(profile)
    for i, r in enumerate(profile):
        z = i / (n - 1)
        for j in range(sides):
            a = math.tau * j / sides
            verts.append((math.cos(a) * r * radius / length, math.sin(a) * r * radius / length, z))
    for i in range(n - 1):
        for j in range(sides):
            a, b = i * sides + j, i * sides + (j + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(reversed(range(sides))))
    o = mesh(name, verts, faces, material)
    for p in o.data.polygons: p.use_smooth = True
    o.matrix_world = Matrix.Translation(V(base)) @ V(direction).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Scale(length, 4)
    return o


# ---------------------------------------------------------------- set
def ship_set():
    broken_lock()
    s = spec['set']
    for o in list(scene.objects):
        if o.type == 'FONT' or o.name.startswith(('Suspended hot spall', 'Near plane |', 'Near shutter | chipped', 'Near shutter | dark foreground')):
            o.hide_render = True
        if o.name.startswith('Near shutter |'):
            o.location.x += s.get('shutterShift', 0)
            o.location.y += s.get('shutterPush', 0)
    # Breach colours: everything behind the Brute is cold.
    for name in ('Lock | emergency orange', 'Lock | diffused warning lens'):
        p = bpy.data.materials[name].node_tree.nodes['Principled BSDF']
        p.inputs['Emission Color'].default_value = (*rgb('7fd3de'), 1)
        p.inputs['Base Color'].default_value = (*rgb('7fd3de'), 1)
        p.inputs['Emission Strength'].default_value = 2.4
    shaft = bpy.data.lights['Breach | slit shaft']
    shaft.color = rgb('86e0ee')
    shaft.energy = s.get('shaft', 300)

    dark = mat('Ceiling | blue-black plate', '141c20', .55, .5, .5)
    steel = mat('Ceiling | rib steel', '3d4a4e', .75, .38, .5)
    rubber = mat('Ceiling | loom rubber', '12191c', .1, .7, .3)
    deck = bpy.data.materials['Deck | cold steel']
    # Deck in front of the breach set, under the camera.
    for i in range(-4, 6):
        for j in range(-6, -2):
            slab('Deck | access surface', (i * .76, j * .96, -.065), (.750, .946, .12), deck, .027, .009)
    # Ceiling: ribs, recessed panels, longitudinal looms and a grated service run.
    z = s.get('ceiling', 3.35)
    for k in range(11):
        y = -4.4 + k * .62
        slab('Ceiling | frame rib', (.2, y, z - .05), (6.8, .13, .26), steel, .02, .01)
        slab('Ceiling | recessed panel', (.2, y + .31, z + .12), (6.8, .5, .05), dark, .02, .006)
    for x, r, dz in ((-1.15, .045, -.24), (-.95, .03, -.26), (.05, .055, -.25), (1.55, .04, -.22), (1.7, .025, -.27)):
        cable('Ceiling | loom', [(x, -4.6, z + dz), (x + .03, -1.5, z + dz - .01), (x - .02, 1.0, z + dz), (x, 2.4, z + dz + .02)], r, rubber)
    for k in range(30):
        y = -3.9 + k * .2
        slab('Ceiling | grating bar', (.62, y, z - .23), (.46, .025, .035), steel, 0, .003)
    for y in (-3.9, 2.0):
        pass
    # Torn looms sagging into the dark left third: they are the menu's quiet "place".
    for k, (x0, sag, y0) in enumerate(s.get('sags', [(-1.4, 1.05, -.9), (-1.0, .75, -.2), (-1.75, .6, .5)])):
        cable('Ceiling | sagging loom', [(x0, y0 - .8, z - .2), (x0 + .15, y0 - .25, z - .2 - sag * .7), (x0 + .25, y0 + .1, z - .2 - sag), (x0 + .2, y0 + .5, z - .2 - sag * .6), (x0 + .4, y0 + 1.0, z - .2)], .02 + .008 * k, rubber)
    # Starboard bulkhead: the dark wall the hero is rimmed against.
    wx = s.get('starboard', 2.35)
    slab('Starboard | bulkhead', (wx + .2, -1.0, 1.7), (.4, 8.6, 3.6), dark, .02, .01)
    for k in range(8):
        y = -4.2 + k * .82
        slab('Starboard | frame', (wx - .02, y, 1.7), (.12, .16, 3.6), steel, .02, .01)
    for zz, r in ((.55, .05), (.68, .035), (2.75, .06)):
        cable('Starboard | pipe', [(wx - .12, -4.6, zz), (wx - .12, 3.2, zz)], r, rubber, bezier=False)
    # Practical: a caged amber service lamp deep over the breach, for ceiling depth.
    p0 = V(s.get('practical', (-.55, 1.35, z - .3)))
    amber = mat('Practical | amber diffuser', 'ffb066', .05, .3, 0, s.get('practicalGlow', 6))
    slab('Practical | housing', p0 + V((0, 0, .07)), (.36, .16, .1), rubber, .03, .01)
    slab('Practical | diffuser', p0, (.3, .1, .05), amber, .02, .006)
    for k in (-1, 0, 1):
        slab('Practical | guard', p0 + V((k * .09, 0, -.03)), (.012, .14, .03), steel, 0, .002)
    pl = bpy.data.lights.new('Practical | amber lamp', 'POINT')
    pl.energy = s.get('practicalWatts', 25)
    pl.color = rgb('ffad5c')
    pl.shadow_soft_size = .08
    po = bpy.data.objects.new(pl.name, pl)
    bpy.context.collection.objects.link(po)
    po.location = p0 + V((0, 0, -.06))
    for o in scene.objects:
        if o.type in ('MESH', 'CURVE'):
            o['plate'] = 'background'


def faint_edges():
    """Quiet structure light in the left third: a grazing cold strip and slow steam."""
    s = spec['set']
    for name, where, at, watts, size, color, aspect in s.get('edgeLights', []):
        area(name, where, at, watts, size, color, aspect)


def room_haze():
    fog = bpy.data.materials.new('Atmosphere | room haze')
    fog.use_nodes = True
    nt = fog.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    sc = nt.nodes.new('ShaderNodeVolumeScatter')
    sc.inputs['Color'].default_value = (*rgb('dfe8ea'), 1)
    sc.inputs['Anisotropy'].default_value = .45
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    n.inputs['Scale'].default_value = .9
    n.inputs['Detail'].default_value = 3
    r = nt.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value = .35
    r.inputs['From Max'].default_value = .75
    r.inputs['To Min'].default_value = spec['haze'][0]
    r.inputs['To Max'].default_value = spec['haze'][1]
    nt.links.new(n.outputs['Fac'], r.inputs['Value'])
    # Thin the haze out towards the menu side so the flash cannot glow in the type area.
    sx = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sx.inputs[0])
    side = nt.nodes.new('ShaderNodeMapRange')
    side.inputs['From Min'].default_value = spec.get('hazeQuiet', (-1.4, .1))[0]
    side.inputs['From Max'].default_value = spec.get('hazeQuiet', (-1.4, .1))[1]
    side.inputs['To Min'].default_value = .08
    side.inputs['To Max'].default_value = 1
    nt.links.new(sx.outputs['X'], side.inputs['Value'])
    dens = nt.nodes.new('ShaderNodeMath'); dens.operation = 'MULTIPLY'
    nt.links.new(r.outputs[0], dens.inputs[0]); nt.links.new(side.outputs[0], dens.inputs[1])
    nt.links.new(dens.outputs[0], sc.inputs['Density'])
    nt.links.new(sc.outputs[0], out.inputs['Volume'])
    box = slab('Atmosphere | room haze', (0, -1.1, 1.6), (6, 5.0, 3.4), fog, 0, 0)
    box['plate'] = 'fog'
    # Low steam bank along the deck and a slow plume in the left third.
    vap = bpy.data.materials.new('Atmosphere | deck steam')
    vap.use_nodes = True
    nt = vap.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    sc = nt.nodes.new('ShaderNodeVolumeScatter')
    sc.inputs['Color'].default_value = (*rgb('c9dcdf'), 1)
    sc.inputs['Anisotropy'].default_value = .3
    tc = nt.nodes.new('ShaderNodeTexCoord')
    d = nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DISTANCE'
    nt.links.new(tc.outputs['Generated'], d.inputs[0]); d.inputs[1].default_value = (.5, .5, .5)
    e = nt.nodes.new('ShaderNodeMapRange')
    e.inputs['From Min'].default_value = .15; e.inputs['From Max'].default_value = .5
    e.inputs['To Min'].default_value = 1; e.inputs['To Max'].default_value = 0
    nt.links.new(d.outputs['Value'], e.inputs[0])
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 3.2; n.inputs['Detail'].default_value = 4; n.inputs['Distortion'].default_value = .6
    nt.links.new(tc.outputs['Generated'], n.inputs['Vector'])
    r = nt.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value = .42; r.inputs['From Max'].default_value = .7
    r.inputs['To Min'].default_value = 0; r.inputs['To Max'].default_value = spec.get('steam', .9)
    nt.links.new(n.outputs['Fac'], r.inputs[0])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    nt.links.new(r.outputs[0], mul.inputs[0]); nt.links.new(e.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], sc.inputs['Density'])
    nt.links.new(sc.outputs[0], out.inputs['Volume'])
    for name, loc, size, rot in spec.get('steamBanks', []):
        b = slab('Atmosphere | ' + name, loc, size, vap, 0, 0, rot)
        b['plate'] = 'fog'


# ---------------------------------------------------------------- cast
def stage_hero():
    h = spec['hero']
    before = set(bpy.data.objects)
    group = hero({'loc': (h['loc'][0], h['loc'][1], 0), 'yaw': h.get('yaw', 168), 'cast': 'Doorway Breacher'})
    parts = set(bpy.data.objects) - before
    held = next(o for o in group.objects if 'shotgun-ka12' in o.name)
    bpy.context.view_layer.update()
    world = held.matrix_world.copy()
    drop = book['pumpDrop']
    basalt = mat('Lantern | graphite', '233037', .57, .49, .42)
    for o in parts:
        if o.name.startswith(('Under-barrel pump action body', 'Pump tactile grip rib', 'Pump | molded seam', 'Pump action slide bar')):
            o.matrix_world = Matrix.Translation(world.to_3x3() @ V((0, 0, -drop))) @ o.matrix_world
    for forward in (.365, .635):
        shoe = slab('Pump guide shoe', (0, -forward, -drop * .31), (.051, .031, .110), basalt, .006, .003)
        bpy.context.view_layer.update()
        shoe.matrix_world = world @ shoe.matrix_world
        parts.add(shoe)
    # Turn the whole baked cast (body, gloves, weapon) about its feet: the hold is unchanged.
    gun = [o for o in parts if o.get('arsenal casting') and o.type == 'MESH']
    pts = [o.matrix_world @ v.co for o in gun for v in o.data.vertices]
    axis = (world.to_3x3() @ V((0, -1, 0))).normalized()
    up = (world.to_3x3() @ V((0, 0, 1))).normalized()
    azimuth = math.degrees(math.atan2(axis.y, axis.x))
    pivot = V((h['loc'][0], h['loc'][1], 0))
    turn = math.radians(h.get('aim', azimuth) - azimuth)
    lean = math.radians(h.get('lean', 0))
    side = V((-math.sin(math.radians(h.get('aim', azimuth))), math.cos(math.radians(h.get('aim', azimuth))), 0))
    tx = (Matrix.Translation(pivot) @ Matrix.Rotation(lean, 4, side) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-pivot))
    bpy.context.view_layer.update()
    for o in parts:
        if o.parent is None or o.parent not in parts:
            o.matrix_world = tx @ o.matrix_world
    bpy.context.view_layer.update()
    for o in parts:
        o['plate'] = 'hero'
        if o.type == 'FONT': o.hide_render = True
    axis = (tx.to_3x3() @ axis).normalized()
    up = (tx.to_3x3() @ up).normalized()
    tip = max((tx @ p for p in pts), key=lambda p: p.dot(axis))
    centre = sum((tx @ p for p in pts), V()) / len(pts)
    # Muzzle centre: barrel line through the tip.
    muzzle = centre + axis * (tip - centre).dot(axis)
    bore = [tx @ p for p in pts if (tx @ p - tip).dot(axis) > -.03]
    muzzle = sum(bore, V()) / len(bore)
    print('Hero aim', round(azimuth, 1), '->', h.get('aim'), 'muzzle', tuple(round(c, 3) for c in muzzle), flush=True)
    place = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(h.get('yaw', 168)), 4, 'Z')
    names = {n: tx @ place @ V(group[n]) for n in ('head', 'hand.R', 'hand.L', 'ribs') if n in group}
    receiver = sum((tx @ p for p in pts if (tx @ p - tip).dot(axis) < -.55), V())
    return parts, muzzle, axis, up, names


def muzzle_flash(muzzle, axis, up, chest=None):
    f = spec['flash']
    rng = random.Random(f.get('seed', 7))
    side = axis.cross(up).normalized()
    up = side.cross(axis).normalized()
    made = []
    base = muzzle + axis * .012
    hot = glow('Flash | core', 'ffb347', f['core'], core='fffbea')
    tongue = glow('Flash | tongue', 'ff7a26', f['tongue'], core='ffe9b0')
    # Short, bulbous core and a crown of uneven tongues. Shotgun flash is short and fat.
    made.append(spindle('Flash | core', base, axis, f['length'] * .55, f['width'], hot, (.5, 1, .95, .6, 0), 14))
    for k in range(f.get('tongues', 7)):
        a = math.tau * k / f.get('tongues', 7) + rng.uniform(-.3, .3)
        spread = math.radians(rng.uniform(14, 34))
        d = (axis * math.cos(spread) + (side * math.cos(a) + up * math.sin(a)) * math.sin(spread)).normalized()
        made.append(spindle('Flash | tongue', base + d * .01, d, f['length'] * rng.uniform(.55, 1.0), f['width'] * rng.uniform(.35, .6), tongue))
    for k in range(4):
        a = math.tau * k / 4 + .5
        d = (side * math.cos(a) + up * math.sin(a) + axis * .25).normalized()
        made.append(spindle('Flash | side flare', base, d, f['length'] * .32, f['width'] * .3, tongue))
    # Real light from the muzzle: this is the picture's warm key.
    for name, offset, watts, radius, color in (('Flash | key', .07, f['watts'], .06, 'ffb466'), ('Flash | core light', .02, f['watts'] * .25, .02, 'fff0d0')):
        l = bpy.data.lights.new(name, 'POINT')
        l.energy = watts
        l.color = rgb(color)
        l.shadow_soft_size = radius
        o = bpy.data.objects.new(name, l)
        bpy.context.collection.objects.link(o)
        o.location = base + axis * offset
    # The same flash, spread wide: its light falls back on the gun, forearms and chest plates.
    if chest is not None and f.get('spill'):
        area('Flash | spill on hero', base + axis * .05 - up * .05, chest + V((0, 0, .12)), f['spill'], .3, 'ffb067')
    # Burnt powder and a smoke puff the flash lights from inside.
    smoke = bpy.data.materials.new('Flash | smoke')
    smoke.use_nodes = True
    nt = smoke.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (*rgb('b9b2a8'), 1)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    d = nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DISTANCE'
    nt.links.new(tc.outputs['Generated'], d.inputs[0]); d.inputs[1].default_value = (.5, .5, .5)
    e = nt.nodes.new('ShaderNodeMapRange')
    e.inputs['From Min'].default_value = .2; e.inputs['From Max'].default_value = .5
    e.inputs['To Min'].default_value = 1; e.inputs['To Max'].default_value = 0
    nt.links.new(d.outputs['Value'], e.inputs[0])
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 5
    nt.links.new(tc.outputs['Generated'], n.inputs['Vector'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    nt.links.new(n.outputs['Fac'], mul.inputs[0]); nt.links.new(e.outputs[0], mul.inputs[1])
    m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = f.get('smoke', 6)
    nt.links.new(mul.outputs[0], m2.inputs[0])
    nt.links.new(m2.outputs[0], pv.inputs['Density'])
    nt.links.new(pv.outputs[0], out.inputs['Volume'])
    puff = slab('Flash | smoke puff', base + axis * f['length'] * .7, (f['length'] * 1.6, f['width'] * 3.2, f['width'] * 3.2), smoke, 0, 0)
    puff.rotation_euler = axis.to_track_quat('X', 'Z').to_euler()
    made.append(puff)
    # Ejected hull: red plastic, brass head, tumbling up and right off the receiver.
    hull = mat('Shell | red hull', 'a3271d', .0, .38, .15)
    brass = mat('Shell | brass head', 'c99a52', .9, .28, .1)
    ej = V(f.get('shellOffset', (0, 0, 0)))
    eject = muzzle - axis * f.get('shellBack', .62) + side * ej.x + up * ej.y + axis * ej.z
    tilt = (side * .6 + up * .8 + axis * .3).normalized()
    r = mat('Shell | inner', '2a1a14', 0, .6, 0)
    c1 = cyl('Shell | hull', (0, 0, 0), .0102, .058, hull, sides=20)
    c2 = cyl('Shell | brass head', (0, 0, -.034), .0112, .014, brass, sides=20)
    c3 = cyl('Shell | crimp', (0, 0, .0295), .0085, .002, r, sides=20)
    for c in (c1, c2, c3):
        c.matrix_world = Matrix.Translation(eject) @ tilt.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ c.matrix_world
        made.append(c)
    # Sparks: hot powder grains streaking out of the bore, a few dropping.
    spark = glow('Flash | spark', 'ffae4a', f.get('sparkGlow', 40), fade=True, core='fff4d8')
    for k in range(f.get('sparks', 34)):
        spread = math.radians(rng.uniform(0, f.get('sparkSpread', 26)))
        a = rng.uniform(0, math.tau)
        d = (axis * math.cos(spread) + (side * math.cos(a) + up * math.sin(a)) * math.sin(spread)).normalized()
        dist = rng.uniform(.12, f.get('sparkReach', .9))
        p = base + d * dist + V((0, 0, -dist * dist * .12))
        if in_menu(p, .01): continue
        made.append(spindle('Flash | spark', p, d, rng.uniform(.03, .11), .0016, spark, (1, 1, .7, .3, 0), 5))
    return made


def embers():
    f = spec['flash']
    rng = random.Random(311)
    hot = glow('Air | ember', 'ff7d33', f.get('emberGlow', 14), fade=True, core='ffd29a')
    made = []
    for k in range(spec.get('embers', 90)):
        p = at_frame(rng.uniform(.3, 1.0), rng.uniform(.0, 1.0), rng.uniform(1.4, 5.5))
        if in_menu(p, .03): continue
        d = V((rng.uniform(-.3, .3), rng.uniform(-.3, .3), 1)).normalized()
        made.append(spindle('Air | ember', p, d, rng.uniform(.006, .03), .0014, hot, (1, 1, .8, .4, 0), 5))
    return made


def stage_brood(muzzle):
    pieces = []
    for desc in spec['brood']:
        made = creature(desc)
        tag(made, 'midground')
        if spec.get('lookdev', True): lookdev.creature_surfaces(made, 0 if args.rough else desc.get('subdivide', 1))
        pieces.append(made)
        if desc.get('faceToMuzzle') and made and 'face' in made[0]:
            # Cheat the threat into the line of fire in the picture plane: scale about the
            # creature's deck contact and slide it sideways until its face meets the muzzle.
            mx, my, _ = frame_xy(muzzle)
            dx, dy = desc['faceToMuzzle']
            base = V((desc['loc'][0], desc['loc'][1], 0))
            before = made[0].matrix_world.copy()
            place_eye(scene, cam, made, V(made[0]['face']), base, (mx + dx, 1 - (my + dy)))
            bpy.context.view_layer.update()
            moved = made[0].matrix_world @ before.inverted()
            face = moved @ V(made[0]['face'])
            for c in made: c['face'] = list(face)
            print('FRAME brute face', tuple(round(v, 3) for v in frame_xy(face)), 'world', tuple(round(v, 2) for v in face), 'scale', round(moved.to_scale().x, 3), flush=True)
    return pieces


def foreground():
    s = spec.get('foreground')
    if not s: return []
    made = []
    rubber = mat('Near | black loom', '0d1316', .1, .55, .2)
    steel = mat('Near | torn plate', '2b3539', .7, .35, .5)
    edge = mat('Near | bright tear', '6b6f68', .85, .3, .3)
    pts = [at_frame(x, y, d) for x, y, d in s['loom']]
    made.append(cable('Near | conduit', pts, s.get('loomRadius', .03), rubber))
    for x, y, d, sx, sz, rot in s.get('plates', []):
        p = at_frame(x, y, d)
        made.append(slab('Near | buckled lip', p, (sx, .03, sz), steel, .01, .006, rot))
        made.append(slab('Near | bright tear', p + V((0, -.016, sz * .45)), (sx * .9, .006, .006), edge, 0, .001, rot))
    tag(made, 'foreground')
    return made


# ---------------------------------------------------------------- build
ship_set()
faint_edges()
hero_parts, muzzle, axis, up, joints = stage_hero()
if spec.get('lookdev', True): lookdev.hero_surfaces(hero_parts)
flash = muzzle_flash(muzzle, axis, up, joints.get('ribs')) if spec['flash'].get('on', True) else []
tag(flash, 'hero')
brood = stage_brood(muzzle)
air = embers()
tag(air, 'fog')
near = foreground()
room_haze()
def place_light(name, where, at, watts, size, color, aspect=1, kind='AREA', cone=40, blend=.4):
    if kind == 'AREA':
        return area(name, where, at, watts, size, color, aspect)
    l = bpy.data.lights.new(name, kind)
    l.energy = watts
    l.color = rgb(color)
    l.shadow_soft_size = size
    if kind == 'SPOT':
        l.spot_size = math.radians(cone)
        l.spot_blend = blend
    o = bpy.data.objects.new(name, l)
    bpy.context.collection.objects.link(o)
    o.location = where
    o.rotation_euler = (V(at) - o.location).to_track_quat('-Z', 'Y').to_euler()
    return o


for light in spec['lights'].values():
    if light: place_light(*light)

for o in scene.objects:
    if args.hide and o.name.startswith(tuple(args.hide)): o.hide_render = True

# Light linking: the flash and its spill do not reach the quiet menu-side wall, looms and steam.
quiet = bpy.data.collections.new('Menu quiet')
scene.collection.children.link(quiet)
qx = spec['set'].get('quietX', -.6)
for o in list(scene.objects):
    if o.type in ('MESH', 'CURVE') and o.get('plate') in ('background', 'fog') and not o.hide_render:
        bb = [o.matrix_world @ V(c) for c in o.bound_box]
        if max(p.x for p in bb) < qx or o.name.startswith(('Atmosphere | left plume', 'Atmosphere | room haze', 'Atmosphere | deck bank', 'Ceiling | sagging loom')):
            quiet.objects.link(o)
for o in scene.objects:
    if o.type == 'LIGHT' and o.name.startswith('Flash |'):
        o.light_linking.receiver_collection = quiet
for entry in quiet.collection_objects:
    entry.light_linking.link_state = 'EXCLUDE'
print('Menu quiet objects', len(quiet.objects), flush=True)

# Report placement in frame coordinates so staging can be tuned without guessing.
bpy.context.view_layer.update()
def report(label, objs):
    pts = [frame_xy(o.matrix_world @ V(c)) for o in objs if o.type in ('MESH', 'CURVE') for c in o.bound_box]
    if not pts: return
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    print(f'FRAME {label}: x {min(xs):.3f}-{max(xs):.3f} y {min(ys):.3f}-{max(ys):.3f}', flush=True)
report('hero', [o for o in hero_parts if not o.hide_render])
for i, b in enumerate(brood): report(spec['brood'][i]['file'], b)
print('FRAME muzzle', tuple(round(v, 3) for v in frame_xy(muzzle)), flush=True)
print('FRAME helmet', tuple(round(v, 3) for v in frame_xy(joints['head'])), flush=True)
anchors = {k: [round(frame_xy(v)[0] * width), round(frame_xy(v)[1] * height)] for k, v in joints.items()}
anchors['muzzle'] = [round(frame_xy(muzzle)[0] * width), round(frame_xy(muzzle)[1] * height)]
if brood and brood[0] and 'face' in brood[0][0]:
    face = V(brood[0][0]['face'])
    anchors['brute'] = [round(frame_xy(face)[0] * width), round(frame_xy(face)[1] * height)]
anchors['width'], anchors['height'] = width, height
(raw / f'{args.name or args.variant}-anchors.json').write_text(json.dumps(anchors))


def render(name):
    if args.border:
        x0, x1, y0, y1 = args.border
        scene.render.use_border = True
        scene.render.use_crop_to_border = True
        scene.render.border_min_x, scene.render.border_max_x = x0, x1
        scene.render.border_min_y, scene.render.border_max_y = 1 - y1, 1 - y0
    scene.render.filepath = str(raw / (name + '.png'))
    bpy.ops.render.render(write_still=True)


name = args.name or args.variant
if not args.plates:
    render(name)
else:
    drawables = [o for o in scene.objects if o.type in ('MESH', 'CURVE') and not o.hide_render and o.visible_camera]
    lights = [o for o in scene.objects if o.type == 'LIGHT']
    order = ['background', 'midground', 'hero', 'foreground', 'fog']
    for plate in (args.only or order):
        idx = order.index(plate)
        for o in drawables:
            p = o.get('plate', 'background')
            k = order.index(p)
            # Earlier layers that sit physically in front still cut this layer (holdout);
            # later layers are invisible to the camera but still shadow and bounce, so
            # every plate carries real pixels under whatever the next layer covers.
            if plate == 'fog':
                o.visible_camera = True
                o.is_holdout = p != 'fog'
            else:
                o.visible_camera = k <= idx
                o.is_holdout = k < idx
        scene.render.film_transparent = plate != 'background'
        render(f'{name}-{plate}')
