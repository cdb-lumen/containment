"""Hero staging, illustrated shell response, creature staging and the broken lock."""
import random
from studio import *

def hero(shot):
    source=OUT/'work/breacher.blend'
    with bpy.data.libraries.load(str(source)) as (_,dst):
        dst.collections=[shot.get('cast','Shouldered Breacher')]
    group=dst.collections[0]
    bpy.context.scene.collection.children.link(group)
    bpy.context.view_layer.update()
    before=set(bpy.data.objects)
    from tailoring import costume
    costume(group)
    bpy.context.view_layer.update()
    pose=Matrix.Translation(shot['loc']) @ Matrix.Rotation(math.radians(shot['yaw']),4,'Z')
    for o in list(group.objects)+list(set(bpy.data.objects)-before):
        o.matrix_world=pose @ o.matrix_world
    held=next(o for o in group.objects if 'shotgun-ka12' in o.name)
    bpy.context.view_layer.update()
    arsenal(held.matrix_world.copy())
    held.hide_render=True
    for m in set(m for o in group.objects for m in o.data.materials if m):
        role=m.get('k12Role','')
        nt=m.node_tree
        if not nt: continue
        p=next((n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not p: continue
        if role=='visor':
            p.inputs['Roughness'].default_value=.145
            p.inputs['Coat Weight'].default_value=.23
        if role=='visor_edge': p.inputs['Emission Strength'].default_value=2.2
        if role not in ('ceramic','amber','graphite','marking','steel'): continue
        color=p.inputs['Base Color']
        if not color.links: continue
        src=color.links[0].from_socket
        tc=nt.nodes.new('ShaderNodeTexCoord')
        noise=nt.nodes.new('ShaderNodeTexNoise')
        nt.links.new(tc.outputs['Generated'],noise.inputs['Vector'])
        noise.inputs['Scale'].default_value=72
        noise.inputs['Detail'].default_value=4.5
        ramp=nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position=.30
        ramp.color_ramp.elements[0].color=(.42,.43,.42,1)
        ramp.color_ramp.elements[1].position=.64
        ramp.color_ramp.elements[1].color=(.93,.91,.85,1)
        nt.links.new(noise.outputs['Fac'],ramp.inputs[0])
        mix=nt.nodes.new('ShaderNodeMixRGB')
        mix.blend_type='MULTIPLY'
        mix.inputs[0].default_value=.62 if role in ('ceramic','amber') else .30
        nt.links.new(src,mix.inputs[1])
        nt.links.new(ramp.outputs[0],mix.inputs[2])
        nt.links.new(mix.outputs[0],color)
        if role=='amber':
            ochre=nt.nodes.new('ShaderNodeMixRGB')
            ochre.blend_type='MULTIPLY'
            ochre.inputs[0].default_value=1
            ochre.inputs[2].default_value=(.66,.35,.17,1)
            p.inputs['Specular IOR Level'].default_value=.18
            nt.links.new(mix.outputs[0],ochre.inputs[1])
            nt.links.new(ochre.outputs[0],color)
        p.inputs['Coat Weight'].default_value=.035
        if role in ('ceramic','amber'):
            rough=p.inputs['Roughness']
            if rough.links:
                add=nt.nodes.new('ShaderNodeMath')
                add.operation='ADD'
                add.inputs[1].default_value=.19
                nt.links.new(rough.links[0].from_socket,add.inputs[0])
                nt.links.new(add.outputs[0],rough)
    return group

def creature(desc):
    group,meshes,objs=archive.import_v5_creature(desc.get('file','brute'),desc.get('mesh','k11-brute-base'),
        desc['pose'],desc['frame'],desc['loc'],desc['yaw'],desc['height'],emissive_scale=desc.get('emission',1))
    # Evaluate at the specified phase, then hold the sculpture. Subsequent creatures can use their own phase.
    if desc.get('windup'):
        from carving import windup
        windup(group,meshes[0],desc)
    graph=bpy.context.evaluated_depsgraph_get()
    for obj in meshes:
        ev=obj.evaluated_get(graph)
        if obj.name.split('.')[0]=='k11-brute-boss':
            from carving import sculpt_frames
            group['eye']=list(sculpt_frames(obj)['head'] @ V((3.33,-1.20,4.52)))
            from carving import warden_crown
            warden_crown(obj,ev)
        # Capture any custom wind-up pose before its fittings can update the graph.
        data=bpy.data.meshes.new_from_object(ev,depsgraph=graph,preserve_all_data_layers=True)
        frozen_world=ev.matrix_world.copy()
        if obj.name.split('.')[0]=='k11-brute-base':
            from carving import caste_detail
            from carving import sculpt_frames
            group['eye']=list(sculpt_frames(obj)['head'] @ V((2.72,-.65,4.59)))
            caste_detail(obj,ev)
        copy=bpy.data.objects.new('Frozen '+obj.name,data)
        bpy.context.collection.objects.link(copy)
        copy.matrix_world=frozen_world
        for p in data.polygons: p.use_smooth=True
        for m in data.materials:
            nt=m.node_tree
            p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
            normal=p.inputs['Normal']
            old=normal.links[0].from_socket if normal.links else None
            coord=nt.nodes.new('ShaderNodeTexCoord')
            tex=nt.nodes.new('ShaderNodeTexVoronoi')
            tex.feature='DISTANCE_TO_EDGE'
            tex.inputs['Scale'].default_value=150
            nt.links.new(coord.outputs['Generated'],tex.inputs['Vector'])
            ramp=nt.nodes.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position=.006
            ramp.color_ramp.elements[1].position=.14
            nt.links.new(tex.outputs['Distance'],ramp.inputs[0])
            bump=nt.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value=.15
            bump.inputs['Distance'].default_value=.0008
            if old: nt.links.new(old,bump.inputs['Normal'])
            nt.links.new(ramp.outputs['Color'],bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'],normal)
        if obj.name.split('.')[0]=='k11-brute-base':
            from carving import dermis
            dermis(obj,copy)
    for o in objs: o.hide_render=True
    return group

def broken_lock():
    """A forced pressure door with bent leaves, a luminous service tunnel, and smoke behind the actors."""
    dark=mat('Lock | grey paint','253238',.57,.52,.45)
    steel=mat('Lock | folded steel','526064',.78,.37,.45)
    noir=mat('Lock | throat','141e24',.37,.65)
    gasket=mat('Lock | seal','162129',.11,.76)
    warm=mat('Lock | emergency orange','ff7936',.08,.27,0,9)
    ivory=mat('Lock | maintenance stencil','7d8b89',.14,.6)
    deck=mat('Deck | cold steel','293d43',.65,.32,.6)
    # Large dark plane in the foreground on the left. Its narrow edge leads into the action.
    slab('Lock | left jamb',(-3.24,2.1,1.8),(5.15,.42,4.2),dark,.07,.040)
    for z in (.22,.42,2.82,3.04):
        slab('Lock | rib',(-3.11,1.84,z),(4.96,.14,.065),steel,.015,.008)
    for x in (-1.47,-1.37,-.81):
        slab('Lock | rib',(x,1.84,1.55),(.035,.06,2.99),noir,.005,.006)
    stamp('Lock | bay number','17',(-1.06,1.86,2.32),.310,ivory,(90,0,0))
    stamp('Lock | bay name','PRESSURE LOCK',(-1.18,1.86,2.20),.059,ivory,(90,0,0))
    slab('Lock | right wall',(3.39,3.30,1.8),(3,.38,4.0),dark,.030,.024)
    # Map x,z profile onto vertical wall; front face normal points to camera.
    def leaf(n,profile,y,depth,material):
        return prism(n,profile,depth,(0,y,0),material,.014,(90,0,0))
    poly=[(-.78,-.2),(-.32,-.2),(-.23,.37),(-.41,.84),(-.22,1.36),(-.46,1.72),(-.35,2.43),(-.16,2.76),(-.20,3.04),(-.78,3.57)]
    leaf('Pressure door | fractured leaf',poly,2.00,.31,steel)
    leaf('Pressure door | bent face',[(x-.051,z+.02) for x,z in poly],1.821,.044,dark)
    for z,x in ((.42,-.45),(.82,-.51),(1.72,-.56),(2.42,-.52)):
        slab('Door | guide cleat',(x,1.79,z),(.23,.090,.042),steel,.009,.005)
    for i,(x,z) in enumerate(((1.00,2.86),(1.29,2.64),(1.70,2.51))):
        slab('Door | displaced shutter',(x,3.02,z),(.24,.22,1.12),dark,.014,.013,(0,20+i*10,-9))
    for j in range(5):
        y=3.10+j*.91
        for x in (-1.02,1.68):
            slab('Tunnel | ribs',(x,y,1.53),(.17,.18,3.22),steel,.016,.018)
        slab('Tunnel | crown',(.33,y,3.08),(2.75,.18,.16),steel,.016,.018)
        if j in (3,):
            slab('Tunnel | practical',(.56,y,2.96),(.71,.06,.035),warm,.012,.008)
    slab('Tunnel | backstop',(.30,8.52,1.68),(7,.23,4.88),dark,.02)
    for i in range(-4,5):
        for j in range(-2,8):
            slab('Deck | access surface',(i*.76,j*.96,-.065),(.750,.946,.12),deck,.027,.009)
    for x in (-.58,1.55):
        slab('Track | guide',(x,2.7,.002),(.068,10,.012),steel,.01,.003)
    for i in range(10):
        y=.34+i*.29
        slab('Threshold | hazard strip',(-.49,y,.006),(.08,.14,.003),ivory,0,0,(0,0,-18))
    # Heavy hose and torn inner gasket interrupt the perfect verticals of the entrance.
    for j in range(4):
        x=.32+j*.20
        cable('Torn pressure conduit',[(x,2.57,3.61),(x-.08,2.63,3.04),(x+.10,2.41,2.64-j*.14),(x+.26,2.49,2.39-j*.16)],.016+.004*j,gasket)
    cable('Deck | severed feeder',[(-.52,3,.1),(-.29,2.45,.07),(-.20,1.92,.023),(-.54,1.56,.022),(-.91,1.44,.038)],.030,gasket)
    for j in range(2):
        cable('Near plane | hanging feeder',[(2.4,-1.6,2.7),(1.50,-1.33,2.42+j*.052),(.92,-.9,2.51+j*.07),(.56,-.56,2.82)],.022 if j else .037,gasket)
    # Heterogeneous atmosphere. Backlight is scattered into the camera through the torn opening.
    fog=bpy.data.materials.new('Atmosphere | suspended vapour')
    fog.use_nodes=True
    nt=fog.node_tree
    nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial')
    sc=nt.nodes.new('ShaderNodeVolumeScatter')
    sc.inputs['Color'].default_value=(*rgb('f2eeec'),1)
    sc.inputs['Anisotropy'].default_value=.28
    coords=nt.nodes.new('ShaderNodeTexCoord')
    n=nt.nodes.new('ShaderNodeTexNoise')
    nt.links.new(coords.outputs['Object'],n.inputs['Vector'])
    n.inputs['Scale'].default_value=1.55
    n.inputs['Detail'].default_value=3.8
    ramp=nt.nodes.new('ShaderNodeMapRange')
    ramp.inputs['From Min'].default_value=.29
    ramp.inputs['From Max'].default_value=.76
    ramp.inputs['To Min'].default_value=.007
    ramp.inputs['To Max'].default_value=.070
    nt.links.new(n.outputs['Fac'],ramp.inputs['Value'])
    nt.links.new(ramp.outputs[0],sc.inputs['Density'])
    nt.links.new(sc.outputs[0],out.inputs['Volume'])
    slab('Atmosphere | breach',(.47,4.61,1.67),(4.65,6.34,3.88),fog,0,0)
    from lock import hatch,foreground_shutter,vapour,deep_gallery,approach
    hatch()
    foreground_shutter()
    vapour()
    deep_gallery()
    approach()
    rng=random.Random(72)
    ember=mat('Atmosphere | cinder','ff9646',0,.8,0,2.55)
    for i in range(60):
        x=rng.uniform(-.63,1.75)
        z=rng.uniform(.22,2.89)
        y=rng.uniform(.29,5.78)
        l=rng.uniform(.003,.025)
        slab('Suspended hot spall',(x,y,z),(.0023,.0021,l),ember,0,0,(3,37,12))
