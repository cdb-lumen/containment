"""Part-resolved pigment, striation and fluid finish for the Swarm. MIT."""
from math import tau
import json

import numpy as np

from anatomy import FINISH_TAGS


def extend_spitter_talons(low, high, baker):
    """Expose more ivory up the toe; keep the plantar tip and its weights fixed.

    Cuffs and talons are consecutive lofts on the same joint. Applying the same
    deformation to the cage and the source keeps the fitted bake in registration.
    """
    marks = json.loads(low['v5FinishParts'])
    parts = [baker._vertex_parts(o) for o in (low, high)]
    meshes = [o.data for o in (low, high)]
    coordinates = [np.empty((len(m.vertices),3),np.float32) for m in meshes]
    for m,co in zip(meshes,coordinates):
        m.vertices.foreach_get('co',co.ravel())
    for cuff_id, spec in marks.items():
        code, origin, axis, depth = spec
        if code!=FINISH_TAGS['ankle']:
            continue
        cuff_id = int(cuff_id)
        origin, axis = np.asarray(origin), np.asarray(axis)
        tip = np.max((coordinates[0][parts[0]==cuff_id+1]-origin)@axis)
        span = max(.04, tip-.69*depth)
        lengthen = .38 if span>.45 else .59
        slide = span*lengthen
        for co,ids in zip(coordinates,parts):
            select = ids==cuff_id+1
            q = co[select]-origin
            d = q@axis
            radial = q-d[:,None]*axis
            wide = np.clip((tip-d)/span,0,1.3)*.14
            co[select] += (d-tip)[:,None]*axis*lengthen+radial*wide[:,None]
            cuff = ids==cuff_id
            q = co[cuff]-origin
            radial = q-(q@axis)[:,None]*axis
            co[cuff] += radial*.13-axis*slide
        spec[1] = (origin-axis*slide).tolist()
    low['v5FinishParts'] = json.dumps(marks)
    for m,co in zip(meshes,coordinates):
        m.vertices.foreach_set('co',co.ravel())
        m.update()


def tagged_surface(low, high, sculpt, baker, crawler):
    """Attach the intended finish after exact part matching, before the bake explodes the parts."""
    mesh = high.data
    parts = baker._vertex_parts(high)
    coordinates = np.empty((len(mesh.vertices), 3), np.float32)
    mesh.vertices.foreach_get('co', coordinates.ravel())
    finish = np.zeros_like(coordinates)
    for part, (code, origin, axis, depth) in json.loads(low['v5FinishParts']).items():
        select = parts == int(part)
        delta = coordinates[select]-np.asarray(origin)
        along = delta@np.asarray(axis)
        finish[select, 0] = code
        finish[select, 1] = along/depth
        finish[select, 2] = (delta[:, 0]-along*axis[0])/.24
    for name, value in (('v5_bind', coordinates), ('v5_finish', finish)):
        attr = mesh.attributes.new(name, 'FLOAT_VECTOR', 'POINT')
        attr.data.foreach_set('vector', value.ravel())
    if crawler:
        # Long raised growth lines, aligned to the travel of the shell rather
        # than to reflected lighting or the exploded bake positions.
        select = np.isin(finish[:, 0], (FINISH_TAGS['plate'], FINISH_TAGS['copper']))
        x, y, _ = coordinates[select].T
        wave = np.sin(tau*(17*x+8.8*y*y+.11*np.sin(y*17)))
        ridges = .0011*wave + .00035*np.sin(tau*(26*x+14*y*y))
        normals = np.empty_like(coordinates)
        mesh.vertex_normals.foreach_get('vector', normals.ravel())
        coordinates[select] += normals[select]*ridges[:, None]
        mesh.vertices.foreach_set('co', coordinates.ravel())
    else:
        gland_codes = [FINISH_TAGS[k] for k in ('reservoir','throat')]
        field = np.zeros((len(mesh.vertices),2), np.float32)
        relief = sculpt.relief('biomembrane-veins')
        normals = np.empty_like(coordinates)
        mesh.vertex_normals.foreach_get('vector', normals.ravel())
        gland = np.isin(finish[:,0],gland_codes)
        for part in np.unique(parts[gland]):
            select = parts == part
            field[select] = capillary_field(coordinates[select], relief, .27*(part%6), sculpt.sample_mirror)
        for i,name in enumerate(('v5_capillaries','v5_pockets')):
            detail = mesh.attributes.new(name,'FLOAT','POINT')
            detail.data.foreach_set('value',np.ascontiguousarray(field[:,i]))
        crown = .038*field[gland,0]-.041*(1.-field[gland,1])**2
        coordinates[gland] += normals[gland]*crown[:,None]
        mesh.vertices.foreach_set('co', coordinates.ravel())
        colors = sculpt._point_colors(mesh, 'Zone2')
        colors[:, 0] = np.isin(finish[:, 0], [*gland_codes,FINISH_TAGS['vial']])
        mesh.color_attributes['Zone2'].data.foreach_set('color', colors.ravel())
    mesh.update()


def capillary_field(points, relief, phase, sample):
    """Braided raised veins and soft, separate lobe pockets without a cell grid."""
    center = (points.max(0)+points.min(0))*.5
    radii = np.maximum((points.max(0)-points.min(0))*.5, .001)
    x,y,z = ((points-center)/radii).T
    u = np.clip(x*.5+.5, 0, 1)
    angle = np.arctan2(z,y)
    taper = np.maximum(0,np.sin(np.pi*u))**.47
    # Match the relief image on the cylindrical seam, then combine its fine
    # tributaries with widely spaced, individually tapered readable trunks.
    image_u, image_v = 1.15*u+.27*phase, angle/tau*2+1.
    detail = sample(relief,image_u,image_v)
    perturbation = .025*np.tanh(detail)

    def wrap(theta):
        return np.abs(np.arctan2(np.sin(theta),np.cos(theta)))

    def distance_to(centerline, spread):
        cycle = wrap(angle-centerline+perturbation)
        return np.exp(-.5*(cycle/np.maximum(spread,.01))**2)

    structure = np.zeros_like(u)
    for i,base in enumerate((-.77,.51,1.66,2.91,4.07)):
        bent = base+phase + .34*np.sin((u*.91+.173*i)*tau)+.41*(u-.5)
        stem = distance_to(bent, .027 + .035*taper)*(.54+.46*taper)
        structure = np.maximum(structure,stem)
        for k,start in enumerate((.036+.023*i,.21+.027*i,.46-.020*i)):
            t = np.clip((u-start)/(.255+.046*k),0,1)
            direction = (-1)**(i+k)
            offset = (.58 + .11*i)*direction*t**.82
            end_fade = np.maximum(0,np.sin(np.pi*t))**.44
            tributary = distance_to(bent+offset,(.050-.022*t))*end_fade
            structure = np.maximum(structure,.95*tributary)
            fork_progress = np.clip((t-.36)/.64,0,1)
            fork = bent+offset-.30*direction*fork_progress
            artery = distance_to(fork,.029)*np.maximum(0,np.sin(np.pi*fork_progress))**.47
            structure = np.maximum(structure,.65*artery)
    fine = np.clip((detail-.76)/3.,0,.35)
    lobes = .51+.33*np.cos(3*angle+phase+.62*np.sin(tau*u))+.27*np.sin(tau*(1.3*u)+2*angle+phase)
    lobes *= .74+.26*np.sin(np.pi*u)**2
    return np.column_stack((np.clip(np.maximum(structure, fine),0,1),np.clip(lobes,.05,1)))

def material(baker, base_material, name, palette, mode):
    mat = base_material(name, palette, mode)
    tree = mat.node_tree
    g = baker._Graph.__new__(baker._Graph)
    g.tree, g.n, g.link = tree, tree.nodes, tree.links.new
    emit = next(n for n in tree.nodes if n.bl_idname == 'ShaderNodeEmission')
    incoming = emit.inputs['Color'].links[0].from_socket
    ao = next(n for n in tree.nodes if n.bl_idname == 'ShaderNodeAmbientOcclusion').outputs['AO']

    def adjust(color, mask):
        nonlocal incoming
        incoming = g.mix(incoming, color, mask)

    def combine(r, rough, metal=0.):
        node = g.node('ShaderNodeCombineColor')
        for label, item in zip(('Red','Green','Blue'), (r,rough,metal)):
            g._in(node.inputs[label], item)
        return node.outputs[0]

    def attr(name):
        return g.node('ShaderNodeAttribute', attribute_name=name).outputs['Vector']

    def components(vector):
        node = g.node('ShaderNodeSeparateXYZ')
        g.link(vector,node.inputs[0])
        return node.outputs

    code, level, cross = components(attr('v5_finish'))
    bind = attr('v5_bind')
    x,y,z = components(bind)
    rgb = baker.hexrgb

    def tagged(kind):
        delta = g.math('SUBTRACT', code, FINISH_TAGS[kind])
        return g.math('LESS_THAN', g.math('ABSOLUTE',delta), .25)

    def mul(a,b):
        return g.math('MULTIPLY',a,b)

    def add(a,b):
        return g.math('ADD',a,b)

    def inv(a):
        return g.math('SUBTRACT',1.,a)

    def noise(coords, scale, detail):
        node = g.node('ShaderNodeTexNoise')
        node.inputs['Scale'].default_value = scale
        node.inputs['Detail'].default_value = detail
        g.link(coords, node.inputs['Vector'])
        return node.outputs['Fac']

    if 'crawler' in name:
        if mode in ('albedo', 'emissive'):
            zone = next(n for n in tree.nodes if n.bl_idname=='ShaderNodeAttribute' and n.attribute_name=='Zone')
            zone2 = next(n for n in tree.nodes if n.bl_idname=='ShaderNodeAttribute' and n.attribute_name=='Zone2')
            separate = g.node('ShaderNodeSeparateColor')
            g.link(zone2.outputs['Color'],separate.inputs[0])
            cyan = mul(zone.outputs['Alpha'],inv(g.ramp(separate.outputs['Green'],.33,.47)))
            adjust(rgb('3dced4') if mode=='emissive' else rgb('399dae'),cyan)
            hot_center = inv(g.ramp(g.math('ABSOLUTE',y),.014,.071))
            oral = g.mix(rgb('ef1767'),rgb('ff961e'),hot_center)
            adjust(oral,tagged('oral'))
        if mode in ('albedo','orm'):
            flag = tagged('copper')
            shell = add(tagged('plate'),flag)
            roof = g.ramp(level,.105,.37)
            lip = mul(g.ramp(level,-.28,-.16),inv(g.ramp(level,-.075,.095)))
            contact = g.mix(.40,1.,ao,color=False)
            phase = add(add(mul(x,17.),mul(mul(y,y),8.8)),
                        mul(g.math('SINE',mul(y,17.)),.11))
            wide = g.ramp(g.math('SINE',mul(phase,tau)),-1.,1.)
            fine = g.ramp(g.math('SINE',mul(phase,tau*1.63)),.38,.94)
            streak = add(.14,add(mul(wide,.56),mul(fine,.22)))
            if mode=='albedo':
                dark = g.mix(rgb(palette['shell']),rgb('785039'),flag)
                light = g.mix(rgb(palette['shell_hi']),rgb('ab6950'),flag)
                crown = g.mix(dark,light,streak)
                edge = g.mix(rgb('796346'),rgb('c19963'),streak)
                under = g.mix(rgb('222427'),edge,lip)
                pigment = g.mix(under,crown,roof)
                adjust(g.scale(pigment,contact),shell)
                cuff_rim = mul(tagged('shoulder'),mul(g.ramp(level,.19,.24),inv(g.ramp(level,.29,.37))))
                adjust(g.mix(rgb('6d4835'),rgb('b68454'),wide),cuff_rim)
            else:
                shadow = mul(ao,g.mix(.53,1.,g.math('MAXIMUM',roof,lip),color=False))
                satin = g.mix(.38,.31,streak,color=False)
                adjust(combine(shadow,satin,mul(lip,.66)),shell)
                cuff_rim = mul(tagged('shoulder'),mul(g.ramp(level,.19,.24),inv(g.ramp(level,.29,.37))))
                adjust(combine(ao,.34,.51),cuff_rim)
    else:
        vial, throat, bladder = (tagged(t) for t in ('vial','throat','reservoir'))
        gland = add(throat,bladder)
        traces = g.node('ShaderNodeAttribute',attribute_name='v5_capillaries').outputs['Fac']
        pockets = g.node('ShaderNodeAttribute',attribute_name='v5_pockets').outputs['Fac']
        track = g.ramp(traces,.22,.81)
        vein_core = g.ramp(traces,.51,.94)
        fill = g.ramp(noise(bind,1.12,2.1),.23,.77)
        falloff = g.ramp(g.math('ABSOLUTE',cross),.14,.95)
        meniscus = mul(g.ramp(level,.27,.39),inv(g.ramp(level,.71,.83)))
        glass = g.mix(rgb('c5ff5a'),rgb('137239'),falloff)
        glass = g.mix(rgb('43aa16'),glass,meniscus)
        rings = g.ramp(g.math('SINE',mul(level,tau*3.6)),.12,.84)
        armor = tagged('spitter_leg')
        bevel = g.ramp(level,.05,.79)
        bore = tagged('bore')
        nozzle = tagged('muzzle')
        yy = add(y,.042)
        zz = add(g.math('SUBTRACT',z,2.415),mul(level,.225))
        bore_radius = g.math('SQRT',add(mul(yy,yy),mul(zz,zz)))
        casing = g.ramp(bore_radius,.199,.313)
        bezel = mul(casing,g.ramp(level,-.22,-.052))
        if mode=='albedo':
            deep = g.mix(rgb('082d25'),rgb('287d54'),pockets)
            fluid = g.mix(deep,g.mix(rgb('1a7447'),rgb('44af60'),fill),mul(pockets,.58))
            fluid = g.mix(fluid,rgb('319742'),mul(throat,.25))
            vein = g.mix(rgb('52ad34'),rgb('aff755'),vein_core)
            liquid = g.mix(fluid,vein,mul(track,.91))
            adjust(g.scale(liquid,g.mix(.59,1.,ao,color=False)),gland)
            adjust(glass,vial)
            bronze = g.mix(rgb('745031'),rgb('c69963'),g.ramp(noise(bind,4.,1.),.26,.75))
            adjust(g.scale(bronze,g.mix(.55,1.,ao,color=False)),tagged('bronze'))
            adjust(g.mix(rgb('4c3040'),rgb('b28a5c'),rings),tagged('ankle'))
            shell = g.mix(rgb('18313a'),rgb('40696b'),bevel)
            shell = g.mix(shell,rgb('617b73'),mul(fill,.22))
            adjust(g.scale(shell,g.mix(.56,1.,ao,color=False)),armor)
            snoot = g.mix(rgb('101917'),rgb('314e50'),casing)
            adjust(g.mix(snoot,rgb('5c4832'),mul(bezel,.69)),nozzle)
            adjust(rgb('81b527'),bore)
        elif mode=='orm':
            adjust(combine(ao,add(.16,mul(track,.035))),gland)
            adjust(combine(ao,.122),vial)
            adjust(combine(ao,.28,.74),tagged('bronze'))
            adjust(combine(ao,.34,mul(rings,.42)),tagged('ankle'))
            adjust(combine(ao,g.mix(.41,.285,bevel,color=False),mul(bevel,.074)),armor)
            adjust(combine(ao,g.mix(.42,.266,casing,color=False),mul(bezel,.57)),nozzle)
            adjust(combine(ao,.18),bore)
        else:
            hydrated = g.mix(rgb('127c42'),rgb('61ad36'),fill)
            internal = g.scale(hydrated,g.mix(.028,.046,throat,color=False))
            vein_light = g.scale(g.mix(rgb('68bd3c'),rgb('a9f443'),vein_core),
                                 add(.075,mul(.19,vein_core)))
            adjust(g.mix(internal,vein_light,track),gland)
            adjust(g.scale(glass,.98),vial)
            adjust(g.scale(g.mix(rgb('568f26'),rgb('c3d542'),fill),.35),bore)
            adjust((0.,0.,0.,1.),add(tagged('bronze'),add(armor,nozzle)))
    g.link(incoming,emit.inputs['Color'])
    return mat
