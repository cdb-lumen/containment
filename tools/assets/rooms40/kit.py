"""Generate a batched room kit. Coordinates are native XY deck units with Z up.

Prevent Z-fighting by embedding socket ends >= MIN_SOCKET_EMBED (1 game
unit, 31.25 mm) into their hosts and keeping exposed faces off host planes.
Use closed-volume plates and enable use_backface_culling on opaque solids.
Foliage and glass may show both sides.
"""
from pathlib import Path
import json
import math
import struct
import bpy
import bmesh
from mathutils import Matrix, Vector

MIN_SOCKET_EMBED = 1.0

ROLE_PARAMS = {
    "painted": (0.62, 0.16, 0.0),
    "metal": (0.34, 0.80, 0.0),
    "polymer": (0.84, 0.05, 0.0),
    "foliage": (0.66, 0.02, 0.0),
    "chitin": (0.38, 0.08, 0.0),
    "glass": (0.14, 0.12, 0.0),
    "emissive": (0.24, 0.08, 0.78),
}

COLOR_ROLE_MAP = {
    # True small emissive screens, indicator LEDs, gauges, plasma strips
    "signal": "emissive",
    "screen": "emissive",
    "glow": "emissive",
    "readout": "emissive",
    "dial": "emissive",
    "led": "emissive",
    "emissive": "emissive",
    "plasma": "emissive",
    # Brushed gunmetal, machined steel, copper, brass, rails
    "rim": "metal",
    "edge": "metal",
    "steel": "metal",
    "metal": "metal",
    "copper": "metal",
    "pipe": "metal",
    "cart": "metal",
    "brace": "metal",
    "vane": "metal",
    "scar": "metal",
    "badge": "metal",
    "gunmetal": "metal",
    "brass": "metal",
    "chrome": "metal",
    "rail": "metal",
    # Matte rubber, dark recessed plinths, fabric, soil, timber, paper
    "dark": "polymer",
    "base": "polymer",
    "inset": "polymer",
    "recess": "polymer",
    "rubber": "polymer",
    "seal": "polymer",
    "hole": "polymer",
    "panel": "polymer",
    "soil": "polymer",
    "fabric": "polymer",
    "blanket": "polymer",
    "paper": "polymer",
    "mark": "polymer",
    "safety": "polymer",
    "root": "polymer",
    "wood": "polymer",
    "slate": "polymer",
    "charcoal": "polymer",
    "humus": "polymer",
    "timber": "polymer",
    "screenDark": "polymer",
    "mat": "polymer",
    # Botanical foliage
    "leaf": "foliage",
    "foliage": "foliage",
    "frond": "foliage",
    "canopy": "foliage",
    "shoot": "foliage",
    "fern": "foliage",
    "moss": "foliage",
    # Organic brood chitin and resin
    "growth": "chitin",
    "resin": "chitin",
    "lip": "chitin",
    "chitin": "chitin",
    "brood": "chitin",
    "tendril": "chitin",
    "carapace": "chitin",
    # Glazed viewports, frost, water, coolant glass
    "glass": "glass",
    "frost": "glass",
    "water": "glass",
    "cold": "glass",
    "visor": "glass",
    "lens": "glass",
}


def _srgb_to_linear(rgb_int):
    vals = [((rgb_int >> shift) & 255) / 255.0 for shift in (16, 8, 0)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in vals)


class Kit:
    def __init__(self, room, colors, vertex_palette=False, role_overrides=None):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.room = room
        self.palette = {name: i for i, name in enumerate(colors)}
        self.objects = []
        self.vertex_palette = vertex_palette
        self.colors = dict(colors)
        self.role_overrides = dict(role_overrides or {})
        self.materials = {}
        self.atlas = None

        if not vertex_palette:
            self.atlas = bpy.data.images.new("room-palette", width=64, height=32, alpha=False)
            swatches = list(colors.values())
            pixels = []
            for y in range(32):
                for x in range(64):
                    i = x // 8 + (y // 8) * 8
                    rgb = swatches[i] if i < len(swatches) else 0
                    pixels.extend([((rgb >> shift) & 255) / 255.0 for shift in (16, 8, 0)] + [1.0])
            self.atlas.pixels = pixels
            self.atlas.pack()

        # Keep self.finish pointing to default painted material for compatibility
        self.finish = self._material("painted")

    def _role_for(self, color, role=None):
        if role is not None:
            return role
        if color in self.role_overrides:
            return self.role_overrides[color]
        return COLOR_ROLE_MAP.get(color, "painted")

    def _material(self, role, emissive_color=None):
        key = (role, emissive_color) if (self.vertex_palette and role == "emissive") else role
        mat = self.materials.get(key)
        if mat is not None:
            return mat

        roughness, metallic, emission = ROLE_PARAMS.get(role, ROLE_PARAMS["painted"])
        suffix = f"{role}-{emissive_color}" if (self.vertex_palette and role == "emissive" and emissive_color) else role
        mat = bpy.data.materials.new(f"dress40-{self.room}-{suffix}")
        mat.use_backface_culling = role not in ("foliage", "glass")
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metallic
        shader.inputs["Emission Strength"].default_value = emission

        if self.vertex_palette:
            if role == "emissive" and emissive_color in self.colors:
                lin = _srgb_to_linear(self.colors[emissive_color])
                shader.inputs["Emission Color"].default_value = (*lin, 1.0)
                shader.inputs["Base Color"].default_value = (*lin, 1.0)
            else:
                shader.inputs["Emission Strength"].default_value = 0.0
        else:
            texture = nodes.new("ShaderNodeTexImage")
            texture.image = self.atlas
            texture.interpolation = "Closest"
            links.new(texture.outputs["Color"], shader.inputs["Base Color"])
            if role == "emissive":
                links.new(texture.outputs["Color"], shader.inputs["Emission Color"])
            else:
                shader.inputs["Emission Strength"].default_value = 0.0

        self.materials[key] = mat
        return mat

    def prepare(self, obj, color, bevel, role=None, smooth=False, segments=1):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if bevel and bevel > 0:
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            mod = obj.modifiers.new("machined edges", "BEVEL")
            mod.width = bevel / 32.0
            mod.segments = segments
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(30.0)
            mod.harden_normals = False
            bpy.ops.object.modifier_apply(modifier=mod.name)

        # Apply transform before computing world-Z grounding AO and smooth normals
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        mat_role = self._role_for(color, role)
        mat = self._material(mat_role, emissive_color=color)
        obj.data.materials.clear()
        obj.data.materials.append(mat)

        if smooth:
            for poly in obj.data.polygons:
                # Keep flat end caps crisp on rods/cylinders while smoothing curved sides
                if abs(poly.normal.z) < 0.96 or len(poly.vertices) <= 4:
                    poly.use_smooth = True

        if not self.vertex_palette:
            uv = obj.data.uv_layers.active or obj.data.uv_layers.new()
            token = self.palette[color]
            u = (token % 8 + 0.5) / 8.0
            v = (token // 8 + 0.5) / 4.0
            for loop in uv.data:
                loop.uv = (u, v)

        # Compute smooth directional bevel gradient + grounded deck-contact AO
        verts = obj.data.vertices
        zs = [vert.co.z for vert in verts]
        max_z = max(zs) if zs else 0.0
        min_z = min(zs) if zs else 0.0
        use_ground_ao = (max_z - min_z) > 0.10 and max_z > 0.12 and mat_role != "emissive"
        ao_span = min(0.55, max(0.18, max_z * 0.65))

        tint = obj.data.color_attributes.new(name="finish", type="BYTE_COLOR", domain="CORNER")
        obj.data.color_attributes.active_color_index = 0
        linear = _srgb_to_linear(self.colors[color])

        for poly in obj.data.polygons:
            if mat_role == "emissive":
                for index in poly.loop_indices:
                    tint.data[index].color = (1.0, 1.0, 1.0, 1.0) if not self.vertex_palette else (*linear, 1.0)
                continue
            pn = poly.normal
            nz = max(-1.0, min(1.0, pn.z))
            # Continuous hemisphere tone (0.76 underside -> 0.88 vertical -> 0.99 top)
            hemi = 0.76 + 0.23 * (0.5 + 0.5 * nz)
            # Subtle upper-left directional key highlight along bevels/slopes
            key_catch = 0.045 * max(0.0, pn.x * -0.45 + pn.y * 0.35 + pn.z * 0.82)
            base_tone = min(1.0, hemi + key_catch)
            for index in poly.loop_indices:
                vco = verts[obj.data.loops[index].vertex_index].co
                if use_ground_ao:
                    t = max(0.0, min(1.0, vco.z / ao_span))
                    t = t * t * (3.0 - 2.0 * t)
                    ground_ao = 0.78 + 0.22 * t
                else:
                    ground_ao = 1.0
                tone = max(0.52, min(1.0, base_tone * ground_ao))
                if self.vertex_palette:
                    tint.data[index].color = (linear[0] * tone, linear[1] * tone, linear[2] * tone, 1.0)
                else:
                    tint.data[index].color = (tone, tone, tone, 1.0)

        self.objects.append(obj)
        return obj

    def box(self, x, y, z, w, d, h, color, bevel=1, angle=0, role=None, segments=1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x / 32.0, -y / 32.0, z / 32.0))
        obj = bpy.context.object
        obj.scale = (w / 32.0, d / 32.0, h / 32.0)
        obj.rotation_euler.z = -angle
        safe_bevel = min(bevel, w * 0.22, d * 0.22, h * 0.22) if bevel else 0
        return self.prepare(obj, color, safe_bevel, role=role, segments=segments)

    def sloped_box(self, x, y, z, w, d, h, top_w, top_d, color, shift_x=0, shift_y=0, angle=0, bevel=1.0, role=None):
        """Trapezoidal architectural housing / sloped console / chamfered plinth."""
        bm = bmesh.new()
        hw0, hd0 = w / 64.0, d / 64.0
        hw1, hd1 = top_w / 64.0, top_d / 64.0
        hh = h / 64.0
        sx, sy = shift_x / 32.0, -shift_y / 32.0
        b0 = bm.verts.new((-hw0, -hd0, -hh))
        b1 = bm.verts.new((hw0, -hd0, -hh))
        b2 = bm.verts.new((hw0, hd0, -hh))
        b3 = bm.verts.new((-hw0, hd0, -hh))
        t0 = bm.verts.new((-hw1 + sx, -hd1 + sy, hh))
        t1 = bm.verts.new((hw1 + sx, -hd1 + sy, hh))
        t2 = bm.verts.new((hw1 + sx, hd1 + sy, hh))
        t3 = bm.verts.new((-hw1 + sx, hd1 + sy, hh))
        bm.faces.new((b3, b2, b1, b0))
        bm.faces.new((t0, t1, t2, t3))
        bm.faces.new((b0, b1, t1, t0))
        bm.faces.new((b1, b2, t2, t1))
        bm.faces.new((b2, b3, t3, t2))
        bm.faces.new((b3, b0, t0, t3))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new("sloped")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new("sloped", mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = (x / 32.0, -y / 32.0, z / 32.0)
        obj.rotation_euler.z = -angle
        safe_bevel = min(bevel, w * 0.15, d * 0.15, h * 0.18) if bevel else 0
        return self.prepare(obj, color, safe_bevel, role=role, segments=1)

    def rod(self, a, b, radius, color, sides=12, inner=None, role=None, smooth=True):
        p = Vector((a[0], -a[1], a[2])) / 32.0
        q = Vector((b[0], -b[1], b[2])) / 32.0
        direction = q - p
        if direction.length < 1e-5:
            return None
        if inner is None:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=sides,
                radius=radius / 32.0,
                depth=direction.length,
                location=(p + q) / 2.0,
            )
            obj = bpy.context.object
        else:
            rings = [(radius, -1), (radius, 1), (inner, 1), (inner, -1)]
            vertices = [
                (
                    r / 32.0 * math.cos(i * math.tau / sides),
                    r / 32.0 * math.sin(i * math.tau / sides),
                    side * direction.length / 2.0,
                )
                for r, side in rings
                for i in range(sides)
            ]
            faces = [
                (
                    a_i * sides + i,
                    a_i * sides + (i + 1) % sides,
                    ((a_i + 1) % 4) * sides + (i + 1) % sides,
                    ((a_i + 1) % 4) * sides + i,
                )
                for a_i in range(4)
                for i in range(sides)
            ]
            obj = self.mesh(vertices, faces)
            obj.location = (p + q) / 2.0
        obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
        return self.prepare(obj, color, 0, role=role, smooth=smooth)

    def pipe_run(self, points, radius, color, sides=12, collar_color=None, role=None):
        """Multi-segment bent conduit/pipe with optional machined flange collars."""
        for i in range(len(points) - 1):
            a, b = points[i], points[i + 1]
            self.rod(a, b, radius, color, sides=sides, role=role)
            if collar_color and i > 0:
                pa = Vector(a)
                pb = Vector(b)
                d = pb - pa
                if d.length > 0.5:
                    step = d.normalized() * min(1.8, d.length * 0.25)
                    self.rod(tuple(pa - step * 0.5), tuple(pa + step * 0.5), radius * 1.32, collar_color, sides=sides, role="metal")

    def mesh(self, vertices, faces):
        mesh = bpy.data.meshes.new("machinery")
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new("machinery", mesh)
        bpy.context.collection.objects.link(obj)
        return obj

    def plate(self, vertices, color, role=None, thickness=0.14):
        """Keep the authored face and close its underside, 4.375 mm deep by default."""
        obj = self.mesh(
            [(x / 32.0, -y / 32.0, z / 32.0) for x, y, z in vertices],
            [tuple(reversed(range(len(vertices))))],
        )
        face = obj.data.polygons[0]
        if face.normal.z < -0.2:
            face.flip()
            obj.data.update()

        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        solid = obj.modifiers.new("plate thickness", "SOLIDIFY")
        solid.thickness = thickness / 32.0
        solid.offset = -1.0
        solid.use_rim = True
        solid.use_even_offset = True
        bpy.ops.object.modifier_apply(modifier=solid.name)

        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        return self.prepare(obj, color, 0, role=role)

    def grate(self, x, y, z, w, d, h, bars, frame_color, bar_color, angle=0, along_x=True):
        """Recessed louvered grate / ventilation grille."""
        t = min(2.2, w * 0.14, d * 0.14)
        ca, sa = math.cos(angle), math.sin(angle)

        def local(lx, ly):
            return x + lx * ca - ly * sa, y + lx * sa + ly * ca

        self.box(*local(0, -d / 2 + t / 2), z, w, t, h, frame_color, bevel=0, angle=angle, role="metal")
        self.box(*local(0, d / 2 - t / 2), z, w, t, h, frame_color, bevel=0, angle=angle, role="metal")
        self.box(*local(-w / 2 + t / 2, 0), z, t, d - 2 * t, h, frame_color, bevel=0, angle=angle, role="metal")
        self.box(*local(w / 2 - t / 2, 0), z, t, d - 2 * t, h, frame_color, bevel=0, angle=angle, role="metal")
        for i in range(bars):
            frac = (i + 0.5) / bars - 0.5
            if along_x:
                lx, ly = 0.0, frac * (d - 2 * t)
                self.box(*local(lx, ly), z + h * 0.22, w - 1.4 * t, max(0.8, (d - 2 * t) / (bars * 2.4)), h * 0.64, bar_color, bevel=0, angle=angle, role="metal")
            else:
                lx, ly = frac * (w - 2 * t), 0.0
                self.box(*local(lx, ly), z + h * 0.22, max(0.8, (w - 2 * t) / (bars * 2.4)), d - 1.4 * t, h * 0.64, bar_color, bevel=0, angle=angle, role="metal")

    def frond(self, origin, length, width, arch, yaw, pitch, color, segments=4, role="foliage"):
        """Curved, V-creased botanical leaf frond (crisp faceted blade, zero spheres)."""
        ox, oy, oz = origin
        bm = bmesh.new()
        rings = []
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)
        for i in range(segments + 1):
            s = i / segments
            # Taper: narrow stem -> broad blade -> pointed tip
            w_profile = math.sin(math.pow(s, 0.72) * math.pi) * width * 0.5
            if i == segments:
                w_profile = 0.0
            fwd = length * s
            # Gentle graceful arch rising then drooping at tip
            up = arch * math.sin(s * math.pi * 0.85) - (arch * 0.35) * (s * s)
            # Rotate (fwd, up) by pitch then yaw in native deck coordinates (X right, Y down -> -Y Blender, Z up)
            rx = fwd * cp - up * sp
            rz = fwd * sp + up * cp
            # Midrib point + left/right blade edges (V-creased upward by 0.28 * w_profile)
            crease = w_profile * 0.28
            cx = ox + rx * cy
            cy_pt = oy + rx * sy
            cz = oz + rz
            if i == segments:
                v_tip = bm.verts.new((cx / 32.0, -cy_pt / 32.0, cz / 32.0))
                rings.append((v_tip,))
            else:
                nx, ny = -sy, cy
                v_l = bm.verts.new(((cx + nx * w_profile) / 32.0, -(cy_pt + ny * w_profile) / 32.0, (cz + crease) / 32.0))
                v_m = bm.verts.new((cx / 32.0, -cy_pt / 32.0, cz / 32.0))
                v_r = bm.verts.new(((cx - nx * w_profile) / 32.0, -(cy_pt - ny * w_profile) / 32.0, (cz + crease) / 32.0))
                rings.append((v_l, v_m, v_r))
        # Build double-sided thickness-extruded crisp blade faces (top + underside)
        for i in range(segments):
            r0 = rings[i]
            r1 = rings[i + 1]
            if len(r1) == 1:
                tip = r1[0]
                bm.faces.new((r0[0], r0[1], tip))
                bm.faces.new((r0[1], r0[2], tip))
            else:
                bm.faces.new((r0[0], r0[1], r1[1], r1[0]))
                bm.faces.new((r0[1], r0[2], r1[2], r1[1]))
        # Solidify slightly (0.45 deck units) so blades have solid volume and crisp silhouettes
        geom = bm.faces[:]
        ret = bmesh.ops.solidify(bm, geom=geom, thickness=0.55 / 32.0)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new("frond")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new("frond", mesh)
        bpy.context.collection.objects.link(obj)
        return self.prepare(obj, color, 0, role=role, smooth=False)

    def foliage_cluster(self, x, y, z, height, spread, seed, stem_color, leaf_dark, leaf_mid, leaf_bright):
        """Multi-tiered architectural hydroponic botanical plant (branching stems + layered fronds, zero spheres)."""
        # Woody stepped stem / twin trunk
        lean_x = math.sin(seed * 1.7) * spread * 0.14
        lean_y = math.cos(seed * 2.3) * spread * 0.14
        mid_z = z + height * 0.45
        top_z = z + height * 0.78
        self.rod((x, y, z), (x + lean_x * 0.5, y + lean_y * 0.5, mid_z), max(1.6, spread * 0.085), stem_color, sides=7, role="polymer")
        self.rod((x + lean_x * 0.5, y + lean_y * 0.5, mid_z), (x + lean_x, y + lean_y, top_z), max(1.1, spread * 0.058), stem_color, sides=7, role="polymer")

        # Lower radiating broad dark fronds
        n_low = 6
        for i in range(n_low):
            a = seed * 0.9 + i * (math.tau / n_low) + math.sin(seed + i * 2.1) * 0.18
            flen = spread * (0.88 + 0.16 * math.sin(seed * 3.1 + i * 1.9))
            self.frond(
                (x + lean_x * 0.35, y + lean_y * 0.35, z + height * 0.30 + (i % 3) * 0.7),
                flen,
                spread * 0.34,
                height * 0.24,
                a,
                0.24 + (i % 3) * 0.045,
                leaf_dark,
                segments=4,
            )
        # Mid-tier arched sage fronds (rotated out of phase with lower tier)
        n_mid = 6
        for i in range(n_mid):
            a = seed * 0.9 + (i + 0.5) * (math.tau / n_mid) + math.cos(seed * 1.3 + i * 2.7) * 0.15
            flen = spread * (0.72 + 0.14 * math.cos(seed * 2.4 + i * 1.7))
            self.frond(
                (x + lean_x * 0.75, y + lean_y * 0.75, z + height * 0.56 + (i % 3) * 0.7),
                flen,
                spread * 0.30,
                height * 0.28,
                a,
                0.42 + (i % 3) * 0.045,
                leaf_mid,
                segments=4,
            )
        # Upper bright crown shoots (catch top key light cleanly)
        n_top = 4
        for i in range(n_top):
            a = seed * 1.5 + i * (math.tau / n_top) + 0.35
            flen = spread * (0.48 + 0.10 * math.sin(seed + i * 3.3))
            self.frond(
                (x + lean_x, y + lean_y, top_z - height * 0.05 + (i % 3) * 0.7),
                flen,
                spread * 0.24,
                height * 0.26,
                a,
                0.68 + (i % 3) * 0.045,
                leaf_bright,
                segments=3,
            )

    def brood_rib(self, points, r_start, r_end, color, sides=8, ridge=0.32, role="chitin"):
        """Sculpted tapered chitinous organic rib/tendril with dorsal spine ridge (zero bubblegum spheres)."""
        if len(points) < 2:
            return None
        bm = bmesh.new()
        pts = [Vector((p[0] / 32.0, -p[1] / 32.0, p[2] / 32.0)) for p in points]
        rings = []
        n = len(pts)
        for i, pt in enumerate(pts):
            t = i / max(1, n - 1)
            r = (r_start + (r_end - r_start) * t) / 32.0
            # Ribbed segmentation swell along spine
            seg_swell = 1.0 + 0.16 * math.sin(t * math.pi * (n - 1) * 2.0)
            r *= seg_swell
            if i == 0:
                tang = (pts[1] - pts[0]).normalized()
            elif i == n - 1:
                tang = (pts[-1] - pts[-2]).normalized()
            else:
                tang = (pts[i + 1] - pts[i - 1]).normalized()
            up_ref = Vector((0.0, 0.0, 1.0)) if abs(tang.z) < 0.92 else Vector((1.0, 0.0, 0.0))
            side = tang.cross(up_ref).normalized()
            up = side.cross(tang).normalized()
            ring = []
            for k in range(sides):
                ang = k * math.tau / sides
                ca, sa = math.cos(ang), math.sin(ang)
                # Sharp dorsal ridge along +up (ang near pi/2)
                ridge_boost = 1.0 + ridge * max(0.0, sa) ** 3
                offset = side * (ca * r) + up * (sa * r * ridge_boost)
                ring.append(bm.verts.new(pt + offset))
            rings.append(ring)
        for i in range(n - 1):
            r0, r1 = rings[i], rings[i + 1]
            for k in range(sides):
                kn = (k + 1) % sides
                bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new("brood_rib")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new("brood_rib", mesh)
        bpy.context.collection.objects.link(obj)
        return self.prepare(obj, color, 0, role=role, smooth=True)

    def brood_carapace_plate(self, x, y, z, length, width, height, yaw, pitch, color, role="chitin"):
        """Sculpted layered chitinous ridge plate (faceted organic shell, never a sphere)."""
        bm = bmesh.new()
        # 5-section arched tapered carapace ridge
        sections = [
            (-0.50, 0.25, 0.15),
            (-0.22, 0.85, 0.72),
            (0.05, 1.00, 1.00),
            (0.32, 0.78, 0.68),
            (0.52, 0.18, 0.12),
        ]
        rings = []
        for sx, sw, sh in sections:
            px = sx * length / 32.0
            hw = sw * width * 0.5 / 32.0
            hh = sh * height / 32.0
            v0 = bm.verts.new((px, -hw, 0.0))
            v1 = bm.verts.new((px, -hw * 0.55, hh * 0.75))
            v2 = bm.verts.new((px, 0.0, hh * 1.12))  # dorsal keel
            v3 = bm.verts.new((px, hw * 0.55, hh * 0.75))
            v4 = bm.verts.new((px, hw, 0.0))
            rings.append((v0, v1, v2, v3, v4))
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for k in range(4):
                bm.faces.new((r0[k], r1[k], r1[k + 1], r0[k + 1]))
            bm.faces.new((r0[4], r1[4], r1[0], r0[0]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new("carapace")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new("carapace", mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = (x / 32.0, -y / 32.0, z / 32.0)
        obj.rotation_euler = (0.0, pitch, -yaw)
        return self.prepare(obj, color, 0, role=role, smooth=True)

    def asset(self, name):
        bpy.ops.object.select_all(action="DESELECT")
        valid = [obj for obj in self.objects if obj is not None]
        for obj in valid:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = valid[0]
        bpy.ops.object.join()
        obj = bpy.context.object
        bpy.context.scene.cursor.location = (0, 0, 0)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if obj.data.color_attributes:
            obj.data.color_attributes.active_color_index = 0
        obj.name = name
        obj.data.name = name
        self.objects.clear()

    def export_atlas_glb(self, path):
        bpy.ops.export_scene.gltf(
            filepath=str(path),
            export_format="GLB",
            export_apply=True,
            export_vertex_color="ACTIVE",
            export_image_add_compressed_images=True,
            export_compressed_images_type="KTX2",
            export_compressed_images_fallback=False,
        )
        # Deduplicate shared sRGB palette atlas textures across all material roles.
        glb = path.read_bytes()
        json_size = struct.unpack_from("<I", glb, 12)[0]
        document = json.loads(glb[20 : 20 + json_size])
        textures = document.get("textures", [])
        if textures:
            if not all(entry == textures[0] for entry in textures):
                raise ValueError("The room materials must use one shared atlas")
            document["textures"] = [textures[0]]
            for material in document.get("materials", []):
                if "emissiveTexture" in material:
                    material["emissiveTexture"]["index"] = 0
                pbr = material.get("pbrMetallicRoughness", {})
                if "baseColorTexture" in pbr:
                    pbr["baseColorTexture"]["index"] = 0
        payload = json.dumps(document, separators=(",", ":")).encode()
        payload += b" " * ((-len(payload)) % 4)
        chunks = struct.pack("<I4s", len(payload), b"JSON") + payload + glb[20 + json_size :]
        path.write_bytes(struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks)

    def save(self):
        root = Path(__file__).resolve().parents[3]
        target = root / "public" / "assets" / "rooms40"
        target.mkdir(parents=True, exist_ok=True)
        path = target / (self.room + ".glb")
        if self.vertex_palette:
            bpy.ops.export_scene.gltf(
                filepath=str(path),
                export_format="GLB",
                export_apply=True,
                export_vertex_color="ACTIVE",
                export_texcoords=False,
            )
        else:
            self.export_atlas_glb(path)
