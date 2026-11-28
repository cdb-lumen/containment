"""Original ring-loft, cut-plate and skin construction for the two actors. MIT."""
from math import cos, sin, tau
from functools import lru_cache
import bpy
from mathutils import Vector as V


@lru_cache(None)
def pigment(code):
    rgb = [int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb)


class Surface:
    def __init__(self):
        self.points, self.faces, self.colors = [], [], []
        self.weights, self.finishes = [], []
        self.bone = None
        self.finish = 0

    def rings(self, rows, color, weights=None):
        """Join closed cross-sections; color may vary across and along the part."""
        start = len(self.points)
        count = len(rows[0])
        for i, row in enumerate(rows):
            for j, point in enumerate(row):
                self.points.append(point)
                tint = color(i, j) if callable(color) else color
                self.colors.append(pigment(tint))
                self.weights.append(weights[i] if weights is not None else self.bone)
                self.finishes.append(self.finish)
        self.faces.append(tuple(start + j for j in reversed(range(count))))
        for i in range(len(rows) - 1):
            for j in range(count):
                a = start + i * count + j
                b = start + i * count + (j + 1) % count
                self.faces.append((a, b, b + count, a + count))
        self.faces.append(tuple(start + (len(rows) - 1) * count + j for j in range(count)))

    def sweep(self, points, radii, color, n=12, guide=(0, 1, 0), weights=None, power=1):
        """Elliptical or soft-cornered profile swept on a local tangent frame."""
        points = list(map(V, points))
        rows = []
        for i, (p, (rx, ry)) in enumerate(zip(points, radii)):
            axis = (points[min(i + 1, len(points)-1)] - points[max(i-1, 0)]).normalized()
            guide_vec = V(guide)
            if abs(guide_vec.normalized().dot(axis)) > .97:
                guide_vec = V((1, 0, 0)) if abs(axis.x) < .9 else V((0, 0, 1))
            u = (guide_vec - guide_vec.dot(axis) * axis).normalized()
            v = axis.cross(u)
            ring = []
            for j in range(n):
                x, y = cos(tau*j/n), sin(tau*j/n)
                x, y = (1 if x > 0 else -1)*abs(x)**power, (1 if y > 0 else -1)*abs(y)**power
                ring.append(p + u*(rx*x) + v*(ry*y))
            rows.append(ring)
        self.rings(rows, color, weights)

    def ovoid(self, center, radii, color, n=16, m=10):
        x, y, z = center
        rx, ry, rz = radii
        self.sweep([(x,y,z+rz*sin(tau*((i+.03)/(m+.06)-.5)/2)) for i in range(m+1)],
                   [(rx*cos(tau*((i+.03)/(m+.06)-.5)/2),ry*cos(tau*((i+.03)/(m+.06)-.5)/2)) for i in range(m+1)],
                   color, n, (1,0,0))

    def object(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(ob)
        colors = mesh.color_attributes.new(name='Patina', type='FLOAT_COLOR', domain='POINT')
        colors.data.foreach_set('color', [c for row in self.colors for c in (*row, 1)])
        mesh.color_attributes.active_color = colors
        uv = mesh.uv_layers.new(name='Finish')
        uv.data.foreach_set('uv', [c for loop in mesh.loops for c in ((self.finishes[loop.vertex_index]+.5)/4, .5)])
        for p in mesh.polygons:
            p.use_smooth = True
        groups = {}
        for i, spec in enumerate(self.weights):
            if isinstance(spec, str):
                spec = {spec: 1.}
            for key, weight in spec.items():
                if key not in groups:
                    groups[key] = ob.vertex_groups.new(name=key)
                groups[key].add([i], weight, 'REPLACE')
        return ob


def finish_material():
    """Four opaque PBR finishes share a palette UV and linear vertex albedo."""
    mat = bpy.data.materials.new('Cuticle, membrane, horn and photophore')
    mat.use_nodes = True
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    color = tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Patina'
    tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])

    def chip(name, chips, colorspace):
        im = bpy.data.images.new(name, 4, 1, alpha=False)
        im.colorspace_settings.name = colorspace
        im.pixels[:] = [v for rgb in chips for v in (*rgb, 1)]
        im.pack()
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = im
        node.interpolation = 'Closest'
        return node

    mr = chip('Polish at the cuticle edge', [(1,.32,.27),(1,.49,.025),(1,.36,.11),(1,.22,.09)], 'Non-Color')
    separate = tree.nodes.new('ShaderNodeSeparateColor')
    tree.links.new(mr.outputs['Color'], separate.inputs[0])
    tree.links.new(separate.outputs['Green'], shader.inputs['Roughness'])
    tree.links.new(separate.outputs['Blue'], shader.inputs['Metallic'])
    emission = chip('Amber eye organs', [(0,0,0)]*3 + [(1,.34,.025)], 'sRGB')
    tree.links.new(emission.outputs[0], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = 1
    mat.use_backface_culling = True
    return mat
