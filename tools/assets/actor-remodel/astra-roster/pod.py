"""Original ground-fixed Lacuna brood pod. Blender -Y forward, glTF +Z forward. MIT."""
import math
from pathlib import Path
import sys
import bpy
from mathutils import Quaternion, Vector as V
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from sculpt import Animal, PETROL, JADE, SHADE, THROAT, WINE, PLUM, BRONZE, IVORY
from surfaces import finish_material
from math import cos, sin, pi, tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=30
scene.frame_start=0
scene.frame_end=72
skin=Animal()
skin.resolution=.76
bones={'socket_floor':(V((0,0,0)),None),'siphon':(V((0,0,.073)),'socket_floor')}
N=5
phases=[-.5*pi+i*tau/N for i in range(N)]

def polar(angle,r,z):
    return V((r*cos(angle),r*sin(angle),z))

# A single fleshy basal disc with five irregular adhesion pads stays fixed to the deck.
skin.skin('socket_floor',1)
rows=[]
for r,z in [(.29,.002),(.406,.002),(.439,.015),(.402,.054),(.322,.105),(.24,.135),(.135,.115),(.014,.089)]:
    rows.append([polar(a,r*(1+.088*cos(N*(a+.5*pi))+.021*cos(2*N*a)),z)
                 for a in [tau*j/64 for j in range(64)]])
skin.rings(rows,lambda i,j:[THROAT,'553642','775064','8b596d','694455','563641','543745',THROAT][i])
for i,a in enumerate(phases):
    r=polar(a,1,0)
    p=polar(a,.39,.034)
    skin.carapace('socket_floor',p,.153,.108,.049,yaw=a+pi,rake=.23,n=20)
    for side in [-1,1]:
        skin.tube('socket_floor',[polar(a+side*.20,.291,.065),polar(a+side*.24,.348,.043),
                  polar(a+side*.32,.411,.022),polar(a+side*.43,.437,.011)],
                  [.031,.035,.024,.006],[.021,.023,.014,.005],['76465a','9e6476','815963','735260'],
                  finish=1,n=10,guide=(0,0,1))
    # Petal hinges sit below the widest girth; tipping the long leaves uncovers the chamber from above.
    bones[f'valve_{i}']=(polar(a,.226,.094),'socket_floor')

def contour(t):
    # Smooth interpolation of measured circumferential sections. Zero endpoint slope avoids sharp pole creases.
    coords=[(0,.218,.079),(.08,.257,.139),(.23,.313,.233),(.40,.330,.336),(.58,.294,.433),
            (.76,.211,.516),(.90,.115,.561),(1,.021,.575)]
    for k in range(len(coords)-1):
        u,r,z=coords[k]; v,q,h=coords[k+1]
        if t<=v+.00001:
            f=(t-u)/(v-u)
            return (r+(q-r)*f,z+(h-z)*f)
    return coords[-1][1:]

def surface(a,t,across,offset=0):
    rad,z=contour(t)
    w=pi/N*(.995-.027*max(0,2*t-1)**2)
    angle=a+w*across+.067*sin(pi*t)+.032*t
    rad+=.020*(1-across*across)*sin(pi*t)+offset
    z-=.012*across*across*sin(pi*t)
    return polar(angle,rad,z)

for i,a in enumerate(phases):
    bone=f'valve_{i}'
    r=polar(a,1,0)
    skin.skin(bone,1)
    seg=6
    rows=[]
    for j in range(13):
        t=j/12
        exterior=[surface(a,t,-1+2*k/seg) for k in range(seg+1)]
        interior=[surface(a,t,-1+2*k/seg,-.017*(.5+.5*sin(pi*t))) for k in reversed(range(seg+1))]
        rows.append(exterior+interior)
    def lining(j,k):
        if k>seg:return ['66394d','7f495d','986477','8c5269'][min(3,int(4*j/13))]
        if k in (0,seg):return 'b67b87'
        return ['75415b','8a4c70','985d82','ad7997','925e7d'][(j//3)%5]
    skin.rings(rows,lining,outward=(4,seg//2,r))

    # The dorsal plate is a thin shaped lamina which hugs the living valve. Cut it back at the sides
    # to expose purple channels between the five shields, increasing in width as the sac swells.
    rows=[]
    for j in range(11):
        v=j/10
        t=.14+.76*v
        width=(.09+.75*sin(pi*v)**.54)*(1-.24*v)
        row=[]
        for k in range(seg+1):
            x=-1+2*k/seg
            h=.008+.022*(1-x*x)*sin(pi*v)**.58
            row.append(surface(a,t,width*x,h))
        for k in reversed(range(seg+1)):
            row.append(surface(a,t,width*(-1+2*k/seg),.002))
        rows.append(row)
    skin.skin(bone)
    def shell(j,k):
        if k in (0,seg):return BRONZE
        if k>seg:return SHADE
        if k in (1,seg-1):return '626d60'
        return [PETROL,'476d6d','537976','426766'][min(3,(j//3))]
    skin.rings(rows,shell,outward=(4,seg//2,r))
    # Two raised folds line each valve. These sit on the concave side and follow its
    # hinge from sealed to fully parted, where their warm margins frame the dark funnel.
    for side in [-1,1]:
        points=[surface(a,t,side*w,-off) for t,w,off in
                [(.17,.42,.027),(.28,.58,.031),(.42,.64,.034),(.58,.54,.034),(.74,.36,.029),(.84,.18,.026)]]
        skin.tube(bone,points,[.007,.014,.017,.016,.010,.003],
                  [.005,.010,.012,.011,.008,.002],
                  ['784854','985665','ac7178','a56976','965965','80515e'],finish=1,n=10,
                  guide=(0,0,1))
    # A small pale egg-tooth is exposed on the upper surface and turns out with its leaf.
    pts=[surface(a,t,0,.012) for t in (.80,.86,.91,.98)]
    skin.tusk(bone,pts,.022,n=12,flat=.67)

# The pale-pink folds and dark cavity can be seen only between parted valves.
skin.skin('siphon',1)
rows=[]
for r,z in [(.12,.076),(.192,.11),(.178,.163),(.164,.205),(.142,.219),(.117,.201),(.097,.159),(.048,.123),(.004,.107)]:
    rows.append([polar(a,r*(1+.095*cos(5*a)),z+.011*cos(5*a)) for a in [tau*j/40 for j in range(40)]])
skin.rings(rows,lambda i,j:[THROAT,WINE,'824e61','aa737d','b97e88','754552','563440','382632','2c222a'][i])

radius=.546875
scale=radius/max(math.hypot(p[0],p[1]) for p in skin.points)
# Clamp minor undersides of the foot flush with the floor. Every moving surface is above it.
skin.points=[V((p[0]*scale,p[1]*scale,max(0,p[2])*scale)) for p in skin.points]
arm_data=bpy.data.armatures.new('Hatching valves')
arm=bpy.data.objects.new('Lacuna brood pod',arm_data)
scene.collection.objects.link(arm)
arm['nativeRadiusMetres']=radius
bpy.context.view_layer.objects.active=arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(point,parent) in bones.items():
    joint=arm_data.edit_bones.new(name)
    joint.head=point*scale
    joint.tail=joint.head+V((0,.055,0))
    if parent:joint.parent=arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
ob=skin.object('Brood pod')
mat=finish_material()
mat['authoredActorFinish']=True
ob.data.materials.append(mat)
ob.parent=arm
ob.modifiers.new('Hatch rig','ARMATURE').object=arm
arm.animation_data_create()
action=bpy.data.actions.new('brood-hatch')
arm.animation_data.action=action
# Sub-frame 25.2 is exactly 35% elapsed at the default 2400 ms duration. The deck root has no curves.
for frame,swell,opening in [(0,0,0),(25.2,0,0),(35,.26,0),(43,.60,0),(48,.54,0),(54,.87,0),
                            (57,1,0),(60,1,.10),(63,.87,.32),(67,.54,.68),(70,.23,.91),(72,.12,1)]:
    for i,a in enumerate(phases):
        p=arm.pose.bones[f'valve_{i}']
        # The unscaled root bone is the parent of each hinge. Slightly stagger the five petals in mid-opening.
        spread=opening+.06*sin(pi*opening)*sin(2*i+.6)
        axis=V((-sin(a),cos(a),0))
        p.rotation_quaternion=Quaternion(axis,math.radians(45+2*cos(i*2))*spread)
        p.scale=(1+.105*swell,1+.105*swell,1+.095*swell)
        p.location=polar(a,.018*swell*scale,.006*swell*scale)
        for path in ('rotation_quaternion','scale','location'):p.keyframe_insert(path,frame=frame)
    p=arm.pose.bones['siphon']
    p.scale=(1+.18*swell,1+.18*swell,1+.23*swell-.32*opening)
    p.keyframe_insert('scale',frame=frame)
scene.frame_set(0)
dest=HERE/'pod.glb'
bpy.ops.export_scene.gltf(filepath=str(dest),export_yup=True,export_animations=True,
                         export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,
                         export_vertex_color='ACTIVE',export_extras=True,export_def_bones=False,
                         export_copyright='Original mesh, rig, animation and finish: MIT (Containment).')
print('Pod triangles',sum(len(p.vertices)-2 for p in ob.data.polygons),'rest radius',radius)
