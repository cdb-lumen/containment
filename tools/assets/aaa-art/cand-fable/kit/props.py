"""Subject finishes and remodelled props (original MIT code)."""
import math

import bpy
from mathutils import Matrix, Vector as V

from . import core, materials
from .assets import Subject
from .core import SUBJECT, SET, EMITTER, hex_linear


def hero_finish(subject, glow=9.0, visor=1.0, bevel=.004, weapon=True):
    """K12 hero: rounded edges on armour, brighter rig lights, a visor that holds a cold reflection."""
    for m in subject.materials():
        role = m.get('k12Role', '')
        bs = m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
        if bs is None:
            continue
        if role.endswith('glow') or role == 'visor_edge':
            bs.inputs['Emission Strength'].default_value = glow
        elif role == 'visor':
            bs.inputs['Base Color'].default_value = (.004, .020, .030, 1)
            bs.inputs['Roughness'].default_value = .10
            bs.inputs['Emission Color'].default_value = (.03, .22, .32, 1)
            bs.inputs['Emission Strength'].default_value = .35 * visor
            bs.inputs['Coat Weight'].default_value = 1.0
        elif role in ('ceramic', 'amber', 'ice', 'fire', 'violet', 'gunmetal', 'steel', 'graphite', 'hazard', 'heat', 'copper', 'brass', 'fuel'):
            materials.bevel(m, bevel)
    if weapon:
        for o in subject.objects:
            if o.type == 'MESH' and o.name.split('.')[0].startswith(('shotgun', 'rifle', 'pistol', 'plasma', 'rocket')):
                for s in o.material_slots:
                    if s.material and not s.material.get('kitFinished'):
                        materials.weapon_finish(s.material)
                        materials.bevel(s.material, .004)
                        s.material['kitFinished'] = True


def weapon_finish(subject, wear=.8, bevel=.005, accent=0.0):
    for m in subject.materials():
        materials.weapon_finish(m, accent=accent or None)
        materials.edge_wear(m, radius=bevel * 1.6, amount=wear, grime=.3, scale=60)
        materials.bevel(m, bevel)


def build(kind, **spec):
    return BUILDERS[kind](**spec)


BUILDERS = {}


# ------------------------------------------------------------------ remodelled props
def _group(name, parts, index=SUBJECT):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    for o in parts:
        o.parent = root
        if o.pass_index != EMITTER:
            o.pass_index = index
    bpy.context.view_layer.update()
    subject = Subject([root] + parts, [o for o in parts if o.type == 'MESH'], None, name)
    return subject


def _place(subject, loc, yaw, pitch=0.0, roll=0.0, scale=1.0):
    subject.objects[0].matrix_world = core.placement(loc, yaw, scale, pitch, roll)
    bpy.context.view_layer.update()
    return subject


def medkit(loc=(0, 0, 0), yaw=0.0, scale=1.0, open_deg=0.0):
    """Field medkit, remodelled: rugged teal case, white cross, steel latches, status light.

    Identity kept from the shipping prop (teal case, white cross on a dark plate,
    grey latches, a mint status light); built from bevelled solids, ~0.46 m wide,
    front toward -Y, sitting on z=0.
    """
    M = materials
    teal = M.pbr('medkit teal', '#1f8f7d', roughness=.38, coat=.25)
    M.edge_wear(teal, radius=.006, colour='#9fd8cc', amount=.55, grime=.28, scale=55, metal=False)
    M.bevel(teal, .003)
    teal_dark = M.pbr('medkit teal dark', '#125e55', roughness=.5)
    M.bevel(teal_dark, .002)
    rubber = M.pbr('medkit rubber', '#151c22', roughness=.72)
    M.bevel(rubber, .002)
    plate = M.pbr('medkit plate', '#1b2a33', roughness=.45, metallic=.3)
    M.edge_wear(plate, radius=.004, colour='#8fa3ad', amount=.6, grime=.2, scale=70)
    white = M.pbr('medkit cross', '#f1f4ee', roughness=.3, emission='#f1f4ee', strength=.12, coat=.4)
    M.bevel(white, .002)
    steel = M.pbr('medkit steel', '#aab4ba', metallic=1.0, roughness=.3)
    M.edge_wear(steel, radius=.003, colour='#e8eef0', amount=.5, grime=.3, scale=90)
    M.bevel(steel, .0015)
    led = M.emitter('medkit status', '#7dffc9', 14.0)
    W, D, H1, H2, gap = .46, .28, .125, .085, .012
    parts = []
    add = parts.append
    add(core.box('case lower', (0, 0, H1 / 2), (W, D, H1), teal, bevel=.026, segments=4))
    add(core.box('case gasket', (0, 0, H1 + gap / 2), (W - .014, D - .014, gap + .004), rubber, bevel=.0))
    zl = H1 + gap + H2 / 2
    add(core.box('case lid', (0, 0, zl), (W, D, H2), teal, bevel=.026, segments=4))
    top = H1 + gap + H2
    # raised reinforcement frame + recessed dark plate with the cross
    add(core.box('lid frame', (-.035, 0, top + .002), (.25, .19, .012), teal_dark, bevel=.006))
    add(core.box('lid plate', (-.035, 0, top + .006), (.22, .16, .010), plate, bevel=.004))
    add(core.box('cross h', (-.035, 0, top + .013), (.118, .038, .012), white, bevel=.004))
    add(core.box('cross v', (-.035, 0, top + .013), (.038, .118, .012), white, bevel=.004))
    for sx in (-1, 1):
        for sy in (-1, 1):
            add(core.cylinder('plate screw', (-.035 + sx * .098, sy * .068, top + .012), .0055, .004, steel, verts=12))
    # lid ribs on the right third
    for i in range(4):
        add(core.box(f'lid rib {i}', (.135 + i * .022, 0, top + .001), (.010, .17, .008), teal_dark, bevel=.003))
    # corner bumpers
    for sx in (-1, 1):
        for sy in (-1, 1):
            add(core.box('bumper low', (sx * (W / 2 - .028), sy * (D / 2 - .028), .03), (.072, .072, .06), rubber, bevel=.014, segments=3))
            add(core.box('bumper top', (sx * (W / 2 - .028), sy * (D / 2 - .028), top - .026), (.072, .072, .056), rubber, bevel=.014, segments=3))
    # front: latches across the seam, handle, status light, label plate
    yf = -D / 2
    for sx in (-1, 1):
        x = sx * .125
        add(core.box('latch base', (x, yf - .004, H1 - .028), (.058, .010, .05), steel, bevel=.003))
        add(core.box('latch arm', (x, yf - .011, H1 + gap / 2 + .012), (.046, .012, .085), steel, bevel=.004))
        add(core.cylinder('latch pin', (x, yf - .014, H1 + gap + .05), .008, .056, steel, rot=(0, 90, 0), verts=16))
        add(core.box('latch pad', (x, yf - .018, H1 - .01), (.034, .006, .026), rubber, bevel=.002))
    handle = core.tube('handle', [(-.07, yf - .012, H1 - .045), (-.07, yf - .042, H1 - .052), (0, yf - .05, H1 - .054),
                                  (.07, yf - .042, H1 - .052), (.07, yf - .012, H1 - .045)], .0095, rubber)
    add(handle)
    for sx in (-1, 1):
        add(core.box('handle mount', (sx * .07, yf - .006, H1 - .045), (.032, .014, .03), steel, bevel=.003))
    add(core.box('status housing', (.185, yf - .003, zl + .004), (.05, .008, .026), rubber, bevel=.003))
    light = core.box('status light', (.185, yf - .007, zl + .004), (.036, .004, .012), led, bevel=.002, index=EMITTER)
    add(light)
    add(core.box('label', (-.062, yf - .002, zl + .002), (.058, .004, .030), plate, bevel=.002))
    # stencilled markings: unit number on the lower shell, service code on the lid
    parts.append(core.label('07', (.045, yf - .0015, zl + .002), .046, white, rot=(90, 0, 0), extrude=.0012))
    parts.append(core.label('MED', (-.062, yf - .0045, zl + .002), .017, white, rot=(90, 0, 0), extrude=.0012, spacing=1.1))
    # side grooves
    for sx in (-1, 1):
        for i in range(3):
            add(core.box('side groove', (sx * (W / 2 - .001), 0, .04 + i * .026), (.006, .12, .010), teal_dark, bevel=.002))
    # hinge knuckles on the back
    for x in (-.14, 0, .14):
        add(core.cylinder('hinge', (x, D / 2 + .004, H1 + gap / 2), .011, .07, steel, rot=(0, 90, 0), verts=16))
    return _place(_group('medkit', parts), loc, yaw, scale=scale)


def injector(loc=(0, 0, 0), yaw=0.0, lying=True, colour='#59f0c4'):
    """Auto-injector stim: white body, glowing dose window, grey cap. ~0.14 m long."""
    M = materials
    body = M.pbr('stim body', '#e9ede8', roughness=.32, coat=.4)
    cap = M.pbr('stim cap', '#2a3640', roughness=.5, metallic=.2)
    steel = M.pbr('stim steel', '#b9c2c7', metallic=1, roughness=.28)
    dose = M.emitter('stim dose', colour, 9.0)
    r = .016
    parts = [core.cylinder('stim tube', (0, 0, .07), r, .085, body, verts=24, bevel=.003),
             core.cylinder('stim window', (0, 0, .075), r + .0008, .03, dose, verts=24, index=EMITTER),
             core.cylinder('stim band a', (0, 0, .093), r + .0015, .006, cap, verts=24),
             core.cylinder('stim band b', (0, 0, .057), r + .0015, .006, cap, verts=24),
             core.cylinder('stim cap', (0, 0, .018), r + .002, .036, cap, verts=24, bevel=.004),
             core.cylinder('stim head', (0, 0, .122), r * .7, .02, steel, verts=24, bevel=.003),
             core.cylinder('stim tip', (0, 0, .138), r * .28, .014, steel, verts=16)]
    s = _group('injector', parts)
    if lying:
        return _place(s, (loc[0], loc[1], loc[2] + r + .002), yaw, pitch=90)
    return _place(s, loc, yaw)


def shell(loc=(0, 0, 0), yaw=0.0, lying=False, roll=0.0, colour='#d8891c'):
    """12-gauge shell: amber hull, brass head."""
    M = materials
    hull = M.pbr('shell hull', colour, roughness=.42, coat=.2)
    brass = M.pbr('shell brass', '#c9983e', metallic=1, roughness=.24)
    dark = M.pbr('shell crimp', '#3a2a12', roughness=.6)
    r = .0125
    parts = [core.cylinder('shell hull', (0, 0, .042), r, .05, hull, verts=24, bevel=.0015),
             core.cylinder('shell brass', (0, 0, .011), r + .0006, .018, brass, verts=24, bevel=.001),
             core.cylinder('shell rim', (0, 0, .0018), r + .0022, .0036, brass, verts=24),
             core.cylinder('shell crimp', (0, 0, .0672), r * .86, .0012, dark, verts=24)]
    s = _group('shell', parts)
    if lying:
        return _place(s, (loc[0], loc[1], loc[2] + r + .0022), yaw, pitch=90, roll=roll)
    return _place(s, loc, yaw)


BUILDERS.update({'medkit': medkit, 'injector': injector, 'shell': shell})
