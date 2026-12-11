"""Segmented pressure seal and the emergency practical of lock seventeen."""
from studio import *

def hatch():
    arm=mat('Hatch | blue-black shell','202e32',.67,.43,.48)
    ribs=mat('Hatch | machined jaw','4b595a',.77,.35,.48)
    rubbed=mat('Hatch | deck-scarred alloy','727971',.76,.39,.60)
    rubber=mat('Hatch | double seal','141c20',.12,.73,.45)
    brass=mat('Hatch | witness marks','9e793e',.40,.56,.47)
    cX,cZ=.27,1.52
    def vertex(a,r,depth):
        return (cX+math.cos(a)*r,depth,cZ+math.sin(a)*r*1.13)
    def segment(name,lo,hi,r0,r1,front,back,m):
        pts=[vertex(a,r,y) for y in (front,back) for a,r in ((lo,r0),(hi,r0),(hi,r1),(lo,r1))]
        return mesh(name,pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,bevel=.004)
    for i in range(24):
        lo=math.tau*i/24; hi=math.tau*(i+1)/24
        # The lower right quadrant has sheared away, exposing the inner seal pack.
        lost=15<=i<=23
        segment('Lock | annular pressure seat',lo,hi,1.30,1.47,2.52,2.78,ribs)
        segment('Lock | rear gasket',lo,hi,1.257,1.323,2.70,2.83,rubber)
        if not lost:
            segment('Lock | segmented jaw',lo+.004,hi-.004,1.197,1.416,2.405,2.596,arm)
            segment('Lock | jaw wear line',lo+.011,hi-.011,1.193,1.217,2.398,2.499,rubbed)
            a=(lo+hi)/2
            x,y,z=vertex(a,1.374,2.394)
            cyl('Lock | lug pin',(x,y,z),.019,.016,ribs,(90,0,0),12)
            if i%3==0:
                segment('Lock | alignment mark',lo+.10,lo+.122,1.23,1.32,2.398,2.407,brass)
    # A bent, exposed pneumatic ram and a cut electrical loom follow the left edge.
    cable('Hatch | hydraulic feed',[(-.91,2.28,.13),(-.98,2.23,.71),(-.99,2.17,1.19),(-1.07,2.31,1.61),(-1.03,2.35,2.28)],.038,rubber)
    for i in range(4):
        z=.45+.377*i
        cyl('Hatch | line coupling',(-.98,2.21,z),.049,.081,ribs,(-12,0,0),16)
    # Segmented overhead emergency lamp. The housing and its guards interrupt the bright bar.
    lamp=mat('Lock | diffused warning lens','ff9c54',.05,.34,0,3.8)
    slab('Lock | emergency housing',(-.39,3.37,2.66),(.38,.17,.16),rubber,.04,.021,(0,-13,0))
    slab('Lock | emergency diffusing lens',(-.39,3.266,2.665),(.29,.034,.076),lamp,.018,.009,(0,-13,0))
    for k in (-1,0,1):
        slab('Lock | lens guard',(-.39+.079*k,3.24,2.668+.017*k),(.012,.046,.078),ribs,0,.002,(0,-13,0))
    # Motivate diagonal shafts from a partially open vent in the pressure chamber.
    source=(.95,4.28,3.15); toward=(-.26,1.21,.29)
    light=bpy.data.lights.new('Breach | slit shaft','SPOT')
    light.energy=520
    light.color=rgb('ffd69a')
    light.spot_size=math.radians(42)
    light.spot_blend=.52
    light.shadow_soft_size=.092
    o=bpy.data.objects.new(light.name,light)
    bpy.context.collection.objects.link(o)
    o.location=source
    o.rotation_euler=(V(toward)-o.location).to_track_quat('-Z','Y').to_euler()
    for i in range(6):
        slab('Hatch | shadow grille',(.05+i*.22,3.58,2.69),(.103,.57,.046),arm,.008,.003,(0,17,-23))

def foreground_shutter():
    # A second, closer leaf masks the menu zone. Its high and low sill are visible outside the type.
    skin=mat('Near shutter | graphite','202b31',.52,.62,.48)
    rubber=mat('Near shutter | gasket','141f23',.1,.68,.32)
    edge=mat('Near shutter | worn facet','4b585b',.73,.42,.55)
    pts=[(-6,-.6),(-.39,-.6),(-.28,.27),(-.39,.69),(-.27,1.10),(-.30,1.64),(-.36,1.89),(-.27,2.38),(-.41,3.17),(-6,3.80)]
    slab1=prism('Near shutter | half closed',pts,.15,(0,.07,0),skin,.022,(90,0,0))
    for j in range(1,len(pts)-2):
        a,b=pts[j],pts[j+1]
        profile=[(a[0]-.012,a[1]),(a[0]+.018,a[1]),(b[0]+.018,b[1]),(b[0]-.012,b[1])]
        prism('Near shutter | sealing face',profile,.055,(0,-.021,0),rubber,.004,(90,0,0))
    for z in (.52,2.29):
        slab('Near shutter | pressed seam',(-2.39,-.014,z),(3.86,.015,.008),rubber,0,.001)
    for x in (-1.36,-.46):
        slab('Near shutter | punched seam',(x,-.014,1.65),(.010,.008,2.11),rubber,0,0)
    stamp('Near shutter | inspection stencil','P   /   17',(-1.26,-.021,2.106),.082,edge,(90,0,0))
    for x in (-.96,-.89,-.82):
        slab('Near shutter | chipped upper index',(x,-.024,2.099),(.028,.004,.094),edge,0,.001,(0,23,0))
    # A close cable falls across the lower far-left corner, then disappears off-frame.
    cable('Near shutter | dark foreground line',[(-2.15,-1.27,1.02),(-1.51,-1.30,1.12),(-.97,-1.13,.77),(-.72,-.98,.65)],.052,rubber)

def vapour():
    fog=bpy.data.materials.new('Atmosphere | leaking coolant')
    fog.use_nodes=True
    nt=fog.node_tree
    nt.nodes.clear()
    output=nt.nodes.new('ShaderNodeOutputMaterial')
    scatter=nt.nodes.new('ShaderNodeVolumeScatter')
    scatter.inputs['Color'].default_value=(*rgb('a9d2d0'),1)
    scatter.inputs['Anisotropy'].default_value=.21
    tc=nt.nodes.new('ShaderNodeTexCoord')
    sph=nt.nodes.new('ShaderNodeVectorMath')
    sph.operation='DISTANCE'
    nt.links.new(tc.outputs['Generated'],sph.inputs[0])
    sph.inputs[1].default_value=(.5,.5,.5)
    edge=nt.nodes.new('ShaderNodeMapRange')
    edge.inputs['From Min'].default_value=.10
    edge.inputs['From Max'].default_value=.52
    edge.inputs['To Min'].default_value=.89
    edge.inputs['To Max'].default_value=0
    nt.links.new(sph.outputs['Value'],edge.inputs[0])
    tex=nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value=4.6
    tex.inputs['Detail'].default_value=3.1
    tex.inputs['Distortion'].default_value=.49
    nt.links.new(tc.outputs['Generated'],tex.inputs['Vector'])
    ramp=nt.nodes.new('ShaderNodeMapRange')
    ramp.inputs['From Min'].default_value=.39
    ramp.inputs['From Max'].default_value=.66
    ramp.inputs['To Min'].default_value=0
    ramp.inputs['To Max'].default_value=.70
    nt.links.new(tex.outputs['Fac'],ramp.inputs[0])
    mult=nt.nodes.new('ShaderNodeMath')
    mult.operation='MULTIPLY'
    nt.links.new(ramp.outputs[0],mult.inputs[0])
    nt.links.new(edge.outputs[0],mult.inputs[1])
    nt.links.new(mult.outputs[0],scatter.inputs['Density'])
    nt.links.new(scatter.outputs[0],output.inputs['Volume'])
    slab('Cold vapour | deck',(.13,1.32,.56),(2.21,.66,.57),fog,0,0,(0,-12,13))
    slab('Cold vapour | split seam',(-.34,2.03,1.34),(.56,.61,1.85),fog,0,0,(0,-12,3))

def deep_gallery():
    cold=mat('Tunnel | unlit infrastructure','293e46',.52,.46,.54)
    oxide=mat('Tunnel | worn brackets','586060',.67,.43,.45)
    dark=mat('Tunnel | anodised channels','15272e',.42,.51,.48)
    light=mat('Tunnel | cold practical','a1d6e0',.18,.34,0,2.7)
    for i in range(3):
        y=4.3+i*1.14
        for sign in (-1,1):
            x=.24+sign*1.02
            profile=[(0,0),(.068,0),(.068,1.96),(-.26*sign,2.28),(-.32*sign,2.25),(0,1.925)]
            prism('Tunnel | swaged side frame',profile,.095,(x,y,0),cold,.008,(90,0,0))
        slab('Tunnel | overhead access plate',(.28,y,2.66),(1.72,.42,.056),dark,.05,.009)
        slab('Tunnel | slit in soffit',(.81,y-.217,2.629),(.33,.034,.013),light,.004,.002)
    for z in (.58,.67,.91):
        cable('Tunnel | line to compressor',[(1.18,3.21,z),(1.18,4.13,z),(1.30,4.61,z+.07),(1.28,7.44,z+.07)],.022,cold)
    for i in range(3):
        y=5.1+.41*i
        slab('Tunnel | valve bracket',(1.18,y,.74),(.11,.044,.46),oxide,.011,.004)
    # Back-wall mullions break the light well into long, soft vertical silhouettes.
    for i in range(7):
        x=-.77+i*.292
        slab('Tunnel | distant louver',(x,7.16,1.54),(.067,.18,2.84),cold,.009,.006,(0,-13,0))
    dim=mat('Tunnel | distant diffuser','92bbc3',.18,.39,0,.68)
    for j in range(3):
        slab('Tunnel | interrupted back lamp',(.63+j*.075,7.69,1.99),(.043,.027,.61-j*.066),dim,.007,.003,(0,-13,0))

def approach():
    steel=mat('Approach | bruised deck','374747',.69,.41,.61)
    chipped=mat('Approach | rubbed checks','8b7e5d',.54,.50,.55)
    dark=mat('Approach | channels','1a292d',.63,.43,.45)
    # A buckled walkplate runs into the lifted gallery deck. The lead paw sits on its crest.
    width=1.28
    ys=[(1.46,0),(1.96,.102),(2.49,.222),(3.10,.349),(3.68,.37),(6.92,.37)]
    verts=[(x,y,z) for y,z in ys for x in (-width,width)]
    ramp=mesh('Lock | buckled approach',verts,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(ys)-1)],steel)
    mod=ramp.modifiers.new('Plating thickness','SOLIDIFY');mod.thickness=.045
    for i in range(19):
        y=1.60+i*.20
        z=min(.37,max(0,(y-1.46)*.213))
        for x in (-.88,.89):
            slab('Deck | grip cleat',(x,y,z+.004),(.37,.021,.014),dark,.008,.003,(10,0,0))
        if i%3==0:
            slab('Deck | stamped tread',(.08,y,z+.004),(.56,.017,.007),chipped,0,.001,(9,0,0))
