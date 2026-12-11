"""Build the reusable, already shouldered K12 portrait asset. Run inside Blender."""
import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
OUT = ROOT / 'artifacts/nextgen/aaa-art/lookdev/astra/work'
OUT.mkdir(parents=True, exist_ok=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'tools/assets/k12-hero'))
import hero

bpy.ops.wm.read_factory_settings(use_empty=True)
source=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'marine-selection-v2.glb'
hero.HERO_GLB = ROOT / 'artifacts/nextgen/k12-work/hero' / source
print('POSE SOURCE',hero.HERO_GLB,flush=True)
carry = json.loads((ROOT / 'artifacts/nextgen/title32-studio/breacher-carry.json').read_text())
objects, meshes, arm = hero.stage_hero('breacher', 'shotgun', brace=False, carry=carry)
carrier = next(o for o in objects if o.name.startswith('portrait held') and o.type=='EMPTY')
base = {b.name:b.matrix.copy() for b in arm.pose.bones}
weapon_frame=carrier.matrix_world.copy()
def twist(center,degrees,axis):
    return Matrix.Translation(center) @ Matrix.Rotation(math.radians(degrees),4,axis) @ Matrix.Translation(-center)

def freeze(name,pitch,look):
    bpy.context.view_layer.update()
    aw=arm.matrix_world.copy()
    ribs=arm.pose.bones['ribs']
    pivot=(aw @ base['ribs']).translation
    lean=twist(pivot,pitch,'Y')
    ribs.matrix=aw.inverted() @ lean @ aw @ base['ribs']
    carrier.matrix_world=lean @ weapon_frame
    bpy.context.view_layer.update()
    head=arm.pose.bones['head']
    aim=lean @ aw @ base['head']
    neck=aim.translation.copy()
    head.matrix=(aw.inverted() @ twist(neck,look,'Z') @ twist(neck,-pitch*.84,'Y') @ aim)
    bpy.context.view_layer.update()
    bundle=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(bundle)
    graph=bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type!='MESH' or obj.hide_render or obj.name.startswith('Icosphere'):
            continue
        ev=obj.evaluated_get(graph)
        transform=ev.matrix_world.copy()
        mesh=bpy.data.meshes.new_from_object(ev,depsgraph=graph,preserve_all_data_layers=True)
        copy=bpy.data.objects.new('cast '+obj.name,mesh)
        bundle.objects.link(copy)
        copy.matrix_world=transform
    # Return the original head frame to the costume builder for fitted helmet markings.
    helmet=(aw @ head.matrix) @ (aw @ base['head']).inverted()
    bundle['helmet relative']=list(value for row in helmet for value in row)
    for n in ('head','hand.R','hand.L','ribs','upper_arm.R','upper_arm.L','forearm.R','forearm.L'):
        bundle[n]=list(aw @ arm.pose.bones[n].head)
    print('HERO ANCHORS',name,{k:list(bundle[k]) for k in ('head','hand.R','hand.L','ribs')},flush=True)
    return bundle

breach=freeze('Shouldered Breacher',9,34)
portrait=freeze('Watch Breacher',20,-15)
# The doorway is approached on the opposite shoulder. Exchange the rigid joint
# deformations across the bind plane, preserving the actual left/right armor and lettering.
# The firearm's symmetric shoulder contacts permit the same hold on the other side.
aw=arm.matrix_world.copy()
world_rest={b.name:aw @ b.bone.matrix_local for b in arm.pose.bones}
world_pose={n:aw @ m for n,m in base.items()}
l=world_rest['upper_arm.L'].translation
r=world_rest['upper_arm.R'].translation
def mirror(center,normal):
    n=normal.normalized()
    block=Matrix.Identity(4)
    for i in range(3):
        for j in range(3):
            block[i][j]-=2*n[i]*n[j]
    return Matrix.Translation(center) @ block @ Matrix.Translation(-center)
bind_flip=mirror((l+r)*.5,l-r)
action_flip=mirror(Vector((0,0,0)),Vector((0,1,0)))
targets={}
for name,rest in world_rest.items():
    paired=name[:-2]+('.R' if name.endswith('.L') else '.L') if name.endswith(('.L','.R')) else name
    other=paired if paired in world_rest else name
    targets[name]=aw.inverted() @ action_flip @ world_pose[other] @ world_rest[other].inverted() @ bind_flip @ rest
bones_by_depth={}
for bone in arm.pose.bones: bones_by_depth.setdefault(len(bone.parent_recursive),[]).append(bone)
for bones in bones_by_depth.values():
    for bone in bones: bone.matrix=targets[bone.name]
    bpy.context.view_layer.update()
base={b.name:b.matrix.copy() for b in arm.pose.bones}
weapon_frame=action_flip @ weapon_frame @ Matrix.Diagonal((-1,1,1,1))
reverse=freeze('Port Breacher',7,18)
# Costume coordinates were authored on the original forward-facing head.
# The helmet centre and lamp mount also follow its new location and gaze.
head_old=world_pose['head']
head_new=aw @ arm.pose.bones['head'].matrix
helmet=head_new @ head_old.inverted()
reverse['helmet relative']=list(value for row in helmet for value in row)
bpy.data.libraries.write(str(OUT / 'breacher.blend'), {breach,portrait,reverse}, path_remap='ABSOLUTE', compress=True)
