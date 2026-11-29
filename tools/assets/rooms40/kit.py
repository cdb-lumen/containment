"""Generate a batched room kit. Coordinates are native XY deck units with Z up."""
from pathlib import Path
import json
import math
import struct
import bpy
from mathutils import Vector

class Kit:
    def __init__(self, room, colors, vertex_palette=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.room = room
        self.palette = {name: i for i, name in enumerate(colors)}
        self.objects = []
        self.vertex_palette = vertex_palette
        self.colors = colors
        self.finish = bpy.data.materials.new("dress40-" + room)
        self.finish.use_nodes = True
        nodes = self.finish.node_tree.nodes
        links = self.finish.node_tree.links
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = .71
        shader.inputs["Metallic"].default_value = .16
        shader.inputs["Emission Strength"].default_value = .32
        if vertex_palette:
            shader.inputs["Emission Strength"].default_value = 0
            return
        atlas = bpy.data.images.new("room-palette", width=64, height=32, alpha=False)
        swatches = list(colors.values())
        pixels = []
        for y in range(32):
            for x in range(64):
                i = x // 8 + (y // 8) * 8
                rgb = swatches[i] if i < len(swatches) else 0
                pixels.extend([((rgb >> shift) & 255) / 255 for shift in (16, 8, 0)] + [1])
        atlas.pixels = pixels
        atlas.pack()
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = atlas
        texture.interpolation = "Closest"
        links.new(texture.outputs["Color"], shader.inputs["Base Color"])
        links.new(texture.outputs["Color"], shader.inputs["Emission Color"])

    def prepare(self, obj, color, bevel):
        if bevel:
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            mod = obj.modifiers.new("machined edges", "BEVEL")
            mod.width = bevel / 32
            mod.segments = 1
            bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.data.materials.clear()
        obj.data.materials.append(self.finish)
        uv = obj.data.uv_layers.active or obj.data.uv_layers.new()
        token = self.palette[color]
        for loop in uv.data:
            loop.uv = ((token % 8 + .5) / 8, (token // 8 + .5) / 4)
        tint = obj.data.color_attributes.new(name="finish", type="BYTE_COLOR", domain="CORNER")
        rgb = tuple(((self.colors[color] >> shift) & 255) / 255 for shift in (16, 8, 0))
        linear = tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb)
        for poly in obj.data.polygons:
            tone = .92 if poly.normal.z > .6 else .67
            for index in poly.loop_indices:
                tint.data[index].color = (*[v * tone for v in linear], 1) if self.vertex_palette else (tone, tone, tone, 1)
        self.objects.append(obj)
        return obj

    def box(self, x, y, z, w, d, h, color, bevel=1, angle=0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x/32,-y/32,z/32))
        obj = bpy.context.object
        obj.scale = (w/32,d/32,h/32)
        obj.rotation_euler.z = -angle
        return self.prepare(obj, color, bevel)

    def rod(self, a, b, radius, color, sides=12, inner=None):
        p = Vector((a[0],-a[1],a[2])) / 32
        q = Vector((b[0],-b[1],b[2])) / 32
        direction = q-p
        if inner is None:
            bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius/32,
                depth=direction.length, location=(p+q)/2)
            obj = bpy.context.object
        else:
            rings = [(radius, -1), (radius, 1), (inner, 1), (inner, -1)]
            vertices = [(r/32*math.cos(i*math.tau/sides),r/32*math.sin(i*math.tau/sides),side*direction.length/2)
                        for r, side in rings for i in range(sides)]
            faces = [(a*sides+i,a*sides+(i+1)%sides,((a+1)%4)*sides+(i+1)%sides,((a+1)%4)*sides+i)
                     for a in range(4) for i in range(sides)]
            obj = self.mesh(vertices, faces)
            obj.location = (p+q)/2
        obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
        return self.prepare(obj, color, 0)

    def mesh(self, vertices, faces):
        mesh = bpy.data.meshes.new("machinery")
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new("machinery", mesh)
        bpy.context.collection.objects.link(obj)
        return obj

    def plate(self, vertices, color):
        obj = self.mesh([(x/32,-y/32,z/32) for x,y,z in vertices],
                        [tuple(reversed(range(len(vertices))))])
        return self.prepare(obj, color, 0)

    def asset(self, name):
        bpy.ops.object.select_all(action="DESELECT")
        for obj in self.objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = self.objects[0]
        bpy.ops.object.join()
        obj = bpy.context.object
        bpy.context.scene.cursor.location = (0,0,0)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.name = name
        obj.data.name = name
        self.objects.clear()

    def export_atlas_glb(self, path):
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_apply=True,
            export_vertex_color="ACTIVE", export_image_add_compressed_images=True,
            export_compressed_images_type="KTX2", export_compressed_images_fallback=False)
        # The exporter assigns independent texture indices to base and emissive
        # even when they share the same sRGB image and sampler.
        glb = path.read_bytes()
        json_size = struct.unpack_from("<I", glb, 12)[0]
        document = json.loads(glb[20:20+json_size])
        textures = document["textures"]
        if not all(entry == textures[0] for entry in textures):
            raise ValueError("The room material must use one shared atlas")
        document["textures"] = [textures[0]]
        for material in document["materials"]:
            material["emissiveTexture"]["index"] = 0
            material["pbrMetallicRoughness"]["baseColorTexture"]["index"] = 0
        payload = json.dumps(document, separators=(",", ":")).encode()
        payload += b" " * ((-len(payload)) % 4)
        chunks = struct.pack("<I4s", len(payload), b"JSON") + payload + glb[20+json_size:]
        path.write_bytes(struct.pack("<4sII", b"glTF", 2, 12+len(chunks)) + chunks)

    def save(self):
        root = Path(__file__).resolve().parents[3]
        target = root / "public" / "assets" / "rooms40"
        target.mkdir(parents=True, exist_ok=True)
        path = target / (self.room + ".glb")
        if self.vertex_palette:
            bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_apply=True,
                export_vertex_color="ACTIVE", export_texcoords=False)
        else:
            self.export_atlas_glb(path)
