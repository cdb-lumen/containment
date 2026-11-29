"""Pose sheets for contract-bound creature ranks on the native M10 clips. MIT.

Skinning uses the exact glTF joint matrices (rig.py), so the image shows what
the runtime's skeleton does to the exported vertices. The actor is fitted like
the runtime: legacy `stand` bounding-box centre, ground at its lowest vertex,
then the idle (m10-idle at 0.5 s) radial footprint scaled to 0.94 x body radius.

blender -b -t 3 -P review.py -- model.glb family out/dir --rank base \
    [--poses idle=m10-idle:.5 stride=m10-run:.25 ...] [--engine CYCLES]
"""
import argparse
import math
import re
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from rig import Rig, read_glb, accessor  # noqa: E402

RADIUS = {'crawler': 14 * 1.25, 'stalker': 17 * 1.2, 'spitter': 18 * 1.25, 'carrier': 28 * 1.10,
          'brute': 33 * 1.3}
DEFAULT_POSES = ['portrait=m10-idle:.5', 'idle=m10-idle:.5', 'stride=m10-run:.25',
                 'attack=m10-strike:.5', 'rear=m10-run:.75']
VIEWS = {'portrait': (3.3, -5.8, 2.6), 'rear': (-2.1, 4.7, 7.0), 'side': (7, 0, 1.4), 'low': (4.2, -5.2, 1.6),
         'top': (0, -.01, 8), 'front': (0, -7, 2.4)}


def arguments():
    p = argparse.ArgumentParser()
    p.add_argument('model', type=Path)
    p.add_argument('family')
    p.add_argument('out', type=Path)
    p.add_argument('--rank', default='base')
    p.add_argument('--poses', nargs='*', default=DEFAULT_POSES)
    p.add_argument('--engine', default='CYCLES')
    p.add_argument('--samples', type=int, default=12)
    p.add_argument('--res', type=int, default=512)
    p.add_argument('--span', type=float)
    p.add_argument('--aspect', type=float)
    p.add_argument('--radius', type=float, help='Fitted body radius in metres')
    p.add_argument('--sheet', type=Path)
    p.add_argument('--light', default='review', choices=['review', 'deck'])
    p.add_argument('--warden', action='store_true', help='Emulate the runtime Warden recoil jaw (labels with "stun" open it)')
    return p.parse_args(sys.argv[sys.argv.index('--') + 1:])


def load_rank(path, rank):
    doc, binary = read_glb(path)
    node = next(n for n in doc['nodes'] if 'mesh' in n and re.match(rf'k11-[a-z]+-{rank}$', n.get('name', '')))
    prim = doc['meshes'][node['mesh']]['primitives'][0]
    a = prim['attributes']
    data = {k: accessor(doc, binary, a[k]) for k in a}
    data['indices'] = accessor(doc, binary, prim['indices'])[:, 0].astype(int)
    data['extras'] = node.get('extras', {})
    images = []
    for im in doc.get('images', []):
        view = doc['bufferViews'][im['bufferView']]
        start = view.get('byteOffset', 0)
        images.append(binary[start:start + view['byteLength']])
    data['material'] = doc['materials'][prim.get('material', 0)]
    data['textures'] = doc.get('textures', [])
    data['images'] = images
    return data


def skin(data, matrices):
    pos = data['POSITION']
    hom = np.c_[pos, np.ones(len(pos))]
    stack = np.stack(matrices)
    out = np.zeros((len(pos), 3))
    nrm = np.zeros((len(pos), 3))
    for c in range(4):
        j = data['JOINTS_0'][:, c].astype(int)
        w = data['WEIGHTS_0'][:, c][:, None]
        m = stack[j]
        out += w * np.einsum('nij,nj->ni', m, hom)[:, :3]
        if 'NORMAL' in data:
            nrm += w * np.einsum('nij,nj->ni', m[:, :3, :3], data['NORMAL'])
    if 'NORMAL' in data:
        nrm /= np.maximum(1e-9, np.linalg.norm(nrm, axis=1))[:, None]
    return out, nrm


def material_for(data, name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    gm = data['material']
    pbr = gm.get('pbrMetallicRoughness', {})
    bsdf.inputs['Roughness'].default_value = pbr.get('roughnessFactor', .6)
    bsdf.inputs['Metallic'].default_value = pbr.get('metallicFactor', 0)
    if 'COLOR_0' in data:
        vc = tree.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        tree.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*pbr.get('baseColorFactor', [.4, .4, .4, 1])[:3], 1)

    def image(tex_index, colorspace):
        source = data['textures'][tex_index]['source']
        path = Path(bpy.app.tempdir) / f'{name}-{source}.png'
        path.write_bytes(data['images'][source])
        im = bpy.data.images.load(str(path))
        im.colorspace_settings.name = colorspace
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = im
        node.interpolation = 'Closest'
        return node
    def usable(ref):
        return ref is not None and 'source' in data['textures'][ref['index']]
    if usable(pbr.get('metallicRoughnessTexture')):
        mr = image(pbr['metallicRoughnessTexture']['index'], 'Non-Color')
        sep = tree.nodes.new('ShaderNodeSeparateColor')
        tree.links.new(mr.outputs['Color'], sep.inputs[0])
        mul_r = tree.nodes.new('ShaderNodeMath')
        mul_r.operation = 'MULTIPLY'
        mul_r.inputs[1].default_value = pbr.get('roughnessFactor', 1)
        tree.links.new(sep.outputs['Green'], mul_r.inputs[0])
        tree.links.new(mul_r.outputs[0], bsdf.inputs['Roughness'])
        mul_m = tree.nodes.new('ShaderNodeMath')
        mul_m.operation = 'MULTIPLY'
        mul_m.inputs[1].default_value = pbr.get('metallicFactor', 1)
        tree.links.new(sep.outputs['Blue'], mul_m.inputs[0])
        tree.links.new(mul_m.outputs[0], bsdf.inputs['Metallic'])
    if usable(gm.get('emissiveTexture')):
        em = image(gm['emissiveTexture']['index'], 'sRGB')
        tree.links.new(em.outputs['Color'], bsdf.inputs['Emission Color'])
        strength = gm.get('extensions', {}).get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1)
        bsdf.inputs['Emission Strength'].default_value = strength * max(gm.get('emissiveFactor', [1, 1, 1]))
    # Single-sided like the runtime: back faces render transparent, so inverted
    # winding shows up as holes in review instead of looking intact.
    out = tree.nodes.get('Material Output')
    geo = tree.nodes.new('ShaderNodeNewGeometry')
    clear = tree.nodes.new('ShaderNodeBsdfTransparent')
    mixer = tree.nodes.new('ShaderNodeMixShader')
    tree.links.new(geo.outputs['Backfacing'], mixer.inputs[0])
    tree.links.new(bsdf.outputs[0], mixer.inputs[1])
    tree.links.new(clear.outputs[0], mixer.inputs[2])
    tree.links.new(mixer.outputs[0], out.inputs['Surface'])
    mat.use_backface_culling = True
    return mat


def build_mesh(name, pts, data, mat):
    idx = data['indices'].reshape(-1, 3)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(pts.tolist(), [], idx.tolist())
    mesh.update()
    if 'COLOR_0' in data:
        col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        c = data['COLOR_0']
        if c.shape[1] == 3:
            c = np.c_[c, np.ones(len(c))]
        col.data.foreach_set('color', c.ravel())
    if 'TEXCOORD_0' in data:
        uv = mesh.uv_layers.new(name='UV')
        loops = np.zeros(len(mesh.loops), int)
        mesh.loops.foreach_get('vertex_index', loops)
        t = data['TEXCOORD_0'][loops].copy()
        t[:, 1] = 1 - t[:, 1]
        uv.data.foreach_set('uv', t.ravel())
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    if data.get('_normals') is not None:
        mesh.normals_split_custom_set_from_vertices(data['_normals'].tolist())
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()


def area(name, pos, colour, power, size, target):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.size = power, colour, size
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = pos
    aim(ob, target)


def main():
    opt = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    rig = Rig(opt.family)
    data = load_rank(opt.model, opt.rank)
    aspect = opt.aspect or float(data['extras'].get('k11Aspect', 1) or 1)
    # Runtime fit: base rank 'stand' bounds give the centre and ground.
    base = data if opt.rank == 'base' else load_rank(opt.model, 'base')
    stand, _ = skin(base, rig.skinning('stand', 0.) if 'stand' in rig.clips else rig.skinning())
    stand[:, 2] *= aspect
    lo, hi = stand.min(0), stand.max(0)
    centre = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    idle, _ = skin(base, rig.skinning('m10-idle', .5))
    idle[:, 2] *= aspect
    radial = np.hypot(idle[:, 0] - centre[0], idle[:, 1] - centre[1]).max()
    radius = opt.radius or RADIUS[opt.family] / 32 * (1.3 if opt.rank == 'elite' else 1)
    scale = radius * .94 / radial
    print(f'fit: centre {centre.round(3)} radial {radial:.3f} scale {scale:.4f} aspect {aspect}')
    mat = material_for(data, 'Candidate finish')
    span = opt.span or radius * 2 * 1.42
    focus = Vector((0, 0, .5 * radius))
    deck = bpy.data.materials.new('Review deck')
    deck.use_nodes = True
    d = deck.node_tree.nodes.get('Principled BSDF')
    d.inputs['Base Color'].default_value = (.048, .060, .072, 1)
    d.inputs['Roughness'].default_value = .88
    bpy.ops.mesh.primitive_plane_add(size=60)
    bpy.context.object.data.materials.append(deck)
    if opt.light == 'review':
        area('Key', (-3, -4, 7), (1, .86, .72), 640, 4, focus)
        area('Return', (2, 4, 5), (.58, .79, 1), 620, 3, focus)
        area('Fill', (4, -3, 3), (.85, .91, 1), 280, 3, focus)
    scene.world = bpy.data.worlds.new('Review studio')
    scene.world.color = (.09, .09, .09)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = span
    scene.render.engine = opt.engine
    if opt.engine == 'CYCLES':
        scene.cycles.samples = opt.samples
        scene.cycles.use_denoising = True
        scene.render.threads_mode = 'FIXED'
        scene.render.threads = 3
    else:
        scene.display.shading.light = 'STUDIO'
        scene.display.shading.color_type = 'VERTEX' if 'COLOR_0' in data else 'MATERIAL'
    scene.render.resolution_x = scene.render.resolution_y = opt.res
    opt.out.mkdir(parents=True, exist_ok=True)
    written = []
    for spec in opt.poses:
        label, rest = spec.split('=')
        clip, t = rest.split(':')
        t = float(t)
        if clip not in rig.clips:
            print('missing clip', clip)
            continue
        dur = rig.duration(clip)
        time = t * dur if t <= 1 else t
        mats = rig.skinning(clip, time)
        if opt.warden:
            # Runtime WardenRecoil: the jaw rides the head and hinges at bind (3.90, 0, 3.50).
            jn = {rig.names[j]: k for k, j in enumerate(rig.joints)}
            a = np.radians(6 + (70 if 'stun' in label else 0))
            R = np.eye(4)
            R[:3, :3] = [[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]
            hinge = np.array((3.90, 0., 3.50))
            R[:3, 3] = hinge - R[:3, :3] @ hinge
            mats = list(mats)
            mats[jn['jaw']] = mats[jn['head']] @ R
        pts, nrm = skin(data, mats)
        pts[:, 2] *= aspect
        pts -= centre
        pts *= scale
        # Source +X forward -> Blender -Y (review convention, as pose_review --yaw).
        pts = np.c_[pts[:, 1], -pts[:, 0], pts[:, 2]]
        if aspect == 1 and 'NORMAL' in data:
            data['_normals'] = np.c_[nrm[:, 1], -nrm[:, 0], nrm[:, 2]]
        else:
            data['_normals'] = None
        ob = build_mesh(label, pts, data, mat)
        view = label.split('-')[0]
        offset = VIEWS.get(view, (2.1, -4.7, 7.0))
        cam.location = focus + Vector(offset)
        aim(cam, focus)
        path = (opt.out / f'{label}.png').resolve()
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        written.append(path)
        bpy.data.objects.remove(ob)
    if opt.sheet and written:
        compose(written, opt.sheet, opt.res)


def compose(paths, out, size):
    images = [bpy.data.images.load(str(p)) for p in paths]
    cols = min(5, len(images))
    rows = (len(images) + cols - 1) // cols
    px = np.zeros((size * rows, size * cols, 4), np.float32)
    for i, im in enumerate(images):
        a = np.array(im.pixels[:], np.float32).reshape(size, size, 4)
        r, c = rows - 1 - i // cols, i % cols
        px[r * size:(r + 1) * size, c * size:(c + 1) * size] = a
    sheet = bpy.data.images.new('sheet', size * cols, size * rows)
    sheet.pixels[:] = px.ravel()
    sheet.filepath_raw = str(out)
    sheet.file_format = 'JPEG' if str(out).endswith('.jpg') else 'PNG'
    bpy.context.scene.render.image_settings.quality = 88
    sheet.save()


main()
