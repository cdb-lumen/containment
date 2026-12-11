"""The lunge. A single locked Cycles stage for the beauty and all five plates."""
import argparse
import json
import random
import sys
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
BASE = ROOT / 'artifacts/nextgen/aaa-art/final/real/title'
DEST = ROOT / 'artifacts/nextgen/aaa-art/title-aaa/a2-lunge'
sys.path[:0] = [str(HERE), str(HERE.parents[1] / 'cand-astra'), str(HERE.parents[1] / 'real')]
from studio import *
from cast import broken_lock, creature, hero
from bpy_extras.object_utils import world_to_camera_view
import cast, studio, carving
from shot import setup_shot, lunge_pose, place_cast, set_lighting, refine, atmosphere

parser = argparse.ArgumentParser()
parser.add_argument('stage', choices=['previz','light','finish','details','final'])
parser.add_argument('variant',choices=['low','eye','high'])
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
spec=json.loads((BASE/'book.json').read_text())['title']
setup_shot(spec,args.variant,args.stage)
final=args.stage=='final'
w,h=(2560,1440) if final or args.stage=='details' else (960,540)
scene=init(spec,w,h,224 if final else (48 if args.stage=='details' else 8))
scene.cycles.adaptive_threshold=.014 if final else .065
scene.cycles.adaptive_min_samples=48 if final else 0
if final:
    scene.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
    scene.cycles.denoising_prefilter='ACCURATE'
    scene.cycles.denoising_quality='HIGH'
scene.render.threads_mode='FIXED'
scene.render.threads=4
cam=camera(scene,spec['camera'])
bpy.context.view_layer.update()
raw=DEST/'work'
carving.windup=lunge_pose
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
            if o.name.startswith('Near shutter |'):
                o.location.x += .058
        if o.type == 'FONT' or o.name.startswith(('Near shutter | chipped','Near plane |','Suspended hot spall')):
            o.hide_render = True
    emitter(bpy.data.materials['Lock | emergency orange'],'68c3cf',1.8)
    emitter(bpy.data.materials['Lock | diffused warning lens'],'9bdbdf',1.95)
    bpy.data.lights['Breach | slit shaft'].color = rgb('75e2ef')
    bpy.data.lights['Breach | slit shaft'].energy = 130
    metal = mat('Lantern | oxidised guard','554a3b',.72,.42,.52)
    basalt = mat('Lantern | graphite','233037',.57,.49,.42)
    lens = mat('Lantern | amber diffuser','ffb95f' if args.stage=='previz' else 'ffaf5d',.09,.27,.12,3.3 if args.stage!='previz' else 4.4)
    slab('Broken gallery step',(-.43,4.02,.66),(.79,1.02,.76),basalt,.13,.022,(0,-4,-11))
    for k in range(3):
        slab('Split anti-slip tread',(-.42,3.71+k*.19,1.042),(.75,.041,.018),metal,.012,.002,(0,-4,-11))
    origin = at_frame(.855,.927,3.95) if args.stage!='previz' else at_frame(.933,.910,3.65)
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
        place_cast(scene,cam,pieces,grp,desc,at_frame)
        for o in pieces:o['plate']='midground'
    before=set(bpy.data.objects)
    if spec['hero']['cast']=='Doorway Breacher':
        import cast as cast_module
        import studio
        cast_module.OUT=BASE if args.stage=='previz' else DEST
        studio.OUT=BASE
    cast=hero(spec['hero'])
    # Lower the KA12's existing movable grip on two guide shoes. The clearance
    # above its far rib lets the fitted tips read against the breach.
    grip_parts=set(bpy.data.objects)-before
    held=next(o for o in cast.objects if 'shotgun-ka12' in o.name)
    bpy.context.view_layer.update()
    world=held.matrix_world.copy()
    print('Barrel pivot and direction',list(world.translation),list((world.to_3x3() @ V((0,-1,0))).normalized()),flush=True)
    drop=spec['hero']['pumpDrop']
    for o in grip_parts:
        if o.name.startswith(('Under-barrel pump action body','Pump tactile grip rib','Pump | molded seam','Pump action slide bar')):
            o.matrix_world=Matrix.Translation(world.to_3x3() @ V((0,0,-drop))) @ o.matrix_world
    area('Warm edge across pump',world @ V((-.12,-.60,.35)),world @ V((0,-.52,-.082)),3.3,.28,'f3be84',.44)
    if args.stage!='previz':
        area('Fault | sliver across knuckles',world @ V((-.13,-.81,-.015)),
             world @ V((-.074,-.48,-.076)),1.9,.18,'ffc58a',.26)
    for forward in ((.365,.635) if args.stage=='previz' else (.280,.651)):
        shoe=slab('Pump guide shoe',(0,-forward,-drop*.31),(.048,.019,.110) if args.stage!='previz' else (.051,.031,.110),basalt,.006,.003)
        bpy.context.view_layer.update()
        shoe.matrix_world=world @ shoe.matrix_world
    
    if args.stage!='previz':
        # The rear guide clears the index cap; a low heel returns into the
        # underside of the original pump slide bar.
        heel=slab('Pump guide | rear bridge',(0,-.320,-drop*.69),(.047,.100,.017),basalt,.004,.002)
        bpy.context.view_layer.update()
        heel.matrix_world=world @ heel.matrix_world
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
        points[side]=[point.x,1-point.y]
    if args.stage!='previz':
        for f in ('index','middle','ring','pinky'):
            point=world_to_camera_view(scene,cam,pose @ V(cast[f+'.tip']))
            points[f]=[point.x,1-point.y]
    (raw/'wrists.json').write_text(json.dumps(points))
    set_lighting(scene,cam,at_frame,args.stage)
    if args.stage in ('finish','details','final'):
        atmosphere(scene,cam,at_frame)
        refine(scene,cam,at_frame)


def render(path,alpha=False):
    scene.render.film_transparent=alpha
    scene.render.image_settings.color_mode='RGBA' if alpha else 'RGB'
    scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)

title_set()
if final or args.stage=='details':
    from measure import record
    record(scene,cam,raw)
if final:
    render(raw/'beauty.png')
    drawables=[o for o in scene.objects if o.type in ('MESH','CURVE','FONT') and not o.hide_render and o.visible_camera]
    for layer in ('background','room-brood','midground','hero','foreground','fog'):
        for o in drawables:
            own=o.get('plate','background')
            mask=(layer=='midground' and own=='background' and not o.name.startswith(('Atmosphere |','Cold vapour |')))
            o.is_holdout=mask
            o.visible_camera=(own==layer or mask or layer=='room-brood' and own in ('background','midground'))
        render(raw/(layer+'.png'),layer not in ('background','room-brood'))
elif args.stage=='details':
    scene.render.use_border=True
    scene.render.use_crop_to_border=True
    scene.render.border_min_x=.535
    scene.render.border_max_x=.773
    scene.render.border_min_y=.477
    scene.render.border_max_y=.65
    render(raw/'hold-detail.png')
else:
    render(DEST/'previz'/(args.variant+'.png') if args.stage=='previz' else raw/(args.stage+'.png'))
