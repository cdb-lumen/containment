"""Build the original Lacuna Brood Matron in Blender 5.3. MIT."""
from pathlib import Path
import sys
from math import cos, sin, pi, tau, sqrt
import bpy
from mathutils import Vector as V, Euler

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from surfaces import Surface, finish_material

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
skin = Surface()
bones = {}
legs = []
# Blender -Y is forward. Authoring scale fits the 46 / 32 metre boss radius.
SCALE = .83
STANCE = .60
STEP_TRAVEL = 1.08
PETROL, EDGE, DARK = '365e61', 'ab8960', '1c353b'
WINE, PLUM, MILK = '683b53', 'a9618c', 'dfc391'


def bone(name, pos, parent=None):
    bones[name] = (V(pos), parent)
    skin.bone = name
    return name


def spike(points, widths, depths, color, n=12, guide=(0,1,0)):
    skin.sweep(points, list(zip(widths, depths)), color, n, guide)


def shield(x, y, z, w, length, rise, bone_name):
    """Broad tilted crown with a swept nuchal point and a tucked bronze lip."""
    skin.bone = bone_name
    rows = []
    for scale, up in [(.80,-.08),(.99,-.035),(1,0),(.94,.037),(.71,.64*rise),(.32,.95*rise),(.10,rise)]:
        row=[]
        for j in range(24):
            a=tau*j/24
            ca, sa=cos(a), sin(a)
            notch=1-.11*max(0,1-abs(sa-.54)*7)
            row.append((x+w*scale*ca*notch, y+length*scale*(sa+.30*max(0,sa)**5)
                        -.17*length*(1-scale), z+up+.046*sa-.080*ca*ca))
        rows.append(row)
    skin.rings(rows, lambda i,j: ['292f31',EDGE,'6b6e55','345455','396264','416c6b','517472'][i])


bone('root', (0,0,0))
bone('mantle',(0,-.25,.77),'root')
skin.finish=1
skin.ovoid((0,-.40,.78),(.55,.82,.43),WINE,22,12)
skin.finish=0
for y,z,w,length,rise in [(-.04,1.03,.62,.47,.30),(-.39,1.055,.62,.43,.27),(-.69,1.02,.53,.41,.24)]:
    shield(0,y,z,w,length,rise,'mantle')

bone('brood_sac',(0,.13,.87),'mantle')


def sac(t, angle):
    """Pear-shaped suspended brood chamber, parameterized nose to operculum."""
    f = max(.008, sin(pi*t))**.68
    swell = 1+.16*t
    radius = f*swell
    flutes = 1+.023*cos(10*angle+4*t)+.021*sin(tau*6*t-1.4*cos(angle))
    return V((.72*radius*sin(angle)*flutes, .02+1.83*t,
              .87+.27*t+.25*sin(pi*t)**2+.75*radius*cos(angle)*flutes))


def sac_tint(i,j):
    a=tau*j/40
    ridge=.50+.28*cos(10*a+4*i/28)+.22*sin(tau*6*i/28-1.4*cos(a))
    tint=['592e52','713c69','864775','a35a91','b572a3']
    return tint[min(4,max(0,int((ridge+.11*cos(a))*5)))]

skin.finish=1
# Clockwise around +Y from the top, seen in Blender's X/Z plane.
skin.rings([[sac(.002+.996*i/28,tau*j/40) for j in range(40)] for i in range(29)],
           sac_tint, weights=[{'mantle':.35*max(0,1-i/9), 'brood_sac':1-.35*max(0,1-i/9)} for i in range(29)])
# Segmental scutes: each is a concave-sided sickle curving over the sac.
for i,t in enumerate([.15,.30,.46,.62,.77,.89]):
    for side in [-1,1]:
        skin.finish=0
        rows=[]
        for k in range(14):
            u=k/13
            angle=side*(.095+1.94*u)
            mid=t+.082*sin(pi*u)-.050*u
            width=(.019+.043*sin(pi*(.06+.90*u))**.65)*(1-.92*u**4)
            crest=.048*(1-.75*u)
            row=[]
            for d, h in [(-1,0),(-.94,.42),(-.34,1),(.40,.78),(1,.22),(.94,-.08)]:
                p=sac(mid+d*width,angle)
                outward=V((sin(angle),0,cos(angle)))
                row.append(p+outward*(.012+h*crest))
            if side == 1: row.reverse()
            rows.append(row)
        def rib_color(k,j,side=side):
            q=5-j if side==1 else j
            return ['917756','526957','466f70','375b60','293e46','4a4244'][q]
        skin.rings(rows,rib_color)
    skin.finish=0
    p=sac(t,0)
    shield(0,p.y,p.z+.028,.148 if i<5 else .11,.125,.045,'brood_sac')
# Paired outer leaves of the muscular laying valve, separate rigid joints.
for side in [-1,1]:
    bone('valve_'+str(side),(side*.21,1.53,1.07),'brood_sac')
    skin.finish=1
    spike([(side*.36,1.48,1.18),(side*.31,1.66,1.16),(side*.20,1.79,1.11),
           (side*.08,1.85,1.06)], [.08,.11,.09,.018],[.11,.12,.08,.015],
           '7b4961',16,(0,0,1))
    skin.finish=0
    spike([(side*.34,1.50,1.23),(side*.28,1.70,1.22),(side*.15,1.83,1.17),
           (side*.045,1.89,1.09)],[.06,.073,.045,.004],[.083,.085,.056,.004],PETROL,12,(0,0,1))
bone('socket_brood',(0,1.84,1.08),'brood_sac')
bone('skull',(0,-.91,.83),'mantle')
skin.finish=1
skin.ovoid((0,-1.14,.84),(.35,.41,.31),'503345',20,11)
skin.finish=0
shield(0,-1.19,.99,.405,.36,.21,'skull')
# Wedged ivory rostrum tapering between six tiny faceted eyes.
spike([(0,-1.22,1.17),(0,-1.39,1.11),(0,-1.51,.98),(0,-1.56,.90)],
      [.095,.121,.080,.025],[.042,.060,.045,.017],'ae9d77',16,(1,0,0))
for side in [-1,1]:
    skin.bone='skull'
    skin.finish=2
    spike([(side*.25,-1.20,1.06),(side*.31,-1.26,1.14),(side*.36,-1.26,1.25),
           (side*.38,-1.20,1.38),(side*.39,-1.14,1.45)],
          [.111,.086,.060,.029,.003],[.076,.081,.056,.023,.002],
          lambda i,j:['847458','b19369','c7aa7b','d1b788',MILK][i])
    for j in range(3):
        x=side*(.176+j*.067); y=-1.514+j*.060; z=1.004+j*.023
        skin.finish=0
        skin.ovoid((x,y,z),(.075,.065,.072),DARK,10,6)
        skin.finish=3
        skin.ovoid((x+side*.012,y-.034,z+.015),(.044-j*.004,.032,.042-j*.004),'ffbb56',10,6)
    skin.finish=1
    bone('mandible_'+str(side),(side*.22,-1.32,.85),'skull')
    skin.ovoid((side*.25,-1.37,.82),(.13,.12,.14),'653b4b',16,8)
    skin.finish=2
    spike([(side*.24,-1.36,.85),(side*.33,-1.48,.80),(side*.33,-1.58,.70),
           (side*.26,-1.65,.65),(side*.17,-1.69,.66),(side*.095,-1.71,.72)],
          [.108,.085,.070,.049,.027,.003],[.092,.09,.076,.053,.032,.003],
          lambda i,j:['867354','b19167','c9aa7f','d5bc91','dfcda4','e6d2aa'][i],14,(1,0,0))
    spike([(side*.31,-1.55,.72),(side*.24,-1.59,.74),(side*.20,-1.61,.79)],
          [.041,.023,.002],[.032,.018,.003],MILK,10,(0,0,1))
bone('socket_attack',(0,-1.68,.73),'skull')

# Coxae overlap the thoracic pleura. Each lower segment ends in a dark tendon
# sheath, then a pale, narrow tarsal blade contacting the deck at its tip.
for side in [-1,1]:
    for i,(root_y,knee_y,toe_y,kx,tx,kz) in enumerate([
        (-.77,-1.02,-1.38,1.02,1.26,1.18),(-.48,-.57,-.73,1.23,1.56,1.26),
        (-.12,.12,.32,1.29,1.59,1.28),(.15,.63,1.10,1.13,1.40,1.19)]):
        a=V((side*(.38+.016*i),root_y,.78))
        b=V((side*kx,knee_y,kz))
        c=V((side*tx,toe_y,0))
        upper=bone(f'coxa_{side}_{i}',a,'root')
        skin.finish=1
        skin.ovoid(a,(.165,.165,.147),WINE,12,7)
        v=b-a
        points=[a+v*t+V((0,0,.04*sin(pi*t))) for t in [.06,.20,.30,.52,.77,.95]]
        skin.finish=0
        spike(points,[.094,.132,.155,.127,.096,.068],[.12,.136,.145,.114,.087,.068],
              lambda k,j: ['57464a','8e795b',PETROL,'3d6663',PETROL,'4d4950'][k],14)
        lower=bone(f'tibia_{side}_{i}',b,upper)
        skin.finish=1
        skin.ovoid(b,(.128,.124,.13),'60364c',12,7)
        skin.finish=2
        spike([b+V((side*.02,0,.04)),b+V((side*.05,.017,.12)),b+V((side*.09,.045,.21))],
              [.088,.062,.003],[.075,.047,.003],lambda k,j: ['938367','bea17a','ddc698'][k])
        # A raised outer flange breaks the round joint into overlapping lips.
        skin.finish=0
        spike([b+V((side*.065,-.065,-.035)), b+V((side*.089,-.07,.025)),
               b+V((side*.077,-.032,.079)),b+V((side*.038,.018,.098))],
              [.032,.043,.037,.010],[.045,.053,.045,.009],
              lambda k,j: ['344d50','486766','7f785d','a59268'][k],9,(1,0,0))
        d=c-b
        points=[b+d*t+V((side*.058*sin(pi*t),0,.016*sin(pi*t))) for t in [.05,.13,.25,.47,.67,.81,.86]]
        spike(points,[.081,.127,.140,.113,.073,.048,.038],[.082,.110,.107,.087,.052,.039,.036],
              lambda k,j: ['59424d','6f695c','4d7370',PETROL,'355456',DARK,'715b51'][k],14)
        skin.finish=2
        spike([points[-2],points[-1],b+d*.92,c+V((0,0,.003))],
              [.041,.051,.040,.002],[.043,.055,.039,.002],
              lambda k,j: ['6c5949','b59a71','ccb489',MILK][k],12)
        # Ground vertex of the blade is exactly on Z=0.
        for v in skin.points[-12:]:
            v.z=0
        legs.append((upper,lower,a,b,c,side,i))

# Meter scale is baked into both skin and rest positions; armature is identity.
arm_data=bpy.data.armatures.new('Lacuna skeleton')
arm=bpy.data.objects.new('Matron',arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(position,parent) in bones.items():
    joint=arm_data.edit_bones.new(name)
    joint.head=position*SCALE
    joint.tail=joint.head+V((0,.11,0))
    if parent: joint.parent=arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
skin.points=[V(p)*SCALE for p in skin.points]
body=skin.object('Lacuna carapace')
body.data.materials.append(finish_material())
body.parent=arm
body.modifiers.new('Bind','ARMATURE').object=arm
arm['strideMetres'] = STEP_TRAVEL * SCALE / STANCE
arm.animation_data_create()


def orientation(x=0,y=0,z=0):
    return Euler((x,y,z)).to_quaternion()


def aim_legs(t, mantle_offset, action, collapse, cast_load):
    """Solve two rigid bones against eight in-place contact trajectories."""
    for upper,lower,a,b,c,side,i in legs:
        phase=(t+(i%2)*.5+(.5 if side<0 else 0))%1.
        foot=c.copy()
        if action=='walk':
            # Linear support interval reverses nominal forward root travel.
            if phase<STANCE:
                foot.y+=STEP_TRAVEL*(phase/STANCE-.5)
            else:
                u=(phase-STANCE)/(1-STANCE)
                foot.y+=STEP_TRAVEL*(.5-u*u*(3-2*u))
                foot.z+=.24*sin(pi*u)**2
        elif action=='attack' and i==0:
            # Unweight the two front claws while the other six support the
            # raised brood sac. The forelegs spread outside the head outline.
            foot+=V((side*.29,-.25,.58))*cast_load
        foot.x+=side*.09*collapse
        start=a+mantle_offset
        delta=foot-start
        direction=delta.normalized()
        distance=delta.length
        l1,l2=(b-a).length,(c-b).length
        projection=(l1*l1-l2*l2+distance*distance)/(2*distance)
        pole=b-a
        pole=(pole-direction*pole.dot(direction)).normalized()
        knee=start+direction*projection+pole*sqrt(max(0,l1*l1-projection*projection))
        q1=(b-a).rotation_difference(knee-start)
        q2=(c-b).rotation_difference(foot-knee)
        set_joint(upper, q1, mantle_offset)
        set_joint(lower, q1.inverted()@q2)


def set_joint(name, q, offset=None, scale=None):
    p=arm.pose.bones[name]
    p.rotation_quaternion=q
    p.keyframe_insert('rotation_quaternion',frame=frame)
    if offset is not None:
        p.location=V(offset)*SCALE
        p.keyframe_insert('location',frame=frame)
    if scale is not None:
        p.scale=scale
        p.keyframe_insert('scale',frame=frame)


for action,frames in [('idle',90),('walk',30),('attack',36),('bite',18),('death',42)]:
    for p in arm.pose.bones:
        p.matrix_basis.identity()
    act=bpy.data.actions.new(action)
    arm.animation_data.action=act
    # The 1s charge releases at frame 30; six frames carry the recoil.
    for frame in range(frames+1):
        t=frame/frames
        phase=t*tau
        breath=(1-cos(phase))*.5
        drop=(1-cos(pi*min(1,t/.80)))*.5 if action=='death' else 0
        load=(sin(pi/2*min(1,frame/30))**2 if frame<=30 else (1-(frame-30)/6)**2) if action=='attack' else 0
        stride=sin(phase) if action=='walk' else 0
        recoil=sin(pi*max(0,(frame-30)/6)) if action=='attack' and frame>=30 else 0
        # Compress for five frames, lunge and close in three, then ease back.
        wind=snap=0.
        if action=='bite':
            wind=sin(pi*min(1,frame/8))**2
            snap=sin(pi/2*max(0,min(1,(frame-5)/3)))**2*(1-max(0,(frame-8)/10))**2
        shift=V((.024*stride, .060*load+.045*wind-.115*snap,
                 .019*breath-.46*drop-.060*load-.033*wind))
        set_joint('mantle',orientation(.018*stride-.08*drop,.017*stride+.11*drop),shift)
        set_joint('brood_sac',orientation(.045*breath+.53*load-.13*recoil-.07*drop,0,.035*stride),
                  scale=(1+.027*breath+.14*load,1-.035*load,1+.033*breath+.12*load))
        set_joint('skull',orientation(-.035*breath+.14*load-.24*recoil+.18*drop-.11*wind+.21*snap,0,-.035*stride),
                  (0,-.115*snap,0))
        for side in [-1,1]:
            set_joint('valve_'+str(side),orientation(0,0,-side*(.035*breath+.46*load+.16*recoil)))
            set_joint('mandible_'+str(side),orientation(0,0,side*(.048*breath+ .31*load-.10*recoil-.10*drop+.43*wind-.23*snap)))
        aim_legs(t,shift,action,drop,load)
    track=arm.animation_data.nla_tracks.new()
    track.name=action
    track.strips.new(action,0,act)
    track.mute=True
    arm.animation_data.action=None

for p in arm.pose.bones:
    p.matrix_basis.identity()
scene.frame_set(0)
bpy.ops.export_scene.gltf(filepath=str(HERE/'matron.glb'),export_animations=True,
    export_extras=True,export_animation_mode='ACTIONS',export_frame_range=False,export_yup=True,
    export_all_influences=False,export_def_bones=False,export_vertex_color='ACTIVE',
    export_force_sampling=True,export_optimize_animation_size=True,export_anim_slide_to_zero=True)
