"""Shared V5 arachnid pipeline: anatomy builders, sculpted high source, PBR look and packing. MIT.

Built on ``tools/assets/v5-pbr-kit`` (part recording, tergite shells, exploded Cycles
bakes, packing) and the Lacuna ring-loft ``Animal``. This module adds what the four
arachnids need on top of the kit:

* named swatches, so every vertex carries an explicit material zone (chitin shell,
  bronze lip, striated sinew, dark membrane, wet luminous sac, ivory, photophore);
* rank scopes: one sculpture holds the base skin plus elite-only additions, so both
  ranks share islands and use a common bake for their shared anatomy;
* limb anatomy without capsules: V-keeled greaves with tucked heads and flared rolled
  cuffs, lobed muscle bellies, one continuous sinew core skinned across every joint,
  bevelled scythes with ground cutting edges;
* ``sculpt_high``: the kit's per-part Subdivision + OpenVDB remesh with a per-part
  surface transfer (zones never bleed between touching parts), seam-safe loft UVs and
  a band-limited relief displacement the voxel mesh can actually carry;
* ``zone_material``: the bake shader. Relief maps are sampled per pixel through the
  loft UV (fibres run along the limb), bumped into the normal bake and reused for
  grooves, vessels, roughness breakup and bioluminescence;
* atlas weighting, ray-miss repair and edge padding of the baked maps.

Units are the actor's authoring units; ``unit`` rescales every absolute length
(1 = the Stalker's skeleton units).
"""
import sys

sys.dont_write_bytecode = True  # authoring runs must not leave __pycache__ in the tree

from contextlib import contextmanager
from math import asin, atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
import importlib.util
import json
import time

import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from vasculature import chamber_map

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
KIT = ROOT / 'tools/assets/v5-pbr-kit'
ASTRA = ROOT / 'tools/assets/actor-remodel/astra-roster'
K11 = ROOT / 'tools/assets/k11-creatures'
ARTIFACTS = ROOT / 'artifacts/v5-arachnids-astra'
sys.path[:0] = [str(ASTRA), str(K11)]


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


S = _load('v5_sculpt', KIT / 'sculpt.py')
B = _load('v5_pbr_baker', KIT / 'pbr_baker.py')

from sculpt import Animal, mix  # noqa: E402  (Lacuna ring-loft animal)
import kit  # noqa: E402
from contract import read_glb, write_glb, export_creature  # noqa: E402


ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def flag(name):
    return f'--{name}' in ARGS


def option(name, default=None):
    return next((a.split('=', 1)[1] for a in ARGS if a.startswith(f'--{name}=')), default)


# --------------------------------------------------------------------------
# Swatches: (Lacuna preview hex, material zone, luminous-sac weight)

SWATCH = {
    'shell': ('2f5d59', 'shell', 0.), 'shell_hi': ('3d736c', 'shell', 0.), 'shell_lo': ('254846', 'shell', 0.),
    'under': ('1b3236', 'shell', 0.), 'socket': ('16282b', 'shell', 0.),
    'lip': ('a8875a', 'trim', 0.), 'lip_lo': ('7d6645', 'trim', 0.),
    'sinew': ('6e3049', 'flesh', 0.), 'sinew_hi': ('8a4460', 'flesh', 0.), 'sinew_lo': ('4c2337', 'flesh', 0.),
    'membrane': ('3a2030', 'membrane', 0.), 'membrane_hi': ('4c2a3e', 'membrane', 0.),
    'ivory': ('e4d3ae', 'ivory', 0.), 'ivory_mid': ('c9b48c', 'ivory', 0.), 'ivory_root': ('8d7a5c', 'ivory', 0.),
    'eye': ('ffb648', 'glow', 0.),
    'sac': ('7a3fa6', 'membrane', 1.), 'sac_hi': ('9a5cc4', 'membrane', 1.), 'sac_lo': ('5a2c80', 'membrane', 1.),
}

# Bake palette (sRGB hex). Albedo is later multiplied by cavity and contact occlusion.
PALETTE = {
    'shell': '2d5650', 'shell_hi': '4a8073', 'edge': 'b09a6c', 'trim': '8f6a35', 'trim_hi': 'dcae62',
    'flesh': '702c4b', 'flesh_lo': '431a30', 'flesh_hi': 'a04d6e', 'membrane': '3a1b30',
    'ivory': 'ecdfbf', 'ivory_root': '80694b', 'glow': 'ff7c16', 'glow_hi': 'ffcb66',
    'sac': '913664', 'sac_lo': '4b1b50', 'vein': '270c26', 'vein_glow': 'c16938', 'sac_glow': '7a3335',
}

TILE = 1.65  # loft UV unit at unit 1: one relief tile spans this many authoring units
# zone: (relief map, tiles around (integer keeps mirrored loft seams closed), tiles along,
#        amplitude per unit deviation at unit 1, fraction carried by voxel geometry)
RELIEF = {
    'shell': ('chitin-carapace', 1, 1., .0012, .35),
    'flesh': ('sinew-muscle', 1, 1., .0013, .36),
    'membrane': ('biomembrane-veins', 1, 1., .00075, .35),
    'sac': ('biomembrane-veins', 1, 1., .0012, .38),
    'ivory': ('chitin-carapace', 2, 2., .0010, 0.),
}
LOOK = {'unit': 1., 'work': ARTIFACTS}


# --------------------------------------------------------------------------
# Recording builder

class Arachnid(S.recording(Animal)):
    """Recording Lacuna animal with swatches, rank scopes and per-part bake hints."""

    def __init__(self, skeleton=None, rank='elite', unit=1.):
        super().__init__(skeleton, rank)
        self.unit = unit
        self.resolution = 1  # authored column counts are final
        self.scope = 'both'  # 'both' | 'base' | 'elite'
        self.texel = 1.      # relative atlas density of the next parts
        self.thin = False    # subdivide only: voxels would eat blades, tips and teeth
        self.info = []
        self.v5_lumen = []

    def rings(self, rows, color, weights=None, *, outward=None):
        p0, f0, part = len(self.points), len(self.faces), self._part
        picked = []

        def paint(i, j):
            name = color(i, j) if callable(color) else color
            code, role, lumen = SWATCH.get(name, (name, self.role, 0.))
            picked.append((role, lumen))
            return code

        super().rings(rows, paint, weights, outward=outward)
        count = len(self.points) - p0
        self.v5_role[-count:] = [role for role, _ in picked]
        self.v5_lumen.extend(lumen for _, lumen in picked)
        if any(self.v5_lumen[p0:]):
            # Sac optics follow the anatomy continuously as the rig deforms.
            # The column-zero repeat closes the circumferential seam.
            cols = count // len(rows)
            for i in range(len(rows)):
                for j in range(cols):
                    idx = p0 + i*cols + j
                    self.v5_uv[idx] = (i/(len(rows)-1), j/cols)
                    self.v5_wrap[idx] = 1. if j == 0 else None
        self.info.append({'part': part, 'scope': self.scope, 'tiles': self.v5_wrap[p0], 'texel': self.texel,
                          'thin': self.thin, 'span': (p0, len(self.points), f0, len(self.faces))})

    @contextmanager
    def only(self, scope):
        old, self.scope = self.scope, scope
        try:
            yield
        finally:
            self.scope = old

    @contextmanager
    def using(self, **state):
        old = {k: getattr(self, k) for k in state}
        for k, v in state.items():
            setattr(self, k, v)
        try:
            yield
        finally:
            for k, v in old.items():
                setattr(self, k, v)

    def subset(self, scopes):
        """A builder holding only the parts whose scope is in ``scopes`` (part ids are kept)."""
        out = type(self)(self.sk, self.rank, self.unit)
        for info in self.info:
            if info['scope'] not in scopes:
                continue
            p0, p1, f0, f1 = info['span']
            shift = len(out.points) - p0
            for name in ('points', 'colors', 'weights', 'finishes', 'region', 'v5_uv', 'v5_wrap', 'v5_role', 'v5_lumen'):
                getattr(out, name).extend(getattr(self, name)[p0:p1])
            first = len(out.faces)
            out.faces.extend(tuple(i + shift for i in face) for face in self.faces[f0:f1])
            out.v5_face_part.extend(self.v5_face_part[f0:f1])
            out.info.append({**info, 'span': (p0 + shift, p1 + shift, first, len(out.faces))})
        return out

    def object(self, name):
        obj = super().object(name)
        attr = obj.data.color_attributes['Zone2']
        data = np.empty(len(self.points) * 4, np.float32)
        attr.data.foreach_get('color', data)
        data = data.reshape(-1, 4)
        data[:, 2] = self.v5_lumen
        attr.data.foreach_set('color', data.ravel())
        return obj


# --------------------------------------------------------------------------
# Anatomy builders

def frame(axis, hint=(0, 0, 1)):
    """Right-handed section frame: (axis, up, side) with ``up`` the hint made normal to the axis."""
    axis = V(axis).normalized()
    up = V(hint) - axis * V(hint).dot(axis)
    if up.length < 1e-3:
        alt = V((1, 0, 0)) if abs(axis.x) < .9 else V((0, 1, 0))
        up = alt - axis * alt.dot(axis)
    up.normalize()
    return axis, up, axis.cross(up)


def loft(m, points, radii, paint, *, weights=None, n=10, guide=(0, 0, 1), lobes=0, depth=.08, phase=0., power=1.):
    """Sweep an elliptical or lobed section; ``radii`` are (along guide, across) half sizes."""
    pts = [V(p) for p in points]
    rows = []
    for i, (p, (ru, rv)) in enumerate(zip(pts, radii)):
        _axis, u, v = frame(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)], guide)
        row = []
        for j in range(n):
            a = tau * j / n
            x, y = cos(a), sin(a)
            if power != 1:
                x, y = (1 if x > 0 else -1) * abs(x) ** power, (1 if y > 0 else -1) * abs(y) ** power
            k = 1 + depth * cos(lobes * a + phase) if lobes else 1
            row.append(p + u * (ru * x * k) + v * (rv * y * k))
        rows.append(row)
    m.rings(rows, paint, weights)


def fibres(n, lobes=4, phase=0.):
    """Paint for a lobed muscle: bright bundle crests, dark furrows."""
    def paint(_i, j):
        c = cos(lobes * tau * j / n + phase)
        return 'sinew_hi' if c > .45 else 'sinew_lo' if c < -.45 else 'sinew'
    return paint


def muscle(m, bone, a, b, r, *, guide=(1, 0, 0), bow=(0, 0, 0), n=12, lobes=4, depth=.09, flat=.9, weights=None,
           ends=(.60, .66), phase=0.):
    """Exposed striated belly between two joints: four bundles, swollen proximally, never a capsule."""
    a, b, bow = V(a), V(b), V(bow)
    ts = (-.06, .10, .30, .56, .82, 1.05)
    scale = (ends[0], .96, 1.15, 1.02, .82, ends[1])
    pts = [a.lerp(b, t) + bow * sin(pi * min(1., max(0., t))) for t in ts]
    m.skin(bone, 1)
    loft(m, pts, [(r * s, r * s * flat) for s in scale], fibres(n, lobes, phase), weights=weights, n=n, guide=guide,
         lobes=lobes, depth=depth, phase=phase)


GREAVE = [(-.06, .60, 'under'), (.03, .88, 'shell_lo'), (.16, 1.0, 'shell'), (.40, 1.05, 'shell_hi'), (.66, .93, 'shell'),
          (.82, .86, 'shell_lo'), (.91, 1.0, 'shell'), (.96, 1.13, 'lip'), (.995, 1.10, 'lip'), (1.0, .82, 'under')]


def greave(m, bone, a, b, r0, r1, *, up=(0, 0, 1), keel=.34, flat=.82, inner=.7, flare=1., n=10, rows=None,
           weights=None):
    """Keeled limb armour: tucked head, V-ridged belly, waist, flared cuff with a rolled bronze lip."""
    a, b = V(a), V(b)
    axis, up, side = frame(b - a, up)
    span = (b - a).length
    profile = rows or GREAVE
    grid = []
    for t, scale, _kind in profile:
        r = (r0 + (r1 - r0) * min(1., max(0., t))) * scale * (flare if t > .88 else 1.)
        c = a + axis * (span * t)
        row = []
        for j in range(n):
            th = tau * j / n
            x, y = sin(th), cos(th)
            ridge = keel * max(0., 1 - min(th, tau - th) / 1.2)
            row.append(c + up * (r * ((y if y > 0 else y * inner) + ridge)) + side * (r * flat * x))
        grid.append(row)
    m.skin(bone)
    m.rings(grid, lambda i, j: profile[i][2], weights)


_KIND = {'under': 'under', 'lip': 'lip', 'groove': 'shell_lo', 'shell': 'shell'}


def shield(m, bone, center, length, width, height, *, along=(1, 0, 0), normal=(0, 0, 1), rake=.25, cut=.05,
           keel=.34, lip=.07, n=16, detail=1, weights=None, paint=None):
    """The kit's V-keeled rolled-lip tergite in an explicit frame. Returns the keel apex."""
    along = V(along).normalized()
    normal = V(normal) - along * V(normal).dot(along)
    normal.normalize()
    yaw, pitch = atan2(along.y, along.x), asin(max(-1., min(1., along.z)))
    out = V((-sin(yaw), cos(yaw), 0))
    up = along.cross(out)
    roll = atan2(-normal.dot(out), normal.dot(up))
    rows, kinds, (origin, ax, side) = S.shell_rows(center, length, width, height, yaw=yaw, pitch=pitch, roll=roll,
                                                   rake=rake, cut=cut, keel=keel, lip=lip, n=n)
    keep = [0, 2, 3, 4, 5, 6, 8, 10, 11] if detail else [0, 2, 3, 4, 5, 7, 9, 11]
    rows, kinds = [rows[i] for i in keep], [kinds[i] for i in keep]

    def default(i, _j):
        kind = _KIND[kinds[i]]
        return 'shell_hi' if kind == 'shell' and i == len(rows) - 3 else kind

    m.skin(bone)
    m.planar(origin, ax, side)
    m.rings(rows, paint or default, weights, outward=(len(rows) - 3, 0, ax.cross(side)))
    m._planar = None
    return V(center) + ax.cross(side) * (height * (1 + keel * .9))


def scythe(m, bone, root, tip, edge, *, width, thick, belly=.16, teeth=5, tooth=.07, span=(.14, .62)):
    """Razor scythe: thick ridged spine, ground bevels, a concave cutting edge with raking teeth."""
    root, tip = V(root), V(tip)
    d = tip - root
    reach = d.length
    d.normalize()
    e = V(edge) - d * V(edge).dot(d)
    e.normalize()
    nrm = d.cross(e)
    ts = (0., .07, .18, .31, .45, .58, .70, .81, .90, .96, 1.)
    section = ((1., 0.), (.34, .50), (-.52, 1.), (-1., .52), (-1., -.52), (-.52, -1.), (.34, -.50))

    def centre(t):
        return root.lerp(tip, t) - e * (belly * reach * sin(pi * t ** .9))

    def breadth(t):
        return width * ((.78 + .22 * min(1., t / .2)) * (1 - t ** 2.2) ** .8 + .02)

    rows = []
    for t in ts:
        c, w, k = centre(t), breadth(t) * .5, thick * (1 - .78 * t ** 1.5) + thick * .03
        rows.append([c + e * (s * w) + nrm * (q * k) for s, q in section])

    def paint(i, j):
        if i == 0:
            return 'ivory_root'
        if j in (0, 1, 6):
            return 'ivory'
        return 'ivory_root' if i < 2 else 'ivory_mid'

    m.skin(bone, 2)
    with m.using(thin=True):
        m.rings(rows, paint)
        for k in range(teeth):
            t = span[0] + (span[1] - span[0]) * k / max(1, teeth - 1)
            size = tooth * (1 - .45 * k / max(1, teeth - 1))
            p = centre(t) + e * (breadth(t) * .5 - size * .12)
            m.tusk(bone, [p - e * size * .3, p + e * size * .55 + d * size * .35, p + e * size + d * size * .85],
                   size * .2, n=6, flat=1.9)
    return centre(1.), e, nrm


def eye(m, bone, p, direction, r):
    """Photophore dome in a dark chitin socket with a bronze rim."""
    p, d = V(p), V(direction).normalized()
    m.skin(bone)
    loft(m, [p - d * r * .9, p - d * r * .15, p + d * r * .28], [(r * 1.05,) * 2, (r * 1.45,) * 2, (r * 1.16,) * 2],
         lambda i, j: 'lip_lo' if i == 2 else 'socket', n=8, guide=(0, 0, 1))
    m.skin(bone, 3)
    loft(m, [p - d * r * .3, p + d * r * .2, p + d * r * .6, p + d * r * .82],
         [(r,) * 2, (r * .97,) * 2, (r * .62,) * 2, (r * .14,) * 2], 'eye', n=8, guide=(0, 0, 1))


# --------------------------------------------------------------------------
# Sculpted high source

_FIELDS = {}


def fields(name):
    """(full, low-band) normalised relief; the low band is what the voxel mesh displaces."""
    if name not in _FIELDS:
        full = S.relief(name)
        low = full.copy()
        for _ in range(3):
            low = (np.roll(low, 5, 0) + np.roll(low, -5, 0) + np.roll(low, 5, 1) + np.roll(low, -5, 1) + low) / 5
        _FIELDS[name] = (full, low.astype(np.float32))
    return _FIELDS[name]


def relief_image(name):
    """Float image of the full relief field, encoded as ``value / 8 + .5`` for the bake shader."""
    key = f'v5-relief-{name}'
    image = bpy.data.images.get(key)
    if image:
        return image
    path = Path(LOOK['work']) / 'relief' / f'{name}.exr'
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        full, _low = fields(name)
        h, w = full.shape
        px = np.ones((h, w, 4), np.float32)
        px[..., :3] = (np.clip(full, -4, 4) / 8 + .5)[..., None]
        source = bpy.data.images.new(key + '-source', w, h, alpha=False, float_buffer=True, is_data=True)
        source.pixels.foreach_set(px.ravel())
        source.filepath_raw = str(path)
        source.file_format = 'OPEN_EXR'
        source.save()
        bpy.data.images.remove(source)
    image = bpy.data.images.load(str(path))
    image.name = key
    image.colorspace_settings.name = 'Non-Color'
    return image


def _barycentric(tri, p):
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = d00 * d11 - d01 * d01
    safe = np.where(np.abs(den) < 1e-14, 1., den)
    v = np.where(np.abs(den) < 1e-14, 0., (d11 * d20 - d01 * d21) / safe)
    w = np.where(np.abs(den) < 1e-14, 0., (d00 * d21 - d01 * d20) / safe)
    return np.clip(np.stack([1 - v - w, v, w], 1), 0, 1)


def sculpt_high(low, m, *, target_tris=300_000, seed=0):
    """Voxel-sculpted, relief-displaced bake source of a recorded low skin.

    Every part is subdivided and OpenVDB-remeshed on its own, as in the kit. Parts
    marked ``thin`` (blades, teeth, talons) and parts thinner than the voxel are
    subdivided only, so they keep their edges and the bake rays never miss them.
    Zones and loft UV are then resampled from the part's own cage.
    """
    mesh = low.data
    unit = m.unit
    co, totals, loops = S._mesh_arrays(mesh)
    starts = np.concatenate([[0], np.cumsum(totals)[:-1]]).astype(np.int64)
    parts = np.empty(len(mesh.polygons), np.int32)
    mesh.attributes['v5_part'].data.foreach_get('value', parts)
    loft_uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers['Loft'].data.foreach_get('uv', loft_uv)
    loft_uv = loft_uv.reshape(-1, 2)
    zone, zone2 = S._point_colors(mesh, 'Zone'), S._point_colors(mesh, 'Zone2')
    hints = {i['part']: i for i in m.info}
    voxel = sqrt(2 * S.surface_area(low) / target_tris)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    out = {k: [] for k in ('co', 'tot', 'loops', 'part', 'uv', 'luv', 'zone', 'zone2')}
    offset = 0
    voxel_tris = 0
    for part in np.unique(parts):
        hint = hints[int(part)]
        polys = np.nonzero(parts == part)[0]
        loop_ids = np.concatenate([np.arange(starts[p], starts[p] + totals[p]) for p in polys])
        used, remap = np.unique(loops[loop_ids], return_inverse=True)
        cage = co[used]
        sub = S._mesh_from_arrays('v5-part', cage, totals[polys], remap)
        tmp = bpy.data.objects.new('v5-part', sub)
        bpy.context.collection.objects.link(tmp)
        extent = np.sort(cage.max(0) - cage.min(0))
        size = max(voxel * .3, min(voxel, float(extent[1]) / 5))
        solid = not hint['thin'] and extent[0] > size * 3.2
        subsurf = tmp.modifiers.new('smooth', 'SUBSURF')
        subsurf.levels = subsurf.render_levels = (1 if size >= voxel * .6 else 2) if solid else 3 if len(cage) < 400 else 2
        if solid:
            remesh = tmp.modifiers.new('voxel', 'REMESH')
            remesh.mode = 'VOXEL'
            remesh.voxel_size = size
            remesh.adaptivity = 0
            remesh.use_smooth_shade = True
        depsgraph.update()
        evaluated = tmp.evaluated_get(depsgraph)
        ev = evaluated.to_mesh()
        pc, pt, pl = S._mesh_arrays(ev)
        if len(pt) == 0:
            evaluated.to_mesh_clear()
            solid = False
            tmp.modifiers.remove(tmp.modifiers['voxel'])
            depsgraph.update()
            evaluated = tmp.evaluated_get(depsgraph)
            ev = evaluated.to_mesh()
            pc, pt, pl = S._mesh_arrays(ev)
        evaluated.to_mesh_clear()
        bpy.data.objects.remove(tmp)
        bpy.data.meshes.remove(sub)

        if solid:
            voxel_tris += int((pt-2).sum())

        # Resample this part's own cage: fan triangles with per-corner loft UV.
        tri_v, tri_uv, cursor = [], [], 0
        for p in polys:
            k = int(totals[p])
            ring, corner = remap[cursor:cursor + k], loft_uv[starts[p]:starts[p] + k]
            for i in range(1, k - 1):
                tri_v.append((ring[0], ring[i], ring[i + 1]))
                tri_uv.append((corner[0], corner[i], corner[i + 1]))
            cursor += k
        tri_v, tri_uv = np.asarray(tri_v, np.int64), np.asarray(tri_uv, np.float32)
        tree = BVHTree.FromPolygons([tuple(p) for p in cage], [tuple(int(i) for i in t) for t in tri_v], all_triangles=True)
        near, which = np.empty((len(pc), 3), np.float32), np.empty(len(pc), np.int64)
        for i, p in enumerate(pc.tolist()):
            location, _normal, index, _distance = tree.find_nearest(p)
            near[i], which[i] = location, index
        bary = _barycentric(cage[tri_v[which]], near)[..., None]
        uv = (tri_uv[which] * bary).sum(1)
        luv = uv[pl]
        tiles = hint['tiles']
        if tiles:  # faces straddling the loft seam must not interpolate back across the tile range
            first = np.concatenate([[0], np.cumsum(pt)[:-1]])
            spread = np.maximum.reduceat(luv[:, 1], first) - np.minimum.reduceat(luv[:, 1], first)
            wrap = np.repeat(spread > tiles / 2, pt) & (luv[:, 1] < tiles / 2)
            luv[wrap, 1] += tiles
        out['co'].append(pc)
        out['tot'].append(pt)
        out['loops'].append(pl + offset)
        out['part'].append(np.full(len(pt), part, np.int32))
        out['uv'].append(uv)
        out['luv'].append(luv)
        out['zone'].append((zone[used][tri_v[which]] * bary).sum(1))
        out['zone2'].append((zone2[used][tri_v[which]] * bary).sum(1))
        offset += len(pc)
    points, counts = np.concatenate(out['co']), np.concatenate(out['tot'])
    high_mesh = S._mesh_from_arrays(low.name + '-high', points, counts, np.concatenate(out['loops']))
    high = bpy.data.objects.new(high_mesh.name, high_mesh)
    bpy.context.collection.objects.link(high)
    high.matrix_world = low.matrix_world
    high["voxelTriangles"] = voxel_tris
    high_mesh.attributes.new('v5_part', 'INT', 'FACE').data.foreach_set('value', np.concatenate(out['part']))
    high_mesh.polygons.foreach_set('use_smooth', np.ones(len(counts), bool))
    high_mesh.uv_layers.new(name='Loft').data.foreach_set('uv', np.concatenate(out['luv']).astype(np.float32).ravel())
    z1, z2 = np.concatenate(out['zone']).astype(np.float32), np.concatenate(out['zone2']).astype(np.float32)
    for name, data in (('Zone', z1), ('Zone2', z2)):
        high_mesh.color_attributes.new(name=name, type='FLOAT_COLOR', domain='POINT').data.foreach_set('color', data.ravel())

    # Band-limited relief: only what the voxel spacing can carry; the bake shader bumps the rest.
    uv = np.concatenate(out['uv'])
    weights = {'trim': z1[:, 0], 'flesh': z1[:, 1], 'ivory': z1[:, 2], 'glow': z1[:, 3]}
    membrane = z2[:, 0] * (1 - z1[:, 2])
    weights['flesh'] = weights['flesh'] * (1 - membrane)
    weights['sac'], weights['membrane'] = membrane * z2[:, 2], membrane * (1 - z2[:, 2])
    weights['shell'] = np.clip(1 - sum(weights.values()), 0, 1)
    rng = np.random.default_rng(seed)
    height = np.zeros(len(points), np.float32)
    for name, w in weights.items():
        if name not in RELIEF or not w.any():
            continue
        relief, around, along, amp, carried = RELIEF[name]
        if amp * carried:
            height += w * (amp * carried * unit) * S.sample_mirror(fields(relief)[1], uv[:, 1] * around, uv[:, 0] * along)
    height += rng.normal(0, .000035 * unit, len(points)).astype(np.float32)
    normals = np.empty(len(points) * 3, np.float32)
    high_mesh.vertex_normals.foreach_get('vector', normals)
    high_mesh.vertices.foreach_set('co', (points + normals.reshape(-1, 3) * height[:, None]).astype(np.float32).ravel())
    high_mesh.update()
    print(f'V5 high {high.name}: {int((counts - 2).sum())} tris, voxel {voxel:.4f}', flush=True)
    return high


# --------------------------------------------------------------------------
# Bake look

def zone_material(name, palette, mode):
    """Bake shader on the high source. ``mode``: normal (bump BSDF), albedo, orm or emissive (EMIT)."""
    key = f'{name}-{mode}'
    mat = bpy.data.materials.get(key) or bpy.data.materials.new(key)
    mat.use_nodes = True
    g = B._Graph(mat)
    unit = LOOK['unit']
    p = {k: B.hexrgb(v) for k, v in palette.items()}
    zone = g.node('ShaderNodeAttribute', attribute_name='Zone')
    zone2 = g.node('ShaderNodeAttribute', attribute_name='Zone2')
    sep = g.node('ShaderNodeSeparateColor')
    g.link(zone.outputs['Color'], sep.inputs[0])
    sep2 = g.node('ShaderNodeSeparateColor')
    g.link(zone2.outputs['Color'], sep2.inputs[0])
    trim, flesh, ivory, glow = sep.outputs['Red'], sep.outputs['Green'], sep.outputs['Blue'], zone.outputs['Alpha']
    value = g.math('MULTIPLY', sep2.outputs['Green'], 2.)
    membrane = g.math('MULTIPLY', sep2.outputs['Red'], g.math('SUBTRACT', 1., ivory, clamp=True))
    sac = g.math('MULTIPLY', membrane, sep2.outputs['Blue'])

    def layer(shell_v, trim_v, flesh_v, membrane_v, sac_v, ivory_v, glow_v, color):
        out = g.mix(shell_v, trim_v, trim, color)
        out = g.mix(out, flesh_v, flesh, color)
        out = g.mix(out, membrane_v, membrane, color)
        out = g.mix(out, sac_v, sac, color)
        out = g.mix(out, ivory_v, ivory, color)
        return g.mix(out, glow_v, glow, color)

    loft_uv = g.node('ShaderNodeUVMap', uv_map='Loft')
    split = g.node('ShaderNodeSeparateXYZ')
    g.link(loft_uv.outputs['UV'], split.inputs[0])

    def relief(zone_name):
        """Relief height of a zone in deviations: fibres and keels run along the loft."""
        image, around, along, _amp, _carried = RELIEF[zone_name]
        coords = g.node('ShaderNodeCombineXYZ')
        g.link(g.math('MULTIPLY', split.outputs['Y'], float(around)), coords.inputs['X'])
        g.link(g.math('MULTIPLY', split.outputs['X'], float(along)), coords.inputs['Y'])
        tex = g.node('ShaderNodeTexImage', image=relief_image(image), extension='MIRROR', interpolation='Cubic')
        g.link(coords.outputs[0], tex.inputs['Vector'])
        return g.math('MULTIPLY', g.math('SUBTRACT', tex.outputs['Color'], .5), 8.)

    h = {k: relief(k) for k in RELIEF}
    amp = {k: RELIEF[k][3] * unit for k in RELIEF}
    space = g.node('ShaderNodeTexCoord').outputs['Object']

    def noise(scale, detail):
        tex = g.node('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = scale / unit
        tex.inputs['Detail'].default_value = detail
        g.link(space, tex.inputs['Vector'])
        return tex.outputs['Fac']

    broad, pores = noise(7., 6.), noise(120., 3.)
    mottle = g.ramp(broad, .32, .68)

    if mode == 'normal':
        height = layer(g.math('MULTIPLY', h['shell'], amp['shell']), 0., g.math('MULTIPLY', h['flesh'], amp['flesh']),
                       g.math('MULTIPLY', h['membrane'], amp['membrane']), g.math('MULTIPLY', h['sac'], amp['sac']),
                       g.math('MULTIPLY', h['ivory'], amp['ivory']), 0., False)
        height = g.math('ADD', height, g.math('MULTIPLY', g.math('SUBTRACT', pores, .5), .0002 * unit))
        bump = g.node('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .27
        bump.inputs['Distance'].default_value = 1.
        g.link(height, bump.inputs['Height'])
        bsdf = g.node('ShaderNodeBsdfDiffuse')
        g.link(bump.outputs['Normal'], bsdf.inputs['Normal'])
        out = g.node('ShaderNodeOutputMaterial')
        g.link(bsdf.outputs[0], out.inputs['Surface'])
        return mat

    geo = g.node('ShaderNodeNewGeometry')
    edge = g.ramp(geo.outputs['Pointiness'], .515, .575)
    chips = g.math('MULTIPLY', edge, g.ramp(noise(44., 4.), .40, .55), clamp=True)
    ao_node = g.node('ShaderNodeAmbientOcclusion', samples=16, only_local=True)
    ao_node.inputs['Distance'].default_value = .045 * unit
    ao = ao_node.outputs['AO']
    groove = g.ramp(h['shell'], -1.5, .2)      # 0 in cracks and between growth plates
    fibre = g.ramp(h['flesh'], -1.1, 1.3)      # 1 on bundle crests
    fold = g.ramp(h['membrane'], -1., 1.5)
    vessel_soft = g.ramp(h['sac'], .1, 2.2)
    line = g.ramp(h['ivory'], -1.2, .6)
    blotch = g.ramp(noise(3.2, 3.), .3, .72)

    capillaries = g.node('ShaderNodeTexImage', image=chamber_map(), extension='REPEAT')
    g.link(loft_uv.outputs['UV'], capillaries.inputs['Vector'])
    wall = g.node('ShaderNodeSeparateColor')
    g.link(capillaries.outputs['Color'], wall.inputs[0])
    vessel = wall.outputs['Red']
    core = wall.outputs['Green']
    transmission = g.math('SUBTRACT', 1., vessel)
    if mode == 'albedo':
        shell = g.scale(g.mix(p['shell'], p['shell_hi'], mottle), g.math('MINIMUM', value, 1.25))
        shell = g.scale(shell, g.mix(.82, 1., groove, color=False))
        shell = g.mix(shell, p['edge'], g.math('MULTIPLY', chips, .35))
        trim_c = g.mix(g.mix(p['trim'], p['trim_hi'], g.math('MULTIPLY', mottle, .35)), p['trim_hi'], edge)
        flesh_c = g.scale(g.mix(p['flesh'], p['flesh_hi'], fibre), g.math('MINIMUM', value, 1.3))
        membrane_c = g.scale(g.rgb(p['membrane']), g.mix(.7, 1.15, fold, color=False))
        sac_c = g.mix(p['sac_lo'], p['sac'], g.mix(mottle, core, .58, color=False))
        sac_c = g.mix(sac_c, p['vein'], vessel)
        ivory_c = g.mix(p['ivory_root'], p['ivory'], g.ramp(value, .55, 1.05))
        ivory_c = g.scale(g.mix(ivory_c, p['ivory'], edge), g.mix(.82, 1., line, color=False))
        color = layer(shell, trim_c, flesh_c, membrane_c, sac_c, ivory_c, p['glow'], True)
        color = g.scale(color, g.mix(.5, 1., ao, color=False))
    elif mode == 'orm':
        shell_r = g.mix(g.mix(.25, .35, mottle, color=False), .21, chips, color=False)
        shell_r = g.math('ADD', shell_r, g.math('MULTIPLY', g.math('SUBTRACT', 1., groove), .24))
        rough = layer(shell_r, g.mix(.34, .22, edge, color=False), g.mix(.82, .66, fibre, color=False),
                      g.mix(.6, .48, fold, color=False), g.mix(.15, .30, vessel_soft, color=False),
                      g.mix(.44, .30, edge, color=False), .2, False)
        rough = g.math('ADD', rough, g.math('MULTIPLY', g.math('SUBTRACT', 1., ao), .12), clamp=True)
        metal = layer(0., g.mix(.62, .92, edge, color=False), 0., 0., 0., 0., 0., False)
        cavity = layer(g.mix(.55, 1., groove, color=False), 1., g.mix(.55, 1., fibre, color=False),
                       g.mix(.7, 1., fold, color=False), 1., g.mix(.8, 1., line, color=False), 1., False)
        comb = g.node('ShaderNodeCombineColor')
        g.link(g.math('MULTIPLY', ao, cavity), comb.inputs['Red'])
        g.link(rough, comb.inputs['Green'])
        g.link(metal, comb.inputs['Blue'])
        color = comb.outputs[0]
    elif mode == 'emissive':
        hot = g.mix(p['glow'], p['glow_hi'], g.ramp(broad, .45, .7))
        lantern = g.scale(hot, g.math('MULTIPLY', glow, g.mix(.35, 1., ao, color=False)))
        vessels = g.math('MULTIPLY', transmission, g.math('MULTIPLY', core, core))
        lumen = g.scale(g.mix(p['sac_glow'], p['vein_glow'], core), g.math('MULTIPLY', sac, vessels))
        add = g.node('ShaderNodeVectorMath', operation='ADD')
        g.link(lantern, add.inputs[0])
        g.link(lumen, add.inputs[1])
        color = add.outputs[0]
    else:
        raise ValueError(mode)
    emit = g.node('ShaderNodeEmission')
    g.link(color, emit.inputs['Color'])
    emit.inputs['Strength'].default_value = 1.
    out = g.node('ShaderNodeOutputMaterial')
    g.link(emit.outputs[0], out.inputs['Surface'])
    return mat


def weight_atlas(objects, m, *, margin=.003, cap=.3):
    """Rescale islands by part weight, shrink the hidden loft caps, then repack the shared atlas."""
    texel = {i['part']: i['texel'] for i in m.info}
    for o in objects:
        mesh = o.data
        count = len(mesh.polygons)
        parts = np.empty(count, np.int32)
        mesh.attributes['v5_part'].data.foreach_get('value', parts)
        totals = np.empty(count, np.int32)
        mesh.polygons.foreach_get('loop_total', totals)
        starts = np.concatenate([[0], np.cumsum(totals)[:-1]])
        layer = mesh.uv_layers['Atlas']
        uv = np.empty(len(mesh.loops) * 2, np.float32)
        layer.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        caps = totals > 4
        face_of_loop = np.repeat(np.arange(count), totals)
        for part in np.unique(parts):
            sel = ((parts == part) & ~caps)[face_of_loop]
            if sel.any():
                c = uv[sel].mean(0)
                uv[sel] = c + (uv[sel] - c) * texel[int(part)]
        for f in np.nonzero(caps)[0]:
            sl = slice(starts[f], starts[f] + totals[f])
            c = uv[sl].mean(0)
            uv[sl] = c + (uv[sl] - c) * (cap * texel[int(parts[f])])
        layer.data.foreach_set('uv', uv.ravel())
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=margin, margin_method='FRACTION', shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def _read_png(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    bpy.data.images.remove(image)
    return px.reshape(h, w, 4)[..., :3].copy()


def _dilate(px, ok, rounds):
    px, ok = px.copy(), ok.copy()
    for _ in range(rounds):
        if ok.all():
            break
        total, count = np.zeros_like(px), np.zeros(ok.shape, np.float32)
        for axis in (0, 1):
            for step in (1, -1):
                total += np.roll(px * ok[..., None], step, axis)
                count += np.roll(ok, step, axis)
        grow = ~ok & (count > 0)
        px[grow] = total[grow] / count[grow][:, None]
        ok |= grow
    return px


def repair_maps(paths, *, rounds=20):
    """Fill bake-ray misses and pad island borders from their valid neighbours (all four maps).

    Albedo is never black on a hit, so black texels are misses or unused atlas.
    The baker's soften pass darkens one texel around a miss; that ring is refilled too.
    """
    base = _read_png(paths['basecolor'])
    valid = base.max(2) > 6 / 255
    core = valid.copy()
    for axis in (0, 1):
        for step in (1, -1):
            core &= np.roll(valid, step, axis)
    for kind, path in paths.items():
        px = base if kind == 'basecolor' else _read_png(path)
        k = core.shape[0] // px.shape[0]
        ok = core if k == 1 else core.reshape(px.shape[0], k, px.shape[1], k).all((1, 3))
        B.write_png(path, _dilate(px, ok, rounds), srgb=False)
    return float(1 - valid.mean())


def bake(pairs, palette, out, *, name, unit, sizes=None, samples=48, quality=(90, 92)):
    """Bake (low, high) pairs with this module's look: JPEG base/normal, PNG ORM/emissive."""
    LOOK['unit'] = unit
    B.zone_material = zone_material
    for low, high in pairs:
        high.data.materials.clear()
        high.data.materials.append(zone_material(f'{name}-{low.name}', palette, 'normal'))
    paths = B.bake_pbr([(low, high, palette) for low, high in pairs], out, name=name, sizes=sizes,
                       formats={k: 'png' for k in B.SIZES}, samples=samples, cage=.028 * unit, ray=.11 * unit,
                       contact_distance=.32 * unit)
    unused = repair_maps(paths)
    print(f'V5 atlas: {unused:.1%} texels unused or repaired', flush=True)
    paths['basecolor'] = B.encode_jpeg(paths['basecolor'], quality[0])
    paths['normal'] = B.encode_jpeg(paths['normal'], quality[1])
    return paths


# --------------------------------------------------------------------------
# Review renders and export helpers

def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


VIEWS = [('front', (7, -6, 4)), ('side', (0, -10, 1.2)), ('head-on', (10, -.6, 1.5)),
         ('rear', (-7, 6, 4)), ('top', (.01, 0, 10)), ('under', (6, -7, -3.5))]


def preview(objects, out, *, views=VIEWS, size=(760, 570), columns=3):
    """Workbench vertex-colour contact sheet of each low skin: silhouette and zones."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    shading = scene.display.shading
    shading.light = 'STUDIO'
    shading.color_type = 'VERTEX'
    shading.show_cavity = True
    shading.show_object_outline = False
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.film_transparent = False
    world = scene.world or bpy.data.worlds.new('v5-preview')
    scene.world = world
    world.color = (.035, .04, .05)
    cam = bpy.data.objects.new('v5-preview-cam', bpy.data.cameras.new('v5-preview-cam'))
    scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.clip_end = 2000
    scene.camera = cam
    out.mkdir(parents=True, exist_ok=True)
    meshes = [o for o in scene.objects if o.type == 'MESH']
    sheets = []
    for o in objects:
        for other in meshes:
            other.hide_render = other is not o
        co = np.array([o.matrix_world @ v.co for v in o.data.vertices])
        lo, hi = co.min(0), co.max(0)
        target, reach = V((lo + hi) / 2), float((hi - lo).max())
        tiles = []
        for _label, direction in views:
            cam.data.ortho_scale = reach * 1.12
            cam.location = target + V(direction).normalized() * reach * 6
            cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(out / '_view.png')
            bpy.ops.render.render(write_still=True)
            tiles.append(_read_png(out / '_view.png'))
        rows = [np.concatenate(tiles[i:i + columns], 1) for i in range(0, len(tiles), columns)]
        sheet = out / f'{o.name}.png'
        B.write_png(sheet, np.concatenate(rows[::-1], 0), srgb=False)
        sheets.append(sheet)
    (out / '_view.png').unlink(missing_ok=True)
    bpy.data.objects.remove(cam)
    return sheets


def part_loops(obj, view):
    """{part id: 'Atlas' UV corners} of an object created from ``view`` (a builder subset)."""
    mesh = obj.data
    totals = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get('loop_total', totals)
    ends = np.cumsum(totals)
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers['Atlas'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    table = {}
    for info in view.info:
        f0, f1 = info['span'][2:]
        table[info['part']] = uv[ends[f0] - totals[f0]:ends[f1 - 1]].copy()
    return table


def apply_part_loops(obj, view, table):
    mesh = obj.data
    totals = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get('loop_total', totals)
    ends = np.cumsum(totals)
    uv = np.zeros((len(mesh.loops), 2), np.float32)
    for info in view.info:
        f0, f1 = info['span'][2:]
        uv[ends[f0] - totals[f0]:ends[f1 - 1]] = table[info['part']]
    layer = mesh.uv_layers.get('Atlas') or mesh.uv_layers.new(name='Atlas')
    layer.data.foreach_set('uv', uv.ravel())


def strip_for_export(low):
    mesh = low.data
    for name in ('Finish', 'Loft'):
        if name in mesh.uv_layers:
            mesh.uv_layers.remove(mesh.uv_layers[name])
    mesh.uv_layers.active = mesh.uv_layers['Atlas']
    mesh.uv_layers['Atlas'].active_render = True
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    if 'v5_part' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['v5_part'])
    mesh.materials.clear()
    if 'k11_region' not in mesh.attributes:
        mesh.attributes.new('k11_region', 'FLOAT2', 'POINT')


COPYRIGHT = ('Original V5 geometry and finish MIT. Retained Unvanquished skeleton and legacy motion CC BY-SA. '
             'See public/asset-credits.html.')


def k11_main(*, family, asset, aspect, unit, sculpt, label, palette=None, target_tris=300_000):
    """Driver for a rank pair on a retained K11 skeleton contract.

    Stages: ``--preview`` (low skins, vertex-colour sheets), ``--draft`` (low skins
    packed with vertex colours for in-engine pose checks), ``--sculpt`` (high source
    and atlas into ``checkpoint.blend``), ``--bake`` (resume: maps, export, pack).
    No stage flag runs sculpt and bake in one process. ``--fast`` halves the maps.
    """
    started = time.time()
    palette = {**PALETTE, **(palette or {})}
    work = ARTIFACTS / asset
    work.mkdir(parents=True, exist_ok=True)
    LOOK.update(unit=unit, work=work)
    S.TILE = TILE * unit
    checkpoint = work / 'checkpoint.blend'
    base_name, elite_name, extra_name = f'k11-{family}-base', f'k11-{family}-elite', f'k11-{family}-elite-only'
    if flag('bake'):
        bpy.ops.wm.open_mainfile(filepath=str(checkpoint))
        arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    else:
        kit.reset_scene()
        arm = kit.load_contract(asset)
    volumes = json.loads((K11 / 'reference' / f'{asset}-volumes.json').read_text())['parts']
    m = Arachnid(kit.Skeleton(arm, 1, volumes), 'elite', unit)
    m.family = family
    sculpt(m)
    arm.hide_render = True
    base_view, extra_view, elite_view = m.subset({'both', 'base'}), m.subset({'elite'}), m.subset({'both', 'elite'})
    contract_glb = K11 / 'contracts' / f'{asset}.glb'
    extras = {'k11Aspect': aspect, 'k11Family': family, 'authoredActorFinish': True}

    def finish(lows, raw, material, images):
        export_creature(lows, raw, material, images, contract_glb, extras)
        doc, data = read_glb(raw)
        for parent, socket in json.loads((HERE / 'sockets.json').read_text())[asset]:
            joint = next(node for node in doc['nodes'] if node['name'] == parent)
            joint.setdefault('children', []).append(len(doc['nodes']))
            doc['nodes'].append(socket)
        doc['asset']['generator'] = 'Containment / V5 arachnids / Blender'
        doc['asset']['copyright'] = COPYRIGHT
        write_glb(doc, data, raw)
        return {} if flag('no-pack') else B.pack_actor_glb(raw, asset, stage=work / 'stage')

    if flag('preview') or flag('draft'):
        lows = [base_view.object(base_name), elite_view.object(elite_name)]
        print('V5 low skins', {o.name: triangles(o) for o in lows}, 'parts', len(m.info), flush=True)
        if flag('preview'):
            print('V5 preview', [str(p) for p in preview(lows, work / 'preview')], flush=True)
        if flag('draft'):
            draft = {'name': 'V5 draft zones', 'extras': {'authoredActorFinish': True},
                     'pbrMetallicRoughness': {'metallicFactor': 0., 'roughnessFactor': .55}}
            print('V5 draft', finish(lows, work / f'{asset}-draft.glb', draft, None), flush=True)
        return

    if flag('bake'):
        low, extra = bpy.data.objects[base_name], bpy.data.objects[extra_name]
        highs = [bpy.data.objects[base_name + '-high'], bpy.data.objects[extra_name + '-high']]
    else:
        low, extra = base_view.object(base_name), extra_view.object(extra_name)
        target = int(option('target-tris', target_tris))
        share = S.surface_area(extra) / (S.surface_area(low) + S.surface_area(extra))
        highs = [sculpt_high(low, m, target_tris=round(target * (1 - share)), seed=1),
                 sculpt_high(extra, m, target_tris=max(8000, round(target * share)), seed=2)]
        S.atlas_uv([low, extra], margin=.003)
        weight_atlas([low, extra], m)
        bpy.ops.wm.save_as_mainfile(filepath=str(checkpoint), compress=True)
        print(f'V5 sculpt stage {round(time.time() - started)} s', flush=True)
        if flag('sculpt'):
            return
    fast = flag('fast')
    paths = bake([(low, highs[0]), (extra, highs[1])], palette, work / 'maps', name=asset, unit=unit,
                 sizes={k: v // 2 for k, v in B.SIZES.items()} if fast else None, samples=16 if fast else 48)
    high_tris = {h.name: triangles(h) for h in highs}
    vdb_tris = {h.name: h.get('voxelTriangles') for h in highs}
    table = {**part_loops(low, base_view), **part_loops(extra, extra_view)}
    for h in highs:
        bpy.data.objects.remove(h)
    bpy.data.objects.remove(extra)
    elite = elite_view.object(elite_name)
    apply_part_loops(elite, elite_view, table)
    for o in (low, elite):
        strip_for_export(o)
    tris = {o.name: triangles(o) for o in (low, elite)}
    raw = work / f'{asset}-raw.glb'
    packed = finish([low, elite], raw, B.gltf_material(label, normal_scale=.62), B.map_order(paths))
    metrics = {'low_tris': tris, 'high_tris': high_tris, 'voxel_tris': vdb_tris, 'raw_bytes': raw.stat().st_size,
               'maps': {k: p.stat().st_size for k, p in paths.items()}, 'packed': packed,
               'sockets': [node['name'] for _, node in json.loads((HERE / 'sockets.json').read_text())[asset]], 'seconds': round(time.time() - started)}
    (work / 'metrics.json').write_text(json.dumps(metrics, indent=2) + '\n')
    print('V5 arachnid', json.dumps(metrics), flush=True)
