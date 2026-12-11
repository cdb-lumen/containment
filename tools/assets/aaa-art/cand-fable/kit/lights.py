"""Light rigs placed relative to the camera and the subject's bounding sphere.

Every light is described as ``(kind, azimuth, elevation, distance, power, size, colour)``:
``azimuth`` 0 = from the camera, +90 = from screen right, 180 = straight behind
the subject; ``elevation`` up from the ground plane; ``distance`` and ``size``
in subject radii; ``power`` is the wattage at a 1 m radius and scales with
radius squared, so one rig exposes a pistol and a Brute the same way.
"""
import math

import bpy
from mathutils import Vector as V

from .core import hex_linear

# Palette shared by every image: the ship is cold, the actor carries the accent.
SHIP_RIM = '#7fd6ff'
SHIP_FILL = '#27536b'
WARM_WHITE = '#ffe2c4'
RIG = {'breacher': '#f2b632', 'cryo': '#5cc8ff', 'pyro': '#ff6a2b', 'arc': '#a56bff'}
BROOD = {'brute': '#ff5a2a', 'crawler': '#ff7a3a', 'stalker': '#c05cff', 'spitter': '#9be23c',
         'carrier': '#ff9a3c', 'matron': '#ff3d6e', 'warden': '#ff4326'}

# name -> list of lights. '{accent}' / '{rim}' are substituted per shot.
RIGS = {
    # Character portrait: accent key from the weapon side, hard cold rim, almost no fill.
    'portrait': [
        ('area', 52, 30, 3.2, 170, .9, '{key}'),
        ('area', -150, 28, 3.0, 800, .6, '{rim}'),
        ('area', 152, 46, 3.0, 520, .5, '{accent}'),
        ('area', -62, -12, 3.2, 16, 2.4, SHIP_FILL),
        ('area', 12, 8, 3.4, 10, 1.6, '{accent}'),
    ],
    # Creature threat: monster under-key in the family colour, a weak cold top light for form,
    # two hard rims carving the silhouette out of the dark.
    'threat': [
        ('area', -42, -16, 2.6, 300, 1.0, '{accent}'),
        ('area', 28, 58, 3.2, 120, 1.6, '{key}'),
        ('area', 150, 30, 3.0, 1300, .55, '{rim}'),
        ('area', -150, 44, 3.0, 950, .6, '{accent}'),
        ('area', 8, 4, 3.4, 8, 2.0, SHIP_FILL),
    ],
    # Product: soft top key, long strip rim behind, accent kickers, and a big dim card behind
    # the camera so flat glossy faces pick up a gradient instead of reading as plastic.
    'product': [
        ('area', -38, 50, 3.2, 300, 2.0, '{key}'),
        ('area', 160, 30, 3.0, 383, (2.6, .35), '{rim}'),
        ('area', -128, 16, 3.0, 158, .5, '{accent}'),
        ('area', 78, 10, 3.2, 38, 1.4, '{accent}'),
        ('area', 14, 12, 3.6, 9, 2.2, SHIP_FILL),
        ('area', -24, 20, 3.4, 70, (3.4, 1.6), '{key}'),
        ('area', 10, 64, 2.2, 120, (3.0, .4), '{key}'),
    ],
}


def _light(kind, name, loc, target, energy, size, colour, spread=None, spot=None):
    bpy.ops.object.light_add(type='AREA' if kind == 'area' else 'SPOT', location=loc)
    l = bpy.context.object
    l.name = name
    l.data.energy = energy
    l.data.color = hex_linear(colour)
    if kind == 'area':
        if isinstance(size, (tuple, list)):
            l.data.shape = 'RECTANGLE'
            l.data.size, l.data.size_y = size
        else:
            l.data.size = size
        if spread is not None:
            l.data.spread = math.radians(spread)
    else:
        l.data.shadow_soft_size = size
        l.data.spot_size = math.radians(spot or 60)
        l.data.spot_blend = .5
    l.rotation_euler = (V(target) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    return l


def area(name, loc, target, energy, size, colour, spread=None):
    return _light('area', name, loc, target, energy, size, colour, spread=spread)


def spot(name, loc, target, energy, colour, angle=60, radius=.1):
    return _light('spot', name, loc, target, energy, radius, colour, spot=angle)


def rig(name, centre, radius, cam, accent=SHIP_RIM, rim=SHIP_RIM, key=WARM_WHITE, gain=1.0,
        scale=None, extra=()):
    """Build a named rig around ``centre``. ``scale`` multiplies single lights by index."""
    centre = V(centre)
    to_cam = cam.matrix_world.translation - centre
    base = math.atan2(to_cam.y, to_cam.x)
    made = []
    colours = {'{accent}': accent, '{rim}': rim, '{key}': key}
    for i, (kind, az, el, dist, power, size, colour) in enumerate(list(RIGS[name]) + list(extra)):
        a = base - math.radians(az)     # +az = screen right
        e = math.radians(el)
        loc = centre + V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) * dist * radius
        k = gain * (scale[i] if scale and i < len(scale) else 1.0)
        sz = tuple(v * radius for v in size) if isinstance(size, (tuple, list)) else size * radius
        made.append(_light(kind, f'{name} {i}', loc, centre, power * radius * radius * k,
                           sz, colours.get(colour, colour)))
    return made
