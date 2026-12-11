"""Last uplink, with the E9 terminal, suspended dish and original sealed berths."""
import json
import random
from studio import *
from bpy_extras.object_utils import world_to_camera_view

def marine_at_terminal(scene,cam,raw):
    from render_u10_v5 import hero as marine
    import hold
    marine.HERO_GLB = ROOT/'artifacts/nextgen/k12-work/hero/marine-selection-v2.glb'
    carry=json.loads((ROOT/'artifacts/nextgen/title32-studio/breacher-carry.json').read_text())
    objects,meshes,arm=marine.stage_hero('breacher','shotgun',brace=False,carry=carry)
    archive.hide_gltf_helpers()
    for o in objects:
        if 'shotgun' in o.name.lower() or 'portrait held' in o.name.lower():
            o.hide_render=True
            for child in o.children_recursive: child.hide_render=True
        if o.type=='MESH' and not o.hide_render:o['catalogue subject']=True
    body=next(o for o in meshes if o.name.startswith('k10-body'))
    # Work in the actor's +X forward frame. Each palm rests on the terminal.
    hold._turn(arm,'spine',11,V((0,1,0)))
    hold._turn(arm,'ribs',12,V((0,1,0)))
    hold._turn(arm,'head',15,V((0,1,0)))
    hold._turn(arm,'head',-11,V((0,0,1)))
    anchors={}
    dom=hold._dominant(body)
    for side,sign,distance in [('R',-1,.19),('L',1,.47)]:
        glove=hold.Hand(arm,side,body,dom)
        direction=V((1,.30*sign,0)).normalized()
        normal=V((0,0,-1))
        across=(normal.cross(direction) if side=='R' else direction.cross(normal)).normalized()
        target=V((distance,(.32 if side=='R' else .39)*sign,1.162))
        goal=glove.target_world(target,normal,across)
        error,_=hold._ik_arm(arm,side,goal,V((-.24,.77*sign,.88)))
        # Slide the palm along the glass until it sits inside the arm's vertical reach.
        for _ in range(5):
            if error<.002:break
            shoulder=arm.matrix_world @ arm.pose.bones['upper_arm.'+side].head
            back=V((shoulder.x-target.x,shoulder.y-target.y,0))
            if back.length<.015:break
            delta=back.normalized()*min(.11,error*1.65)
            target+=delta
            goal.translation+=delta
            error,_=hold._ik_arm(arm,side,goal,V((-.24,.77*sign,.88)))
        goal.translation=arm.matrix_world @ arm.pose.bones['hand.'+side].head
        glove.set_world(goal)
        anchors[side]=glove.frame()[0]
        print('Terminal wrist displacement',side,round(error,4),flush=True)
    loc=V((.40,-.48,0))
    yaw=29
    pose=Matrix.Translation(loc) @ Matrix.Rotation(math.radians(yaw),4,'Z')
    for o in objects:
        if o.parent not in objects:o.matrix_world=pose @ o.matrix_world
    bpy.context.view_layer.update()
    screen={}
    for side,point in anchors.items():
        p=world_to_camera_view(scene,cam,pose @ point)
        screen[side]=[round(1920*p.x),round(1080*(1-p.y))]
    (raw/'ending-hands.json').write_text(json.dumps(screen))
    return pose,yaw

def berth_group():
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/assets/benchmark/sealed-cryo.glb'))
    objects=set(bpy.data.objects)-before
    archive.hide_gltf_helpers()
    shapes=[o for o in objects if o.type=='MESH' and not o.hide_render]
    # Dim the enamel under emergency power, retaining the game's atlas and trim.
    for m in {m for obj in shapes for m in obj.data.materials if m and m.use_nodes}:
        p=next((node for node in m.node_tree.nodes if node.type=='BSDF_PRINCIPLED'),None)
        if p is None:continue
        color=p.inputs['Base Color']
        if color.is_linked:
            nt=m.node_tree;src=color.links[0].from_socket
            mix=nt.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY'
            mix.inputs[0].default_value=1;mix.inputs[2].default_value=(.15,.22,.24,1)
            nt.links.new(src,mix.inputs[1]);nt.links.new(mix.outputs[0],color)
        else:
            c=color.default_value[:];color.default_value=(c[0]*.15,c[1]*.22,c[2]*.24,1)
        if not p.inputs['Roughness'].is_linked:p.inputs['Roughness'].default_value=.48
    bpy.context.view_layer.update()
    bounds=[o.matrix_world @ V(p) for o in shapes for p in o.bound_box]
    low=V(tuple(min(p[i] for p in bounds) for i in range(3)))
    high=V(tuple(max(p[i] for p in bounds) for i in range(3)))
    center=V(((low.x+high.x)*.5,(low.y+high.y)*.5,low.z))
    scale=2.90/max(high.x-low.x,high.y-low.y)
    # Tilt the sealed passenger gallery up towards its access walkway.
    for i,(x,y,z,angle) in enumerate([(1.67,3.07,.75,12),(2.73,3.59,.70,14),(-1.68,1.70,.30,81),(-2.41,2.75,.28,81)]):
        transform=Matrix.Translation((x,y,z)) @ Matrix.Rotation(math.radians(angle),4,'Z') @ Matrix.Rotation(math.radians(39 if i<2 else 13),4,'X') @ Matrix.Scale(scale,4) @ Matrix.Translation(-center)
        for src in shapes:
            clone=bpy.data.objects.new('Passenger berth '+str(i)+' | '+src.name,src.data)
            bpy.context.collection.objects.link(clone)
            clone.matrix_world=transform @ src.matrix_world
    for o in objects:o.hide_render=True

def stage_ending(scene,cam,spec,raw):
    pose,yaw=marine_at_terminal(scene,cam,raw)
    kit=archive.E9Kit(dark_factor=.27)
    for material,power in [('e9-cyan',.70),('e9-amber',.78)]:
        bpy.data.materials[material].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=power
    body=mat('Wheelhouse | graphite steel','293c46',.70,.47,.45)
    rim=mat('Wheelhouse | sheared edges','657477',.73,.36,.48)
    rubber=mat('Wheelhouse | dark seal','101e2a',.19,.67,.41)
    light=mat('Terminal | luminous glass','4cbbca',.33,.25,.12,.65)
    copper=mat('Wreck | hot metal','e07531',.24,.63,.4,2.4)
    for i in range(-2,3):
        for j in range(3):
            kit.spawn('deck-oxidised-panel' if (i+j)%3 else 'deck-rubber-panel',(i*2,j*2-.25,-.13))
    # Preserve the detailed native keyboard and two angled status displays.
    centre=pose @ V((.60,0,0))
    kit.spawn('cryo-service-console',centre,(0,0,yaw-90),(.89,.99,1.48))
    for sign in (-1,1):
        p=pose @ V((.24 if sign<0 else .45,sign*.36,1.147))
        slab('Terminal | palm glass',p,(.63,.39,.028),light,.037,.008,(0,0,yaw-90))
    berth_group()
    dish=V((-1.62,3.35,1.51))
    slab('Uplink | shock-isolated plinth',(-1.62,3.35,.20),(1.40,.86,.46),body,.09,.024,(0,0,11))
    rot=(10,29,-5)
    kit.spawn('comms-rack-low',(-1.62,3.35,.45),(0,0,11),(.76,.80,1.21))
    kit.spawn('comms-uplink-dish',dish,rot,(.36,.36,.36))
    normal=Euler(tuple(math.radians(a) for a in rot)).to_matrix() @ V((0,0,1))
    feed=dish+normal*.36
    core=mat('Transmission | ion core','82f9ff',.02,.37,.0,4)
    cable('Directed uplink', [feed,feed+normal*12],.013,core,False)
    # Radial profile in a closed cylinder gives the signal a fading cyan sheath.
    vol=bpy.data.materials.new('Transmission | ionised sheath');vol.use_nodes=True
    nt=vol.node_tree;nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial')
    v=nt.nodes.new('ShaderNodeVolumePrincipled')
    v.inputs['Density'].default_value=0
    v.inputs['Emission Color'].default_value=(*rgb('4dcbdc'),1)
    tc=nt.nodes.new('ShaderNodeTexCoord')
    sep=nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'],sep.inputs[0])
    combine=nt.nodes.new('ShaderNodeCombineXYZ')
    for axis in ['X','Y']:nt.links.new(sep.outputs[axis],combine.inputs[axis])
    dist=nt.nodes.new('ShaderNodeVectorMath');dist.operation='DISTANCE'
    nt.links.new(combine.outputs[0],dist.inputs[0]);dist.inputs[1].default_value=(.5,.5,0)
    ramp=nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation='EASE'
    ramp.color_ramp.elements[0].color=(.72,.72,.72,1)
    ramp.color_ramp.elements[1].position=.49;ramp.color_ramp.elements[1].color=(0,0,0,1)
    nt.links.new(dist.outputs['Value'],ramp.inputs[0])
    gain=nt.nodes.new('ShaderNodeMath');gain.operation='MULTIPLY';gain.inputs[1].default_value=10
    nt.links.new(ramp.outputs[0],gain.inputs[0]);nt.links.new(gain.outputs[0],v.inputs['Emission Strength'])
    nt.links.new(v.outputs[0],out.inputs['Volume'])
    glow=cyl('Signal envelope',feed+normal*6,.075,12,vol,sides=48,bevel=0)
    glow.rotation_euler=normal.to_track_quat('Z','Y').to_euler()
    # The wreck beyond the window is a separate hull section with exposed, glowing decks.
    rng=random.Random(28)
    # A distant listing transport, its broken armour peeling away from the luminous interior.
    Hull=[(-6.3,1.42),(-5.4,1.96),(-4.50,2.18),(-2.86,2.59),(-2.47,2.49),(-2.12,2.60),
          (-1.88,2.38),(-1.63,2.55),(-1.18,2.35),(-.83,2.76),(.29,2.93),(2.89,3.04),
          (3.85,2.91),(4.62,2.69),(4.14,2.16),(1.24,2.04),(-.79,1.77),(-1.52,1.89),
          (-2.32,1.54),(-4.90,1.37)]
    prism('Wreck | keel silhouette',Hull,1.7,(0,11.53,0),body,.037,(90,0,0))
    fire=bpy.data.materials.new('Wreck | furnace interior');fire.use_nodes=True
    nt=fire.node_tree;p=nt.nodes['Principled BSDF']
    noise=nt.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=5.1;noise.inputs['Detail'].default_value=5
    ramp=nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position=.31;ramp.color_ramp.elements[0].color=(*rgb('431e12'),1)
    ramp.color_ramp.elements[1].position=.73;ramp.color_ramp.elements[1].color=(*rgb('ffd488'),1)
    ramp.color_ramp.elements.new(.53).color=(*rgb('e45e26'),1)
    nt.links.new(noise.outputs['Fac'],ramp.inputs[0]);nt.links.new(ramp.outputs[0],p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value=3.0
    for i in range(15):
        x=-4.5+i*.55
        z=1.80+.13*(x+3.4)
        width=.36+rng.random()*.38
        crack=[(-width*.55,-.09),(-.1,-.14),(width*.53,-.01),(width*.44,.09),(.11,.12),(-.12,.06)]
        prism('Wreck | exposed orange seam',crack,.065,(x,10.64,z),fire,.01,(90,0,4))
        slab('Wreck | split outer plating',(x+.04,10.55,z+.18+rng.random()*.16),(.44,.13,.28+rng.random()*.37),body,.034,.014,(13,-i*6,-8))
        if i%2:cable('Wreck | ruptured support',[(x-.22,10.48,z-.19),(x+.09,10.47,z+.10),(x+.23,10.52,z+.17)],.032,rim,False)
    for i in range(7):
        x=-4.1+i*.36
        slab('Wreck | buckled vertical frame',(x,10.38,1.95+.13*(x+3.4)),(.045,.15,.63+.05*i),rim,.01,.004,(0,23,2))
    kit.spawn('wall-bulkhead',(-3.17,4.36,.0),(0,0,74),(.74,.67,1.70))
    for k in range(4):
        x=-2.56+k*.40
        slab('Overhead | broken pressure skin',(x,3.65,2.95+.16*k),(.54,.44,.55),body,.067,.017,(7,-28,-8))
        cable('Overhead | torn insulation',[(x,3.47,2.84+.16*k),(x+.08,3.45,2.66+.16*k),(x+.03,3.41,2.55+.16*k)],.012,rubber)
    # Thin smoke catches the incandescent light only above the broken seam.
    from lock import vapour
    previous=set(bpy.data.objects)
    vapour()
    for item in set(bpy.data.objects)-previous:
        item.location=(.05,10.19,2.53)
        item.scale=(3.8,1.75,2.0)
        if 'split seam' in item.name:
            item.location=(-1.5,10.25,2.68);item.scale=(2.0,2.0,1.31)
    area('Fire in broken decks',(-1.3,10.85,1.68),(-.58,10.07,2.85),300,2.5,'ff8242',.24)
    for i in range(48):
        x=rng.uniform(-4.4,5.3);z=rng.uniform(.95,3.35);y=rng.uniform(8,12)
        slab('Wreck | rising ember',(x,y,z),(.007,.009,.016+rng.random()*.037),copper,0,0,(0,-19,0))
    for x in (-3.55,3.25):
        kit.spawn('wall-end-jamb',(x,3.65,-.20),(0,0,0),(.9,.91,1.45))
        cable('Pressure pipe',[(x,2.6,-.13),(x,2.6,2.03),(x*.86,2.9,3.01),(x*.69,3.3,3.34)],.066,rubber)
    for i in range(3):
        slab('Window | overhead framing',(-1.9+i*.44,3.84,3.43+i*.10),(.63,.39,.245),rim,.035,.01,(0,-24,0))
    stars=mat('Distant stars','9cbfc4',0,.8,0,1.5)
    for i in range(85):
        x=rng.uniform(-11,11);z=rng.uniform(.5,11);s=rng.uniform(.009,.021)
        slab('Outer sky',(x,19,z),(s,.007,s),stars,0,0)
    # A low transverse sill supplies the quiet foreground for the debrief.
    slab('Window | inner sill',(0,-1.81,.94),(7,.28,.58),rubber,.08,.019,(0,-2,-6))
    slab('Window | sill lip',(0,-1.68,1.23),(7,.044,.024),body,.01,.005,(0,-2,-6))
    area('Signal return',(-1.40,2.05,2.44),(.27,-.29,1.52),150,1.51,'76d4dc',.67)
    area('Fire reflected across rear shell',(1.73,2.04,2.83),(.25,-.36,1.56),155,1.12,'ffad66',.45)
    area('Cabin reflected fill',(-.41,-1.62,2.32),(.24,-.31,1.55),50,1.25,'a8c1c7',.47)
    area('Console bounce',(.81,-.12,1.34),(.29,-.50,1.51),10,.56,'71c6d6',.70)
    area('Gallery edge',(-2.81,3.36,2.68),(-1.65,2.75,.90),105,1.5,'79c8d6',.4)
    area('Distant hull light',(2.92,8.35,3.84),(1,10.21,1.6),320,2.5,'f49d64',.55)
    area('Operator shoulder strip',(1.13,-1.92,2.42),(.43,-.46,1.56),57,.85,'edba83',.36)
    area('Folded dish petals',(-.68,1.87,2.91),(-1.62,3.35,1.55),71,1.03,'b7d7de',.52)
    sky=scene.world.node_tree
    tex=sky.nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=5.0;tex.inputs['Detail'].default_value=3.1
    sky.links.new(sky.nodes.new('ShaderNodeTexCoord').outputs['Normal'],tex.inputs['Vector'])
    cmap=sky.nodes.new('ShaderNodeValToRGB')
    cmap.color_ramp.elements[0].color=(*rgb('1e3541'),1)
    cmap.color_ramp.elements[1].color=(*rgb('5e7481'),1)
    sky.links.new(tex.outputs['Fac'],cmap.inputs[0]);sky.links.new(cmap.outputs[0],sky.nodes['Background'].inputs[0])
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.37
