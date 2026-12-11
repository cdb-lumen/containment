"""Containment c-corridor. Run with Blender from the checkout root."""
import argparse, json, random
from pathlib import Path
import sys
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=Path.cwd()
DEST=ROOT/'artifacts/nextgen/aaa-art/title-aaa/c-corridor'
KIT=HERE.parents[1]
sys.path.insert(0,str(KIT/'cand-astra'))
import studio, cast
from studio import *
from bpy_extras.object_utils import world_to_camera_view
studio.OUT=cast.OUT=DEST
book=json.loads((DEST/'book.json').read_text())['title']

parser=argparse.ArgumentParser()
parser.add_argument('stage', choices=['thumbnails','pose','light','material','atmosphere','final'])
parser.add_argument('--plates-only',action='store_true',help='Reuse the existing final flat and render missing plates')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])

def tag(p):
    def assign(o,**_): o['plate']=p
    return assign

def part(p,*items):
    for o in items: tag(p)(o)
    return items[0]

def aim(v):
    return math.atan2(v.y,v.x)

def hero_cast(loc,target,level):
    before=set(bpy.data.objects)
    g=cast.hero({**book['hero'],'loc':(0,0,0),'yaw':0})
    hold=next(o for o in g.objects if 'shotgun-ka12' in o.name)
    bpy.context.view_layer.update()
    w=hold.matrix_world.copy()
    pivot=w.translation
    delta=V(target)-(V(loc)+pivot)
    barrel=w.to_3x3()@V((0,-1,0))
    yaw=aim(delta)-aim(barrel)
    rot=Matrix.Rotation(yaw-(math.radians(7) if level>=3 else 0),4,'Z')
    # Preserve the solved arm/weapon relation. Pitch the entire sculpture
    # very slightly around the stock, not around either wrist.
    axis=(rot.to_3x3()@barrel).cross(V((0,0,1))).normalized()
    pitch=math.atan2(delta.z,math.hypot(delta.x,delta.y))-math.atan2(barrel.z,math.hypot(barrel.x,barrel.y))
    if level>=1: pitch=max(pitch,math.radians(-5))
    pivot=rot@pivot
    m=Matrix.Translation(loc+pivot)@Matrix.Rotation(pitch,4,axis)@Matrix.Translation(-pivot)@rot
    drop=book['hero']['pumpDrop']
    casing=mat('KA12 | carriage detail','303538',.58,.44,.28)
    for o in set(bpy.data.objects)-before:
        if o.name.startswith(('Under-barrel pump action body','Pump tactile grip rib','Pump | molded seam','Pump action slide bar')):
            o.matrix_world=Matrix.Translation(w.to_3x3() @ V((0,0,-drop))) @ o.matrix_world
    for forward in (.365,.635):
        shoe=slab('Pump guide shoe',(0,-forward,-drop*.31),(.051,.031,.110),casing,.006,.003)
        bpy.context.view_layer.update()
        shoe.matrix_world=w@shoe.matrix_world
    bpy.context.view_layer.update()
    objs=set(bpy.data.objects)-before
    for o in objs:
        o.matrix_world=m@o.matrix_world
        part('hero',o)
        if o.type=='FONT': o.hide_render=True
    muzzle=m@w@V((0,-.78,.02))
    points={k:m@V(g[k]) for k in ('head','hand.R','hand.L')}
    print('HOLD', 'yaw', math.degrees(yaw), 'pitch',math.degrees(pitch), 'muzzle',list(muzzle),flush=True)
    return muzzle,points,objs

def swarm(level):
    # Three frozen animation phases per species, each shared by its later instances.
    copies=[]
    for species,kind,sz in [('dretch','crawler',.39),('basilisk','stalker',.64)]:
        poses=[]
        for phase in (.21,.45,.69):
            g,meshes,objs=archive.import_v5_creature(species,'k11-'+kind+'-base','attack',phase,(0,0,0),-81,sz,emissive_scale=1.6)
            graph=bpy.context.evaluated_depsgraph_get()
            src=meshes[0].evaluated_get(graph)
            poses.append((bpy.data.meshes.new_from_object(src,depsgraph=graph,preserve_all_data_layers=True),src.matrix_world.copy()))
            for o in objs: o.hide_render=True
        if kind=='crawler':
            slots=[(.32,3.8,0),(-.49,4.4,0),(.46,5.5,0),(-.67,6.6,0),(.34,7.3,0),(-.18,8.5,0),(.81,9.3,0),(-.5,10.4,0),(.14,12.3,0)]
        else:
            slots=[(-.91,3.48,2.52),(.98,4.6,2.58),(-.96,5.35,1.66),(.45,6.3,2.91),(-.48,7.9,2.9),(1.04,8.9,1.76),(-.33,10.9,2.88),(.37,12.5,2.93)]
        if level>=1:
            slots[:2]=[(.99,2.50,0),(-.51,3.2,0)] if kind=='crawler' else [(-.68,3.40,2.59),(.92,3.72,2.37)]
        if level>=3 and kind=='stalker':
            slots=[(-.51,3.6,2.47),(.39,3.14,2.96),(-.58,4.54,1.92),(.12,5.02,2.94),
                   (-.48,6.65,2.94),(1.24,6.57,1.55),(-.25,8.52,2.95),(.20,10.72,2.95)]
        for i,(x,y,z) in enumerate(slots):
            data,base=poses[i%3]
            o=bpy.data.objects.new(f'Brood | {kind} {i+1}',data)
            bpy.context.collection.objects.link(o)
            tilt=0 if not z else (180 if z>2.65 else (-117 if x<0 else 117))
            if z and z<2.65: x+= -.13 if x<0 else .30
            o.matrix_world=Matrix.Translation(V((x,y,z)))@Matrix.Rotation(math.radians((i%5-2)*11),4,'Z')@Matrix.Rotation(math.radians(tilt),4,'Y')@base
            copies.append(part('midground',o))
    return copies

def room(level):
    kit=archive.E9Kit(dark_factor=.28)
    if level>=2:
        for m in bpy.data.materials:
            if m.name.startswith(('e9-cyan','e9-amber')) and m.use_nodes:
                b=m.node_tree.nodes.get('Principled BSDF')
                if b:
                    b.inputs['Emission Strength'].default_value=.21
    wall=mat('Corridor | graphite enamel','31373d',.32,.56,.45)
    rib=mat('Corridor | rail blued alloy','45505b',.59,.43,.48)
    rubber=mat('Corridor | jacketed cable','171c22',.18,.52,.33)
    deck=mat('Corridor | cold deck','26353d',.67,.38,.38)
    cold=mat('Corridor | arctic lamp','a6e6fa',.17,.32,0,3.2)
    warm=mat('Corridor | sodium lamp','ffbb75',.17,.39,0,5.1)
    dead=mat('Corridor | faulted diffuser','37454c',.2,.46,.24)
    def box(name,loc,sz,m,cut=.03,b=.009,rot=(0,0,0)):
        return part('background',slab(name,loc,sz,m,cut,b,rot))
    box('Corridor | deck backing',(.0,7,-.105),(3.25,28,.2),deck)
    box('Corridor | soffit',(.0,7,3.12),(3.25,28,.24),wall)
    box('Corridor | far bulkhead',(.0,18,1.55),(3.25,.25,3.2),wall)
    for side,x in [(-1,-.94),(1,1.55)]:
        box('Corridor | continuous wall',(x+side*.12,7,1.54),(.24,28,3.1),wall)
        for y in range(-4,18,2):
            kit.spawn('wall-bulkhead',(x+side*.14,y,0),rot_deg=(0,0,90*side*-1),scale=(.96,.78,2.8),reg=tag('background'))
            box('Corridor | compression rib',(x-side*.035,y+.61,1.52),(.16,.18,2.99),rib)
        for j,z in enumerate((.33,1.98,2.03,2.67,2.76)):
            part('background', cable('Corridor | conduit',[(x-side*.057,-6,z),(x-side*.057,17.92,z)],.013+(j%3)*.008,rubber,False))
    for j,y in enumerate(range(-4,18,2)):
        kit.spawn('deck-oxidised-panel',(.28,y,-.035),scale=(1.17,.99,.86),reg=tag('background'))
        box('Corridor | overhead crossmember',(.30,y+.61,2.94),(2.65,.23,.17),rib)
        for x in (-.64,1.19):
            box('Corridor | chamfer brace',(x,y+.61,2.71),(.49,.24,.14),rib,.03,.008,(0, -49 if x<0 else 49,0))
        box('Corridor | fixture housing',(.29,y+.66,2.84),(.87,.21,.08),wall)
        for i in range(5):
            box('Corridor | glass cell',(-.049+i*.165,y+.62,2.789),(.139,.086,.026),
                warm if y==-2 or (level>=2 and y==0) else cold if y in (0,4,10,16) and i not in (2 if y>=4 else 6,) else dead,.012,.004)
    kit.spawn('pipe-manifold',(-1.07,-1.7,.45),rot_deg=(0,0,90),scale=(.83,.77,1.25),reg=tag('background'))
    # A thick near hatch on port is the dark backing behind live UI.
    box('Port hatch | recessed plate',(-1.04+(.153 if level>=4 else .100 if level>=1 else 0),-.83,1.58),(1.23,.33,3.22),wall,.12,.021)
    for z in (.41,.51,1.12,2.11,2.45):
        box('Port hatch | bead',(-.97,-1.012,z),(1.12,.044,.023),rib,.01,.004)
    part('background',cable('Port hatch | service loom',[(-.74,-1.047,2.92),(-.64,-1.093,2.3),(-.78,-1.06,1.16),(-.71,-1.055,.33)],.022,rubber))
    return rib,rubber

def volume(name,loc,dimensions,density,plate='background',emit=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    n=m.node_tree.nodes
    n.clear()
    l=m.node_tree.links
    o=n.new('ShaderNodeOutputMaterial')
    p=n.new('ShaderNodeVolumePrincipled')
    p.inputs['Color'].default_value=(*rgb('8bc3d8'),1)
    p.inputs['Anisotropy'].default_value=.31
    p.inputs['Emission Color'].default_value=(*rgb('4e9bb8'),1)
    tc=n.new('ShaderNodeTexCoord')
    noise=n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=3.4
    noise.inputs['Detail'].default_value=2.2
    l.new(tc.outputs['Generated'],noise.inputs['Vector'])
    mul=n.new('ShaderNodeMath')
    mul.operation='MULTIPLY'
    l.new(noise.outputs['Fac'],mul.inputs[0])
    mul.inputs[1].default_value=density
    l.new(mul.outputs[0],p.inputs['Density'])
    if emit:
        d=n.new('ShaderNodeVectorMath')
        d.operation='DISTANCE'
        l.new(tc.outputs['Generated'],d.inputs[0])
        d.inputs[1].default_value=(.5,.5,.5)
        ramp=n.new('ShaderNodeMapRange')
        ramp.inputs['From Min'].default_value=.14
        ramp.inputs['From Max'].default_value=.49
        ramp.inputs['To Min'].default_value=emit
        ramp.inputs['To Max'].default_value=0
        l.new(d.outputs['Value'],ramp.inputs['Value'])
        l.new(ramp.outputs[0],p.inputs['Emission Strength'])
        l.new(ramp.outputs[0],mul.inputs[1])
    l.new(p.outputs[0],o.inputs['Volume'])
    return part(plate,slab(name,loc,dimensions,m,0,0))

def setup(h,lens,dy,level,final):
    s=init({'exposure':-.62},*( (2560,1440) if final else (960,540)),80 if final else 8)
    s.cycles.adaptive_threshold=.032 if final else 0
    s.world.node_tree.nodes['Background'].inputs[1].default_value=.035
    c=camera(s,{'from':(-.14,-3.04,h),'at':(.22,1.44,h-.28),'lens':lens,
                'focus':(.68,-.38,1.45),'fstop':19 if level>=4 else 0})
    if level>=1: c.rotation_euler=(V((.22,1.44,1.45 if level>=3 else 1.51 if level>=2 else 1.59))-c.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()
    rib,rubber=room(level)
    brute=(.34 if level>=4 else .265 if level>=1 else -.08,dy,0)
    before=set(bpy.data.objects)
    g=cast.creature({**book['brood'][0],'loc':brute,'height':1.53 if level>=1 else 1.49,'yaw':-85 if level>=1 else -74,
      'frame':.67 if level>=1 else .71,'stretch':1.07,
      'clubAngles':[20,-13,-18,-15] if level>=1 else [12,-18,6,-18]})
    for o in set(bpy.data.objects)-before: part('midground',o)
    brood=swarm(level)
    muzzle,pts,hero=hero_cast(V((.71 if level>=2 else .64 if level>=1 else .77,-.70,0)),g['eye'],level)
    def at_frame(x,y,depth):
        corners=c.data.view_frame(scene=s)
        lo,hi=corners[2],corners[0]
        p=V((lo.x+(hi.x-lo.x)*x,lo.y+(hi.y-lo.y)*(1-y),lo.z))
        return c.matrix_world @ (p*(depth/-p.z))
    for j in range(2):
        pts2=[(1.58,-1.89,2.60+j*.07),(1.29,-1.98,2.48+j*.07),(1.08,-2.07,2.39+j*.07),(.72,-2.02,2.39+j*.07)]
        if level>=1: pts2=[at_frame(x,y+j*.013,1.28) for x,y in ((.835,-.043),(.95,.051),(1.023,.113),(1.069,.224))]
        part('foreground',cable('Near | hanging trunk',pts2,.028-j*.015,rubber))
    part('foreground',slab('Near | rail',(.80,-2.10,.96),(.27,.19,.075),rib,.045,.009,(0,-31,-15)))
    gain=1 if level>=2 else .81
    area('Sodium service key',(1.1,-1.42,2.55),(.78,-.63,1.46),103*gain,.56,'ffc689',.46)
    area('Sodium service bounce',(1.17,-2.7,.98),(.70,-.60,1.37),21*gain,.82,'c1a085',.70)
    if level>=2:
        a=area('Hands | warm deck reflection',(.38,-1.34,.83),(.49,-.51,1.45),12,.49,'dfb887',.44)
        a.data.spread=math.radians(60)
    area('Cold rim Breacher',(.72,.36,2.52),(.75,-.72,1.5),(69 if level>=2 else 105)*gain,.73,'81cfed',.33)
    area('Brute: reflected deck trough',(.22,dy-1.11,1.72),(-.11,dy,.86),(48 if level>=2 else 38)*gain,1.00,'9ecbd7',.75)
    area('Brute: cold hard edge',(-.32,dy+1.33,2.51),(-.09,dy,.85),(117 if level>=2 else 142)*gain,.85,'8dd8fc',.28)
    area('Brood: passage backscatter',(.31,10.25,2.66),(.14,4.0,1.14),267*gain,.79,'6bbef0',.55)
    area('Brood: far sealed leak',(.02,16.75,2.72),(-.13,9.0,1.2),187*gain,.43,'458abd',.74)
    area('Port hatch | grazing bounce',(-.32,-1.28,2.61),(-.67,-1.01,1.18),(1.05 if level>=2 else 3)*gain,.38,'7b9dad',1)
    volume('Far passage particulate',(.28,9.15,1.50),(2.35,13.4,2.94),.112 if level>=4 else .06)
    if level>=3:
        weapon_materials={m for o in hero if o.type=='MESH' and o.get('arsenal casting') for m in o.data.materials if m}
        for m in {m for o in hero if o.type=='MESH' for m in o.data.materials if m and m.use_nodes}:
            nt=m.node_tree
            p=next((n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if not p: continue
            if m.get('k12Role')=='visor':
                p.inputs['Roughness'].default_value=.085
                p.inputs['Coat Weight'].default_value=.31
            if m.get('k12Role') in {'ceramic','amber','steel','graphite'} or m in weapon_materials or m.name.startswith('KA12'):
                tc=nt.nodes.new('ShaderNodeTexCoord')
                noise=nt.nodes.new('ShaderNodeTexNoise')
                noise.inputs['Scale'].default_value=191
                noise.inputs['Detail'].default_value=2.4
                nt.links.new(tc.outputs['Object'],noise.inputs['Vector'])
                b=nt.nodes.new('ShaderNodeBump')
                b.inputs['Strength'].default_value=.26
                b.inputs['Distance'].default_value=.00074
                normal=p.inputs['Normal']
                if normal.links: nt.links.new(normal.links[0].from_socket,b.inputs['Normal'])
                nt.links.new(noise.outputs['Fac'],b.inputs['Height'])
                nt.links.new(b.outputs[0],normal)
    if level>=4:
        volume('Near | thin coolant ribbon',(.14,.37,.31),(1.20,.83,.50),.15,'fog',.097)
        e=mat('Fault | hot copper','ffad56',.12,.34,0,5.5)
        rng=random.Random(67)
        origin=V((.62,dy+.57,2.53))
        gunmetal=mat('Fault | torn cable','252d33',.38,.54,.42)
        part('background',cable('Fault | separated feeder',
            [(.76,dy+.80,2.87),(.69,dy+.56,2.79),(.62,dy+.57,2.53)],.0155,gunmetal))
        part('midground',cable('Fault | arc fracture',
            [(.62,dy+.57,2.53),(.60,dy+.57,2.504),(.609,dy+.558,2.48),(.574,dy+.564,2.428)],
            .0025,e,False))
        for i in range(28):
            f=rng.random()
            q=origin+V((rng.uniform(-.45,.54)*f,rng.uniform(-.62,.49)*f,-1.73*f**1.5))
            part('midground',slab('Fault | falling copper',q,(.0022,.0027,.010+.025*rng.random()),e,0,0,(0,rng.uniform(-40,31),0)))
        area('Fault | arc spill',origin,(.05,dy,1.0),9,.19,'ff9639',.62)
    bpy.context.view_layer.update()
    def xy(p):
        q=world_to_camera_view(s,c,p)
        return [round(q.x,5),round(1-q.y,5)]
    return s,c,{**{k:xy(v) for k,v in pts.items()},'brute':xy(V(g['eye'])),'foreground':xy(at_frame(.956,.059,1.28))}

def render(s,path,alpha=False):
    s.render.film_transparent=alpha
    s.render.image_settings.color_mode='RGBA' if alpha else 'RGB'
    s.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)

variants=[(1.55,33,1.81),(1.43,36,2.00),(1.66,31,1.48)]
if args.stage=='thumbnails':
    for i,coords in enumerate(variants,1):
        scene,_,pts=setup(*coords,0,False)
        print('MARKS',pts,flush=True)
        render(scene,DEST/f'previz/thumb-{i}.png')
else:
    stage=['pose','light','material','atmosphere','final'].index(args.stage)+1
    final=args.stage=='final'
    scene,cam,pts=setup(1.62,31,1.61 if stage>=2 else 1.48,stage,final)
    if not final:
        render(scene,DEST/f'previz/{args.stage}.png')
    else:
        (DEST/'review/points.json').write_text(json.dumps(pts,indent=2))
        if not args.plates_only:
            render(scene,DEST/'work/flat.png')
        visible=[o for o in scene.objects if o.type in ('MESH','CURVE') and not o.hide_render and o.visible_camera]
        for plate in ('background','midground','hero','foreground','fog'):
            path=DEST/f'work/{plate}.png'
            if args.plates_only and path.exists(): continue
            for o in visible:
                group=o.get('plate')
                # Render volumes in the room pass and hold out the physical room
                # where a deck crawler or a climbing Stalker intersects it.
                mask=plate=='midground' and group=='background' and not o.name.startswith('Far passage particulate')
                o.is_holdout=mask
                o.visible_camera= group==plate or mask
            limits={'midground':(.345,.79,0,.975),'hero':(.43,.98,0,.95),
                    'foreground':(.78,1,.71,1),'fog':(.32,.75,0,.31)}
            scene.render.use_border=plate in limits
            if plate in limits:
                scene.render.border_min_x,scene.render.border_max_x,scene.render.border_min_y,scene.render.border_max_y=limits[plate]
            render(scene,path,alpha=plate!='background')
