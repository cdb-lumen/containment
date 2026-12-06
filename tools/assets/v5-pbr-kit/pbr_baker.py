"""V5 exploded selected-to-active Cycles PBR baker. Original MIT work.

Run inside ``blender -b -t 3``. Cycles uses the desktop GPU through
``tools/assets/k10-marine/render_device.py`` (Metal on the authoring Mac).

Inputs are ``(low, high, palette)`` triples from ``sculpt.build_high``: the low
game skin with an ``Atlas`` UV, and its high-poly source sharing ``v5_part``
ids. Outputs are four RGB8 maps for one shared glTF material (every map is
written as PNG; base, normal and ORM ship as 4:4:4 JPEG, see ``FORMATS``):

=================  ======  ==========  ==================================================
glTF slot          size    colour      content
=================  ======  ==========  ==================================================
baseColorTexture   1024²   sRGB        zone albedo, pointiness edge chips, AO cavities
normalTexture      1024²   Non-Color   OpenGL (+Y) tangent space, high -> low
ormTexture         512²    Non-Color   R = AO, G = roughness, B = metalness; bound to both
                                       ``occlusionTexture`` and ``metallicRoughnessTexture``
emissiveTexture    512²    sRGB        photophores, fissures, vent cores
=================  ======  ==========  ==================================================

Every part is moved to its own grid cell before the high -> low bakes, so a
ray from one plate can never land on a neighbouring plate, claw or tooth
(the ``k12-hero/bake.py`` exploded method). Contact AO between parts is baked
separately on the assembled low skin and multiplied into the AO channel.
"""
from math import ceil, sqrt
from pathlib import Path
import os
import struct
import subprocess
import sys  # noqa: F401
import zlib

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[3]


def choose_render_device(scene):
    """K10's GPU picker, loaded by path so k10-marine never shadows other ``contract`` modules."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('k10_render_device', ROOT / 'tools/assets/k10-marine/render_device.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.choose_render_device(scene)

SIZES = {'basecolor': 1024, 'normal': 1024, 'orm': 512, 'emissive': 512}
# Final encodings. Every map is first written as an RGB8 PNG; base, normal and
# ORM are then re-encoded as 4:4:4 JPEG (no chroma subsampling, so normal X/Y
# stay independent). Pass ``formats={kind: 'png'}`` for an all-PNG material:
# four 1024/512 PNGs of a three-rank atlas measured 3.6 MB, which cannot meet
# the 2.5 MB packed-actor budget, while these settings measured ~1 MB.
FORMATS = {'basecolor': ('jpeg', 88), 'normal': ('jpeg', 90), 'orm': ('jpeg', 86), 'emissive': ('png', None)}


# --------------------------------------------------------------------------
# Palettes (sRGB hex) and the zone material

def hexrgb(code):
    rgb = [int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb) + (1.,)


BRUTE = {
    'shell': '27443f', 'shell_hi': '3b665c', 'edge': '9b9472', 'trim': '7d5a31', 'trim_hi': 'd2a463',
    'flesh': '4f2241', 'flesh_hi': '7a3a60', 'membrane': '2e1426', 'ivory': 'd9ccb0', 'ivory_root': '6b5843',
    'glow': 'ff6a12', 'glow_hi': 'ffc463',
}
FINISH = {  # roughness, metalness
    'shell': (.36, 0.), 'edge': (.28, 0.), 'trim': (.34, .95), 'flesh': (.56, 0.), 'membrane': (.44, 0.),
    'ivory': (.46, 0.), 'glow': (.34, 0.),
}


class _Graph:
    """Tiny node-graph builder (positions are irrelevant in background mode)."""

    def __init__(self, material):
        self.tree = material.node_tree
        self.tree.nodes.clear()
        self.n, self.link = self.tree.nodes, self.tree.links.new

    def node(self, kind, **props):
        node = self.n.new(kind)
        for key, value in props.items():
            setattr(node, key, value)
        return node

    def rgb(self, value):
        node = self.node('ShaderNodeRGB')
        node.outputs[0].default_value = value
        return node.outputs[0]

    def value(self, v):
        node = self.node('ShaderNodeValue')
        node.outputs[0].default_value = v
        return node.outputs[0]

    def _in(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.link(value, socket)
        else:
            socket.default_value = value

    def mix(self, a, b, fac, color=True):
        node = self.node('ShaderNodeMix', data_type='RGBA' if color else 'FLOAT', clamp_factor=True)
        kind = 'Color' if color else 'Float'
        self._in(self._id(node.inputs, 'Factor_Float'), fac)
        self._in(self._id(node.inputs, f'A_{kind}'), a)
        self._in(self._id(node.inputs, f'B_{kind}'), b)
        return self._id(node.outputs, f'Result_{kind}')

    @staticmethod
    def _id(sockets, identifier):
        return next(s for s in sockets if s.identifier == identifier)

    def math(self, op, a, b=0., clamp=False):
        node = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        self._in(node.inputs[0], a)
        self._in(node.inputs[1], b)
        return node.outputs[0]

    def scale(self, color, factor):
        node = self.node('ShaderNodeVectorMath', operation='SCALE')
        self._in(node.inputs[0], color)
        self._in(node.inputs['Scale'], factor)
        return node.outputs[0]

    def ramp(self, value, lo, hi):
        node = self.node('ShaderNodeMapRange', clamp=True)
        self._in(node.inputs['Value'], value)
        node.inputs['From Min'].default_value = lo
        node.inputs['From Max'].default_value = hi
        return node.outputs['Result']


def zone_material(name, palette, mode):
    """Cycles material on the high source; ``mode`` is albedo, orm or emissive.

    The material emits the requested data so every channel bakes as EMIT from
    the high surface: geometric pointiness drives worn edge chips and polished
    bronze margins, a local AO node darkens grooves and fibres, and two noise
    fields mottle shell and flesh.
    """
    mat = bpy.data.materials.get(f'{name}-{mode}') or bpy.data.materials.new(f'{name}-{mode}')
    mat.use_nodes = True
    g = _Graph(mat)
    p = {k: hexrgb(v) for k, v in palette.items()}
    zone = g.node('ShaderNodeAttribute', attribute_name='Zone')
    zone2 = g.node('ShaderNodeAttribute', attribute_name='Zone2')
    sep = g.node('ShaderNodeSeparateColor')
    g.link(zone.outputs['Color'], sep.inputs[0])
    sep2 = g.node('ShaderNodeSeparateColor')
    g.link(zone2.outputs['Color'], sep2.inputs[0])
    trim, flesh, ivory = sep.outputs['Red'], sep.outputs['Green'], sep.outputs['Blue']
    glow = zone.outputs['Alpha']
    membrane = sep2.outputs['Red']
    value = g.math('MULTIPLY', sep2.outputs['Green'], 2.)
    geo = g.node('ShaderNodeNewGeometry')
    coords = g.node('ShaderNodeTexCoord').outputs['Object']
    mottle_tex = g.node('ShaderNodeTexNoise')
    mottle_tex.inputs['Scale'].default_value = 3.5
    mottle_tex.inputs['Detail'].default_value = 6
    g.link(coords, mottle_tex.inputs['Vector'])
    mottle = g.ramp(mottle_tex.outputs['Fac'], .32, .68)
    chip_tex = g.node('ShaderNodeTexNoise')
    chip_tex.inputs['Scale'].default_value = 22
    chip_tex.inputs['Detail'].default_value = 4
    g.link(coords, chip_tex.inputs['Vector'])
    edge = g.ramp(geo.outputs['Pointiness'], .515, .575)
    chips = g.math('MULTIPLY', edge, g.ramp(chip_tex.outputs['Fac'], .40, .55), clamp=True)
    ao_node = g.node('ShaderNodeAmbientOcclusion', samples=16, only_local=True)
    ao_node.inputs['Distance'].default_value = .09
    ao = ao_node.outputs['AO']
    membrane_only = g.math('MULTIPLY', membrane, g.math('SUBTRACT', 1., ivory, clamp=True))

    def layer(base, trim_v, flesh_v, membrane_v, ivory_v, glow_v, color):
        out = g.mix(base, trim_v, trim, color)
        out = g.mix(out, flesh_v, flesh, color)
        out = g.mix(out, membrane_v, membrane_only, color)
        out = g.mix(out, ivory_v, ivory, color)
        return g.mix(out, glow_v, glow, color)

    if mode == 'albedo':
        shell = g.scale(g.mix(p['shell'], p['shell_hi'], mottle), g.math('MINIMUM', value, 1.25))
        shell = g.mix(shell, p['edge'], chips)
        trim_c = g.mix(g.mix(p['trim'], p['trim_hi'], g.math('MULTIPLY', mottle, .35)), p['trim_hi'], edge)
        flesh_c = g.mix(p['flesh'], p['flesh_hi'], mottle)
        ivory_c = g.mix(p['ivory_root'], p['ivory'], g.ramp(value, .55, 1.05))
        ivory_c = g.mix(ivory_c, p['ivory'], edge)
        color = layer(shell, trim_c, flesh_c, p['membrane'], ivory_c, p['glow'], True)
        color = g.scale(color, g.mix(.5, 1., ao, color=False))
    elif mode == 'orm':
        r = {k: v[0] for k, v in FINISH.items()}
        m = {k: v[1] for k, v in FINISH.items()}
        shell_r = g.mix(g.mix(r['shell'] - .05, r['shell'] + .08, mottle, color=False), r['edge'], chips, color=False)
        rough = layer(shell_r, g.mix(r['trim'], .22, edge, color=False), g.mix(r['flesh'] - .06, r['flesh'] + .06, mottle, color=False),
                      r['membrane'], r['ivory'], r['glow'], False)
        rough = g.math('ADD', rough, g.math('MULTIPLY', g.math('SUBTRACT', 1., ao), .16), clamp=True)
        metal = layer(m['shell'], g.mix(m['trim'] - .1, 1., edge, color=False), 0., 0., 0., 0., False)
        comb = g.node('ShaderNodeCombineColor')
        g.link(ao, comb.inputs['Red'])
        g.link(rough, comb.inputs['Green'])
        g.link(metal, comb.inputs['Blue'])
        color = comb.outputs[0]
    elif mode == 'emissive':
        hot = g.mix(p['glow'], p['glow_hi'], g.ramp(mottle_tex.outputs['Fac'], .45, .7))
        color = g.scale(hot, g.math('MULTIPLY', glow, g.mix(.35, 1., ao, color=False)))
    else:
        raise ValueError(mode)
    emit = g.node('ShaderNodeEmission')
    g.link(color, emit.inputs['Color'])
    emit.inputs['Strength'].default_value = 1.
    out = g.node('ShaderNodeOutputMaterial')
    g.link(emit.outputs[0], out.inputs['Surface'])
    return mat


# --------------------------------------------------------------------------
# PNG output (RGB8, adaptive per-row filters, zlib level 9 ~ Blender compression 95)

def write_png(path, rgb, *, srgb):
    """Write float RGB rows (Blender bottom-up order) as an RGB8 PNG."""
    data = np.clip(rgb[..., :3], 0, 1)
    if srgb:
        data = np.where(data <= .0031308, data * 12.92, 1.055 * np.power(data, 1 / 2.4) - .055)
    pix = np.round(data * 255).astype(np.uint8)[::-1]
    h, w, _ = pix.shape
    cur = pix.reshape(h, w * 3).astype(np.int16)
    up = np.vstack([np.zeros((1, w * 3), np.int16), cur[:-1]])
    left = np.hstack([np.zeros((h, 3), np.int16), cur[:, :-3]])
    upleft = np.hstack([np.zeros((h, 3), np.int16), up[:, :-3]])
    pa, pb, pc = np.abs(up - upleft), np.abs(left - upleft), np.abs(left + up - 2 * upleft)
    paeth = np.where((pa <= pb) & (pa <= pc), left, np.where(pb <= pc, up, upleft))
    candidates = [cur, cur - left, cur - up, cur - (left + up) // 2, cur - paeth]
    filtered = [(c % 256).astype(np.uint8) for c in candidates]
    cost = np.stack([np.abs(f.astype(np.int8).astype(np.int16)).sum(1) for f in filtered])
    choice = cost.argmin(0)
    raw = bytearray()
    for y in range(h):
        raw.append(int(choice[y]))
        raw.extend(filtered[choice[y]][y].tobytes())

    def chunk(kind, body):
        return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    Path(path).write_bytes(png)
    return Path(path)


def _image(name, size, fill):
    img = bpy.data.images.get(name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.tile(np.array(fill, np.float32), size * size))
    return img


def _pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def _soften(px):
    """1-px binomial smooth: removes Cycles sample grain (and PNG entropy), keeps relief.

    Island margins extend colour well past one texel, so no background bleeds in.
    """
    out = px.copy()
    for axis in (0, 1):
        out = .25 * np.roll(out, 1, axis) + .5 * out + .25 * np.roll(out, -1, axis)
    return out


def _target(obj, image, materials=None):
    if materials is not None:
        # Direct role bakes keep the polygon material indices. All roles
        # share the target image, not a zone shader or a second UV layout.
        for slot, material in zip(obj.material_slots, materials):
            slot.material = material
            nodes = material.node_tree.nodes
            node = nodes.get('v5-target') or nodes.new('ShaderNodeTexImage')
            node.name = 'v5-target'
            node.image = image
            nodes.active = node
        return
    mat = bpy.data.materials.get('v5-bake-target') or bpy.data.materials.new('v5-bake-target')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    node = nodes.get('v5-target') or nodes.new('ShaderNodeTexImage')
    node.name = 'v5-target'
    node.image = image
    nodes.active = node
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def _vertex_parts(obj):
    mesh = obj.data
    parts = np.empty(len(mesh.polygons), np.int32)
    mesh.attributes['v5_part'].data.foreach_get('value', parts)
    totals = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get('loop_total', totals)
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', loops)
    out = np.zeros(len(mesh.vertices), np.int32)
    out[loops] = np.repeat(parts, totals)
    return out


class Exploder:
    """Move every (object group, part) to its own grid cell and back."""

    def __init__(self, groups):
        self.rest, self.offset = {}, {}
        keys, extent = [], 0.
        for g, objs in enumerate(groups):
            for o in objs:
                co = np.empty(len(o.data.vertices) * 3, np.float32)
                o.data.vertices.foreach_get('co', co)
                co = co.reshape(-1, 3)
                parts = _vertex_parts(o)
                self.rest[o] = (co, parts, g)
                for part in np.unique(parts):
                    keys.append((g, int(part)))
                    sel = co[parts == part]
                    extent = max(extent, float((sel.max(0) - sel.min(0)).max()))
        keys = sorted(set(keys))
        side = ceil(sqrt(len(keys)))
        spacing = extent * 1.6 + .5
        self.cells = {k: np.array(((i % side) * spacing, (i // side) * spacing, 0), np.float32)
                      for i, k in enumerate(keys)}

    def __call__(self, on):
        for o, (co, parts, g) in self.rest.items():
            moved = co.copy()
            if on:
                lookup = np.stack([self.cells[(g, int(p))] for p in np.unique(parts)])
                index = np.searchsorted(np.unique(parts), parts)
                moved += lookup[index]
            o.data.vertices.foreach_set('co', moved.ravel())
            o.data.update()


def bake_pbr(triples, out_dir, *, name='v5', sizes=None, formats=None, samples=48, cage=.06, ray=.24,
             contact_distance=.7, surface_materials=None, contact_occluders=None, emissive_margin=None):
    """Bake the four PBR maps for ``triples`` of (low, high, palette) into ``out_dir``.

    All lows must already share one ``Atlas`` UV layout (``sculpt.atlas_uv``).
    ``formats`` overrides ``FORMATS`` per map. Returns
    ``{'basecolor': path, 'normal': path, 'orm': path, 'emissive': path}``.

    An analytic hard-surface caller may supply ``surface_materials(low, mode)``
    for direct role bakes and optional ``contact_occluders(low)``. The
    exploded normals still come from the separate high mesh. This keeps fine
    graphics on the game surface even where the high bevel retreats.
    """
    sizes = {**SIZES, **(sizes or {})}
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    choose_render_device(scene)
    scene.cycles.samples = samples
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = int(os.environ.get('V5_THREADS', '3'))
    scene.world = scene.world or bpy.data.worlds.new('v5-bake')
    scene.world.light_settings.distance = contact_distance
    bake = scene.render.bake
    vl = bpy.context.view_layer
    lows = [t[0] for t in triples]
    meshes = [o for o in scene.objects if o.type == 'MESH']

    def solo(*visible):
        for o in meshes:
            o.hide_render = o not in visible
            o.hide_set(o not in visible)

    def select(active, *others):
        bpy.ops.object.select_all(action='DESELECT')
        for o in (active, *others):
            o.select_set(True)
        vl.objects.active = active

    for low in lows:
        low.data.uv_layers.active = low.data.uv_layers['Atlas']
        low.data.uv_layers['Atlas'].active_render = True
    # Role atlases contain many small isolated hardware pieces. Keep
    # dilation within their packed gutters, including at the 512 px scale.
    margin = {k: max(2, s // (256 if surface_materials else 128)) for k, s in sizes.items()}
    if emissive_margin is not None:
        margin['emissive'] = emissive_margin
    images = {}

    # Contact AO on the assembled skin (one rank at a time; ranks overlap in space).
    images['contact'] = _image(f'{name} contact', sizes['basecolor'], (1, 1, 1, 1))
    for low in lows:
        solo(low, *(contact_occluders(low) if contact_occluders else ()))
        _target(low, images['contact'], surface_materials(low, 'contact') if surface_materials else None)
        select(low)
        print('V5 bake contact AO', low.name, flush=True)
        bpy.ops.object.bake(type='AO', margin=margin['basecolor'], use_clear=False)

    explode = Exploder([[t[0], t[1]] for t in triples])
    explode(True)
    try:
        jobs = [('normal', 'NORMAL', None, (.5, .5, 1, 1)), ('albedo', 'EMIT', 'albedo', (0, 0, 0, 1)),
                ('orm', 'EMIT', 'orm', (1, .6, 0, 1)), ('emissive', 'EMIT', 'emissive', (0, 0, 0, 1))]
        for kind, bake_type, mode, fill in jobs:
            direct = surface_materials is not None and mode is not None
            if direct and kind == 'albedo':
                explode(False)
            size = sizes['basecolor' if kind == 'albedo' else kind]
            images[kind] = _image(f'{name} {kind}', size, fill)
            for low, high, palette in triples:
                occluders = contact_occluders(low) if direct and contact_occluders else ()
                solo(low, *occluders) if direct else solo(low, high)
                materials = surface_materials(low, mode or 'normal') if surface_materials else None
                _target(low, images[kind], materials)
                if mode and not direct:
                    high.data.materials.clear()
                    high.data.materials.append(zone_material(f'{name}-{low.name}', palette, mode))
                select(low) if direct else select(low, high)
                print('V5 bake', kind, low.name, flush=True)
                bpy.ops.object.bake(type=bake_type, use_selected_to_active=not direct, cage_extrusion=cage,
                                    max_ray_distance=ray, normal_space='TANGENT',
                                    margin=margin['basecolor' if kind == 'albedo' else kind], use_clear=False)
    finally:
        explode(False)
        solo(*meshes)

    contact = _soften(_pixels(images['contact']))[..., 0]
    albedo = _soften(_pixels(images['albedo']))
    albedo[..., :3] *= (.74 + .26 * contact)[..., None]
    orm = _soften(_pixels(images['orm']))
    k = contact.shape[0] // orm.shape[0]
    small = contact.reshape(orm.shape[0], k, orm.shape[1], k).mean((1, 3))
    orm[..., 0] = np.clip(orm[..., 0] * (.25 + .75 * small), 0, 1)
    paths = {
        'basecolor': write_png(out_dir / f'{name}-basecolor.png', albedo, srgb=True),
        'normal': write_png(out_dir / f'{name}-normal.png', _pixels(images['normal']), srgb=False),
        'orm': write_png(out_dir / f'{name}-orm.png', orm, srgb=False),
        'emissive': write_png(out_dir / f'{name}-emissive.png', _pixels(images['emissive']), srgb=True),
    }
    formats = {**FORMATS, **(formats or {})}
    for kind, path in list(paths.items()):
        fmt = formats[kind]
        fmt, quality = (fmt, None) if isinstance(fmt, str) else fmt
        if fmt == 'jpeg':
            paths[kind] = encode_jpeg(path, quality or 90)
        print(f'V5 map {kind}: {paths[kind].name} {paths[kind].stat().st_size} bytes', flush=True)
    return paths


def encode_jpeg(png, quality):
    """4:4:4 mozjpeg encode through sharp (already installed via @gltf-transform/functions)."""
    out = Path(png).with_suffix('.jpg')
    script = ("require('sharp')(process.argv[1]).jpeg({quality:+process.argv[3],chromaSubsampling:'4:4:4',"
              "mozjpeg:true}).toFile(process.argv[2]).catch(e=>{console.error(e);process.exit(1)})")
    subprocess.run(['node', '-e', script, str(png), str(out), str(quality)], cwd=ROOT, check=True)
    return out


def gltf_material(name, *, emissive_strength=3.5, occlusion=.85, normal_scale=1.):
    """Material dict for ``contract.export_creature``; images [base, normal, orm, emissive]."""
    return {
        'name': name,
        'extras': {'authoredActorFinish': True, 'v5Pbr': True},
        'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2},
                                 'metallicFactor': 1.0, 'roughnessFactor': 1.0},
        'normalTexture': {'index': 1, 'scale': normal_scale},
        'occlusionTexture': {'index': 2, 'strength': occlusion},
        'emissiveTexture': {'index': 3}, 'emissiveFactor': [1, 1, 1],
        'extensions': {'KHR_materials_emissive_strength': {'emissiveStrength': emissive_strength}},
    }


def map_order(paths):
    return [paths['basecolor'], paths['normal'], paths['orm'], paths['emissive']]


# --------------------------------------------------------------------------
# Packing

def pack_actor_glb(raw_glb, actor, *, stage=None):
    """Distance LOD (30% ``__lod_low``) then meshopt pack into ``public/assets``.

    ``actor`` is the integration name (``brute``, ``dretch``, ..., ``brood-pod``).
    Runs ``tools/assets/i11-models/lod.mjs`` on a staged copy, then
    ``optimize.mjs --actor=<actor> --input=<stage>.glb``, which writes
    ``public/assets/models/<actor>.glb`` and ``plain/<actor>.glb`` (or the brood
    pod pair) with ``authoredActorFinish``. Returns the written paths and sizes.
    """
    import shutil
    stage = Path(stage or ROOT / 'artifacts/v5-pack') / actor
    stage.mkdir(parents=True, exist_ok=True)
    staged = stage / f'{actor}.glb'
    shutil.copyfile(raw_glb, staged)
    (stage / 'plain').mkdir(exist_ok=True)
    shutil.copyfile(raw_glb, stage / 'plain' / f'{actor}.glb')  # lod.mjs also reads the plain path
    env = {**os.environ, 'K11_PACK_MODEL': actor}
    tools = ROOT / 'tools/assets/i11-models'
    if actor != 'brood-pod':
        subprocess.run(['node', str(tools / 'lod.mjs'), f'--models={stage}', f'--out={stage / "lod.json"}'],
                       cwd=ROOT, env=env, check=True)
    subprocess.run(['node', str(tools / 'optimize.mjs'), f'--actor={actor}', f'--input={staged}'],
                   cwd=ROOT, check=True)
    if actor == 'brood-pod':
        outputs = [ROOT / 'public/assets/brood-growth/brood-pod.glb', ROOT / 'public/assets/brood-growth/brood-pod-ktx.glb']
    else:
        outputs = [ROOT / f'public/assets/models/{actor}.glb', ROOT / f'public/assets/models/plain/{actor}.glb']
    return {str(p.relative_to(ROOT)): p.stat().st_size for p in outputs if p.exists()}
