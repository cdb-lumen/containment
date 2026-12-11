"""Caught arc spall, hanging air and the last of the damaged umbilical."""
import math
import random
from studio import *

def curtain(scene,cam,frame):
    rng=random.Random(71393)
    graphite=mat('Arc station | ceramic crimp','303638',.42,.52,.33)
    copper=mat('Arc station | torn conductor','945931',.68,.37,.45)
    hot=mat('Arc station | exposed current','ffbf64',.08,.33,0,9.5)
    orange=mat('Arc station | cooling metal','ff851d',.12,.4,0,4.7)
    red=mat('Arc station | dark scale','c2511a',.20,.46,0,1.25)
    cold=mat('Arc station | backlit dust','aac8c9',.04,.7,0,.49)
    root=frame(.652,.934,5.24)
    tip=frame(.612,.808,5.06)
    cable('Ruptured bus | fire sleeve',[root+V((.15,0,.18)),root,root.lerp(tip,.40)+V((.045,0,0)),tip],.043,graphite)
    for i in range(7):
        a=math.tau*i/7
        vec=V((math.cos(a),math.sin(a),-.4))
        end=tip+vec*rng.uniform(.028,.073)-V((0,0,.035))
        cable('Ruptured bus | splayed copper',[tip+.016*vec,tip+.025*vec+V((0,0,-.013)),end],.0042,copper)
        if i%2==0:cable('Ruptured bus | incandescent fault',[end,end+vec*.007],.0035,hot)
    area('Arc station | scorched door return',tip+V((0,-.06,-.05)),tip,5.4,.11,'ff994a',.51)
    # Different particles follow ballistic arcs from a common frayed conductor.
    # Streak length follows velocity during a very short exposure.
    grav=V((0,0,-5.7))
    for i in range(81):
        age=rng.uniform(.015,.77)**1.17
        velocity=V((rng.gauss(-.39,.33),rng.gauss(-.32,.19),rng.gauss(-.21,.26)))
        p=tip+velocity*age+grav*(age*age*.5)
        trail=(velocity+grav*age)*rng.uniform(.005,.021)
        rad=rng.uniform(.0009,.0028)*(1.23 if i%8==0 else 1)
        m=hot if i%6==0 else red if i%3==0 else orange
        cable('Arc spall | falling filament',[p,p+trail],rad,m,False)
    # Camera-side flakes have individually defocused edges. Keep the menu field clear.
    for i in range(40):
        u=rng.uniform(.385,1.03)
        v=rng.uniform(-.05,1.04)
        if .69<u<.94 and .49<v<.88: continue
        close=i%5==0
        depth=rng.uniform(.86,1.55) if close else rng.uniform(2.08,4.44)
        p=frame(u,v,depth)
        length=rng.uniform(.002,.010)*(1.3 if close else 1)
        o=mesh('Escaped scale | mote',[(-length,0,-length*.14),(length*.63,0,-length*.24),(length,0,length*.18),(-length*.43,0,length*.36)],[(0,1,2,3)],red if i%6==0 else cold,p,rot=(0,rng.uniform(-65,75),0))
        o['plate']='foreground' if depth<2.8 else 'background'
    # Three flecks have escaped the fault curtain toward the lens. One hot
    # edge survives on each piece; their camera-distance blur is optical.
    for u,v,depth,dx,dz in ((.708,.24,1.52,-.0031,-.0056),
                           (.647,.13,1.78,-.0017,-.0037),(.935,.41,1.25,.0009,-.0026)):
        origin=frame(u,v,depth)
        flake=mesh('Escaped scale | copper flake',[(0,0,0),(dx,.0002,dz*.65),
            (dx*.7,.0004,dz),(dx*.27,0,dz*.69)],[(0,1,2,3)],red,origin)
        flake['plate']='foreground'
        edge=cable('Escaped scale | live edge',[origin,origin+V((dx*.63,0,dz*.40))],.00052,orange,False)
        edge['plate']='foreground'
    # Buckled rail has a wrapped terminal and two identification bands.
    p0=frame(.897,.032,1.65)
    p1=frame(.974,.08,1.65)
    tangent=(p1-p0).normalized()
    steel=mat('Rail | oil-black coupling','364648',.67,.39,.45)
    brass=mat('Rail | rubbed witness stripe','886640',.57,.48,.61)
    for i,offset in enumerate((-.031,-.018,.027,.039)):
        o=cyl('Rail | swaged ferrule',p0.lerp(p1,.56)+tangent*offset,.046 if i in (0,3) else .049,.011 if i in (0,3) else .016,steel if i in (0,3) else brass,sides=28,bevel=.0018)
        o.rotation_euler=tangent.to_track_quat('Z','Y').to_euler()
        o['plate']='foreground'
    area('Rail | glancing practical',frame(.97,.14,1.41),p0.lerp(p1,.6),2.1,.24,'dcac77',.12)
    # A strip source shines through a small bank of real light blockers into the breach volume.
    location=V((.69,3.01,2.92))
    aim=V((-.48,.84,1.10))
    beam=bpy.data.lights.new('Breach | rake through louvers','SPOT')
    beam.color=rgb('b0e8ee')
    beam.energy=470
    beam.spot_size=math.radians(33)
    beam.spot_blend=.23
    beam.shadow_soft_size=.024
    o=bpy.data.objects.new(beam.name,beam)
    scene.collection.objects.link(o)
    o.location=location
    rotation=(aim-location).to_track_quat('-Z','Y')
    o.rotation_euler=rotation.to_euler()
    for j in range(-3,4):
        b=slab('Breach | shadow vane',location+rotation @ V((j*.049,0,-.44)),(.026,.38,.035),graphite,.003,.001)
        b.rotation_euler=rotation.to_euler()
        b.visible_camera=False
    for o in scene.objects:
        if 'plate' not in o and o.type in ('MESH','CURVE') and o.visible_camera:
            o['plate']='background'
