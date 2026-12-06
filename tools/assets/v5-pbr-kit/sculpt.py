"""V5 high-poly sculpting kit for Blender 5.3. Original MIT work.

The kit turns a ring-loft game surface (the Lacuna ``Surface``/``Animal`` API in
``tools/assets/actor-remodel/astra``) into a matched high-poly bake source:

1. ``recording(Base)`` wraps any ring-loft builder so every closed part records a
   part id, a texture parameterisation ("loft" UV) and a material zone.
2. Anatomy builders: V-keeled rolled-lip tergite shells, overlapping tergite
   series, articulated claws/digits, ribbed horns, spike crests, mandibles and
   vents. Every shell has a keel, a rolled bead lip and a tucked underside;
   there are no plain spheres, pancakes or woks.
3. ``build_high`` remeshes each part separately with OpenVDB voxels, transfers
   loft UV and zone colours, then displaces along the normal with the
   ``maps/*-relief.png`` height maps plus 3D fractal / Voronoi micro-sculpture.
   Parts stay separate so ``pbr_baker`` can explode them by ``v5_part``.
4. Production helpers for other pipelines: ``decimate_clean``, ``atlas_uv`` and
   ``transfer_weights`` (DataTransfer + Clean + Limit Total 4 with an envelope
   fallback).

Units are the creature contract's skeleton units unless stated otherwise.
"""
from math import atan2, cos, sin, sqrt, tau, pi
from pathlib import Path
import colorsys

import bpy
import numpy as np
from mathutils import Vector as V, noise
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
MAPS = HERE / 'maps'

# Zone weights live in two point colour attributes on the low and high meshes.
#   Zone  = (trim, flesh, ivory, glow)        shell = 1 - sum
#   Zone2 = (membrane, value / 2, 0, 1)
ZONES = ('shell', 'trim', 'flesh', 'ivory', 'glow', 'membrane')
TILE = 1.0  # loft UV unit: one relief tile per skeleton unit at multiplier 1


# --------------------------------------------------------------------------
# Part recording

def _srgb(linear):
    return tuple(c * 12.92 if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055 for c in linear)


def classify(linear, finish, region, role=None):
    """Zone and relative value of one Lacuna vertex colour.

    ``finish`` is the Lacuna finish slot (0 ceramic shell, 1 flexible tissue,
    2 ivory, 3 photophore); ``region`` the emissive ``_K11REGION`` mask.
    ``role`` forces a zone for builders that know better than the palette.
    """
    r, g, b = _srgb(linear)
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if role:
        zone = role
    elif finish == 3 or region > 0:
        zone = 'glow'
    elif finish == 2:
        zone = 'ivory'
    elif finish == 1:
        zone = 'membrane' if v < .36 else 'flesh'
    elif b > g + .02 and r > g + .04:
        zone = 'membrane' if v < .36 else 'flesh'
    elif r > b + .08 and r >= g:
        zone = 'ivory' if v > .74 else 'trim' if s > .2 and v > .33 else 'shell'
    else:
        zone = 'shell'
    reference = {'shell': .42, 'trim': .6, 'flesh': .42, 'membrane': .3, 'ivory': .84, 'glow': .9}[zone]
    return zone, min(1.4, max(.45, v / reference))


def recording(Base):
    """Return a subclass of a ring-loft builder that records parts for baking."""

    class Recorder(Base):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self.v5_face_part = []
            self.v5_uv = []       # per vertex (u, v)
            self.v5_wrap = []     # per vertex v used by the closing quad, or None
            self.v5_role = []     # per vertex forced zone or None
            self.role = None
            self._planar = None
            self._part = 0

        def rings(self, rows, color, weights=None, **kwargs):
            p0, f0 = len(self.points), len(self.faces)
            super().rings(rows, color, weights, **kwargs)
            points = self.points[p0:]
            nrows = len(rows)
            ncols = len(points) // nrows
            grid = [[V(points[i * ncols + j]) for j in range(ncols)] for i in range(nrows)]
            if self._planar:
                origin, ax, ay = self._planar
                for row in grid:
                    for p in row:
                        d = p - origin
                        self.v5_uv.append((d.dot(ax) / TILE, d.dot(ay) / TILE))
                        self.v5_wrap.append(None)
            else:
                perimeter = max(sum((row[(j + 1) % ncols] - row[j]).length for j in range(ncols)) for row in grid)
                tiles = 2 * max(1, round(perimeter / (2 * TILE)))
                along = [[0.0] * ncols]
                for i in range(1, nrows):
                    along.append([along[-1][j] + (grid[i][j] - grid[i - 1][j]).length for j in range(ncols)])
                for i in range(nrows):
                    for j in range(ncols):
                        self.v5_uv.append((along[i][j] / TILE, tiles * j / ncols))
                        self.v5_wrap.append(float(tiles) if j == 0 else None)
            self.v5_role.extend([self.role] * len(points))
            self.v5_face_part.extend([self._part] * (len(self.faces) - f0))
            self._part += 1

        def planar(self, origin, ax, ay):
            """Project the next part's relief from a plate frame instead of its loft."""
            self._planar = (V(origin), V(ax).normalized(), V(ay).normalized())

        def object(self, name):
            obj = super().object(name)
            attach_recording(self, obj)
            return obj

    Recorder.__name__ = 'V5' + Base.__name__
    return Recorder


def attach_recording(m, obj):
    """Write part ids, loft UV and zone colours recorded by ``recording``."""
    mesh = obj.data
    part = mesh.attributes.new('v5_part', 'INT', 'FACE')
    part.data.foreach_set('value', m.v5_face_part)
    loft = mesh.uv_layers.new(name='Loft')
    uv = np.zeros((len(mesh.loops), 2), np.float32)
    for poly in mesh.polygons:
        ids = list(poly.vertices)
        # The quad closing a loft ring joins column n-1 (v near the tile count)
        # to column 0 (v = 0); its column-0 corners take v = tile count instead.
        wraps = [m.v5_wrap[i] for i in ids if m.v5_wrap[i] is not None]
        closing = len(ids) == 4 and bool(wraps) and any(
            m.v5_wrap[i] is None and m.v5_uv[i][1] > wraps[0] / 2 for i in ids)
        for loop, vi in zip(poly.loop_indices, ids):
            u, v = m.v5_uv[vi]
            if closing and m.v5_wrap[vi] is not None:
                v = m.v5_wrap[vi]
            uv[loop] = (u, v)
    loft.data.foreach_set('uv', uv.ravel())
    zone = np.zeros((len(mesh.vertices), 4), np.float32)
    zone2 = np.zeros((len(mesh.vertices), 4), np.float32)
    zone2[:, 3] = 1
    regions = getattr(m, 'region', [0] * len(m.points))
    for i, (color, finish) in enumerate(zip(m.colors, m.finishes)):
        name, value = classify(color, finish, regions[i] if i < len(regions) else 0, m.v5_role[i])
        slot = {'trim': 0, 'flesh': 1, 'ivory': 2, 'glow': 3}.get(name)
        if slot is not None:
            zone[i, slot] = 1
        if name == 'membrane':
            zone2[i, 0] = 1
        zone2[i, 1] = value / 2
    for name, data in (('Zone', zone), ('Zone2', zone2)):
        attr = mesh.color_attributes.new(name=name, type='FLOAT_COLOR', domain='POINT')
        attr.data.foreach_set('color', data.ravel())
    mesh.color_attributes.active_color = mesh.color_attributes['Patina']


# --------------------------------------------------------------------------
# Anatomy builders (operate on a recording Lacuna Animal)

def shell_rows(center, length, width, height, *, yaw=0., pitch=0., roll=0., rake=.2,
               cut=.05, keel=.32, lip=.07, n=26):
    """Rows of a V-keeled tergite with a rolled bead lip and a tucked underside.

    Returns ``(rows, row_colors, frame)``. Row order: tucked underside, rolled
    lip (under-roll, bead crest, bead top), lip groove, then the convex V-roof
    to the keel apex. ``keel`` is the dorsal ridge height as a fraction of
    ``height``; ``lip`` the bead thickness as a fraction of ``width``.
    """
    ca, sa = cos(yaw), sin(yaw)
    along = V((ca * cos(pitch), sa * cos(pitch), sin(pitch)))
    out = V((-sa, ca, 0))
    up = along.cross(out)
    side, normal = out * cos(roll) + up * sin(roll), up * cos(roll) - out * sin(roll)
    # (outline scale, lift, colour) - lift is in units of height.
    profile = [(.72, -.34, 'under'), (.90, -.27, 'under'), (1 + lip * .55, -.19, 'lip'),
               (1 + lip, -.10, 'lip'), (1 + lip * .7, -.02, 'lip'), (.985, .01, 'groove'),
               (.955, .10, 'shell'), (.86, .30, 'shell'), (.70, .53, 'shell'), (.50, .74, 'shell'),
               (.28, .90, 'shell'), (.06, 1.0, 'shell')]
    rows = []
    for scale, lift, _ in profile:
        row = []
        for j in range(n):
            a = tau * j / n
            x, y = cos(a), sin(a)
            feather = 1 - cut * max(0, 1 - abs(x + .48) * 5)
            back = max(0, -x)
            u = length * (scale * (x - rake * back ** 5) + .17 * (1 - scale))
            v = width * y * scale * (1 - .12 * back) * feather
            # A V roof: the ridge is linear in |y| (not a crowned dome) and fades
            # into the lip so the bead stays level.
            roofed = max(0., lift)
            ridge = keel * (1 - abs(y)) ** 1.6 * roofed
            h = height * (lift - .22 * abs(y) * scale * roofed + .10 * x * scale + ridge)
            row.append(V(center) + along * u + side * v + normal * h)
        rows.append(row)
    return rows, [c for _, _, c in profile], (V(center), along, side)


def tergite(m, bone, center, length, width, height, *, palette=None, **shape):
    """One recorded V-keeled tergite. ``palette`` maps under/lip/groove/shell to hex."""
    palette = palette or {'under': '1d373e', 'lip': '9f825e', 'groove': '3a3a33', 'shell': '385e62'}
    rows, kinds, (origin, along, side) = shell_rows(center, length, width, height, **shape)
    m.skin(bone)
    m.planar(origin, along, side)
    m.rings(rows, lambda i, j: palette[kinds[i]], outward=(len(rows) - 3, 0, along.cross(side)))
    m._planar = None
    return rows


def tergite_series(m, path, *, widths, heights, length, bones, palette=None, overlap=.36,
                   keel=.34, n=26, lift_rear=.10, sink=.2):
    """Overlapping dorsal tergites along ``path`` (front to rear, 3D points).

    Each rear plate starts under the previous plate's rolled lip: front plates
    overlap rear ones, and every rear edge is lifted to shingle over the next.
    Returns the per-plate keel apex points for crests.
    """
    path = [V(p) for p in path]
    apexes = []
    for i, p in enumerate(path):
        nxt = path[min(i + 1, len(path) - 1)]
        prv = path[max(i - 1, 0)]
        d = prv - nxt
        pitch = atan2(d.z, max(1e-6, (d.x ** 2 + d.y ** 2) ** .5)) - lift_rear
        center = p - V((0, 0, heights[i] * sink))
        tergite(m, bones[i], center, length * (1 + overlap * .5), widths[i], heights[i], pitch=pitch,
                rake=.24, keel=keel, palette=palette, n=n)
        apexes.append(p + V((0, 0, heights[i] * (1 - sink + keel * .9))))
    return apexes


def claw(m, bone, base, direction, length, radius, *, curl=.35, segments=3, n=10,
         flesh='402e3d', plate='385e62', trim='9f825e'):
    """Articulated digit: knuckle-ringed phalanges ending in a hooked ivory claw."""
    base, direction = V(base), V(direction).normalized()
    down = V((0, 0, -1))
    bend = (down - direction * down.dot(direction))
    bend = bend.normalized() if bend.length > 1e-6 else V((0, 0, -1))
    joints = [base]
    for k in range(segments):
        a = curl * (k + 1) / segments
        step = (direction * cos(a) + bend * sin(a)) * (length * .62 / segments)
        joints.append(joints[-1] + step)
    for k in range(segments):
        r = radius * (1 - .18 * k)
        a, b = joints[k], joints[k + 1]
        m.tube(bone, [a.lerp(b, t) for t in (-.06, .15, .5, .85, 1.04)],
               [r * .86, r * 1.06, r, r * .92, r * .8], [r * .8, r * .98, r * .9, r * .82, r * .72],
               [flesh, trim, plate, plate, flesh], n=n, power=.8)
    tip = joints[-1]
    hook = [tip, tip + direction * length * .18 + bend * length * .04,
            tip + direction * length * .32 + bend * length * .14, tip + direction * length * .40 + bend * length * .30]
    m.tusk(bone, hook, radius * .78, n=n)
    return hook[-1]


def ribbed_horn(m, bone, points, radius, *, ribs=9, depth=.12, n=14):
    """Ivory horn with annular growth ribs; ``points`` is a smooth centreline."""
    pts = [V(p) for p in points]
    dense = []
    for i in range(len(pts) - 1):
        for t in range(4):
            dense.append(pts[i].lerp(pts[i + 1], t / 4))
    dense.append(pts[-1])
    count = len(dense)
    widths = []
    for i in range(count):
        t = i / (count - 1)
        rib = 1 + depth * (1 if (i * ribs // count) % 2 else -1) * (1 - t)
        widths.append(radius * (1 - t ** 1.15) ** .8 * rib + .015 * radius)
    palette = ['77654f', 'a38b68', 'cbb38a', 'd9c49c', 'e2cba2']
    m.tube(bone, dense, widths, [w * .86 for w in widths],
           lambda i, j: palette[round(4 * i / (count - 1))], finish=2, n=n)


def spike_crest(m, bones, apexes, heights, *, sweep=(-.35, 0, 1), radius=.16, n=10):
    """Ivory spikes on tergite keels, raked backwards."""
    sweep = V(sweep).normalized()
    for bone, a, h in zip(bones, apexes, heights):
        a = V(a)
        m.tusk(bone, [a - sweep * h * .25, a + sweep * h * .4, a + sweep * h * .8 + V((-.08 * h, 0, 0)),
                      a + sweep * h * 1.1 + V((-.25 * h, 0, 0))], radius * h, n=n)


def mandible(m, bone, hinge, tip, width, *, teeth=3, side=1, n=12):
    """Hinged mandible blade with inward teeth."""
    hinge, tip = V(hinge), V(tip)
    pts = [hinge.lerp(tip, t) for t in (0, .3, .6, .85, 1)]
    m.tube(bone, pts, [width, width * .9, width * .7, width * .45, width * .1],
           [width * .55, width * .5, width * .4, width * .3, width * .08],
           ['402e3d', '385e62', '9f825e', 'cbb38a', 'e2cba2'], n=n)
    inward = V((0, -side, 0))
    for k in range(teeth):
        a = hinge.lerp(tip, .35 + .5 * k / max(1, teeth - 1))
        m.tusk(bone, [a, a + inward * width * .5, a + inward * width * .9 + (tip - hinge).normalized() * width * .2],
               width * .32, n=8)


def vent(m, bone, base, axis, radius, height, *, n=16):
    """Bronze siege vent with a recessed glowing core (marks ``_K11REGION``)."""
    base, axis = V(base), V(axis).normalized()
    pts = [base + axis * height * t for t in (0, .35, .7, .9, 1.0)]
    m.tube(bone, pts, [radius * 1.15, radius, radius * 1.05, radius * 1.12, radius * .98],
           [radius * 1.15, radius, radius * 1.05, radius * 1.12, radius * .98],
           ['3a3a33', '9f825e', 'b49e78', '9f825e', '6e6050'], n=n)
    old = m.mask
    m.mask = 1
    m.skin(bone, 3)
    m.ovoid(base + axis * height * .93, (radius * .74, radius * .74, radius * .16), 'ffb347', n, 5)
    m.mask = old


def drape(m, xy, lift=0., top=20.):
    """Points on the current outer surface below ``(x, y)`` plus ``lift``."""
    tree = BVHTree.FromPolygons([tuple(p) for p in m.points], m.faces, all_triangles=False)
    out = []
    for x, y in xy:
        hit, *_ = tree.ray_cast(V((x, y, top)), V((0, 0, -1)))
        out.append((hit if hit is not None else V((x, y, 0))) + V((0, 0, lift)))
    return out


# --------------------------------------------------------------------------
# Relief maps and micro-sculpture

_RELIEF = {}


def relief(name):
    """Normalised zero-mean height field from ``maps/<name>-relief.png``.

    The supplied maps are embossed reliefs. Luminance is high-passed and scaled
    to unit deviation, so amplitudes in ``build_high`` are in surface units.
    """
    if name not in _RELIEF:
        image = bpy.data.images.load(str(MAPS / f'{name}-relief.png'), check_existing=True)
        image.colorspace_settings.name = 'Non-Color'
        w, h = image.size
        px = np.empty(w * h * 4, np.float32)
        image.pixels.foreach_get(px)
        lum = px.reshape(h, w, 4)[..., :3] @ np.array([.2126, .7152, .0722], np.float32)
        blur = lum.copy()
        for _ in range(3):  # cheap wide box blur for the high-pass
            blur = (np.roll(blur, 24, 0) + np.roll(blur, -24, 0) + np.roll(blur, 24, 1) + np.roll(blur, -24, 1) + blur) / 5
        field = lum - blur
        _RELIEF[name] = (field / (field.std() + 1e-6)).astype(np.float32)
        bpy.data.images.remove(image)
    return _RELIEF[name]


def sample_mirror(field, u, v):
    """Bilinear sample with mirrored repeat so loft seams on even tiles match."""
    h, w = field.shape

    def fold(t, size):
        t = np.mod(t, 2.0)
        t = np.where(t > 1, 2 - t, t)
        return np.clip(t * (size - 1), 0, size - 1.001)

    x, y = fold(u, w), fold(v, h)
    x0, y0 = x.astype(np.int32), y.astype(np.int32)
    fx, fy = x - x0, y - y0
    a = field[y0, x0] * (1 - fx) + field[y0, x0 + 1] * fx
    b = field[y0 + 1, x0] * (1 - fx) + field[y0 + 1, x0 + 1] * fx
    return a * (1 - fy) + b * fy


def micro(points, scale=9.0, octaves=4, cells=.0):
    """Fractal (Musgrave-style fBm) plus optional Voronoi cell relief per point."""
    out = np.empty(len(points), np.float32)
    for i, p in enumerate(points):
        q = V(p) * scale
        val = noise.fractal(q, 1.0, 2.0, octaves)
        if cells:
            dist = noise.voronoi(q * .7)[0]
            val += cells * (dist[0] - dist[1])
        out[i] = val
    return out


DEFAULT_RELIEF = {
    # zone: (map, uv multiplier, amplitude, micro amplitude)
    'shell': ('chitin-carapace', 1.0, .014, .0035),
    'trim': (None, 1.0, 0., .0012),
    'flesh': ('sinew-muscle', 1.0, .016, .0025),
    'membrane': ('biomembrane-veins', 2.0, .010, .002),
    'ivory': ('chitin-carapace', 3.0, .004, .0015),
    'glow': ('biomembrane-veins', 2.0, -.006, 0.),
}


# --------------------------------------------------------------------------
# High-poly source

def _mesh_arrays(mesh):
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get('co', co)
    totals = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get('loop_total', totals)
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', loops)
    return co.reshape(-1, 3), totals, loops


def _mesh_from_arrays(name, co, totals, loops):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(co))
    mesh.vertices.foreach_set('co', co.astype(np.float32).ravel())
    mesh.loops.add(len(loops))
    mesh.loops.foreach_set('vertex_index', loops.astype(np.int32))
    mesh.polygons.add(len(totals))
    starts = np.concatenate([[0], np.cumsum(totals)[:-1]]).astype(np.int32)
    mesh.polygons.foreach_set('loop_start', starts)
    mesh.polygons.foreach_set('loop_total', totals.astype(np.int32))
    mesh.update(calc_edges=True)
    mesh.validate(clean_customdata=False)
    return mesh


def surface_area(obj):
    return sum(p.area for p in obj.data.polygons)


def build_high(low, *, target_tris=320_000, relief_table=None, seed=0, name=None):
    """Voxel-remeshed, displaced high-poly copy of a recorded low mesh.

    Every ``v5_part`` is remeshed on its own (Subdivision 1 then OpenVDB Remesh)
    so parts never fuse and can be exploded for baking. The voxel is chosen for
    ``target_tris`` over the whole surface and clamped per part to resolve thin
    claws (``voxel <= min extent / 5``). Returns the high object (``v5_part``
    face attribute, ``Loft`` UV, ``Patina``/``Zone``/``Zone2`` colours).
    """
    relief_table = relief_table or DEFAULT_RELIEF
    mesh = low.data
    co, totals, loops = _mesh_arrays(mesh)
    parts = np.empty(len(mesh.polygons), np.int32)
    mesh.attributes['v5_part'].data.foreach_get('value', parts)
    voxel = sqrt(2 * surface_area(low) / target_tris)
    starts = np.concatenate([[0], np.cumsum(totals)[:-1]])
    out_co, out_tot, out_loops, out_part = [], [], [], []
    offset = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for part in np.unique(parts):
        polys = np.nonzero(parts == part)[0]
        idx = np.concatenate([loops[starts[p]:starts[p] + totals[p]] for p in polys])
        used, remap = np.unique(idx, return_inverse=True)
        sub = _mesh_from_arrays('v5-part', co[used], totals[polys], remap)
        tmp = bpy.data.objects.new('v5-part', sub)
        bpy.context.collection.objects.link(tmp)
        extent = co[used].max(0) - co[used].min(0)
        size = max(voxel * .3, min(voxel, float(np.sort(extent)[1]) / 5))
        subsurf = tmp.modifiers.new('smooth', 'SUBSURF')
        subsurf.levels = subsurf.render_levels = 1 if size >= voxel * .6 else 2
        if np.sort(extent)[0] > size * 2.5:
            remesh = tmp.modifiers.new('voxel', 'REMESH')
            remesh.mode = 'VOXEL'
            remesh.voxel_size = size
            remesh.adaptivity = 0
            remesh.use_smooth_shade = True
        depsgraph.update()
        ev = tmp.evaluated_get(depsgraph).to_mesh()
        pc, pt, pl = _mesh_arrays(ev)
        if len(pt) == 0:  # a remesh that lost the part falls back to its subdivided cage
            tmp.modifiers.remove(tmp.modifiers['voxel'])
            depsgraph.update()
            ev = tmp.evaluated_get(depsgraph).to_mesh()
            pc, pt, pl = _mesh_arrays(ev)
        out_co.append(pc)
        out_tot.append(pt)
        out_loops.append(pl + offset)
        out_part.append(np.full(len(pt), part, np.int32))
        offset += len(pc)
        tmp.to_mesh_clear()
        bpy.data.objects.remove(tmp)
        bpy.data.meshes.remove(sub)
    high_mesh = _mesh_from_arrays(name or low.name + '-high', np.concatenate(out_co),
                                  np.concatenate(out_tot), np.concatenate(out_loops))
    high = bpy.data.objects.new(high_mesh.name, high_mesh)
    bpy.context.collection.objects.link(high)
    high.matrix_world = low.matrix_world
    attr = high_mesh.attributes.new('v5_part', 'INT', 'FACE')
    attr.data.foreach_set('value', np.concatenate(out_part))
    for p in high_mesh.polygons:
        p.use_smooth = True
    _transfer_surface_data(low, high)
    _displace(high, relief_table, seed)
    print(f'V5 high {high.name}: {sum(t - 2 for t in np.concatenate(out_tot))} tris, voxel {voxel:.4f}', flush=True)
    return high


def _transfer_surface_data(low, high):
    """Loft UV and zone/patina colours from the low parts (nearest face, interpolated)."""
    high.data.uv_layers.new(name='Loft')
    for name in ('Patina', 'Zone', 'Zone2'):
        high.data.color_attributes.new(name=name, type='FLOAT_COLOR', domain='POINT')
    mod = high.modifiers.new('v5-transfer', 'DATA_TRANSFER')
    mod.object = low
    mod.use_loop_data = True
    mod.data_types_loops = {'UV'}
    mod.loop_mapping = 'POLYINTERP_NEAREST'
    mod.layers_uv_select_src = 'ALL'
    mod.layers_uv_select_dst = 'NAME'
    mod.use_vert_data = True
    mod.data_types_verts = {'COLOR_VERTEX'}
    mod.vert_mapping = 'POLYINTERP_NEAREST'
    mod.layers_vcol_vert_select_src = 'ALL'
    mod.layers_vcol_vert_select_dst = 'NAME'
    depsgraph = bpy.context.evaluated_depsgraph_get()
    depsgraph.update()
    baked = bpy.data.meshes.new_from_object(high.evaluated_get(depsgraph), preserve_all_data_layers=True,
                                            depsgraph=depsgraph)
    old = high.data
    high.modifiers.clear()
    high.data = baked
    baked.name = old.name
    bpy.data.meshes.remove(old)


def _point_colors(mesh, name):
    data = np.empty(len(mesh.vertices) * 4, np.float32)
    mesh.color_attributes[name].data.foreach_get('color', data)
    return data.reshape(-1, 4)


def _displace(high, table, seed):
    mesh = high.data
    n = len(mesh.vertices)
    co = np.empty(n * 3, np.float32)
    mesh.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    normals = np.empty(n * 3, np.float32)
    mesh.vertex_normals.foreach_get('vector', normals)
    normals = normals.reshape(-1, 3)
    loop_uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers['Loft'].data.foreach_get('uv', loop_uv)
    loop_vert = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', loop_vert)
    uv = np.zeros((n, 2), np.float32)
    uv[loop_vert] = loop_uv.reshape(-1, 2)  # one corner per vertex (mirrored seams agree)
    zone, zone2 = _point_colors(mesh, 'Zone'), _point_colors(mesh, 'Zone2')
    weights = {'trim': zone[:, 0], 'flesh': zone[:, 1], 'ivory': zone[:, 2], 'glow': zone[:, 3],
               'membrane': zone2[:, 0]}
    weights['flesh'] = weights['flesh'] * (1 - weights['membrane'])
    weights['shell'] = np.clip(1 - sum(weights.values()), 0, 1)
    rng = np.random.default_rng(seed)
    jitter = rng.uniform(0, 1, 2).astype(np.float32)
    fine = micro(co + jitter[0] * 13, scale=11.0, octaves=4, cells=.6)
    height = np.zeros(n, np.float32)
    for zone_name, w in weights.items():
        if not w.any():
            continue
        name, mult, amp, micro_amp = table[zone_name]
        h = np.zeros(n, np.float32)
        if name and amp:
            h += amp * sample_mirror(relief(name), uv[:, 0] * mult + jitter[1], uv[:, 1] * mult)
        h += micro_amp * fine
        height += w * h
    mesh.vertices.foreach_set('co', (co + normals * height[:, None]).ravel())
    mesh.update()


# --------------------------------------------------------------------------
# Production helpers for other pipelines

def decimate_clean(obj, ratio, *, weighted=True):
    """Collapse-decimate preserving silhouette, then smooth + weighted normals."""
    mod = obj.modifiers.new('v5-decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    if weighted:
        wn = obj.modifiers.new('v5-weighted', 'WEIGHTED_NORMAL')
        wn.keep_sharp = True
        with bpy.context.temp_override(object=obj, active_object=obj):
            bpy.ops.object.modifier_apply(modifier=wn.name)
    return obj


def loft_seams(obj):
    """Seam every recorded loft part into one disk: around its n-gon caps and down column 0.

    Works from topology alone: each part's vertices are contiguous and both of its
    caps are n-gons whose size is the ring's column count.
    """
    mesh = obj.data
    parts = np.empty(len(mesh.polygons), np.int32)
    mesh.attributes['v5_part'].data.foreach_get('value', parts)
    edges = {tuple(sorted(e.vertices)): e for e in mesh.edges}
    for e in mesh.edges:
        e.use_seam = False
    totals = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get('loop_total', totals)
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', loops)
    vertex_part = np.zeros(len(mesh.vertices), np.int32)
    vertex_part[loops] = np.repeat(parts, totals)
    sizes = np.bincount(vertex_part)
    first = {int(p): int(np.argmax(vertex_part == p)) for p in np.unique(vertex_part)}
    columns = {}
    for poly in mesh.polygons:
        if len(poly.vertices) > 4:  # loft caps
            columns[int(parts[poly.index])] = len(poly.vertices)
            for key in poly.edge_keys:
                edges[tuple(sorted(key))].use_seam = True
    for part, ncols in columns.items():
        p0, nrows = first[part], sizes[part] // ncols
        for i in range(nrows - 1):
            edge = edges.get((p0 + i * ncols, p0 + (i + 1) * ncols))
            if edge:
                edge.use_seam = True


def atlas_uv(objects, *, margin=.004, angle=62., method='loft'):
    """One shared atlas over ``objects``.

    ``method='loft'`` (default) cuts each recorded part along ``loft_seams`` and
    unwraps it angle-based: one or two large islands per part, which use texels
    well and compress well. ``method='smart'`` is Smart UV Project for meshes
    without part records. Both then pack (rotate, scale, ``margin``).
    """
    from math import radians
    vl = bpy.context.view_layer
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        layer = o.data.uv_layers.get('Atlas') or o.data.uv_layers.new(name='Atlas')
        o.data.uv_layers.active = layer
        layer.active_render = True
        if method == 'loft':
            loft_seams(o)
    vl.objects.active = objects[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    if method == 'loft':
        bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=margin)
    else:
        bpy.ops.uv.smart_project(angle_limit=radians(angle), island_margin=margin, area_weight=.6,
                                 scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=margin, margin_method='FRACTION',
                            shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def transfer_weights(target, source=None, armature=None, *, limit=4, clean=.01, mapping='POLYINTERP_NEAREST'):
    """Skin ``target`` from a weighted ``source`` (or from bone envelopes).

    DataTransfer copies every source vertex group (nearest face, interpolated;
    use ``mapping='NEAREST'`` for nearest-vertex), then weights under ``clean``
    are removed, each vertex keeps its strongest ``limit`` groups and the rest
    are normalised. With no ``source``, ``armature`` envelopes seed the weights.
    """
    vl = bpy.context.view_layer
    if source is not None:
        for g in source.vertex_groups:
            if g.name not in target.vertex_groups:
                target.vertex_groups.new(name=g.name)
        mod = target.modifiers.new('v5-weights', 'DATA_TRANSFER')
        mod.object = source
        mod.use_vert_data = True
        mod.data_types_verts = {'VGROUP_WEIGHTS'}
        mod.vert_mapping = mapping
        mod.layers_vgroup_select_src = 'ALL'
        mod.layers_vgroup_select_dst = 'NAME'
        with bpy.context.temp_override(object=target, active_object=target):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    elif armature is not None:
        bpy.ops.object.select_all(action='DESELECT')
        target.select_set(True)
        armature.select_set(True)
        vl.objects.active = armature
        bpy.ops.object.parent_set(type='ARMATURE_ENVELOPE')
        target.parent = None
    else:
        raise ValueError('transfer_weights needs a source mesh or an armature')
    vl.objects.active = target
    with bpy.context.temp_override(object=target, active_object=target):
        bpy.ops.object.vertex_group_clean(group_select_mode='ALL', limit=clean)
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=limit)
        bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    return target
