"""Bake the K12 port-side hold with a fitted pump glove and a seated stock."""
import sys
import json
import math
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[4]
sys.path.insert(0,str(ROOT/'tools/assets/k12-hero'))
import bpy
import hero
import hold
from mathutils import Matrix,Vector as V
dest=ROOT/'artifacts/nextgen/aaa-art/title-aaa/a2-lunge/work'
dest.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
hero.HERO_GLB=ROOT/'artifacts/nextgen/k12-work/hero/marine-selection-v2.glb'
carry=json.loads((ROOT/'artifacts/nextgen/title32-studio/breacher-carry.json').read_text())
objects,meshes,arm=hero.stage_hero('breacher','shotgun',brace=False,carry=carry)
aw=arm.matrix_world
pb=arm.pose.bones
head=aw @ pb['head'].matrix
carrier=next(o for o in objects if o.type=='EMPTY' and o.name.startswith('portrait held'))
weapon=hold.Weapon(carrier,'shotgun',True)
frame=weapon.frame()
# Protract the support shoulder while keeping the rear shoulder seated at the stock.
right_pre=aw @ pb['upper_arm.R'].head
right_upper=pb['upper_arm.R'].matrix.copy()
hold._turn(arm,'ribs',-19)
shift=right_pre-(aw @ pb['upper_arm.R'].head)
ribs=pb['ribs'].matrix.copy()
ribs.translation+=aw.to_3x3().inverted() @ shift
pb['ribs'].matrix=ribs
bpy.context.view_layer.update()
pb['upper_arm.R'].matrix=right_upper
bpy.context.view_layer.update()

body=next(o for o in meshes if o.name.startswith('k10-body'))
glove=hold.Hand(arm,'L',body,hold._dominant(body))
# Seat the heel on the camera-facing lower bevel, with the thumb down the pump.
normal=V((.22,.976,0)).normalized()
forward=V((.89,-.20,.42)).normalized()
across=forward.cross(normal).normalized()
palm=weapon._surface(V((0,-.070,.407)),normal)
orient=frame.to_3x3().normalized()
goal=glove.target_world(frame @ palm,orient @ normal,orient @ across)
err,_=hold._ik_arm(arm,'L',goal,(aw @ pb['forearm.L'].head)+V((-.038,.02,-.26)))
# Correct residual reach at the clavicle, retaining the solved glove orientation.
if err>.0005:
    clav=pb['shoulder.L']
    cm=clav.matrix.copy()
    cm.translation+=aw.to_3x3().inverted() @ (goal.translation-aw @ pb['hand.L'].head)
    clav.matrix=cm
    bpy.context.view_layer.update()
    err,_=hold._ik_arm(arm,'L',goal,goal.translation+V((-.30,.15,-.56)))
goal.translation=aw @ pb['hand.L'].head
glove.set_world(goal)
surface=weapon.contact(weapon.world_bvh(),frame)
thumb=weapon._surface(V((0,-.059,.515)),V((1,0,0)))
glove.close(surface,thumb_target=frame @ (thumb+V((-.012,0,0))))
print('Support IK error',err,flush=True)
# Transfer the pose through the joint bind frames, preserving sided equipment and lettering.
rest={b.name:aw @ b.bone.matrix_local for b in pb}
world={b.name:aw @ b.matrix for b in pb}
def mirror(center,normal):
    n=normal.normalized()
    block=Matrix.Identity(4)
    for i in range(3):
        for j in range(3):block[i][j]-=2*n[i]*n[j]
    return Matrix.Translation(center) @ block @ Matrix.Translation(-center)
l=rest['upper_arm.L'].translation;r=rest['upper_arm.R'].translation
bind=mirror((l+r)*.5,l-r)
action=mirror(V((0,0,0)),V((0,1,0)))
targets={}
for name,m in rest.items():
    paired=name[:-2]+('.R' if name.endswith('.L') else '.L') if name.endswith(('.L','.R')) else name
    other=paired if paired in rest else name
    targets[name]=aw.inverted() @ action @ world[other] @ rest[other].inverted() @ bind @ m
for depth in sorted(set(len(b.parent_recursive) for b in pb)):
    for b in pb:
        if len(b.parent_recursive)==depth:b.matrix=targets[b.name]
    bpy.context.view_layer.update()
carrier.matrix_world=action @ carrier.matrix_world @ Matrix.Diagonal((-1,1,1,1))
hold._turn(arm,'head',38)
bpy.context.view_layer.update()
sys.path.insert(0,str(HERE))
from title_glove import fit_port_pump
fit_port_pump(arm,body,carrier,.123)
bundle=bpy.data.collections.new('Doorway Breacher')
bpy.context.scene.collection.children.link(bundle)
graph=bpy.context.evaluated_depsgraph_get()
for obj in objects:
    if obj.type!='MESH' or obj.hide_render or obj.name.startswith('Icosphere'):continue
    ev=obj.evaluated_get(graph)
    geo=bpy.data.meshes.new_from_object(ev,depsgraph=graph,preserve_all_data_layers=True)
    copy=bpy.data.objects.new('cast '+obj.name,geo)
    bundle.objects.link(copy)
    copy.matrix_world=ev.matrix_world.copy()
for n in ('head','hand.R','hand.L','ribs','upper_arm.R','upper_arm.L','forearm.R','forearm.L'):
    bundle[n]=list(aw @ pb[n].head)
for f in hold.FINGERS:
    for j in (1,2,3):
        bone=pb[f'finger_{f}.0{j}.R']
        bundle[f'{f}.{j}']=list(aw @ bone.head)
    bundle[f'{f}.tip']=list(aw @ bone.tail)
bundle['helmet relative']=list(v for row in (aw @ pb['head'].matrix @ head.inverted()) for v in row)
bpy.data.libraries.write(str(dest/'breacher.blend'),{bundle},path_remap='ABSOLUTE',compress=True)
