"""Shot-specific posing, set construction and light rig."""
import random
from studio import *
from bpy_extras.object_utils import world_to_camera_view

def setup_shot(s, variant, stage):
    # Block the same second at three lens heights. Eye coordinates use a lower-left origin.
    z, lens, cy, roll, hero_x, hero_y, yaw, eye, weight = {
        'low': (1.34, 36, -3.08, -1.5, 1.07, .47, 134, (.522,.61), 1.72),
        'eye': (1.54, 39, -3.34, 1.4, 1.03, .44, 140, (.51,.625), 1.66),
        'high': (1.78, 42, -3.66, 3.4, 1.04, .50, 149, (.503,.58), 1.72),
    }[variant]
    s['camera'].update({'from':(-.05,cy,z),'at':(.07,0,1.49),'lens':lens,'roll':roll,'fstop':16})
    s['hero'].update(loc=(hero_x,hero_y,0),yaw=yaw)
    s['brood']=[
        dict(file='brute',mesh='k11-brute-base',pose='attack',frame=.67,loc=(.02,.74,.045),
             yaw=-29,height=weight,emission=2.7,windup=True,eye=eye,reach=True),
        dict(file='dretch',mesh='k11-crawler-base',pose='attack',frame=.32,loc=(.34,2.14,.18),
             yaw=-56,height=.51,anchor=(.58,.13),ground=.155),
        dict(file='basilisk',mesh='k11-stalker-base',pose='attack',frame=.47,loc=(0,2.33,2.30),
             yaw=-43,height=.218,anchor=(.40,.84),wall=True),
        dict(file='marauder',mesh='k11-spitter-base',pose='attack',frame=.51,loc=(.49,2.98,.24),
             yaw=-70,height=.43,anchor=(.648,.19),ground=.32),
        dict(file='dragoon',mesh='k11-carrier-base',pose='attack',frame=.34,loc=(.75,4.35,.37),
             yaw=-71,height=.67,anchor=(.654,.345),ground=.37),
    ]

    if stage != 'previz':
        s['hero'].update(loc=(1.051,.52,0),yaw=149, cant=5, pumpDrop=.123)
        s['brood'][0]['eye']=(.499,.553)
        s['brood'][0]['strike']=True
        s['brood'][1].update(anchor=(.542,.15),ground=.182, height=.54)
        s['brood'][2]['polish']=True

def lunge_pose(group,obj,desc):
    arm=next(m.object for m in obj.modifiers if m.type=='ARMATURE')
    mw=arm.matrix_world.copy()
    yaw=Matrix.Rotation(group.rotation_euler.z,3,'Z')
    def turn(bone,degrees,ax):
        pb=arm.pose.bones[bone]
        world=mw @ pb.matrix
        pos=world.translation
        pb.matrix=mw.inverted() @ Matrix.Translation(pos) @ Matrix.Rotation(math.radians(degrees),4,yaw @ V(ax)) @ Matrix.Translation(-pos) @ world
        bpy.context.view_layer.update()
    turn('neck',6,(0,1,0))
    if desc.get('strike'):
        turn('neck',8,(0,0,1))
    turn('head',-11,(0,0,1))
    turn('jaw',-11,(0,0,1))
    turn('jaw',19,(0,1,0))
    if desc.get('reach'):
        turn('shoulder.l',-41,(0,1,0))
        turn('shoulder.l',-13,(0,0,1))
        turn('forearm.l',-11,(0,1,0))
        if desc.get('strike'):
            turn('shoulder.l',-12,(0,0,1))
            turn('forearm.l',-9,(0,0,1))
            turn('shoulder.l',-8,(0,1,0))
        # Straighten the splayed hand toward the camera about the true sculpted wrist.
        from carving import sculpt_frames
        frames=sculpt_frames(obj)
        bind_wrist=V((1.65,2.91,1.24))
        wrist=frames['forearm.l'] @ bind_wrist
        hand=frames['claw.l']
        current=(hand.to_3x3() @ V((1,0,-.17))).normalized()
        desired=V((.19,-.94,-.12) if desc.get('strike') else (.47,-.86,-.18)).normalized()
        tx=Matrix.Translation(wrist) @ current.rotation_difference(desired).to_matrix().to_4x4() @ Matrix.Translation(-(hand @ bind_wrist))
        pb=arm.pose.bones['claw.l']
        pb.matrix=mw.inverted() @ tx @ mw @ pb.matrix
        bpy.context.view_layer.update()
        turn('shoulder.r',-6,(0,1,0))
        return
    turn('shoulder.r',-42,(0,1,0))
    turn('forearm.r',-16,(0,1,0))
    turn('claw.r',14,(0,1,0))
    turn('shoulder.l',17,(0,1,0))
    turn('shoulder.l',-19,(0,0,1))

def place_cast(scene,cam,pieces,group,desc,at_frame):
    bpy.context.view_layer.update()
    if 'eye' in desc:
        ref=V(group['eye'])
        dest=desc['eye']
    else:
        body=next(o for o in pieces if o.name.startswith('Frozen '))
        lo,hi=archive.evaluated_bbox([body])
        ref=(lo+hi)*.5
        dest=desc['anchor']
    depth=-(cam.matrix_world.inverted() @ ref).z
    target=at_frame(*dest,depth)
    turn=Matrix.Rotation(math.radians(desc.get('roll',0)),4,'Y')
    tx=Matrix.Translation(target) @ turn @ Matrix.Translation(-ref)
    if 'ground' in desc:
        target.z=desc['ground']+(hi.z-lo.z)*.5
        tx=Matrix.Translation(target-ref)
    if desc.get('wall'):
        body=next(o for o in pieces if o.name.startswith('Frozen '))
        # Front claws and the rear leg pair press into the near shutter.
        # Its sloped edge allows the head to hang against the luminous opening.
        normal=V((0,1,0))
        turn=Matrix.Rotation(math.radians(90),4,'X') @ Matrix.Rotation(math.radians(-18),4,'Z')
        target=V((-.30,-.030,2.068 if desc.get('polish') else 2.045))
        extremum=max(normal.dot(turn @ (body.matrix_world @ v.co-ref)) for v in body.data.vertices)
        tx=Matrix.Translation(target-normal*extremum) @ turn @ Matrix.Translation(-ref)
    for o in pieces: o.matrix_world=tx @ o.matrix_world
    print('Cast',desc['file'],list(ref),list(target),flush=True)

def set_lighting(scene,cam,at_frame,stage):
    area('Breach | cold crown',(.38,3.54,3.0),(0,1.30,1.12),340,1.20,'82d9e8',.52)
    area('Breach | return',(-.43,-1.30,2.28),(.11,1.2,1.32),45,1.12,'accad0',.6)
    area('Lamp | face and chest',(1.72,-.83,2.44),(.82,-.07,1.52),82,.61,'ffc88a',.58)
    area('Lamp | reflected deck',(.85,.44,.55),(.12,1.21,.95),21,.77,'fb955b',.4)
    area('Breach | hero rim',(1.38,.67,2.28),(.89,-.27,1.53),119,.69,'75d8ea',.36)
    area('Gallery | deep',(.44,5.25,2.65),(-.07,2.28,.9),180,1.5,'76dce7',.56)

    if stage=='previz':
        return
    # The torn lip blocks part of this source. Louvers break a single beam into fingers.
    spot=bpy.data.objects['Breach | slit shaft']
    spot.location=(.82,3.84,3.03)
    spot.rotation_euler=(V((-.20,-.35,.49))-spot.location).to_track_quat('-Z','Y').to_euler()
    spot.data.energy=360
    spot.data.spot_size=math.radians(49)
    spot.data.spot_blend=.28
    spot.data.shadow_soft_size=.046
    area('Breach | back through tear',(-.48,1.99,2.51),(.17,.58,1.55),102,.97,'a4e7ef',.22)
    area('Gallery | face bounce',(.71,-.55,1.95),(.0,1.22,1.44),28,.96,'f8c48a',.6)
    area('Breach | hatch spill',(-.15,.22,2.51),(-.39,-.10,2.14),9,.37,'b4e8e8',.34)
    # Rake from the tear. Its narrow strip reflects across the crown, jaw and knuckles.
    strip=area('Breach | torn edge strip',(-.48,1.03,2.13),(.11,.39,1.51),112,.60,'82ddff',.10)
    strip.data.spread=math.radians(65)
    area('Lamp | hot glass return',(1.58,-.50,2.24),(.08,.47,1.46),50,.53,'ff9c5e',.32)
    area('Lamp | low return from sill',(.83,.0,.61),(.27,.75,1.36),13,.40,'ffb370',.19)
    area('Breach | deck rake',(.24,2.88,1.22),(.47,2.15,.42),32,.66,'94e4fb',.21)
    # Keep the top of the aperture quieter than the marine's lit ceramic.
    bpy.data.lights['Breach | cold crown'].energy=170
    bpy.data.lights['Lamp | face and chest'].energy=103
    bpy.data.lights['Lamp | face and chest'].color=rgb('ffbd83')
    bpy.data.objects['Lamp | face and chest'].location=(1.67,-.51,2.38)
    bpy.data.objects['Lamp | face and chest'].rotation_euler=(V((1.10,.24,1.57))-bpy.data.objects['Lamp | face and chest'].location).to_track_quat('-Z','Y').to_euler()
    bpy.data.lights['Breach | return'].energy=28
    bpy.data.lights['Gallery | deep'].energy=105
    for o in scene.objects:
        if o.name.startswith(('Tunnel | interrupted back lamp','Tunnel | slit in soffit')) or (
                o.name.startswith('Tunnel | distant louver') and -.55<o.location.x<.94):
            o.hide_render=True
    air=bpy.data.materials['Atmosphere | suspended vapour'].node_tree
    density=next(n for n in air.nodes if n.type=='MAP_RANGE')
    density.inputs['To Max'].default_value=.103
    service_leaf(scene,cam,at_frame)

def service_leaf(scene,cam,at_frame):
    # Embossed frame, inspection grille and line clamps on the camera side of the leaf.
    # The large unlettered panel is intentionally near-black throughout its centre.
    before=set(bpy.data.objects)
    skin=mat('Service leaf | gunmetal enamel','182529',.54,.56,.27)
    lip=mat('Service leaf | machined edge','39484a',.67,.43,.24)
    recess=mat('Service leaf | recessed channel','080f13',.24,.72,.24)
    line=mat('Service leaf | braided line','151d21',.31,.53,.45)
    seam=bpy.data.materials['Near shutter | graphite']
    p=seam.node_tree.nodes.get('Principled BSDF')
    for link in list(p.inputs['Normal'].links):seam.node_tree.links.remove(link)
    def face(name,outline,y,depth,material):
        return prism(name,outline,depth,(0,y,0),material,.003,(90,0,0))
    def ring(name,contour,y,m,rad):
        cable(name,[(x,y,z) for x,z in contour+[contour[0]]],rad,m,False)
    panel=[(-1.90,.84),(-1.71,.70),(-.75,.70),(-.58,.92),(-.58,1.89),(-.78,2.11),(-1.86,2.11)]
    face('Inspection bay | rolled skin',panel,-.10,.055,skin)
    ring('Inspection bay | welded reveal',panel,-.128,lip,.008)
    for x,z in ((-.62,1.84),(-.67,.91),(-1.36,.74),(-.81,2.07),(-1.36,2.06)):
        cyl('Flush captive stud',(x,-.134,z),.014,.011,lip,(90,0,0),14,.001)
        cyl('Hex recess',(x,-.141,z),.006,.002,recess,(90,0,0),6,0)
    face('Return air | recess',[(-1.47,1.91),(-.89,1.91),(-.82,1.98),(-.86,2.065),(-1.47,2.065)],-.137,.024,recess)
    for j in range(13):
        slab('Return air | angled louver',(-1.42+j*.043,-.156,1.986),(.019,.037,.119),lip,.003,.002,(0,-15,0))
    for j in range(2):
        pts=[(-1.48-j*.054,-.18,2.69),(-1.39-j*.05,-.21,2.27),(-1.16-j*.057,-.22,2.155),
             (-.905-j*.036,-.207,2.14),(-.638-j*.033,-.18,1.963),(-.52-j*.018,-.141,1.75)]
        cable('Service return | paired hose',pts,.012+j*.006,line)
    for x,z in ((-1.42,2.40),(-1.11,2.153),(-.68,1.993)):
        slab('Service return | saddle',(x,-.222,z),(.066,.055,.036),lip,.005,.003,(0,19,0))
    for x,z in ((-1.12,.97),(-1.0,.97),(-.88,.97)):
        slab('Inspection bay | stamped rib',(x,-.134,z),(.033,.023,.24),skin,.009,.006,(0,-36,0))
    for o in set(bpy.data.objects)-before:o['plate']='background'
    area('Maintenance | dim return',(-1.56,-.44,2.20),(-1.02,-.10,1.94),1.5,.38,'79919b',.18)

def refine(scene,cam,at_frame):
    from finish_stage import material_finish, reflection
    material_finish(scene)
    reflection(scene,cam,at_frame,ROOT/'artifacts/nextgen/aaa-art/title-aaa/a2-lunge/work')
    cam.data.dof.focus_distance=3.63
    cam.data.dof.aperture_fstop=10


def atmosphere(scene,cam,at_frame):
    from incident import curtain
    curtain(scene,cam,at_frame)

