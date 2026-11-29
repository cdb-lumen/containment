"""Shared geometry, palette-material, rig, motion-bake and review kit for the Opus actor candidates.

Original MIT. Pure Python + mathutils geometry: every part is generated analytically, so the
asset is rebuilt exactly from code. Colour lives in vertex colours (zone colour x baked AO);
per-zone roughness/metalness/emission come from one tiny palette atlas addressed by flat UVs.
"""
import math
from pathlib import Path
import bpy
from mathutils import Vector as V, Matrix, Quaternion

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2] if (HERE.parents[2] / 'package.json').exists() else HERE.parents[3]
TAU = math.tau


def lin(hexv):
    """sRGB hex -> linear RGB tuple."""
    out = []
    for shift in (16, 8, 0):
        c = ((hexv >> shift) & 255) / 255
        out.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return tuple(out)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smooth(e0, e1, x):
    if e1 == e0:
        return 1.0 if x >= e1 else 0.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def catmull(points, per=6):
    """Sample a Catmull-Rom centreline through points; returns list of Vectors."""
    pts = [V(p) for p in points]
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for j in range(per):
            t = j / per
            out.append(b + (c - a) * (.5 * t) + (2 * a - 5 * b + 4 * c - d) * (.5 * t * t)
                       + (3 * b - a - 3 * c + d) * (.5 * t ** 3))
    out.append(pts[-1])
    return out


def frames(path, up=(0, 0, 1)):
    """Parallel-transport frames (tangent, u, v) along a polyline; u starts nearest to `up`."""
    up = V(up)
    out = []
    u = None
    n = len(path)
    for i, p in enumerate(path):
        t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        if u is None:
            u = (up - t * up.dot(t))
            if u.length < 1e-4:
                u = V((1, 0, 0)) - t * t.x
            u.normalize()
        else:
            u = (u - t * u.dot(t)).normalized()
        out.append((t, u, t.cross(u)))
    return out


class Palette:
    """Zones -> 4x4 cells of a 16x16 atlas: emission RGB and glTF ORM (R=1, G=rough, B=metal)."""

    def __init__(self):
        self.zones = {}

    def add(self, name, rough, metal, emit=(0, 0, 0)):
        self.zones[name] = (len(self.zones), rough, metal, emit)
        return name

    def uv(self, name):
        k = self.zones[name][0]
        return ((k % 4 + .5) / 4, (k // 4 + .5) / 4)

    def images(self, prefix, out_dir):
        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        paths = []
        for kind in ('emissive', 'orm'):
            img = bpy.data.images.new(f'{prefix}-{kind}', 16, 16, alpha=False)
            # Colour space first: changing it later regenerates (blanks) a generated image.
            img.colorspace_settings.name = 'Non-Color'
            px = [0.0] * (16 * 16 * 4)
            for name, (k, rough, metal, emit) in self.zones.items():
                cx, cy = (k % 4) * 4, (k // 4) * 4
                rgb = emit if kind == 'emissive' else (1.0, rough, metal)
                for y in range(cy, cy + 4):
                    for x in range(cx, cx + 4):
                        i = (y * 16 + x) * 4
                        px[i:i + 4] = [*rgb, 1.0]
            for i in range(0, len(px), 4):
                if px[i + 3] == 0:
                    px[i + 3] = 1.0
            img.pixels = px
            img.update()
            path = out_dir / f'{prefix}-{kind}.png'
            img.filepath_raw = str(path)
            img.file_format = 'PNG'
            img.save()
            bpy.data.images.remove(img)
            paths.append(path)
        return paths


class Builder:
    """Accumulates one mesh: vertices with colour + bone weights, faces with palette zones."""

    def __init__(self, palette, outward_faces=False):
        self.pal = palette
        self.outward_faces = outward_faces
        self.co, self.col, self.w, self.faces = [], [], [], []
        self.parts = {}

    def v(self, p, col, w):
        self.co.append(V(p))
        self.col.append(tuple(col))
        self.w.append(dict(w))
        return len(self.co) - 1

    def f(self, idx, zone):
        self.faces.append((tuple(idx), zone))

    def reverse_faces_since(self, start):
        for i in range(start, len(self.faces)):
            loop, zone = self.faces[i]
            self.faces[i] = ((loop[0], *reversed(loop[1:])), zone)

    def tris(self):
        return sum(len(i) - 2 for i, _ in self.faces)

    def mark(self, name):
        """Record triangle count spent per named part group (budget receipts)."""
        self.parts[name] = self.parts.get(name, 0)
        return _Mark(self, name)

    # ---- primitives -------------------------------------------------------------------------
    def sweep(self, path, around, radius, colour, weight, zone, caps=(True, True), up=(0, 0, 1),
              per=None, phase=0.0):
        """Tube along `path` (already sampled if per is None). radius(t, a) -> (r_u, r_v) or scalar.
        colour(t, a, p, n) -> rgb; weight(t, p) -> {bone: w}; zone(t, a) -> palette zone."""
        pts = catmull(path, per) if per else [V(p) for p in path]
        fr = frames(pts, up)
        n = len(pts)
        rings = []
        for i, (p, (t_dir, u, vv)) in enumerate(zip(pts, fr)):
            t = i / (n - 1)
            ring = []
            for j in range(around):
                a = TAU * j / around + phase
                r = radius(t, a)
                ru, rv = (r, r) if not isinstance(r, tuple) else r
                off = u * (ru * math.cos(a)) + vv * (rv * math.sin(a))
                q = p + off
                nrm = (u * (math.cos(a) / max(ru, 1e-5)) + vv * (math.sin(a) / max(rv, 1e-5))).normalized()
                ring.append(self.v(q, colour(t, a, q, nrm), weight(t, q)))
            rings.append(ring)
        for i in range(n - 1):
            t = (i + .5) / (n - 1)
            for j in range(around):
                k = (j + 1) % around
                a = TAU * (j + .5) / around + phase
                self.f((rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]), zone(t, a))
        for end, ring, t in ((0, rings[0], 0.0), (1, rings[-1], 1.0)):
            if not caps[end]:
                continue
            c = pts[0] if end == 0 else pts[-1]
            d = fr[0][0] if end == 0 else fr[-1][0]
            r0 = radius(t, 0)
            r0 = r0[0] if isinstance(r0, tuple) else r0
            tip = c + d * (-1 if end == 0 else 1) * min(r0 * .35, .02)
            ci = self.v(tip, colour(t, 0, tip, d), weight(t, tip))
            for j in range(around):
                k = (j + 1) % around
                tri = (ring[k], ring[j], ci) if end == 0 else (ring[j], ring[k], ci)
                self.f(tri, zone(t, 0))
        return rings

    def ellipsoid(self, centre, radii, rot, nu, nv, colour, weight, zone, squash=None):
        """Latitude/longitude ellipsoid; local axis Y is the pole axis. squash(lat, lon) -> radial mul."""
        c = V(centre)
        R = rot.to_3x3() if rot is not None else Matrix.Identity(3)
        first_face = len(self.faces)
        top = None
        rows = []
        for i in range(nv + 1):
            lat = -math.pi / 2 + math.pi * i / nv
            row = []
            for j in range(nu if 0 < i < nv else 1):
                lon = TAU * j / nu
                m = squash(lat, lon) if squash else 1.0
                lp = V((radii[0] * math.cos(lat) * math.cos(lon) * m, radii[1] * math.sin(lat) * m,
                        radii[2] * math.cos(lat) * math.sin(lon) * m))
                ln = V((lp.x / radii[0] ** 2, lp.y / radii[1] ** 2, lp.z / radii[2] ** 2)).normalized()
                p = c + R @ lp
                row.append(self.v(p, colour(lat, lon, p, R @ ln), weight(p)))
            rows.append(row)
        for i in range(nv):
            a, b = rows[i], rows[i + 1]
            for j in range(nu):
                k = (j + 1) % nu
                lat = -math.pi / 2 + math.pi * (i + .5) / nv
                lon = TAU * (j + .5) / nu
                if len(a) == 1:
                    self.f((a[0], b[k], b[j]), zone(lat, lon))
                elif len(b) == 1:
                    self.f((a[j], a[k], b[0]), zone(lat, lon))
                else:
                    self.f((a[j], a[k], b[k], b[j]), zone(lat, lon))
        # Longitude followed by latitude points inward in this Y-polar frame.
        if self.outward_faces and R.determinant() > 0:
            self.reverse_faces_since(first_face)

    def shell(self, surf, rings, around, thick, colour, weight, zone, shape=4.0, aspect=(1, 1),
              rim=(.93, .975), drop=.45, under_zone=None, taper=None, grooves=(), groove_depth=.006):
        """Thick convex plate with a rolled rim. surf(u, v) -> (point, outward normal), u, v in [-1, 1].
        The outline is a superellipse (exponent `shape`); taper(v) narrows u along v.
        colour(rho, u, v, p, n) -> rgb where rho is 0 at the centre and 1 at the outer rim."""
        def uvat(rho, phi):
            cph, sph = math.cos(phi), math.sin(phi)
            k = (abs(cph) ** shape + abs(sph) ** shape) ** (-1 / shape)
            u, v = rho * k * cph * aspect[0], rho * k * sph * aspect[1]
            if taper:
                u *= taper(v)
            return u, v
        prof = [r / rings * rim[0] for r in range(1, rings + 1)] + [rim[1]]
        for g in grooves:          # growth grooves: three rings, the middle one sunk and darkened
            prof += [g - .018, g, g + .018]
        prof = sorted(set(round(x, 4) for x in prof))

        def groove(rho):
            return max([math.exp(-((rho - g) / .007) ** 2) for g in grooves] or [0.0])
        first_face = len(self.faces)
        top = []
        ci = None
        p0, n0 = surf(0.0, 0.0)
        ci = self.v(p0, colour(0, 0, 0, p0, n0), weight(p0))
        for rho in prof:
            ring = []
            for j in range(around):
                phi = TAU * j / around
                u, v = uvat(rho, phi)
                p, n = surf(u, v)
                gk = groove(rho)
                p = p - n * groove_depth * gk
                c = colour(rho, u, v, p, n)
                c = tuple(x * (1 - .45 * gk) for x in c)
                ring.append(self.v(p, c, weight(p)))
            top.append(ring)
        # Rolled lip: lowered outer ring, then the underside ring and a flat-ish underside cap.
        lip, bottom = [], []
        for j in range(around):
            phi = TAU * j / around
            u, v = uvat(1.0, phi)
            p, n = surf(u, v)
            q = p - n * thick * drop
            lip.append(self.v(q, colour(1.0, u, v, q, n), weight(q)))
            q2 = p - n * thick
            bottom.append(self.v(q2, colour(1.01, u, v, q2, -n), weight(q2)))
        pc = p0 - n0 * thick * 1.1
        cb = self.v(pc, colour(1.02, 0, 0, pc, -n0), weight(pc))
        uz = under_zone or zone(1.0, 0, 0)
        for j in range(around):
            k = (j + 1) % around
            u, v = uvat(.5, TAU * (j + .5) / around)
            self.f((ci, top[0][j], top[0][k]), zone(0.0, u, v))
            for r in range(len(top) - 1):
                rho = prof[r]
                u, v = uvat(rho, TAU * (j + .5) / around)
                self.f((top[r][j], top[r + 1][j], top[r + 1][k], top[r][k]), zone(rho, u, v))
            u, v = uvat(1.0, TAU * (j + .5) / around)
            self.f((top[-1][j], lip[j], lip[k], top[-1][k]), zone(1.0, u, v))
            self.f((lip[j], bottom[j], bottom[k], lip[k]), zone(1.0, u, v))
            self.f((bottom[j], cb, bottom[k]), uz)
        # A mirrored limb or a reversed surface parameter swaps handedness.
        # Keep the painted outer plate visible with ordinary back-face culling.
        a = self.co[top[0][0]] - p0
        b = self.co[top[0][1]] - p0
        if self.outward_faces and a.cross(b).dot(n0) < 0:
            self.reverse_faces_since(first_face)

    # ---- object ------------------------------------------------------------------------------
    def to_object(self, name, collection=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(p) for p in self.co], [], [f for f, _ in self.faces])
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        (collection or bpy.context.scene.collection).objects.link(obj)
        col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(self.col):
            col.data[i].color = (*c[:3], 1.0)
        mesh.color_attributes.active_color = col
        mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
        uv = mesh.uv_layers.new(name='UVMap')
        for poly, (_, zone) in zip(mesh.polygons, self.faces):
            u = self.pal.uv(zone)
            for li in poly.loop_indices:
                uv.data[li].uv = u
        zattr = mesh.attributes.new('zone', 'INT', 'FACE')
        names = list(self.pal.zones)
        for poly, (_, zone) in zip(mesh.polygons, self.faces):
            zattr.data[poly.index].value = names.index(zone)
        for poly in mesh.polygons:
            poly.use_smooth = True
        groups = {}
        for i, w in enumerate(self.w):
            total = sum(w.values()) or 1.0
            for bone, x in sorted(w.items(), key=lambda kv: -kv[1])[:4]:
                if x <= 0:
                    continue
                g = groups.get(bone)
                if g is None:
                    g = groups[bone] = obj.vertex_groups.new(name=bone)
                g.add([i], x / total, 'REPLACE')
        return obj


class _Mark:
    def __init__(self, b, name):
        self.b, self.name = b, name

    def __enter__(self):
        self.start = self.b.tris()

    def __exit__(self, *exc):
        self.b.parts[self.name] += self.b.tris() - self.start


def palette_material(name, pal, images, rough=.5, emit_strength=1.0):
    """One glTF-portable material: COLOR_0 base, palette ORM and emission through TEXCOORD_0."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bs = nt.nodes['Principled BSDF']
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bs.inputs['Base Color'])
    em = nt.nodes.new('ShaderNodeTexImage')
    em.image = bpy.data.images.load(str(images[0]), check_existing=True)
    em.interpolation = 'Closest'
    em.image.colorspace_settings.name = 'sRGB'
    orm = nt.nodes.new('ShaderNodeTexImage')
    orm.image = bpy.data.images.load(str(images[1]), check_existing=True)
    orm.interpolation = 'Closest'
    orm.image.colorspace_settings.name = 'Non-Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bs.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bs.inputs['Metallic'])
    nt.links.new(em.outputs['Color'], bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value = emit_strength
    return mat


def bake_ao(obj, distance=.4, samples=96, floor=True):
    """Cycles AO into a POINT colour attribute 'ao' (rest pose); returns per-vertex floats."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_device(scene)
    scene.cycles.samples = samples
    scene.render.bake.target = 'VERTEX_COLORS'
    if scene.world is None:
        scene.world = bpy.data.worlds.new('ao-world')
    scene.world.light_settings.distance = distance
    ground = None
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.002))
        ground = bpy.context.object
    mesh = obj.data
    prev = mesh.color_attributes.active_color_name
    ao = mesh.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    mesh.color_attributes.active_color = ao
    if not obj.data.materials:
        obj.data.materials.append(bpy.data.materials.new('ao-bake'))
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    values = [d.color[0] for d in ao.data]
    mesh.color_attributes.remove(mesh.color_attributes['ao'])
    mesh.color_attributes.active_color = mesh.color_attributes[prev]
    if ground:
        bpy.data.objects.remove(ground, do_unlink=True)
    return values


def apply_ao(obj, ao, lo=.38, gamma=.85):
    col = obj.data.color_attributes['Col']
    for d, a in zip(col.data, ao):
        k = lo + (1 - lo) * max(0.0, min(1.0, a)) ** gamma
        c = d.color
        d.color = (c[0] * k, c[1] * k, c[2] * k, 1.0)


def choose_device(scene):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('METAL', 'OPTIX', 'CUDA', 'HIP'):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
        except (TypeError, RuntimeError):
            continue
        devs = [d for d in prefs.devices if d.type == backend]
        if devs:
            for d in prefs.devices:
                d.use = d in devs
            scene.cycles.device = 'GPU'
            return backend
    scene.cycles.device = 'CPU'
    return 'CPU'


# ---- rig + motion --------------------------------------------------------------------------
def armature(name, bones, collection=None):
    """bones: list of (name, head, tail, parent, roll). Returns armature object (rest = edit pose)."""
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    (collection or bpy.context.scene.collection).objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for bn, head, tail, parent, roll in bones:
        b = data.edit_bones.new(bn)
        b.head, b.tail, b.roll = V(head), V(tail), roll
        if parent:
            b.parent = eb[parent]
        eb[bn] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in obj.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return obj


class Recorder:
    """Samples evaluated (constraint-resolved) local bone transforms per frame, then writes actions."""

    def __init__(self, arm):
        self.arm = arm
        self.clips = {}

    def sample(self, clip):
        arm = self.arm
        bpy.context.view_layer.update()
        frame = {}
        for pb in arm.pose.bones:
            m = arm.convert_space(pose_bone=pb, matrix=pb.matrix, from_space='POSE', to_space='LOCAL')
            frame[pb.name] = m.copy()
        self.clips.setdefault(clip, []).append(frame)

    def write(self, fps):
        arm = self.arm
        arm.animation_data_create()
        actions = []
        for clip, frames_ in self.clips.items():
            act = bpy.data.actions.new(clip)
            act.use_fake_user = True
            arm.animation_data.action = act
            prev = {}
            for f, frame in enumerate(frames_):
                for pb in arm.pose.bones:
                    loc, rot, scl = frame[pb.name].decompose()
                    if pb.name in prev:
                        rot.make_compatible(prev[pb.name])
                    prev[pb.name] = rot
                    pb.location, pb.rotation_quaternion, pb.scale = loc, rot, scl
                    for path in ('location', 'rotation_quaternion', 'scale'):
                        pb.keyframe_insert(path, frame=f, group=pb.name)
            actions.append(act)
            track = arm.animation_data.nla_tracks.new()
            track.name = clip
            strip = track.strips.new(clip, 0, act)
            strip.name = clip
            arm.animation_data.action = None
        for pb in arm.pose.bones:
            pb.matrix_basis = Matrix.Identity(4)
        return actions


# ---- review -------------------------------------------------------------------------------
def studio(floor_hex=0x1a2126, world=.06):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_device(scene)
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    if scene.world is None:
        scene.world = bpy.data.worlds.new('review')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (world, world * 1.1, world * 1.25, 1)
    bg.inputs[1].default_value = 1.0
    lights = []
    for name, loc, power, size, colour in [('key', (-3.2, -4.2, 6.5), 900, 3.5, (1, .9, .8)),
                                           ('rim', (3.5, 4.5, 4.8), 1100, 3, (.55, .78, 1)),
                                           ('fill', (4.5, -3, 2.6), 260, 3, (.75, .85, 1))]:
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy, ld.size, ld.color = power, size, colour
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (V((0, 0, .9)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        lights.append(lo)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.001))
    fl = bpy.context.object
    fl.name = 'review-floor'
    m = bpy.data.materials.new('review-floor')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(floor_hex), 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
    fl.data.materials.append(m)
    cam_data = bpy.data.cameras.new('review-cam')
    cam = bpy.data.objects.new('review-cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam, fl, lights


def aim(cam, target, direction, distance, lens=50, ortho=None):
    d = V(direction).normalized()
    cam.location = V(target) + d * distance
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = ortho
    else:
        cam.data.type = 'PERSP'
        cam.data.lens = lens


def render(path, res, transparent=False, samples=None):
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    if samples:
        scene.cycles.samples = samples
    scene.render.filepath = str(path)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(write_still=True)
    return path


def downsample(src, dst, factor):
    img = bpy.data.images.load(str(src))
    w, h = img.size
    img.scale(max(1, w // factor), max(1, h // factor))
    img.filepath_raw = str(dst)
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    return dst


def sheet(paths, dst, cols, cell):
    """Contact sheet from equally sized PNGs (Blender only, no Pillow)."""
    imgs = [bpy.data.images.load(str(p)) for p in paths]
    cw, ch = cell
    rows = (len(imgs) + cols - 1) // cols
    W, H = cw * cols, ch * rows
    out = [0.0] * (W * H * 4)
    for k, img in enumerate(imgs):
        if tuple(img.size) != (cw, ch):
            img.scale(cw, ch)
        px = list(img.pixels)
        ox, oy = (k % cols) * cw, (rows - 1 - k // cols) * ch
        for y in range(ch):
            row = px[y * cw * 4:(y + 1) * cw * 4]
            start = ((oy + y) * W + ox) * 4
            out[start:start + cw * 4] = row
    res = bpy.data.images.new('sheet', W, H, alpha=True)
    res.pixels = out
    res.filepath_raw = str(dst)
    res.file_format = 'PNG'
    res.save()
    for img in imgs:
        bpy.data.images.remove(img)
    bpy.data.images.remove(res)
    return dst
