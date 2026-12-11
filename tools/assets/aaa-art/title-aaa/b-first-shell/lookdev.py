"""Render-time surface detail for the first-shell key art. Colours, silhouettes and
proportions stay the game's: these nodes only add wear, weave, scratches and gloss."""
import os
import bpy
DEBUG = os.environ.get("BFS_LOOKDEV_DEBUG", "")


def _principled(m):
    if not m or not m.use_nodes:
        return None, None
    nt = m.node_tree
    return nt, next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)


def _node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def _math(nt, op, a, b=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    n.use_clamp = clamp
    for sock, val in zip(n.inputs[:2], (a, b)):
        if val is None:
            continue
        if isinstance(val, (int, float)):
            sock.default_value = val
        else:
            nt.links.new(val, sock)
    return n.outputs[0]


def _source(nt, socket, fallback):
    if socket.links:
        return socket.links[0].from_socket
    return tuple(fallback) if hasattr(fallback, '__len__') else float(fallback)


def edge_mask(nt, radius, lo, hi):
    """1 on convex/concave edges: difference between the bevelled and true normals."""
    bevel = _node(nt, 'ShaderNodeBevel')
    bevel.inputs['Radius'].default_value = radius
    bevel.samples = 8
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    nt.links.new(bevel.outputs['Normal'], dot.inputs[0])
    nt.links.new(geo.outputs['Normal'], dot.inputs[1])
    inv = _math(nt, 'SUBTRACT', 1.0, dot.outputs['Value'])
    mr = _node(nt, 'ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = lo
    mr.inputs['From Max'].default_value = hi
    nt.links.new(inv, mr.inputs['Value'])
    return mr.outputs[0]


def _noise(nt, scale, detail=6, coord='Position', stretch=None, rough=.55):
    # World position in metres: the cast objects carry baked scales, so object space
    # would give every part a different texel size.
    if coord == 'Position':
        vec = nt.nodes.new('ShaderNodeNewGeometry').outputs['Position']
    else:
        vec = nt.nodes.new('ShaderNodeTexCoord').outputs[coord]
    if stretch:
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = stretch
        nt.links.new(vec, mp.inputs['Vector'])
        vec = mp.outputs[0]
    n = _node(nt, 'ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    nt.links.new(vec, n.inputs['Vector'])
    return n.outputs['Fac']


def _ramp(nt, x, a, b):
    mr = _node(nt, 'ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = a
    mr.inputs['From Max'].default_value = b
    nt.links.new(x, mr.inputs['Value'])
    return mr.outputs[0]


def _mix(nt, f, a, b):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.clamp_factor = True
    for sock, val in ((n.inputs[0], f), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(val, (int, float)):
            sock.default_value = val
        elif isinstance(val, tuple):
            sock.default_value = val
        else:
            nt.links.new(val, sock)
    return n.outputs[2]


def _bump(nt, p, height, strength, distance):
    b = _node(nt, 'ShaderNodeBump')
    b.inputs['Strength'].default_value = strength
    b.inputs['Distance'].default_value = distance
    old = p.inputs['Normal']
    if old.links:
        nt.links.new(old.links[0].from_socket, b.inputs['Normal'])
    nt.links.new(height, b.inputs['Height'])
    nt.links.new(b.outputs['Normal'], p.inputs['Normal'])


def ceramic(m, chip=(.16, .16, .155, 1), amount=1.0):
    """Edge chips into a grey composite, fine scratches, cavity grime."""
    nt, p = _principled(m)
    if not p or m.get('bfs ceramic'):
        return
    m['bfs ceramic'] = True
    base = _source(nt, p.inputs['Base Color'], p.inputs['Base Color'].default_value)
    rough = _source(nt, p.inputs['Roughness'], p.inputs['Roughness'].default_value)
    edge = edge_mask(nt, .028, .003, .03)
    breakup = _noise(nt, 38, 12, rough=.72)
    # Irregular chips: the edge band pushed through a noise threshold, so wear bites
    # in from the most exposed edges in broken patches rather than as an outline.
    convex = _ramp(nt, nt.nodes.new('ShaderNodeNewGeometry').outputs['Pointiness'], .515, .56)
    exposed = _math(nt, 'MAXIMUM', edge, convex)
    mixed = _math(nt, 'ADD', _math(nt, 'MULTIPLY', exposed, .42), breakup)
    chips = _ramp(nt, mixed, .84, .88)
    chips = _math(nt, 'MULTIPLY', chips, amount, True)
    # Scratches: noise stretched along one axis gives fine directional strokes.
    s1 = _ramp(nt, _noise(nt, 140, 3, stretch=(1, 1, 22)), .62, .66)
    s2 = _ramp(nt, _noise(nt, 160, 3, stretch=(18, 1, 1)), .63, .665)
    scratch = _math(nt, 'MULTIPLY', _math(nt, 'MAXIMUM', s1, s2), _ramp(nt, _noise(nt, 6, 2), .45, .7), True)
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .025
    ao.samples = 8
    grime = _ramp(nt, ao.outputs['AO'], .2, 1.0)
    col = _mix(nt, _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', 1.0, grime), .45, True), base, (.18, .17, .15, 1))
    col = _mix(nt, chips, col, chip)
    col = _mix(nt, _math(nt, 'MULTIPLY', scratch, .35), col, (.95, .93, .88, 1))
    nt.links.new(col, p.inputs['Base Color'])
    if DEBUG == 'const':
        nt.links.new(_mix(nt, 1.0, col, (1, 0, 1, 1)), p.inputs['Base Color'])
    elif DEBUG.startswith('mag-'):
        dbg = {'chips': chips, 'edge': edge, 'scratch': scratch, 'grime': grime}[DEBUG[4:]]
        nt.links.new(_mix(nt, dbg, col, (1, 0, 1, 1)), p.inputs['Base Color'])
    elif DEBUG:
        dbg = {'chips': chips, 'edge': edge, 'scratch': scratch, 'grime': grime}[DEBUG]
        nt.links.new(dbg, p.inputs['Emission Strength'])
        p.inputs['Emission Color'].default_value = (1, 0, 0, 1)
    r = rough if not isinstance(rough, float) else None
    rr = _math(nt, 'ADD', r if r is not None else rough, _math(nt, 'MULTIPLY', chips, .25))
    rr = _math(nt, 'SUBTRACT', rr, _math(nt, 'MULTIPLY', scratch, .12))
    nt.links.new(rr, p.inputs['Roughness'])
    _bump(nt, p, _math(nt, 'SUBTRACT', _math(nt, 'MULTIPLY', scratch, -.6), chips), .25, .0006)


def metal(m, polish=.45):
    """Worn bright edges on parkerised or painted metal."""
    nt, p = _principled(m)
    if not p or m.get('bfs metal'):
        return
    m['bfs metal'] = True
    base = _source(nt, p.inputs['Base Color'], p.inputs['Base Color'].default_value)
    edge = edge_mask(nt, .003, .03, .14)
    wear = _math(nt, 'MULTIPLY', edge, _ramp(nt, _noise(nt, 120, 6), .4, .58), True)
    wear = _math(nt, 'MULTIPLY', wear, polish, True)
    nt.links.new(_mix(nt, wear, base, (.62, .62, .6, 1)), p.inputs['Base Color'])
    met = _source(nt, p.inputs['Metallic'], p.inputs['Metallic'].default_value)
    nt.links.new(_math(nt, 'MAXIMUM', met if not isinstance(met, float) else met, wear), p.inputs['Metallic'])
    rough = _source(nt, p.inputs['Roughness'], p.inputs['Roughness'].default_value)
    nt.links.new(_math(nt, 'SUBTRACT', rough if not isinstance(rough, float) else rough, _math(nt, 'MULTIPLY', wear, .2)), p.inputs['Roughness'])
    s = _ramp(nt, _noise(nt, 220, 3, stretch=(1, 30, 1)), .63, .67)
    _bump(nt, p, _math(nt, 'MULTIPLY', s, -1), .2, .0004)


def weave(m, scale=1400, sheen=.35):
    """A visible plain weave on the black undersuit and webbing."""
    nt, p = _principled(m)
    if not p or m.get('bfs weave'):
        return
    m['bfs weave'] = True
    tc = nt.nodes.new('ShaderNodeNewGeometry')
    def bands(direction):
        w = _node(nt, 'ShaderNodeTexWave')
        w.wave_type = 'BANDS'
        w.bands_direction = direction
        w.inputs['Scale'].default_value = scale
        w.inputs['Distortion'].default_value = .6
        nt.links.new(tc.outputs['Position'], w.inputs['Vector'])
        return w.outputs['Fac']
    a, b = bands('X'), bands('Y')
    # Over-under: alternate which thread is on top using a coarser checker.
    chk = _node(nt, 'ShaderNodeTexChecker')
    chk.inputs['Scale'].default_value = scale * .5
    nt.links.new(tc.outputs['Position'], chk.inputs['Vector'])
    h = _mix(nt, chk.outputs['Fac'], a, b)
    _bump(nt, p, h, .35, .00025)
    p.inputs['Sheen Weight'].default_value = sheen
    p.inputs['Sheen Roughness'].default_value = .4
    base = _source(nt, p.inputs['Base Color'], p.inputs['Base Color'].default_value)
    nt.links.new(_mix(nt, _math(nt, 'MULTIPLY', h, .25), base, (0, 0, 0, 1)), p.inputs['Base Color'])


def visor(m):
    nt, p = _principled(m)
    if not p:
        return
    p.inputs['Roughness'].default_value = .035
    base = p.inputs['Base Color']
    if not base.links:
        base.default_value = (.006, .012, .012, 1)
    p.inputs['Coat Weight'].default_value = .8
    p.inputs['Coat Roughness'].default_value = .01
    p.inputs['Specular IOR Level'].default_value = .75


def hero_surfaces(objects):
    seen = set()
    for o in objects:
        if o.type != 'MESH':
            continue
        for m in o.data.materials:
            if not m or m.name in seen:
                continue
            seen.add(m.name)
            role = m.get('k12Role', '')
            if role in ('ceramic', 'amber'):
                ceramic(m, amount=0.0)
            elif role in ('fabric', 'webbing'):
                weave(m, 330 if role == 'fabric' else 210, .35 if role == 'fabric' else .2)
            elif role == 'visor':
                visor(m)
            elif role in ('gunmetal', 'steel', 'graphite') or o.get('arsenal casting'):
                metal(m, .55 if role in ('steel', 'gunmetal') or o.get('arsenal casting') else .3)


def creature_surfaces(objects, subdivide=1):
    for o in objects:
        if o.type != 'MESH':
            continue
        if subdivide:
            mod = o.modifiers.new('Render smoothing', 'SUBSURF')
            mod.levels = 0
            mod.render_levels = subdivide
        for m in o.data.materials:
            nt, p = _principled(m)
            if not p or m.get('bfs chitin'):
                continue
            m['bfs chitin'] = True
            base = _source(nt, p.inputs['Base Color'], p.inputs['Base Color'].default_value)
            edge = edge_mask(nt, .01, .03, .2)
            worn = _math(nt, 'MULTIPLY', edge, _ramp(nt, _noise(nt, 30, 5), .4, .6), True)
            light = nt.nodes.new('ShaderNodeMix')
            light.data_type = 'RGBA'
            light.blend_type = 'SCREEN'
            nt.links.new(_math(nt, 'MULTIPLY', worn, .35), light.inputs[0])
            nt.links.new(base, light.inputs[6])
            light.inputs[7].default_value = (.75, .7, .55, 1)
            nt.links.new(light.outputs[2], p.inputs['Base Color'])
