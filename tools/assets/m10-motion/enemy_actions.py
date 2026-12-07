"""Original M10 creature actions baked onto the retained source armatures.

Run: blender -b -P tools/assets/m10-motion/enemy_actions.py -- --families=crawler,brute --out-dir=tools/assets/m10-motion/.build/raw
Only animation tracks are exported. Native roots, edit bones and source meshes
are never edited. Pole-biased CCD uses the original named IK foot/claw controls.
"""
from pathlib import Path
import math
from fnmatch import fnmatchcase
import sys
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import import_rig, source_pose, apply_pose, new_action, key_pose, export_motion, replace_motion_clips

ROOT = Path(__file__).resolve().parents[3]
FWD = Vector((1, 0, 0))
UP = Vector((0, -1, 0))
SIDE = Vector((0, 0, 1))


def smooth(t):
    t = max(0., min(1., t))
    return t*t*(3.-2.*t)


def between(t, keys):
    if t <= keys[0][0]: return keys[0][1]
    for (a, va), (b, vb) in zip(keys, keys[1:]):
        if t <= b:
            k = smooth((t-a)/(b-a))
            return va+(vb-va)*k
    return keys[-1][1]


class Creature:
    """Author world-space bone poses without changing the imported rest basis."""
    def __init__(self, arm, family):
        self.arm, self.family = arm, family
        self.base = source_pose(arm, 'stand')
        apply_pose(arm, self.base)
        self.names = [b.name for b in arm.data.bones]
        self.base_matrices = {b.name:b.matrix.copy() for b in arm.pose.bones}
        self.children = {b.name:[b.name]+[c.name for c in b.children_recursive] for b in arm.data.bones}
        self.rest = {b.name:b.matrix_local.copy() for b in arm.data.bones}
        self.center={'crawler':'chest','brute':'chest','stalker':'torso','spitter':'bum','carrier':'body'}[family]
        self.height={'crawler':.70,'brute':4.8,'stalker':1.9,'spitter':4.0,'carrier':10.5}[family]
        self.width={'crawler':1.45,'brute':4.8,'stalker':3.0,'spitter':7.8,'carrier':13.6}[family]
        self.legs = []
        self.arms = []
        if family == 'crawler':
            for i in range(6):
                self.add_leg((f'leg{i}_upper',f'leg{i}_lower'), f'IKleg{i}', i)
        elif family == 'brute':
            for index, (row, side) in enumerate((('front','r'),('front','l'),('back','r'),('back','l'))):
                self.add_leg((f'leg.{row}.{side}', f'foot.{row}.{side}'), f'ik.foot.{row}.{side}', index)
            for s in ['r','l']:
                self.arms.append(self.chain((f'shoulder.{s}',f'forearm.{s}',f'claw.{s}'), f'ik.claw.{s}', -1 if s=='r' else 1))
        if family=='stalker':
            for index,(row,side) in enumerate((('front','R'),('front','L'),('back','R'),('back','L'))):
                names=tuple(f'leg_{row}_{segment}.{side}' for segment in ['up','up1','mid','lo','lo1'])
                self.legs.append(self.chain(names,None,index))
            for side in ['R','L']:
                self.arms.append(self.chain(tuple(f'{name}.{side}' for name in ['arm_up','arm_mid','claw']),None,-1 if side=='R' else 1))
        elif family=='spitter':
            for index,(row,side) in enumerate((('m','R'),('m','L'),('b','R'),('b','L'))):
                names=tuple(f'leg_{row}{segment}.{side}'for segment in ['',*range(1,8)])
                self.legs.append(self.chain(names,None,index))
            for side in ['R','L']:
                self.arms.append(self.chain(tuple(f'{name}.{side}'for name in ['hand','hand1','hand2','claw']),None,-1 if side=='R' else 1))
        elif family=='carrier':
            for index,(row,side) in enumerate((('front','R'),('front','L'),('middle','R'),('middle','L'),('back','R'),('back','L'))):
                names=tuple(f'leg_{row}{segment}.{side}'for segment in ['','.001','.002','.003','.004'])
                self.legs.append(self.chain(names,None,index))
            for side in ['R','L']:
                self.arms.append(self.chain(tuple(f'{name}.{side}'for name in ['upper_arm','upper_arm.001','upper_arm.002','claw']),None,-1 if side=='R' else 1))
        if family == 'stalker':
            for arm_chain in self.arms:
                self.fit_tip(arm_chain, 'base', blade=True)
        if family == 'brute':
            # Different skin groups carry the same gesture on the two ranks.
            # Measure each pad on its own V5 mesh rather than guessing a socket.
            for arm_chain in self.arms:
                self.fit_tip(arm_chain, 'base', joint=arm_chain['bones'][0])
            for leg in self.legs[:2]:
                self.fit_tip(leg, 'boss')
        self.antennae = [n for n in self.names if n.startswith('antenna_') and n.endswith('0')]
        self.reset()
        self.pose('m10-idle',0,3.2)
        self.idle_start={n:m.copy() for n,m in self.m.items()}
        self.reset()

    def fit_tip(self, chain, rank, joint=None, blade=False):
        name=joint or chain['bones'][-1]
        mesh=bpy.data.objects.get(f'k11-{self.family}-{rank}')
        group=mesh.vertex_groups.get(name) if mesh else None
        if group is None:return
        to_arm=self.arm.matrix_world.inverted_safe() @ mesh.matrix_world
        points=np.array([tuple(to_arm @ v.co) for v in mesh.data.vertices
                         if any(g.group==group.index and g.weight>.5 for g in v.groups)])
        if len(points)<3:return
        if blade:
            distance=np.linalg.norm(points-np.array(self.rest[name].translation),axis=1)
            key=distance
        else:
            # +Y points down in the imported armature.
            key=points[:,1]
        point=Vector(points[key>=np.percentile(key,97)].mean(axis=0))
        chain['tip_local']=self.rest[name].inverted_safe() @ point
        chain['rest']=self.base_matrices[name] @ chain['tip_local']

    def add_leg(self, names, target, index):
        if all(n in self.base_matrices for n in names) and target in self.base_matrices:
            self.legs.append(self.chain(names,target,index))

    def chain(self, names, target, index):
        tip = self.base_matrices[target].translation.copy() if target else self.arm.pose.bones[names[-1]].tail.copy()
        return {'bones':names,'target':target,'tip_local':self.base_matrices[names[-1]].inverted_safe()@tip,
                'rest':tip,'index':index}

    def reset(self):
        self.m = {n:m.copy() for n,m in self.base_matrices.items()}

    def transform(self, name, matrix):
        if name not in self.m: return
        for child in self.children[name]: self.m[child] = matrix @ self.m[child]

    def rotate(self, name, axis, angle):
        if name not in self.m or abs(angle)<1e-8: return
        p = self.m[name].translation
        self.transform(name, Matrix.Translation(p) @ Quaternion(axis,angle).to_matrix().to_4x4() @ Matrix.Translation(-p))

    def move(self, name, delta):
        if name in self.m: self.transform(name, Matrix.Translation(delta))

    def scale(self, name, amount):
        if name not in self.m: return
        p = self.m[name].translation
        self.transform(name, Matrix.Translation(p) @ Matrix.Scale(amount,4) @ Matrix.Translation(-p))

    def squash(self, name, up=1., side=1., forward=1.):
        if name not in self.m:return
        matrix=self.m[name]
        axes=[matrix.to_quaternion()@Vector(v) for v in [(1,0,0),(0,1,0),(0,0,1)]]
        up_axis=max(range(3),key=lambda i:abs(axes[i].dot(UP)))
        side_axis=max((i for i in range(3) if i!=up_axis),key=lambda i:abs(axes[i].dot(SIDE)))
        values=[forward,forward,forward];values[up_axis]=up;values[side_axis]=side
        self.transform(name,matrix@Matrix.Diagonal(Vector((*values,1.)))@matrix.inverted_safe())

    def aim_joint(self, name, local_point, target, max_angle=math.pi):
        origin=self.m[name].translation
        a=self.m[name] @ local_point-origin
        b=target-origin
        if min(a.length,b.length)<1e-7:return
        q=a.normalized().rotation_difference(b.normalized())
        self.rotate(name,q.axis,min(q.angle,max_angle))

    def face_forward(self, pitch=0., roll=0., yaw=0.):
        # Keep the look locked to the strike line without moving the neck or skull joint.
        name='head'
        if name not in self.m:return
        aim=Quaternion(UP,yaw) @ Quaternion(SIDE,pitch) @ Quaternion(FWD,roll)
        delta=aim @ self.base_matrices[name].to_quaternion() @ self.m[name].to_quaternion().inverted()
        self.rotate(name,delta.axis,delta.angle)
        if self.family=='brute':
            # Skull and mandible are siblings with coincident sockets on V5.
            self.rotate('jaw',delta.axis,delta.angle)

    def solve(self, chain, target, iterations=9):
        names = chain['bones']
        if self.family=='brute' and names[0].startswith('shoulder.'):
            self.aim_joint(names[0],chain['tip_local'],target)
            self.m[chain['target']].translation=target
            return
        for _ in range(iterations):
            for name in reversed(names):
                pivot = self.m[name].translation
                end = self.m[names[-1]] @ chain['tip_local']
                a, b = end-pivot, target-pivot
                if a.length<1e-7 or b.length<1e-7: continue
                q = a.normalized().rotation_difference(b.normalized())
                if q.angle>.85: q=Quaternion(q.axis,.85)
                self.transform(name, Matrix.Translation(pivot) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pivot))
        # Keep the original named IK controller keyed as well as deformation bones.
        control = chain['target']
        if control:self.m[control].translation = self.m[names[-1]] @ chain['tip_local']

    def plant(self, targets=None):
        for leg in self.legs:
            target = targets.get(leg['index'],leg['rest']) if targets else leg['rest']
            self.solve(leg,target,7)

    def hammer(self, reach=1., strike=0.):
        if not self.arms: return
        if self.family!='brute':return self.family_reach(reach,strike)
        head = self.m.get('head',self.m[self.center]).translation
        for arm in self.arms:
            side = arm['index']
            # Actual claw endpoint (three links), not the wrist joint. The latter
            # made M9 fists dangle even when a wrist was nominally above the head.
            raised = head + UP*self.height*.40 + SIDE*side*self.width*.42 - FWD*self.width*.05
            slam = self.m[self.center].translation + FWD*self.width*.53 - UP*self.height*.48 + SIDE*side*self.width*.22
            desired = arm['rest'].lerp(raised,reach).lerp(slam,strike)
            self.solve(arm,desired,14)

    def family_reach(self, reach, strike):
        head=self.m['head'].translation
        H,W=self.height,self.width
        for arm in self.arms:
            side=arm['index']
            if self.family=='stalker':
                ready=head+FWD*W*.08+SIDE*side*W*.22+UP*H*.05
                release=head+FWD*W*.62+SIDE*side*W*.30-UP*H*.20
            elif self.family=='spitter':
                ready=head-FWD*W*.12+SIDE*side*W*.28-UP*H*.35
                release=head+FWD*W*.10+SIDE*side*W*.35-UP*H*.45
            else:
                ready=head-FWD*W*.05+SIDE*side*W*.27+UP*H*.10
                release=head+FWD*W*.35+SIDE*side*W*.20-UP*H*.45
            self.solve(arm,arm['rest'].lerp(ready,reach).lerp(release,strike),14)

    def ram_jaw(self, opening):
        self.rotate('jaw',SIDE,.52*opening)

    def mouth(self, amount, time=0.):
        self.rotate('jaw',SIDE,.65*amount)
        if self.family not in ['crawler','brute']:
            for name in self.names:
                if name.startswith('mandible'):
                    side=-1 if name.endswith('.R') else 1
                    self.rotate(name,UP,side*.28*amount)
        for n in self.antennae:
            sign=-1 if 'right' in n else 1
            self.rotate(n,UP,sign*(.24*amount+.035*math.sin(time*3.)))

    def commit(self):
        for bone in self.arm.pose.bones:
            parent = bone.parent
            kwargs = {'parent_matrix':self.m[parent.name], 'parent_matrix_local':self.rest[parent.name]} if parent else {}
            bone.matrix_basis = bone.bone.convert_local_to_pose(self.m[bone.name],self.rest[bone.name],invert=True,**kwargs)
        bpy.context.view_layer.update()

    def elemental(self, element, t, terminal, targets):
        H,W=self.height,self.width
        # Live reactions regain their feet. Death carries the final load
        # through the seam into the prepared physical body.
        settle=1 if terminal else 1-between(t,[(0,0),(.70,0),(1,1)])
        if element=='ice':
            crack=between(t,[(0,0),(.26,0),(.43,1),(.59,.85),(1,.82)])
            self.rotate(self.center,FWD,.67*crack)
            self.rotate('head',UP,-.46*crack)
            self.squash(self.center,1-.13*crack,1+.10*crack)
            for leg in self.legs:
                i=leg['index'];side=1 if i%2 else -1
                targets[i]=leg['rest']+SIDE*W*side*.17*crack+UP*H*(.38 if i%2==0 else .02)*crack
            return
        if element=='fire':
            recoil=between(t,[(0,0),(.13,1),(.33,.41),(.58,0),(1,0)])
            flail=between(t,[(0,0),(.21,1),(.45,-.92),(.62,.48),(.71,0),(1,0)])
            curl=between(t,[(0,0),(.33,0),(.64,.85),(.83,1),(1,1)])*settle
            self.rotate(self.center,SIDE,-.43*recoil+.69*curl)
            self.rotate(self.center,FWD,.42*flail+.60*curl)
            self.rotate('head',SIDE,.62*curl-.30*recoil)
            self.move(self.center,UP*H*(.12*recoil-.39*curl))
            self.mouth(.85*recoil+.46*abs(flail))
        elif element=='arc':
            recoil=between(t,[(0,0),(.07,1),(.28,.96),(.40,.65),(.46,1),(.55,0),(1,0)])
            flail=0
            curl=between(t,[(0,0),(.45,0),(.64,1),(.75,.88),(1,1)])*settle
            self.rotate(self.center,SIDE,-.58*recoil+.43*curl)
            self.rotate(self.center,FWD,.27*recoil-.83*curl)
            self.move(self.center,UP*H*(.14*recoil-.38*curl))
            self.rotate('head',SIDE,-.49*recoil+.34*curl)
        else:
            recoil=between(t,[(0,0),(.11,1),(.28,.70),(.52,.21),(1,0)])
            flail=0
            curl=between(t,[(0,0),(.14,.27),(.44,1),(.62,.86),(1,1)])*settle
            self.rotate(self.center,SIDE,-.57*recoil+.90*curl)
            self.rotate(self.center,FWD,-.33*curl)
            self.move(self.center,UP*H*(.13*recoil-.38*curl))
            self.rotate('head',SIDE,.62*curl)
        centre=self.m[self.center].translation
        for leg in self.legs:
            i=leg['index'];side=1 if i%2 else -1;rest=leg['rest']
            whip=max(0,side*flail)
            rigid=.28*recoil if element=='arc' else 0
            fold=.28 if element=='kinetic' and i==0 else .48
            targets[i]=rest.lerp(centre,fold*curl)+SIDE*side*W*(rigid+.14*whip)
            if element=='kinetic' and i==0:targets[i]+=SIDE*side*W*.22*curl
            targets[i]+=UP*H*(.68*whip+.18*curl)+FWD*W*(.16*side*flail-.18*recoil)
        for arm in self.arms:
            side=arm['index'];rest=arm['rest']
            target=rest.lerp(centre,.67*curl)+UP*H*(.39*recoil+.36*side*flail)
            target+=SIDE*W*side*(.19*recoil+.24*abs(flail))
            self.solve(arm,target)

    def brute_head(self, lift, pitch):
        # Keep the brow facing down the locked attack line as the chest folds or rolls.
        head=self.m['head']
        rest=self.base_matrices['head']
        rest_offset=rest.translation-self.base_matrices[self.center].translation
        target=self.m[self.center].translation+rest_offset+(FWD*.17+UP*.21)*self.height*lift
        orientation=Quaternion(SIDE,-pitch) @ rest.to_quaternion()
        posed=Matrix.LocRotScale(target,orientation,head.to_scale())
        self.transform('head',posed @ head.inverted_safe())

    def attack_envelope(self, action, t):
        # One continuous sequence on three independently sampled native clocks.
        if action=='m10-windup':
            release=.15*smooth((t-.84)/.16) if t>.84 else 0.
            return smooth(t/.84)*(1.-release),release
        if action=='m10-strike':
            drive=.15+.85*smooth(t/.82)
            return 1.-drive,drive
        # Both recovery carriers start from the exact contact pose.
        hold=.14 if self.family=='brute' else .16 if action=='m10-exposed' else .06
        return 0.,1.-smooth((t-hold)/(1.-hold))

    def heavy_forelimb(self, index, targets, travel, raised=0., grounded=0.):
        """One anatomical gesture, retargeted to each rank's own weighted pad."""
        leg, arm=self.legs[index],self.arms[index]
        side=-1 if index==0 else 1
        shoulder=arm['bones'][0]
        elevation=math.radians(58)
        plane=(FWD*.22+SIDE*side).normalized()
        direction=plane*math.cos(elevation)+UP*math.sin(elevation)

        def goal(chain, joint, overhead):
            rest=chain['rest']
            pivot=self.m[joint].translation
            reach=(rest-self.base_matrices[joint].translation).length
            contact=rest+travel
            contact.y+=(-.035-rest.y)*grounded
            if overhead:
                return contact.lerp(pivot+direction*reach,raised)
            warden_lift=rest+(FWD*.22+SIDE*side*.08)*self.width+UP*self.height*.32
            return contact.lerp(warden_lift,raised)

        self.solve(arm,goal(arm,shoulder,True))
        targets[index]=goal(leg,leg['bones'][0],False)

    def club_swing(self, action, t, targets):
        H,W=self.height,self.width
        load,drive=self.attack_envelope(action,t)
        self.move(self.center,-FWD*W*.065*load+FWD*W*.075*drive-UP*H*(.035*load+.15*drive))
        self.rotate(self.center,SIDE,-.28*load+.26*drive)
        self.rotate(self.center,UP,-.26*load+.28*drive)
        self.face_forward(-.03*load+.11*drive)
        self.ram_jaw(.90*load+.26*drive)
        self.heavy_forelimb(0,targets,FWD*W*.19*drive-SIDE*W*.04*drive,raised=load,grounded=drive)
        self.heavy_forelimb(1,targets,SIDE*W*.12*(load+drive)+FWD*W*.025*drive,grounded=load+drive)
        for leg in self.legs[2:]:
            side=-1 if leg['index']==2 else 1
            targets[leg['index']]=leg['rest']+(-FWD*.085+SIDE*side*.096)*W*(load+drive)

    def crawler_bite(self, load, drive, targets):
        H,W=self.height,self.width
        self.rotate(self.center,SIDE,-.16*load+.14*drive)
        self.move(self.center,FWD*W*(-.045*load+.11*drive)+UP*H*(.045*load-.07*drive))
        # Open and close both bite hooks on the same beat, no leading-side roll.
        for side, name in [(-1,'antenna_right0'),(1,'antenna_left0')]:
            self.rotate(name,UP,side*(.29*load-.07*drive))
            self.rotate(name,SIDE,-.12*load+.17*drive)
        for leg in (self.legs[0],self.legs[5]):
            side=1 if leg['rest'].dot(SIDE)>0 else -1
            targets[leg['index']]=leg['rest']+SIDE*side*W*(.18*load-.035*drive)
            targets[leg['index']]+=UP*H*(.30*load+.025*drive)+FWD*W*(.06*load+.24*drive)

    def stalker_slash(self, load, drive, targets):
        H,W=self.height,self.width
        self.move(self.center,-UP*H*(.13*load+.09*drive)+FWD*W*(-.075*load+.10*drive))
        self.rotate(self.center,SIDE,-.13*load+.11*drive)
        self.rotate(self.center,UP,-.10*load+.14*drive)
        self.face_forward(.04*drive)
        self.mouth(.54*load+.28*drive)
        head=self.m['head'].translation
        for arm in self.arms:
            side=arm['index']
            ready=head-FWD*W*.16+SIDE*W*side*.52+UP*H*(.56 if side<0 else .46)
            contact=head+FWD*W*(.58 if side<0 else .46)+SIDE*W*side*.64-UP*H*(.20 if side<0 else .38)
            # Sweep each blade outside its own shoulder lane so the curved tips never scissor across Z=0.
            self.solve(arm,arm['rest'].lerp(ready,load).lerp(contact,drive),16)
        for leg in self.legs:
            i=leg['index']
            side=-1 if i%2==0 else 1
            reach=.06 if i<2 else -.07
            targets[i]=leg['rest']+(SIDE*side*.08+FWD*reach)*W*(load+drive)

    def spitter_melee(self, load, drive, targets):
        H,W=self.height,self.width
        self.move(self.center,-FWD*W*.045*load+FWD*W*.075*drive-UP*H*.05*(load+drive))
        self.rotate('spine1',SIDE,-.05*load+.07*drive)
        self.rotate('spine2',SIDE,-.09*load+.14*drive)
        self.move('neck',FWD*W*(.14*drive-.06*load))
        self.face_forward(-.07*load+.095*drive)
        self.mouth(.53*load+.42*drive)
        for arm in self.arms:
            side=arm['index']
            swipe=1. if side<0 else .60
            target=arm['rest']+SIDE*W*side*(.13*load-.045*drive)
            target+=UP*H*(.22*load-.045*drive)+FWD*W*(.23*drive*swipe-.065*load)
            self.solve(arm,target,14)
        for leg in self.legs:
            i=leg['index']
            targets[i]=leg['rest']+SIDE*(-1 if i%2==0 else 1)*W*.05*(load+drive)

    def spitter_spit(self, action, t, targets):
        H,W=self.height,self.width
        if action=='m10-spit-windup':
            sac=smooth(t/.42)
            torso=smooth((t-.18)/.47)
            throat=smooth((t-.40)/.53)
            expel=kick=0.
            brace=smooth(t/.70)
        else:
            sac=1.-smooth(t/.30)
            torso=1.-smooth(t/.34)
            throat=1.-smooth(t/.36)
            expel=between(t,[(0,0),(.12,1),(.42,.88),(.60,0),(1,0)])
            kick=between(t,[(0,0),(.44,0),(.64,1),(.82,.55),(1,0)])
            brace=1.-smooth((t-.55)/.45)
        self.move('bum',FWD*W*(-.32*torso+.42*expel-.16*kick)+UP*H*(.36*sac-.22*expel+.10*kick))
        self.squash('bum',1+.20*sac-.10*expel,1+.14*sac,1-.10*sac)
        self.rotate('bum',SIDE,-.42*torso+.48*expel-.16*kick)
        self.rotate('spine',SIDE,-.18*torso+.22*expel-.08*kick)
        self.rotate('spine1',SIDE,-.22*torso+.28*expel-.10*kick)
        self.rotate('spine2',SIDE,-.20*throat+.26*expel-.08*kick)
        self.move('neck',FWD*W*(.28*expel-.12*kick)+UP*H*.12*throat)
        self.face_forward(-.52*throat+.38*expel-.24*kick)
        self.mouth(.75*throat+.80*expel+.15*kick)
        for arm in self.arms:
            side=arm['index']
            target=arm['rest']+SIDE*W*side*(.38*torso+.14*expel)+UP*H*(.92*torso-.42*expel)+FWD*W*(-.16*torso+.38*expel)
            self.solve(arm,target,14)
        for leg in self.legs:
            i=leg['index']
            side=-1 if i%2==0 else 1
            targets[i]=leg['rest']+SIDE*side*W*.14*brace+FWD*W*(-.16*torso+.24*expel if i<2 else -.08*brace)+UP*H*(.22*torso if i<2 else 0)

    def carrier_brace(self, load, drive, targets):
        H,W=self.height,self.width
        self.move(self.center,FWD*W*(.13*drive-.060*load)+UP*H*(.08*load-.145*drive))
        self.rotate(self.center,SIDE,-.22*load+.21*drive)
        self.face_forward(.045*load+.13*drive)
        # Counter-rotate the rear hinge so the thorax rises without tipping the sac.
        self.rotate('body.002',SIDE,.13*load-.15*drive)
        self.rotate('tail',SIDE,-.05*load-.055*drive)
        self.move('tail',-UP*H*.115*load-FWD*W*.025*load)
        for leg in self.legs:
            i=leg['index']
            side=-1 if i%2==0 else 1
            if i<2:
                targets[i]=leg['rest']+SIDE*W*side*(.15*load+.06*drive)
                targets[i]+=UP*H*.30*load+FWD*W*(.20*drive-.065*load)
            else:
                targets[i]=leg['rest']+(SIDE*W*side*.055-FWD*W*.035)*(load+drive)
        for arm in self.arms:
            side=arm['index']
            self.solve(arm,arm['rest']+SIDE*W*side*(.14*load+.05*drive)
                       +UP*H*(.29*load-.10*drive)+FWD*W*(.20*drive-.05*load),14)

    def carrier_brood(self, t, targets):
        H,W=self.height,self.width
        brace=smooth(t/.27)*(1.-smooth((t-.76)/.24))
        pulse=(.5-.5*math.cos(t*math.tau*2.5))*brace
        self.move(self.center,-UP*H*.065*brace)
        self.rotate('tail',SIDE,.18*pulse)
        self.squash('tail',1+.069*pulse,1+.05*pulse,1-.044*pulse)
        self.rotate('tail.001',SIDE,-.06*pulse)
        for leg in self.legs:
            i=leg['index']
            side=-1 if i%2==0 else 1
            targets[i]=leg['rest']+SIDE*side*W*.10*brace
        for arm in self.arms:
            self.solve(arm,arm['rest']+SIDE*arm['index']*W*.07*brace-UP*H*.05*brace,12)

    @staticmethod
    def step(phase,stance):
        phase%=1.
        if phase<stance:
            return .5-phase/stance,0.
        swing=(phase-stance)/(1.-stance)
        return smooth(swing)-.5,math.sin(math.pi*swing)**2

    def gait(self,t,targets,pace=0):
        H,W=self.height,self.width
        phase=t*math.tau
        pulse=math.cos(phase*2)
        swing=math.sin(phase)
        family=self.family
        if family=='brute':
            sag=.5+.5*math.cos(phase*2-.55)
            roll=.14*math.cos(phase-.27)
            self.move(self.center,-UP*H*(.10+.10*sag)-SIDE*W*.035*math.sin(phase))
            self.rotate(self.center,FWD,roll)
            self.rotate(self.center,SIDE,.085+.045*sag)
            self.rotate(self.center,UP,.065*swing)
            self.face_forward(.025*math.cos(phase-.4))
            for leg in self.legs:
                i=leg['index']
                stride,lift=self.step(t+(.5 if i%2 else 0)+(.32 if i>=2 else 0),.61)
                travel=FWD*W*stride*(.35 if i<2 else .31)+UP*H*lift*(.28 if i<2 else .18)
                if i<2:self.heavy_forelimb(i,targets,travel,grounded=1.-lift)
                else:targets[i]=leg['rest']+travel
            return

        group={'crawler':(0,2,4),'stalker':(0,3),'spitter':(0,3),'carrier':(0,3,4)}[family]
        stride,lift,stance={
            'crawler':(.50,.24,.58),'stalker':(.50,.18,.55),
            'spitter':(.35,.15,.61),'carrier':(.32,.14,.67),
        }[family]
        if family=='crawler':
            self.move(self.center,UP*H*.012*pulse)
            self.rotate(self.center,SIDE,.02)
            self.mouth(.04+.025*swing)
        elif family=='stalker':
            self.move(self.center,UP*H*(-.044+.022*pulse))
            self.rotate(self.center,SIDE,.026*pulse)
            self.rotate('big_butt',UP,-.08*swing)
            self.face_forward(.02*pulse,yaw=.09*pace)
            for arm in self.arms:
                side=arm['index']
                # Gather the folded tips in front of the ribs, with only a small sway.
                folded=arm['rest']+FWD*W*.10-SIDE*W*side*.044+UP*H*(.19+.03*swing*side)
                self.solve(arm,folded,12)
        elif family=='spitter':
            self.move(self.center,UP*H*(.018*pulse-.012))
            self.rotate(self.center,FWD,.035*swing)
            self.squash('bum',1+.028*pulse,1+.018*pulse,1-.012*pulse)
            self.face_forward(.035*pulse)
        else:
            lagged=math.cos(phase*2-.48)
            self.move(self.center,UP*H*(-.065-.048*lagged))
            self.rotate(self.center,FWD,.07*swing)
            self.rotate(self.center,SIDE,.043+.029*lagged)
            self.face_forward(.033*lagged)
            for arm in self.arms:
                self.solve(arm,arm['rest']+UP*H*(.06+.06*arm['index']*swing)+FWD*W*.05*pulse,10)
        for leg in self.legs:
            i=leg['index']
            travel,arc=self.step(t+(0 if i in group else .5),stance)
            direction=(.23*FWD+SIDE*pace).normalized() if pace else FWD
            targets[i]=leg['rest']+direction*W*stride*travel+UP*H*lift*arc

    def ram_load(self,t,targets):
        H,W=self.height,self.width
        load=smooth(t/.77)
        self.move(self.center,-UP*H*.19*load-FWD*W*.035*load)
        self.rotate(self.center,SIDE,.22*load)
        self.face_forward(.05*load)
        self.ram_jaw(.24*load)
        for i in range(2):
            side=-1 if i==0 else 1
            self.heavy_forelimb(i,targets,(SIDE*side*.11+FWD*.075)*W*load,grounded=load)
        for leg in self.legs[2:]:
            i=leg['index']
            side=-1 if i==2 else 1
            scrape=between(t,[(0,0),(.23,0),(.48,1),(.71,0),(1,0)]) if i==3 else 0.
            targets[i]=leg['rest']+W*(-FWD*(.15*load+.070*scrape)+SIDE*side*.068*load)
            targets[i]+=UP*H*.045*scrape

    def ram_charge(self,t,targets):
        H,W=self.height,self.width
        phase=t*math.tau
        thrust=.5-.5*math.cos(phase)
        self.move(self.center,UP*H*(-.15+.22*thrust)+FWD*W*.065*thrust)
        self.rotate(self.center,SIDE,.13+.075*math.sin(phase))
        self.face_forward(.015)
        self.ram_jaw(.22)
        for leg in self.legs:
            i=leg['index']
            shift=(.46 if i>=2 else 0)+(.08 if i%2 else 0)
            travel,lift=self.step(t+shift,.47)
            swing=FWD*W*travel*(.59 if i<2 else .47)+UP*H*lift*(.27 if i<2 else .21)
            if i<2:self.heavy_forelimb(i,targets,swing,grounded=1.-lift)
            else:targets[i]=leg['rest']+swing

    def wall_stun(self,t,targets):
        H,W=self.height,self.width
        recoil=between(t,[(0,0),(.3,1),(.72,.76),(1,.78)])
        slump=smooth(t)
        self.move(self.center,-FWD*W*(.09+.13*recoil)-UP*H*(.09+.09*slump))
        self.rotate(self.center,SIDE,-.10*recoil+.13*slump)
        self.rotate(self.center,FWD,.07*slump)
        self.face_forward(-.14-.21*recoil-.035*slump,roll=.07*slump)
        self.ram_jaw(.38+.45*recoil)
        for i in range(2):
            side=-1 if i==0 else 1
            self.heavy_forelimb(i,targets,(FWD*.075+SIDE*side*.12)*W,grounded=1.)
        for leg in self.legs[2:]:
            i=leg['index']
            targets[i]=leg['rest']+(-FWD*.10+SIDE*(-1 if i==2 else 1)*.08)*W

    def lag_brood(self, history):
        # The rear mantle skins to tail / tail.001 / tip. Let the thorax
        # lead it by two 30 Hz drawings, also when banking on a side hit.
        centre=self.m[self.center]
        q=centre.to_quaternion()
        if history:
            then=history[0]
            delta=then.to_quaternion() @ q.inverted()
            swing=Quaternion().slerp(delta,.72)
            for name,rotation in [('tail',swing),('tail.001',Quaternion().slerp(delta,.27))]:
                pivot=self.m[name].translation
                self.transform(name,Matrix.Translation(pivot) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-pivot))
            dy=(then.translation-centre.translation).dot(UP)
            self.move('tail',UP*max(-self.height*.06,min(self.height*.06,dy*.43)))
            self.commit()
        history.append(centre.copy())
        if len(history)>2:history.pop(0)

    def waiting(self, t, targets):
        phase=t*math.tau
        wave=math.sin(phase)
        # One purposeful weight shift followed by a pause at the slot.
        load=between(t,[(0,0),(.13,.10),(.34,1),(.55,.92),(.80,0),(1,0)])
        H,W=self.height,self.width
        if self.family=='crawler':
            self.move(self.center,SIDE*W*.19*load-UP*H*.23*load)
            self.rotate(self.center,UP,.26*wave)
            self.mouth(.85*load)
        elif self.family=='stalker':
            self.move(self.center,SIDE*W*.23*wave-UP*H*.09*load)
            self.rotate('neck_lo',UP,-.24*wave)
            for arm in self.arms:
                side=arm['index']
                self.solve(arm,arm['rest']+SIDE*W*side*(.13+.12*wave)
                           +FWD*W*side*.18*wave+UP*H*(.17+.14*side*wave))
        elif self.family=='brute':
            self.move(self.center,FWD*W*.13*load-UP*H*.15*load)
            self.rotate(self.center,FWD,.21*load)
            self.rotate('shoulder.r',UP,-.46*load)
            self.rotate('shoulder.r',SIDE,-.31*wave)
            self.rotate('head',UP,.21*load)
        elif self.family=='spitter':
            self.move(self.center,SIDE*W*.14*load)
            self.rotate('head',SIDE,-.22*load)
            self.squash('head',1+.24*load,1+.15*load,1-.09*load)
            self.mouth(.70*load)
        else:
            self.rotate(self.center,FWD,.18*wave)
            self.rotate('tail',SIDE,-.44*load)
            self.move(self.center,FWD*W*.07-UP*H*.08)
            self.squash('tail',1+.13*load,1-.23*load,1-.12*load)
        for leg in self.legs:
            i=leg['index']
            step=math.sin(phase+(i%2)*math.pi)*load
            if self.family=='brute' and i!=0:continue
            if self.family=='carrier':continue
            offset=FWD*W*.20*load if self.family=='brute' else SIDE*W*.15*step
            targets[i]=leg['rest']+offset+UP*H*.14*max(0,step)

    def pose(self, action, t, seconds):
        self.reset()
        H,W = self.height,self.width
        crawler = self.family == 'crawler'
        targets = {}
        if action=='m10-feint':
            # Borrow the actual loaded pose, then withdraw without entering strike.
            self.pose('m10-windup',.60,1.)
            feint=between(t,[(0,0),(.34,1),(.48,.92),(.83,0),(1,0)])
            self.m={n:self.idle_start[n].lerp(m,.63*feint) for n,m in self.m.items()}
            self.commit()
            return
        if action=='m10-ram-load':
            self.ram_load(t,targets)
        elif action=='m10-ram-charge':
            self.ram_charge(t,targets)
        elif action=='m10-wall-stun':
            self.wall_stun(t,targets)
        elif action in ('m10-waiting','m10-waiting-low'):
            if action=='m10-waiting-low':
                self.move(self.center,-SIDE*W*.22-UP*H*.21)
                self.rotate(self.center,FWD,-.32)
            self.waiting(t,targets)
        elif action=='m10-idle':
            # The footprint fitter samples at exactly .5 s. Preserve the
            # untouched source standing pose there and across adjacent keys.
            distance=abs((t*seconds-.5+seconds*.5)%seconds-seconds*.5)
            breath=smooth((distance-.10)/.52)*math.sin(t*math.tau)
            self.move(self.center,UP*H*.008*breath)
            self.scale(self.center,1+.008*breath)
            self.rotate('head',SIDE,.018*breath)
            self.mouth(.032*(1-math.cos(t*math.tau))*smooth((distance-.10)/.52))
            self.commit()
            return
        elif action=='m10-run' or action.startswith('m10-pace-'):
            self.gait(t,targets,1 if action.endswith('-right') else -1 if action.endswith('-left') else 0)
        elif action in ('m10-windup','m10-strike','m10-recovery','m10-exposed'):
            if self.family=='brute':
                self.club_swing(action,t,targets)
            else:
                load,drive=self.attack_envelope(action,t)
                {'crawler':self.crawler_bite,'stalker':self.stalker_slash,
                 'spitter':self.spitter_melee,'carrier':self.carrier_brace}[self.family](load,drive,targets)
        elif action in ('m10-spit-windup','m10-spit-release'):
            self.spitter_spit(action,t,targets)
        elif action=='m10-brood':
            self.carrier_brood(t,targets)
        elif self.family=='carrier' and action=='m10-stagger':
            tip=between(t,[(0,0),(.12,.82),(.28,1),(.49,.91),(.73,.61),(.89,-.10),(1,0)])
            step=between(t,[(0,0),(.18,0),(.37,1),(.65,.85),(1,0)])
            self.rotate(self.center,FWD,.62*tip)
            self.rotate(self.center,UP,-.49*tip)
            self.rotate('body.001',SIDE,-.24*tip)
            self.move(self.center,-UP*H*.27*tip+SIDE*W*.085*step)
            self.rotate('tail',SIDE,-.43*tip+.13*step)
            self.rotate('head',SIDE,.40*tip)
            for leg in self.legs:
                i=leg['index']
                targets[i]=leg['rest']+SIDE*W*(.27 if i%2 else -.055)*step
                if i in (1,3):targets[i]+=UP*H*.24*math.sin(math.pi*t)*step
            for arm in self.arms:
                side=arm['index']
                self.solve(arm,arm['rest']+SIDE*W*.25*side*tip-UP*H*.19*tip)
        elif self.family=='brute' and action=='m10-stagger':
            kick=between(t,[(0,0),(.17,1),(.45,.92),(.73,.62),(1,0)])
            self.move(self.center,-FWD*W*.40*kick+UP*H*.08*kick)
            self.rotate(self.center,SIDE,-.45*kick)
            self.brute_head(kick,.47*kick)
            for leg in self.legs:
                if leg['index']%2:
                    targets[leg['index']]=leg['rest']-FWD*W*.55*kick+UP*H*.30*math.sin(t*math.pi)*kick
        elif action.startswith('m10-hit-') or action=='m10-stagger':
            rifle='-rifle-' in action
            heavy='heavy' in action or action=='m10-stagger'
            direction=action.rsplit('-',1)[-1] if action!='m10-stagger' else 'front'
            vector={'front':-FWD,'back':FWD,'left':-SIDE,'right':SIDE}.get(direction,-FWD)
            # The impacted side goes soft first. The far contact holds the
            # silhouette against the deck until the catching foot lands.
            hit=between(t,[(0,0),(.16,1),(.40,.86),(.70,.30),(.87,-.11),(1,0)])
            catch=between(t,[(0,0),(.22,.10),(.47,1),(.68,.83),(1,0)])
            if rifle:
                # After the plate snaps back, retain the twisted edge and drag
                # the struck leg through a full native walking step.
                hit=between(t,[(0,0),(.034,1.22),(.17,1),(.34,.66),(.73,.60),(1,0)])
                catch=between(t,[(0,0),(.08,.85),(.26,1),(.68,.72),(.84,.58),(1,0)])
            heavy_body=self.family in ('brute','carrier')
            roll=(.51 if heavy_body else .74) * (1.15 if heavy else 1)
            self.move(self.center, vector*W*(.11 if heavy else .069)*max(0,hit)
                      - UP*H*(.19 if heavy_body else .16)*max(0,hit))
            self.rotate(self.center,SIDE,vector.x*roll*hit)
            self.rotate(self.center,FWD,-vector.z*roll*hit)
            turn=(.83 if heavy else .47) if crawler else (.34 if heavy else .18)
            if rifle:
                turn = (.83 if crawler else .69) * (1 if direction in ('front','right') else -1)
                if self.family=='brute':
                    self.move(self.center,-vector*W*.16*catch)
                else:
                    self.move(self.center,vector*W*.19*hit)
                    self.move('head',vector*W*.19*hit+UP*H*.07*hit)
                    limbs=self.arms or self.legs
                    near=min(limbs,key=lambda limb:limb['rest'].dot(vector))
                    self.move(near['bones'][0],vector*W*.23*hit)
                self.rotate(self.center,FWD,(.30 if direction in ('right','front') else -.30)*catch)
            self.rotate(self.center,UP,turn*hit+(.29*catch if crawler and heavy else 0))
            if crawler:
                self.squash(self.center,1-.17*max(0,hit),1+.13*max(0,hit),1-.05*max(0,hit))
            self.rotate('head',SIDE,-vector.x*.29*hit)
            self.rotate('tail',SIDE,-.32*vector.x*hit+.18*catch)
            self.mouth(.65*max(0,hit))
            if rifle:
                missed=min(self.legs,key=lambda leg:leg['rest'].dot(vector))['index']
            for leg in self.legs:
                i=leg['index'];rest=leg['rest']
                near=(rest-self.base_matrices[self.center].translation).dot(vector)<0
                fold=(.46 if near else .07)*max(0,hit)
                targets[i]=rest.lerp(self.m[self.center].translation,fold)
                if near:
                    targets[i]+=UP*H*.17*catch - vector*W*(.20 if heavy else .08)*catch
                    if rifle and i == missed:
                        targets[i]+=UP*H*.78*catch-vector*W*.37*catch
                elif i%2==0:
                    targets[i]+=vector*W*(.21 if heavy else .085)*catch
                if crawler and i in (0,5):
                    # Split the front pair on impact; the catching claw rakes
                    # outward while the tucked one trails behind the shell.
                    sign=1 if i==5 else -1
                    targets[i]+=SIDE*sign*W*(.34 if heavy else .17)*catch
                    if i==0:targets[i]+=UP*H*(.52 if heavy else .28)*max(0,hit)
            for arm in self.arms:
                s=arm['index']
                desired=arm['rest']+vector*W*.19*hit+SIDE*W*.08*s*catch
                desired+=UP*H*(.22 if s<0 else -.18)*max(0,hit)
                self.solve(arm,desired)
        elif action in ['m10-burning','m10-shocked','m10-frozen']:
            if action=='m10-burning':
                beat=math.sin(t*math.tau*2)
                self.rotate(self.center,SIDE,.23+.23*beat)
                self.rotate(self.center,FWD,.32*math.sin(t*math.tau))
                self.move(self.center,UP*H*.08*(1+beat))
                self.mouth(.9)
                for leg in self.legs:
                    phase=(t*2+leg['index']*.5)%1
                    targets[leg['index']]=leg['rest']+UP*H*.52*max(0,math.sin(phase*math.tau))
                if not crawler:
                    head=self.m['head'].translation
                    for arm in self.arms:
                        side=arm['index'];reach=.72+.22*math.sin(t*math.tau+side*math.pi/2)
                        cover=head+UP*H*.12+SIDE*side*W*.40+FWD*W*.13*math.sin(t*math.tau*2+side)
                        self.solve(arm,arm['rest'].lerp(cover,reach),14)
                    self.rotate('head',UP,.25*math.sin(t*math.tau))
            elif action=='m10-shocked':
                beat=math.sin(t*math.tau*5)
                self.rotate(self.center,FWD,.24*beat);self.rotate(self.center,SIDE,.22*beat)
                self.move(self.center,UP*H*.08*max(0,beat))
                self.mouth(.55)
                for leg in self.legs: targets[leg['index']]=leg['rest']+UP*H*.35*max(0,beat*(-1 if leg['index']%2 else 1))
                if not crawler:self.hammer(.65+.25*beat)
            else:
                self.rotate(self.center,SIDE,-.13);self.mouth(.45)
                for leg in self.legs:
                    if leg['index']%2==0:targets[leg['index']]=leg['rest']+UP*H*.18
        elif action.startswith('m10-overdrive-') or action in ('m10-death-burn','m10-death-arc','m10-death-frost','m10-death-kinetic'):
            suffix=action.rsplit('-',1)[-1]
            self.elemental({'burn':'fire','frost':'ice'}.get(suffix,suffix),t,'-death-' in action,targets)
        elif action.startswith('m10-death-'):
            style=action[len('m10-death-'):]
            fall=between(t,[(0,0),(.15,.08),(.38,.62),(.7,1),(1,1)])
            drop=H*.67
            if self.family not in ['crawler','brute']:
                ground=min(-leg['rest'].y for leg in self.legs)
                drop=min(drop,max(H*.15,-self.base_matrices[self.center].translation.y-ground-H*.15))
            self.move(self.center,-UP*drop*fall+FWD*W*.08*min(1,t*4))
            self.rotate(self.center,SIDE,.75*fall)
            self.rotate(self.center,FWD,-.34*fall)
            curl=fall
            if style=='acid':
                self.rotate(self.center,SIDE,.30*fall);curl=fall*1.15
                self.move(self.center,-UP*H*.10*fall)
            else:self.mouth(.35*(1-t))
            for leg in self.legs:
                rest=leg['rest'];center=self.m[self.center].translation
                target=rest.lerp(center,.46*max(0,curl))+UP*H*(.1+.12*(leg['index']%2))*max(0,curl)
                targets[leg['index']]=target
            if not crawler:
                for arm in self.arms:
                    center=self.m[self.center].translation
                    desired=arm['rest'].lerp(center,.70*min(1,max(0,curl)))+UP*H*.12
                    self.solve(arm,desired)
        elif action=='m10-spawn':
            low=between(t,[(0,1),(.20,.95),(.40,.82),(.64,.50),(.90,.13),(1,0)])
            self.move(self.center,-UP*H*(.70 if crawler else .56)*low)
            self.rotate(self.center,SIDE,(.58 if crawler else .36)*low)
            self.rotate(self.center,FWD,.23*math.sin(t*math.tau)*low)
            self.scale(self.center,1-.12*low)
            self.mouth(.7*low)
            for leg in self.legs:
                i=leg['index'];lead=i in ([0,5] if crawler else [0,1])
                delay=(.12 if i%2 else 0)+(.18 if i==len(self.legs)-1 else 0)
                limb_t=max(0,(t-delay)/(1-delay))
                reach=between(limb_t,[(0,0),(.14,1),(.35,1),(.55,.7),(.85,0),(1,0)]) if lead else between(limb_t,[(0,0),(.36,0),(.55,1),(.82,.5),(1,0)])
                side=-1 if i%2==0 else 1
                targets[i]=leg['rest']+FWD*W*(.40 if lead else -.18)*reach+UP*H*(max(0,math.sin(limb_t/.42*math.pi))*.35 if lead and limb_t<.42 else .20*reach if not lead else 0)+SIDE*W*.06*side*low
            if not crawler:
                for arm in self.arms:
                    arm_t=max(0,(t-(.16 if arm['index']>0 else 0))/(.84 if arm['index']>0 else 1))
                    pull=between(arm_t,[(0,0),(.14,1),(.46,1),(.80,.2),(1,0)])
                    desired=arm['rest']+FWD*W*.40*pull-UP*H*.30*pull+UP*H*.18*math.sin(t*math.pi)
                    self.solve(arm,desired)
        if self.family in ('brute','carrier') and action.startswith('m10-death-'):
            # Land on the near shoulder. Keep the far pair spread beyond the
            # mantle so their contact points survive the physics handoff.
            fall=between(t,[(0,0),(.28,.08),(.57,.94),(.69,1),(1,1)])
            self.rotate(self.center,FWD,.96*fall)
            self.move(self.center,UP*H*.18*fall+SIDE*W*.08*fall)
            self.rotate('head',UP,-.52*fall)
            self.rotate('head',SIDE,-.38*fall)
            for leg in self.legs:
                i=leg['index']
                side=1 if leg['rest'].dot(SIDE)>self.base_matrices[self.center].translation.dot(SIDE) else -1
                land=leg['rest']+SIDE*W*side*.24+FWD*W*(.12 if i<2 else -.12)
                targets[i]=targets.get(i,leg['rest']).lerp(land,fall)
            for arm in self.arms:
                side=arm['index']
                tip=self.m[arm['bones'][-1]] @ arm['tip_local']
                land=arm['rest']+SIDE*W*side*.29+FWD*W*(.27 if side<0 else -.13)
                self.solve(arm,tip.lerp(land,fall))
        self.plant(targets)
        if action=='m10-spawn' and hasattr(self,'idle_start'):
            settle=smooth((t*seconds-(seconds-.08))/.08)
            if settle>0:
                self.m={n:matrix.lerp(self.idle_start[n],settle) for n,matrix in self.m.items()}
        self.commit()


DURATIONS = {
    'm10-exposed':1.,'m10-waiting':1.6,'m10-feint':.25,'m10-idle':3.2,'m10-run':.64,'m10-windup':1.,'m10-strike':.16,'m10-recovery':1.,
    **{f'm10-hit-{weight}-{direction}':(.18 if weight=='light' else .39)
       for weight in ['light','heavy'] for direction in ['front','right','back','left']},
    'm10-stagger':.72,'m10-burning':1.2,'m10-shocked':.8,'m10-frozen':.6,
    **{f'm10-death-{style}':1.25 for style in ['none','frost','burn','arc','acid']},
    **{f'm10-overdrive-{element}':.42 for element in ('kinetic','fire','arc')},
    'm10-death-kinetic':.40,
    'm10-spawn':1.1,
}
FAMILY_CLIPS = {
    'crawler': {'m10-waiting-low':1.6},
    'stalker': {'m10-waiting-low':1.6, 'm10-pace-left':.64, 'm10-pace-right':.64},
    'brute': {'m10-run':.68, 'm10-waiting-low':1.6, 'm10-ram-load':1.0, 'm10-ram-charge':.50, 'm10-wall-stun':.10},
    'spitter': {'m10-spit-windup':.50, 'm10-spit-release':.48},
    'carrier': {'m10-brood':.6},
}


def author(family, patterns=None, out_dir=None):
    arm=import_rig(family)
    creature=Creature(arm,family)
    takes = {name: seconds for name,seconds in DURATIONS.items() if not patterns or any(fnmatchcase(name,p) for p in patterns)}
    for name,seconds in FAMILY_CLIPS.get(family,{}).items():
        if not patterns or any(fnmatchcase(name,p) for p in patterns):takes[name]=seconds
    if family in ('stalker','crawler','brute','carrier','spitter'):
        for direction in ('front','right','back','left'):
            name=f'm10-hit-rifle-{direction}'
            if not patterns or any(fnmatchcase(name,p) for p in patterns): takes[name]=.18 if family=='brute' else 8/60
    for name,seconds in takes.items():
        new_action(arm,name,seconds)
        last=1+round(seconds*60)
        # Keep the quick release and rebound beats at the full native rate.
        step=1 if name in ('m10-strike','m10-wall-stun','m10-spit-release') else 2
        frames=list(range(1,last+1,step))
        if frames[-1]!=last:frames.append(last)
        history=[]
        if family=='carrier' and name=='m10-run':
            # Prime the two-sample pendulum across the seamless stride boundary.
            for frame in (-3,-1):
                creature.pose(name,(frame-1)/(last-1)+1.,seconds)
                history.append(creature.m[creature.center].copy())
        for frame in frames:
            bpy.context.scene.frame_set(frame)
            creature.pose(name,(frame-1)/(last-1),seconds)
            if family=='carrier' and (name=='m10-run' or name=='m10-stagger' or name.startswith(('m10-hit-','m10-death-'))):
                creature.lag_brood(history)
            key_pose(arm,frame)
        print('M10 authored',family,name,seconds,flush=True)
    if out_dir is not None:
        out_dir.mkdir(parents=True,exist_ok=True)
        export_motion(arm,out_dir/f'{family}-motion.glb',list(takes))
        return
    output=ROOT/'public/assets/models/motion'/f'{family}-motion.glb'
    if output.exists():
        selected=ROOT/'tools/assets/m10-motion/.build'/output.name
        selected.parent.mkdir(parents=True, exist_ok=True)
        export_motion(arm,selected,list(takes))
        replace_motion_clips(output,selected)
    else:
        export_motion(arm,output,list(takes))


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--'in sys.argv else []
    families=next((a.split('=',1)[1] for a in args if a.startswith('--families=')),'crawler,brute').split(',')
    selection=next((a.split('=',1)[1].split(',') for a in args if a.startswith('--clips=')),None)
    out_dir=next((Path(a.split('=',1)[1]) for a in args if a.startswith('--out-dir=')),None)
    for family in families:author(family,selection,out_dir)
