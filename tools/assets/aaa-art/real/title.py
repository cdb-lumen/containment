"""Render both compositions and the registered title plates, using the Astra cast."""
import argparse
import json
import sys
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
DEST = ROOT / 'artifacts/nextgen/aaa-art/final/real/title'
sys.path.insert(0, str(HERE.parent / 'cand-astra'))
from studio import *
from cast import broken_lock, creature, hero
from printwork import contours
from bpy_extras.object_utils import world_to_camera_view

parser = argparse.ArgumentParser()
parser.add_argument('shot', choices=['title','plates','ending'])
parser.add_argument('--grip-study',action='store_true')
parser.add_argument('--angles', type=float, nargs='+')
parser.add_argument('--rough', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
book = json.loads((DEST/'book.json').read_text())
spec = book['title' if args.shot == 'plates' else args.shot]
scale = .4 if args.rough else spec['ss']
scene = init(spec, *(round(n*scale) for n in spec['size']), 8 if args.rough else spec['samples'])
cam = camera(scene,spec['camera'])
bpy.context.view_layer.update()
quality = 'rough' if args.rough else 'final'
raw = DEST/'work'/quality
raw.mkdir(parents=True,exist_ok=True)

def at_frame(x,y,depth):
    corners = cam.data.view_frame(scene=scene)
    lo,hi = corners[2],corners[0]
    p = V((lo.x+(hi.x-lo.x)*x,lo.y+(hi.y-lo.y)*y,lo.z))
    return cam.matrix_world @ (p*(depth/-p.z))

def emitter(material, col, power):
    p = material.node_tree.nodes.get('Principled BSDF')
    p.inputs['Emission Color'].default_value = (*rgb(col),1)
    p.inputs['Emission Strength'].default_value = power
    p.inputs['Base Color'].default_value = (*rgb(col),1)

def title_set():
    broken_lock()
    # Open the fractured leaf to give the brood their own playing space.
    for o in scene.objects:
        if o.name.startswith(('Near shutter |','Pressure door |','Door | guide')):
            o.location.x -= .053
        if o.type == 'FONT' or o.name.startswith(('Near shutter | chipped','Near plane |','Suspended hot spall')):
            o.hide_render = True
    emitter(bpy.data.materials['Lock | emergency orange'],'68c3cf',1.8)
    emitter(bpy.data.materials['Lock | diffused warning lens'],'9bdbdf',1.95)
    bpy.data.lights['Breach | slit shaft'].color = rgb('75e2ef')
    bpy.data.lights['Breach | slit shaft'].energy = 130
    metal = mat('Lantern | oxidised guard','554a3b',.72,.42,.52)
    basalt = mat('Lantern | graphite','233037',.57,.49,.42)
    lens = mat('Lantern | amber diffuser','ffb95f',.09,.27,.12,4.4)
    slab('Broken gallery step',(-.43,4.02,.66),(.79,1.02,.76),basalt,.13,.022,(0,-4,-11))
    for k in range(3):
        slab('Split anti-slip tread',(-.42,3.71+k*.19,1.042),(.75,.041,.018),metal,.012,.002,(0,-4,-11))
    origin = at_frame(.933,.910,3.65)
    # A caged service light anchored into the starboard wall.
    def pos(dx,dy,dz): return origin + V((dx,dy,dz))
    slab('Starboard service chase',pos(.182,.24,-.46),(.25,.25,1.35),basalt,.04,.016,(0,-5,0))
    slab('Lamp bolting plate',pos(.135,.09,.04),(.43,.11,.21),basalt,.023,.012,(0,-15,0))
    slab('Guard socket',origin,(.30,.16,.115),metal,.024,.009,(0,-15,0))
    slab('Frosted amber glass',pos(0,-.082,.002),(.25,.095,.089),lens,.018,.012,(0,-15,0))
    for k in range(-2,3):
        x=k*.054
        cable('Bent wire cage',[pos(x,-.073,-.055+x*.26),pos(x,-.145,-.038+x*.26),pos(x,-.145,.037+x*.26),pos(x,-.075,.060+x*.26)],.005,metal)
    cable('Fixture cable',[pos(.15,.021,.015),pos(.24,.041,.09),pos(.18,.041,.34)],.014,basalt)
    # Frame the far right corner with the near edge of a buckled hatch surround.
    for offset,material in ((.0,basalt),(.012,metal)):
        cable('Starboard rail', [at_frame(x+offset,y,1.65) for x,y in ((.807,-.06),(.897,.032),(.974,.08),(1.05,.106))],.044 if not offset else .012,material)
    for o in scene.objects:
        if o.type in ('MESH','CURVE','FONT'):
            o['plate'] = 'foreground' if o.name.startswith('Starboard rail') else 'background'
    # Low coolant wisp under the muzzle. Backlit atmosphere behind the actors stays in the room pass.
    import lock
    before = set(bpy.data.objects)
    lock.vapour()
    for o in set(bpy.data.objects)-before:
        o['plate']='fog'
        o.location=at_frame(.64,.104,2.21)
        o.scale=(.63,.37,.31)
        if 'split seam' in o.name: o.hide_render=True
    for desc in spec['brood']:
        before=set(bpy.data.objects)
        grp=creature(desc)
        pieces=[o for o in set(bpy.data.objects)-before if o.type in ('MESH','CURVE') and not o.hide_render]
        if 'eye' in desc: place_eye(scene,cam,pieces,grp['eye'],desc['loc'],desc['eye'])
        for o in pieces:o['plate']='midground'
    before=set(bpy.data.objects)
    if spec['hero']['cast']=='Doorway Breacher':
        import cast as cast_module
        import studio
        cast_module.OUT=DEST
        if (DEST/'work/arsenal.blend').exists(): studio.OUT=DEST
    cast=hero(spec['hero'])
    # Lower the KA12's existing movable grip on two guide shoes. The clearance
    # above its far rib lets the fitted tips read against the breach.
    grip_parts=set(bpy.data.objects)-before
    held=next(o for o in cast.objects if 'shotgun-ka12' in o.name)
    bpy.context.view_layer.update()
    world=held.matrix_world.copy()
    drop=spec['hero']['pumpDrop']
    for o in grip_parts:
        if o.name.startswith(('Under-barrel pump action body','Pump tactile grip rib','Pump | molded seam','Pump action slide bar')):
            o.matrix_world=Matrix.Translation(world.to_3x3() @ V((0,0,-drop))) @ o.matrix_world
    area('Warm edge across pump',world @ V((-.12,-.60,.35)),world @ V((0,-.52,-.082)),3.3,.28,'f3be84',.44)
    for forward in (.365,.635):
        shoe=slab('Pump guide shoe',(0,-forward,-drop*.31),(.051,.031,.110),basalt,.006,.003)
        bpy.context.view_layer.update()
        shoe.matrix_world=world @ shoe.matrix_world
    
    pivot=V((.88,-.24,1.53))
    cant=Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(2),4,'X') @ Matrix.Rotation(math.radians(spec['hero']['cant']),4,'Y') @ Matrix.Translation(-pivot)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before:
        o.matrix_world=cant @ o.matrix_world
        o['plate']='hero'
        if o.type == 'FONT': o.hide_render=True
    pose=cant @ Matrix.Translation(spec['hero']['loc']) @ Matrix.Rotation(math.radians(spec['hero']['yaw']),4,'Z')
    bpy.context.view_layer.update()
    points={}
    for side in ('R','L'):
        point=world_to_camera_view(scene,cam,pose @ V(cast['hand.'+side]))
        points[side]=[round(point.x*1920),round((1-point.y)*1080)]
    (raw/'wrists.json').write_text(json.dumps(points))
    for light in spec['lights']:area(*light)

def render(name):
    scene.render.filepath=str(raw/(name+'.png'))
    bpy.ops.render.render(write_still=True)

if args.shot == 'ending':
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from title_ending import stage_ending
    stage_ending(scene,cam,spec,raw)
    if not args.rough: contours(scene,'portrait')
    render('ending')
else:
    title_set()
    if not args.rough: contours(scene,'breach')
    # Preserve secondary rays across passes (contact shadows, reflections and bounce).
    if args.shot=='title':
        if args.grip_study:
            scene.render.resolution_x=2688
            scene.render.resolution_y=1512
            scene.render.use_border=True
            scene.render.use_crop_to_border=True
            scene.render.border_min_x=.478
            scene.render.border_max_x=.826
            scene.render.border_min_y=.345
            scene.render.border_max_y=.710
            render('pump-study')
        elif args.angles:
            hero_objects=[o for o in scene.objects if o.get('plate')=='hero']
            originals={o:o.matrix_world.copy() for o in hero_objects}
            pivot=V(spec['hero']['loc'])
            for angle in args.angles:
                turn=Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(angle-spec['hero']['yaw']),4,'Z') @ Matrix.Translation(-pivot)
                for o in hero_objects:o.matrix_world=turn @ originals[o]
                render('angle-'+str(int(angle)))
        else: render('title')
    else:
        drawables=[o for o in scene.objects if o.type in ('MESH','CURVE','FONT') and not o.hide_render and o.visible_camera]
        for name in ('background','brood-atmosphere','midground','hero','foreground','fog'):
            for o in drawables:
                # The near pressure leaf and deck are physically in front of parts of the brood.
                # Preserve those silhouettes when the menu places the subjects over the opaque plate.
                mask=(name=='midground' and o.get('plate')=='background' and
                      not o.name.startswith(('Atmosphere |','Cold vapour |')))
                o.is_holdout=mask
                o.visible_camera=(o.get('plate') in ('background','midground') if name=='brood-atmosphere' else o.get('plate')==name or mask)
            scene.render.film_transparent=name not in ('background','brood-atmosphere')
            scene.render.use_freestyle=not args.rough and name in ('brood-atmosphere','midground','hero')
            if scene.render.use_freestyle:
                collection=scene.view_layers[0].freestyle_settings.linesets[0].collection
                for o in list(collection.objects):
                    collection.objects.unlink(o)
                for o in drawables:
                    if o.visible_camera and o.name.startswith(('cast k10','Frozen k11-brute','Case |','Heavy','Receiver','Heat-shield','Under-barrel','Pump')):
                        collection.objects.link(o)
            render(name)
