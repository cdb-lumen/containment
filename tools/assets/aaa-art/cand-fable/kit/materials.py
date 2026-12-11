"""Material upgrades: turn gameplay-LOD surfaces into beauty-shot surfaces (original MIT code).

* ``bevel``      render-time rounded edges (Cycles Bevel node) so hard edges catch the rim light;
* ``edge_wear``  bright worn metal along those edges plus cavity darkening, broken up by noise;
* ``weapon_finish`` splits a baked weapon albedo into gunmetal / polymer / paint by value and chroma;
* ``creature_finish`` wet chitin: coat, tighter roughness, hotter emissive;
* small factories for set surfaces (``pbr``, ``deck``, ``emitter``, ``haze``).
"""
import bpy

from .core import hex_linear


def _principled(mat):
    return mat.node_tree.nodes.get('Principled BSDF') if mat and mat.node_tree else None


def pbr(name, colour, metallic=0.0, roughness=.5, emission=None, strength=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bs = _principled(mat)
    bs.inputs['Base Color'].default_value = (*hex_linear(colour), 1)
    bs.inputs['Metallic'].default_value = metallic
    bs.inputs['Roughness'].default_value = roughness
    bs.inputs['Coat Weight'].default_value = coat
    if strength:
        bs.inputs['Emission Color'].default_value = (*hex_linear(emission or colour), 1)
        bs.inputs['Emission Strength'].default_value = strength
    return mat


def emitter(name, colour, strength=8.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs[0].default_value = (*hex_linear(colour), 1)
    em.inputs[1].default_value = strength
    nt.links.new(em.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    return mat


def _normal_tail(mat):
    """The socket a Bevel normal can feed: Principled.Normal, or the Bump in front of it."""
    bs = _principled(mat)
    if bs is None:
        return None
    sock = bs.inputs['Normal']
    for _ in range(4):
        if not sock.links:
            return sock
        node = sock.links[0].from_node
        if 'Normal' in node.inputs and node.type in ('BUMP',):
            sock = node.inputs['Normal']
        else:
            return None
    return None


def bevel(mat, radius=.006, samples=6):
    """Rounded edges at render time. Returns the Bevel node (or None when the chain is closed)."""
    sock = _normal_tail(mat)
    if sock is None:
        return None
    node = mat.node_tree.nodes.new('ShaderNodeBevel')
    node.samples = samples
    node.inputs['Radius'].default_value = radius
    mat.node_tree.links.new(node.outputs['Normal'], sock)
    return node


def edge_wear(mat, radius=.008, colour='#c9d2d6', amount=.8, grime=.35, scale=38.0, metal=True):
    """Worn bright edges + darker cavities, driven by a second wider Bevel node."""
    bs = _principled(mat)
    if bs is None:
        return
    nt = mat.node_tree
    N, Lk = nt.nodes, nt.links
    bev = N.new('ShaderNodeBevel')
    bev.samples = 6
    bev.inputs['Radius'].default_value = radius
    geo = N.new('ShaderNodeNewGeometry')
    dot = N.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    Lk.new(bev.outputs['Normal'], dot.inputs[0])
    Lk.new(geo.outputs['True Normal'], dot.inputs[1])
    noise = N.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 6
    noise.inputs['Roughness'].default_value = .7
    Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], noise.inputs['Vector'])
    # edge = (1 - dot) scaled, eaten by noise
    edge = N.new('ShaderNodeMapRange')
    edge.inputs['From Min'].default_value = .985
    edge.inputs['From Max'].default_value = .90
    Lk.new(dot.outputs['Value'], edge.inputs['Value'])
    chip = N.new('ShaderNodeMapRange')
    chip.inputs['From Min'].default_value = .38
    chip.inputs['From Max'].default_value = .62
    Lk.new(noise.outputs['Fac'], chip.inputs['Value'])
    mul = N.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.use_clamp = True
    Lk.new(edge.outputs[0], mul.inputs[0])
    Lk.new(chip.outputs[0], mul.inputs[1])
    amt = N.new('ShaderNodeMath')
    amt.operation = 'MULTIPLY'
    amt.inputs[1].default_value = amount
    Lk.new(mul.outputs[0], amt.inputs[0])

    def blend(sock_name, value, is_colour):
        sock = bs.inputs[sock_name]
        mix = N.new('ShaderNodeMix')
        if is_colour:
            mix.data_type = 'RGBA'
            a, b, out = mix.inputs[6], mix.inputs[7], mix.outputs[2]
        else:
            a, b, out = mix.inputs[2], mix.inputs[3], mix.outputs[0]
        if sock.links:
            Lk.new(sock.links[0].from_socket, a)
        else:
            a.default_value = sock.default_value
        b.default_value = value
        Lk.new(amt.outputs[0], mix.inputs[0])
        Lk.new(out, sock)
        return mix
    blend('Base Color', (*hex_linear(colour), 1), True)
    blend('Roughness', .22, False)
    if metal:
        blend('Metallic', 1.0, False)
    if grime > 0:
        # Broad dirt: darken base colour with low-frequency noise.
        sock = bs.inputs['Base Color']
        big = N.new('ShaderNodeTexNoise')
        big.inputs['Scale'].default_value = scale * .12
        big.inputs['Detail'].default_value = 8
        big.inputs['Roughness'].default_value = .65
        Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], big.inputs['Vector'])
        rng = N.new('ShaderNodeMapRange')
        rng.inputs['From Min'].default_value = .35
        rng.inputs['From Max'].default_value = .75
        rng.inputs['To Min'].default_value = 1 - grime
        rng.inputs['To Max'].default_value = 1.0
        Lk.new(big.outputs['Fac'], rng.inputs['Value'])
        mix = N.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        Lk.new(sock.links[0].from_socket, mix.inputs[6])
        Lk.new(rng.outputs[0], mix.inputs[7])
        Lk.new(mix.outputs[2], sock)


def weapon_finish(mat, accent=None, darken=.72):
    """Baked weapon albedo -> gunmetal where it is grey, satin polymer where it is dark, paint where it is coloured."""
    bs = _principled(mat)
    nt = mat.node_tree
    N, Lk = nt.nodes, nt.links
    src = bs.inputs['Base Color'].links[0].from_socket
    hsv = N.new('ShaderNodeSeparateColor')
    hsv.mode = 'HSV'
    Lk.new(src, hsv.inputs[0])
    # chroma -> paint (dielectric); grey mid/high value -> metal; very dark -> polymer
    paint = N.new('ShaderNodeMapRange')
    paint.inputs['From Min'].default_value = .30
    paint.inputs['From Max'].default_value = .55
    Lk.new(hsv.outputs[1], paint.inputs['Value'])
    bright = N.new('ShaderNodeMapRange')
    bright.inputs['From Min'].default_value = .10
    bright.inputs['From Max'].default_value = .28
    Lk.new(hsv.outputs[2], bright.inputs['Value'])
    inv = N.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1.0
    Lk.new(paint.outputs[0], inv.inputs[1])
    metal = N.new('ShaderNodeMath')
    metal.operation = 'MULTIPLY'
    Lk.new(bright.outputs[0], metal.inputs[0])
    Lk.new(inv.outputs[0], metal.inputs[1])
    mscale = N.new('ShaderNodeMath')
    mscale.operation = 'MULTIPLY'
    mscale.inputs[1].default_value = .92
    Lk.new(metal.outputs[0], mscale.inputs[0])
    Lk.new(mscale.outputs[0], bs.inputs['Metallic'])
    # roughness: metal .30, polymer .55, with fine brushed breakup
    noise = N.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 90
    noise.inputs['Detail'].default_value = 5
    mp = N.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1, 14, 1)
    Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], mp.inputs['Vector'])
    Lk.new(mp.outputs[0], noise.inputs['Vector'])
    r = N.new('ShaderNodeMapRange')
    r.inputs['To Min'].default_value = .56
    r.inputs['To Max'].default_value = .27
    Lk.new(metal.outputs[0], r.inputs['Value'])
    radd = N.new('ShaderNodeMath')
    radd.operation = 'MULTIPLY_ADD'
    radd.inputs[1].default_value = .14
    Lk.new(noise.outputs['Fac'], radd.inputs[0])
    Lk.new(r.outputs[0], radd.inputs[2])
    # handling smudges: broad, soft roughness variation so reflections break up
    smudge = N.new('ShaderNodeTexNoise')
    smudge.inputs['Scale'].default_value = 7
    smudge.inputs['Detail'].default_value = 7
    smudge.inputs['Roughness'].default_value = .7
    Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], smudge.inputs['Vector'])
    sadd = N.new('ShaderNodeMath')
    sadd.operation = 'MULTIPLY_ADD'
    sadd.inputs[1].default_value = .22
    Lk.new(smudge.outputs['Fac'], sadd.inputs[0])
    Lk.new(radd.outputs[0], sadd.inputs[2])
    sub = N.new('ShaderNodeMath')
    sub.operation = 'SUBTRACT'
    sub.use_clamp = True
    sub.inputs[1].default_value = .11
    Lk.new(sadd.outputs[0], sub.inputs[0])
    Lk.new(sub.outputs[0], bs.inputs['Roughness'])
    # Slightly deepen the albedo so metal reads as metal, not grey plastic.
    gam = N.new('ShaderNodeGamma')
    gam.inputs['Gamma'].default_value = 1.35
    Lk.new(src, gam.inputs['Color'])
    dark = N.new('ShaderNodeMix')
    dark.data_type = 'RGBA'
    dark.blend_type = 'MULTIPLY'
    dark.inputs[0].default_value = 1.0
    dark.inputs[7].default_value = (darken * .92, darken * .98, darken * 1.06, 1)
    Lk.new(gam.outputs[0], dark.inputs[6])
    # painted (coloured) texels keep their value
    keep = N.new('ShaderNodeMix')
    keep.data_type = 'RGBA'
    Lk.new(paint.outputs[0], keep.inputs[0])
    Lk.new(dark.outputs[2], keep.inputs[6])
    Lk.new(src, keep.inputs[7])
    Lk.new(keep.outputs[2], bs.inputs['Base Color'])
    if accent:
        # Emissive from strongly coloured, bright texels (sight dots, shell window).
        em = N.new('ShaderNodeMath')
        em.operation = 'MULTIPLY'
        Lk.new(paint.outputs[0], em.inputs[0])
        Lk.new(hsv.outputs[2], em.inputs[1])
        Lk.new(src, bs.inputs['Emission Color'])
        emul = N.new('ShaderNodeMath')
        emul.operation = 'MULTIPLY'
        emul.inputs[1].default_value = accent
        Lk.new(em.outputs[0], emul.inputs[0])
        Lk.new(emul.outputs[0], bs.inputs['Emission Strength'])


def creature_finish(mat, coat=.35, rough=.8, emission=2.0, saturation=1.1, value=1.0):
    """Wet chitin: clear coat, tighter roughness, hotter lights, richer albedo."""
    bs = _principled(mat)
    if bs is None:
        return
    nt = mat.node_tree
    N, Lk = nt.nodes, nt.links
    bs.inputs['Coat Weight'].default_value = coat
    bs.inputs['Coat Roughness'].default_value = .18
    sock = bs.inputs['Roughness']
    if sock.links:
        m = N.new('ShaderNodeMath')
        m.operation = 'MULTIPLY'
        m.inputs[1].default_value = rough
        Lk.new(sock.links[0].from_socket, m.inputs[0])
        Lk.new(m.outputs[0], sock)
    sock = bs.inputs['Base Color']
    if sock.links:
        h = N.new('ShaderNodeHueSaturation')
        h.inputs['Saturation'].default_value = saturation
        h.inputs['Value'].default_value = value
        Lk.new(sock.links[0].from_socket, h.inputs['Color'])
        Lk.new(h.outputs[0], sock)
    bs.inputs['Emission Strength'].default_value *= emission


def deck(name='deck', colour='#0d151b', rough=(.12, .42), scale=3.0, bump=.04, metallic=.85):
    """Dark wet steel floor with moisture-varied roughness."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    N, Lk = nt.nodes, nt.links
    bs = _principled(mat)
    bs.inputs['Base Color'].default_value = (*hex_linear(colour), 1)
    bs.inputs['Metallic'].default_value = metallic
    noise = N.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 6
    noise.inputs['Roughness'].default_value = .6
    Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], noise.inputs['Vector'])
    r = N.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value = .35
    r.inputs['From Max'].default_value = .7
    r.inputs['To Min'].default_value = rough[0]
    r.inputs['To Max'].default_value = rough[1]
    Lk.new(noise.outputs['Fac'], r.inputs['Value'])
    Lk.new(r.outputs[0], bs.inputs['Roughness'])
    b = N.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = bump
    Lk.new(noise.outputs['Fac'], b.inputs['Height'])
    Lk.new(b.outputs['Normal'], bs.inputs['Normal'])
    return mat


def haze(name='haze', colour='#6fb6d8', density=.05, anisotropy=.55, noise_scale=1.4, noise_amount=.6):
    """Volume shader for a fog domain: uneven so light shafts break up."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    N, Lk = nt.nodes, nt.links
    out = N.new('ShaderNodeOutputMaterial')
    vol = N.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (*hex_linear(colour), 1)
    vol.inputs['Anisotropy'].default_value = anisotropy
    noise = N.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 4
    Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], noise.inputs['Vector'])
    r = N.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value = .3
    r.inputs['From Max'].default_value = .75
    r.inputs['To Min'].default_value = density * (1 - noise_amount)
    r.inputs['To Max'].default_value = density * (1 + noise_amount)
    Lk.new(noise.outputs['Fac'], r.inputs['Value'])
    Lk.new(r.outputs[0], vol.inputs['Density'])
    Lk.new(vol.outputs['Volume'], out.inputs['Volume'])
    return mat
