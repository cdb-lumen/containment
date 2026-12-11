"""Surface-seated optical housing, pressure markings and shaped visor reflections."""
from studio import *

def practicals(helmet,shell,mid,fwd,left,ink,ochre,steel,ivory):
    rt=helmet.to_3x3()
    def ray(t,elevation):
        r=V((math.cos(t)*math.cos(elevation),math.sin(t)*math.cos(elevation),math.sin(elevation)))
        hit,n,_,_=shell.ray_cast(helmet@(mid+r*.46),rt @ -r,.41)
        if hit is None: return None,None
        return hit+n*.001,n
    matte=mat('Rig | sensor housing','303a3f',.68,.37,.45)
    glass=mat('Rig | sensor exterior','28535a',.58,.17,.13)
    led=mat('Rig | sensor diode','a6e2d9',.12,.19,0,1.9)
    anchor,normal=ray(-1.97,.24)
    if anchor is not None:
        before=set(bpy.data.objects)
        # X looks along the casing, -Y seats on the external cheek. The lamp has its own bezel.
        along=rt @ fwd
        along=(along-normal*normal.dot(along)).normalized()
        up=along.cross(-normal).normalized()
        if up.z<0: up=-up
        basis=Matrix((along,-normal,up)).transposed().to_4x4()
        basis.translation=anchor
        slab('Helmet | comm rail',(0,-.004,0),(.130,.027,.049),ink,.011,.006)
        slab('Helmet | search optic',(.006,-.022,.001),(.113,.034,.033),matte,.010,.005)
        cyl('Optic | focusing collar',(.055,-.023,.001),.019,.026,steel,(0,90,0),24)
        cyl('Optic | lens well',(.070,-.023,.001),.017,.006,ink,(0,90,0),32)
        cyl('Optic | sapphire',(.074,-.023,.001),.013,.003,glass,(0,90,0),32)
        cyl('Optic | emitter',(.076,-.023,.001),.007,.0015,led,(0,90,0),32)
        for i in range(5):
            slab('Optic | cooling rib',(-.036+i*.012,-.038,.002),(.005,.007,.025),steel,.001,.001)
        for x in (-.051,.045):
            cyl('Optic | mount pin',(x,-.021,-.019),.0053,.006,steel,(90,0,0),16)
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects)-before: o.matrix_world=basis @ o.matrix_world
    # Long tapering panel boundaries follow the crown; small scuffs break the printed line.
    for sign in (-1,1):
        for k in (0,1):
            pts=[]
            for j in range(31):
                t=j/30
                az=sign*(2.94-1.70*t)
                el=.45+.46*math.sin(math.pi*t*.9)+k*.027
                p,n=ray(az,el)
                if p is not None: pts.append(p+n*.0005)
            if len(pts)>3:
                cable('Helmet | engraved crown boundary',pts,.0012 if k==0 else .00055,ink,False)
        for j in range(4):
            a=sign*(1.60+j*.07)
            corners=[ray(a+t*sign,.56+e)[0] for t,e in ((0,0),(.043,0),(.058,.096),(.016,.095))]
            if all(p is not None for p in corners): mesh('Helmet | crown tick',corners,[(0,1,2,3)],ochre)
    # Reflection cards borrow the rhythm of grilles in the ship. Only glossy secondary rays see them.
    bright=mat('Rig | off-camera strip','c0e0df',0,.6,0,2.25)
    for i in range(3):
        card=slab('Visor | reflected ship practical',(.98,-.84+.18*i,2.08),(.01,.12,.028),bright,.005,.002,(0,12,22))
        card.visible_camera=False
        card.visible_diffuse=False
        card.visible_shadow=False
        card.visible_transmission=False
        card.visible_volume_scatter=False
