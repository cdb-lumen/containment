"""Render the actual exported stationary pod at sealed, swelling and opening times."""
from math import floor,hypot
from pathlib import Path
import sys
import bpy
from mathutils import Vector as V
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import onesided
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
source = Path(args[0]) if args else HERE / 'pod.glb'
bpy.ops.import_scene.gltf(filepath=str(source))
for obj in scene.objects:
    if '__lod_low' in obj.name:
        obj.hide_render = True
arm=next(o for o in scene.objects if o.type=='ARMATURE')
ob=next(o for o in scene.objects if o.type=='MESH' and not o.hide_render and o.find_armature())
data=arm.animation_data
track=next(t for t in data.nla_tracks if t.name in ('brood-hatch','hatch'))
for t in data.nla_tracks:t.mute=True
strip=track.strips[0]
data.action=strip.action
data.action_slot=strip.action_slot
lo,hi=data.action.frame_range

def aim(obj,at):
    obj.rotation_euler=(V(at)-obj.location).to_track_quat('-Z','Y').to_euler()

def light(pos,color,power,size):
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj=bpy.context.object
    obj.data.energy=power
    obj.data.color=color
    obj.data.size=size
    aim(obj,(0,0,.22))

bpy.ops.mesh.primitive_plane_add(size=20)
mat=bpy.data.materials.new('Deck')
mat.use_nodes=True
mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.048,.060,.072,1)
bpy.context.object.data.materials.append(mat)
light((-3,-4,7),(1,.86,.72),640,4)
light((2,4,5),(.58,.79,1),620,3)
light((4,-3,3),(.85,.91,1),280,3)
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.09,.09,.09)
bpy.ops.object.camera_add()
cam=bpy.context.object
scene.camera=cam
cam.data.type='ORTHO'
cam.data.ortho_scale=1.50
scene.render.engine='CYCLES'
scene.cycles.samples=10
scene.cycles.use_denoising=True
scene.render.resolution_x=scene.render.resolution_y=512
scene.render.resolution_percentage=100
out=Path(args[1]) if len(args) > 1 else HERE.parents[3]/'artifacts/nextgen/astra-roster/review/pod'
out.mkdir(parents=True,exist_ok=True)
for name,t,eye in [('sealed',0,(2.1,-4.7,7)),('swelling',1.68,(2.1,-4.7,7)),
                   ('pressure',1.9,(3.3,-5.8,2.6)),('opening',2.18,(2.1,-4.7,7)),
                   ('open',2.4,(2.1,-4.7,7)),('rear',2.4,(-2.1,4.7,7))]:
    # Align the closed, swollen and open landmarks in each authored action.
    if track.name == 'hatch':
        if t <= .84:
            seconds = .35 * t / .84
        elif t <= 1.9:
            seconds = .35 + .65 * (t-.84) / 1.06
        else:
            seconds = t - .9
        frame = lo + (hi-lo)*seconds/1.5
    else:
        frame = lo + (hi-lo)*t/2.4
    scene.frame_set(floor(frame),subframe=frame%1)
    mesh=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    points=[mesh.matrix_world@v.co for v in mesh.data.vertices]
    print('pod fit',name,'radius',max(hypot(p.x,p.y) for p in points),'deck',min(p.z for p in points),'top',max(p.z for p in points))
    cam.location=V((0,0,.25))+V(eye)
    aim(cam,(0,0,.25))
    scene.render.filepath=str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
