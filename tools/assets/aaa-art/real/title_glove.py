"""Fit the camera-facing port grip on the final, sided armature in the KA12 frame."""
import bpy
import hold
from mathutils import Matrix, Vector as V

def fit_port_pump(arm,body,carrier,pump_drop):
    aw=arm.matrix_world
    pb=arm.pose.bones
    weapon=hold.Weapon(carrier,'shotgun',True)
    frame=weapon.frame()
    inverse=frame.inverted()
    rotate=frame.to_3x3().normalized()
    hand=hold.Hand(arm,'R',body,hold._dominant(body))
    normal=V((-.23,.97,0)).normalized()
    forward=V((-.975,-.23,.035)).normalized()
    across=normal.cross(forward).normalized()
    goal=hand.target_world(frame @ V((.022,-.122-pump_drop,.470)),rotate @ normal,rotate @ across)
    current=hand.world(hand.bone)
    knuckles=hand.frame()[-1]
    near_to_far=goal @ current.inverted()
    row=sum((near_to_far @ p for p in knuckles),V())/4
    goal.translation+=frame @ V((-.080,-.138-pump_drop,.456))-row
    pole=goal.translation+V((-.29,-.10,-.58))
    err,_=hold._ik_arm(arm,'R',goal,pole)
    if err>.0005:
        clav=pb['shoulder.R']
        cm=clav.matrix.copy()
        cm.translation+=aw.to_3x3().inverted() @ (goal.translation-aw @ hand.bone.head)
        clav.matrix=cm
        bpy.context.view_layer.update()
        err,_=hold._ik_arm(arm,'R',goal,pole)
    hand.set_world(goal)
    def aim(bone,endpoint,wanted):
        mat=aw @ bone.matrix
        start=mat.translation.copy()
        direct=endpoint-start
        unit=wanted-start
        if direct.length<1e-6 or unit.length<1e-6:return
        rot=direct.rotation_difference(unit).to_matrix().to_4x4()
        bone.matrix=aw.inverted() @ Matrix.Translation(start) @ rot @ Matrix.Translation(-start) @ mat
        bpy.context.view_layer.update()
    for f in hold.FINGERS:
        bones=[pb[f'finger_{f}.0{i}.R'] for i in (1,2,3)]
        base=inverse @ (aw @ bones[0].head)
        # Follow the outer flank from the bevel below the pump to the far crown.
        for i,(X,Y) in enumerate([(-.102,-.074),(-.090,.013),(-.079,.044)]):
            endpoint=aw @ (bones[i+1].head if i<2 else bones[i].tail)
            aim(bones[i],endpoint,frame @ V((X,Y-pump_drop,base.z+.009*(i+1))))
    bones=[pb[f'thumb.0{i}.R'] for i in (1,2,3)]
    root=inverse @ (aw @ bones[0].head)
    for i,(X,Y,Z) in enumerate([(.095,-.128,root.z+.093),(.099,-.086,root.z+.164),(.095,-.054,root.z+.247)]):
        endpoint=aw @ (bones[i+1].head if i<2 else bones[i].tail)
        aim(bones[i],endpoint,frame @ V((X,Y-pump_drop,Z)))
    for f in (*hold.FINGERS,'thumb'):
        name='thumb' if f=='thumb' else 'finger_'+f
        points=[inverse @ (aw @ pb[f'{name}.0{i}.R'].head) for i in (1,2,3)]
        points.append(inverse @ (aw @ pb[f'{name}.03.R'].tail))
        print('Pump digit',f,[tuple(round(v,3) for v in p) for p in points],flush=True)
    print('Port support IK residual',err,flush=True)
