"""Close-up caste detail in the original heavy sculpt's bind coordinates."""
import math
from mathutils import Vector as V, Matrix
from studio import *

def sculpt_frames(obj):
    arm=next(mod.object for mod in obj.modifiers if mod.type=='ARMATURE')
    bind=arm.matrix_world.inverted() @ obj.matrix_world @ Matrix.Rotation(math.pi/2,4,'X')
    return {b.name:arm.matrix_world @ b.matrix @ b.bone.matrix_local.inverted() @ bind for b in arm.pose.bones}

def rib(name,pts,widths,depths,material,direction=(0,1,0),faces=10):
    pts=list(map(V,pts))
    verts=[]
    ids=[]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        u=V(direction)-d*d.dot(V(direction))
        if u.length<.05: u=d.orthogonal()
        u.normalize()
        v=d.cross(u)
        for j in range(faces):
            a=math.tau*j/faces
            verts.append(p+u*widths[i]*math.cos(a)+v*depths[i]*math.sin(a))
    for k in range(len(pts)-1):
        for j in range(faces):
            a=k*faces+j
            b=k*faces+(j+1)%faces
            ids.append((a,b,b+faces,a+faces))
    ids.extend([tuple(reversed(range(faces))),tuple(range((len(pts)-1)*faces,len(pts)*faces))])
    o=mesh(name,verts,ids,material)
    for p in o.data.polygons: p.use_smooth=True
    return o

def caste_detail(obj,ev):
    from mathutils.bvhtree import BVHTree
    frames=sculpt_frames(obj)
    coords=[ev.matrix_world @ v.co for v in ev.data.vertices]
    bone_name=[obj.vertex_groups[max(v.groups,key=lambda g:g.weight).group].name if v.groups else '' for v in obj.data.vertices]
    surfaces={}
    for part in ('head','jaw','shoulder.l','shoulder.r','chest','tail'):
        polygons=[tuple(p.vertices) for p in obj.data.polygons if bone_name[p.vertices[0]]==part]
        if polygons: surfaces[part]=BVHTree.FromPolygons(coords,polygons)

    if not {'head','jaw','chest','shoulder.l','shoulder.r'}<=frames.keys():
        raise ValueError(f'Incomplete Brute bind-space frames {list(frames)}')
    horn=mat('Brood | striated keratin','aa967e',.12,.42,.55)
    cortex=mat('Brood | crown growth','344f4d',.29,.34,.65)
    under=mat('Brood | plate margin','20292c',.19,.47,.45)
    rim=mat('Brood | abraded mineral','998568',.35,.43,.55)
    tooth=mat('Brood | inner dental arcade','dbbca3',.10,.33,.32)
    spit=mat('Brood | palatal film','857f75',.27,.20,.2)
    iris=mat('Brood | compound amber eye','ff972a',.1,.2,0,3.8)
    def grow(bone,name,pts,w,d,m,across=(0,1,0),n=10):
        o=rib(name,pts,w,d,m,across,n)
        o.matrix_world=frames[bone]
        return o
    def blade(bone,name,root,axis,l,w,d,m):
        p,v=V(root),V(axis).normalized()
        attached=not name.startswith('Maw')
        if attached and bone in surfaces:
            world=frames[bone]
            # Bake the root into the outside surface of the same moving anatomical part.
            base=world @ p
            direction=(world.to_3x3() @ v).normalized()
            dist=world.to_scale().length/1.73
            hit,n,_,_=surfaces[bone].ray_cast(base+direction*dist*.85,-direction,dist*1.63)
            if hit is None: hit,n,_,_=surfaces[bone].find_nearest(base,dist*1.23)
            if hit is None: return
            p=world.inverted() @ (hit-n*dist*max(w,d)*.58)
        bow=V((-.30,0,.07))*l
        steps=(0,.13,.36,.61,.85,1)
        pts=[p+v*l*t+bow*t*t for t in steps]
        base=[.87,1,.78,.49,.21,.012]
        o=grow(bone,name,pts,[w*f for f in base],[d*f for f in base],m,n=9)
        o.data.materials.append(under)
        o.data.materials.append(cortex)
        for p in o.data.polygons:
            if p.index<9 and not attached: p.material_index=1
            elif 9<=p.index<18 and p.index%9<5: p.material_index=2
        return o
    def plate(bone,name,center,forward,radial,length,width,lift):
        # A low plate is built directly on the posed shell. Its first ring enters
        # the underlying skin and its nested growth rim appears only on the outside.
        m=frames[bone]
        C=m @ V(center)
        u=(m.to_3x3() @ V(forward)).normalized()
        n=(m.to_3x3() @ V(radial)).normalized()
        n=(n-u*n.dot(u)).normalized()
        v=n.cross(u).normalized()
        scale=m.to_scale().length/1.73
        outline=[(-1,-.33),(-.89,-.77),(-.47,-.98),(.12,-.87),(.58,-.68),(.84,-.30),
                 (1.15,-.08),(.87,.18),(.67,.51),(.23,.88),(-.36,.98),(-.84,.69),(-1,.30)]
        verts=[]; polygons=[]; material_ids=[]
        sections=((1.0,-.04),(1.015,.009),(.968,.031),(.90,.061),(.82,.071),(.49,.116),(.052,.15))
        for ring,h in sections:
            for x,y in outline:
                nominal=C+u*x*length*scale*ring+v*y*width*scale*ring
                q,n0,_,_=surfaces[bone].ray_cast(nominal+n*1.1*scale,-n,2.4*scale)
                if q is None:
                    q,n0,_,_=surfaces[bone].find_nearest(nominal,scale*1.5)
                if q is None: return
                verts.append(q+n0*(h*lift*scale))
        count=len(outline)
        for k in range(len(sections)-1):
            for j in range(count):
                a=k*count+j;b=k*count+(j+1)%count
                polygons.append((a,b,b+count,a+count))
                material_ids.append(1 if k==0 else 2 if k==1 and j in (3,4,5,6,7,8) else 0)
        polygons.append(tuple(range(len(verts)-count,len(verts))));material_ids.append(0)
        obj=mesh(name,verts,polygons,cortex)
        obj.data.materials.append(under);obj.data.materials.append(rim)
        for f,idx in zip(obj.data.polygons,material_ids):
            f.material_index=idx;f.use_smooth=True
    for sign,side in ((-1,'r'),(1,'l')):
        bone='shoulder.'+side
        fore=V((1.69,sign*.20,-1.59)).normalized()
        start,end=V((-.04,sign*2.71,2.83)),V((1.65,sign*2.91,1.24))
        for j,t in enumerate((.33,.57,.79)):
            pos=start.lerp(end,t)+V((.04,sign*.54,.30))
            plate(bone,'Club | overlapping scute',pos,fore,(.36,sign*.81,.60),.47,.36-.035*j,1.02)
        for j in range(2):
            pos=(.18-.53*j,sign*2.04,4.72)
            plate(bone,'Shoulder | outer mantle scute',pos,(-1,sign*.06,.03),(-.22,sign*.6,1),.59,.48,1.20)
        plate('head','Orbital | cheek shield',(1.98,sign*.78,4.61),(.89,sign*.09,-.24),(-.03,sign*.8,.51),.52,.25,.92)
        # Double row of recessed palate teeth. Roots sit inside the primary gum arc.
        for i in range(7):
            t=i/6
            dx=.01+.77*t
            y=(.81-.58*t**1.7)*.78
            for b,dz,sgn in [('head',.24,-1)]:
                p=V((2.28+dx,sign*y*.83,4.09+dz*1.24))
                l=.19+.13*math.sin(math.pi*t)
                blade(b,'Maw | inner tooth',p,(-.11,-sign*.04,sgn),l,.057,.044,tooth)
        a=frames['head'] @ V((2.75,sign*.62,4.22))
        b=frames['jaw'] @ V((2.79,sign*.60,3.60))
        mid=a.lerp(b,.6)+V((0,0,-.015))
        rib('Maw | stretched film',[a,a.lerp(mid,.5),mid,b],[.0035,.0011,.0013,.003],[.0029,.0009,.001,.002],spit,faces=6)
    # Overlapping platelets continue the existing central spine; the common Brute has no Warden chimneys.
    for i,(x,z) in enumerate([(-2.40,3.78),(-1.90,4.08),(-1.37,4.47),(-.75,4.87),(-.13,5.17),(.48,5.22),(.97,4.98)]):
        bone='tail' if i<3 else 'chest'
        for s in (-1,1):
            blade(bone,'Mantle | raised keels',(x,s*.31,z-.09),(-.91,s*.19,.68),
                  .48+.20*math.sin(i*math.pi/6),.17,.145,cortex)
    # Fine sheared growth lines drape onto the actual compound surfaces.
    pale=mat('Brood | weathered green scale','58736b',.29,.40,.55)
    crease=mat('Brood | dark chitin suture','223833',.22,.49,.52)
    def drape(bone,coords,direction,lift=.0018):
        m=frames[bone]; r=(m.to_3x3() @ V(direction)).normalized()
        out=[]
        for q in coords:
            w=m @ V(q)
            p,n,_,_=surfaces[bone].ray_cast(w+r*.47,-r,.97)
            if p is not None: out.append(p+n*lift)
        return out
    for s,side in ((-1,'r'),(1,'l')):
        bn='shoulder.'+side
        for j in range(7):
            t=.11+j*.105
            x=-.04+1.69*t
            z=2.83-1.59*t
            # The cuff is a living, laminated shell over the striking limb.
            line=[(x+dx,s*(2.63+t*.3+dy),z+dz) for dx,dy,dz in ((-.23,.22,.52),(-.10,.44,.47),(.01,.62,.32),(.10,.74,.15),(.16,.76,.01))]
            pts=drape(bn,line,(0,s*.84,.55))
            if len(pts)>3:
                cable('Club | mineral growth seam',pts,.0017 if j%3 else .0027,crease,False)
        for j in range(4):
            line=[(1.40+j*.21+dx,s*y,4.79+dz) for dx,y,dz in ((-.12,.15,.23),(0,.32,.23),(.07,.55,.13),(.035,.75,.03),(.13,.85,-.13))]
            pts=drape('head',line,(.13,s*.70,.9))
            if len(pts)>3:
                cable('Skull | dark sutures',pts,.0021,crease,False)
                cable('Skull | raised lip',[p+V((.001,0,.002)) for p in pts[1:-1]],.0012,pale,False)
    # Add a smaller, focused amber catch to each native eye.
    for s in (-1,1):
        p=V((2.71,s*.95*.67,4.54))+V((.61,s*.78,.21)).normalized()*.04
        grow('head','Eye | interior glint',[p+V((.066,-s*.052,-.026)),p,p+V((-.120,s*.090,.068))],
             [.005,.033,.004],[.009,.030,.003],iris,n=8)

def windup(group,obj,desc):
    """Pose this illustration as a weight transfer through the nearer club and reach with the far one."""
    arm=next(mod.object for mod in obj.modifiers if mod.type=='ARMATURE')
    mw=arm.matrix_world.copy()
    yaw=Matrix.Rotation(group.rotation_euler.z,4,'Z')
    def axis(name): return yaw.to_3x3() @ V(name)
    def turn(bone,degrees,ax,offset=None):
        b=arm.pose.bones[bone]
        world=mw @ b.matrix
        pivot=world.translation.copy()
        rotation=Matrix.Rotation(math.radians(degrees),4,axis(ax))
        tx=Matrix.Translation(pivot) @ rotation @ Matrix.Translation(-pivot)
        if offset is not None: tx=Matrix.Translation(axis(offset)) @ tx
        b.matrix=mw.inverted() @ tx @ world
        bpy.context.view_layer.update()
    # Neck and jaw are siblings in the Tyrant contract; the neck carries both into the thrust.
    turn('neck',13,(0,1,0),(.09,0,-.08))
    turn('head',-9,(0,0,1))
    turn('jaw',-9,(0,0,1))
    left_pitch,left_yaw,right_pitch,right_roll=desc.get('clubAngles',(8,-8,-19,-11))
    turn('shoulder.l',left_pitch,(0,1,0))
    turn('shoulder.l',left_yaw,(0,0,1))
    turn('shoulder.r',right_pitch,(0,1,0))
    turn('shoulder.r',right_roll,(1,0,0))
    group.scale.x*=desc.get('stretch',1.33)
    group.scale.y*=1.11
    group.scale.z*=.86
    bpy.context.view_layer.update()
    lo,hi=archive.evaluated_bbox([obj])
    group.location.x+=desc['loc'][0]-(lo.x+hi.x)/2
    group.location.y+=desc['loc'][1]-(lo.y+hi.y)/2
    group.location.z+=desc['loc'][2]-lo.z
    bpy.context.view_layer.update()

def dermis(obj,copy):
    """Keep the original skin's palette masks, adding relief at a physical scale and wet organic folds."""
    nt=copy.data.materials[0].node_tree
    p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    color=p.inputs['Base Color']
    src=color.links[0].from_socket
    uv=nt.nodes.new('ShaderNodeTexCoord')
    rgbsep=nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(src,rgbsep.inputs['Color'])
    def calc(op,a,b):
        n=nt.nodes.new('ShaderNodeMath')
        n.operation=op
        for sock,val in zip(n.inputs[:2],(a,b)):
            if isinstance(val,(float,int)): sock.default_value=val
            else: nt.links.new(val,sock)
        return n.outputs[0]
    def ramp(x,items):
        r=nt.nodes.new('ShaderNodeValToRGB')
        cp=r.color_ramp
        for i,(pos,level) in enumerate(items):
            e=cp.elements[i] if i<2 else cp.elements.new(pos)
            e.position=pos
            e.color=(level,level,level,1)
        nt.links.new(x,r.inputs[0])
        return r.outputs[0]
    def mix(a,b,f,mode='MIX'):
        n=nt.nodes.new('ShaderNodeMixRGB')
        n.blend_type=mode
        for sock,val in zip(n.inputs,(f,a,b)):
            if isinstance(val,(tuple,float,int)): sock.default_value=val
            else: nt.links.new(val,sock)
        return n.outputs[0]
    # The violet musculature and green keratin get different scale structure and wetness.
    flesh=ramp(calc('ADD',calc('SUBTRACT',rgbsep.outputs['Red'],rgbsep.outputs['Green']),.5),[(.503,0),(.524,1)])
    wave=nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type='BANDS'
    wave.bands_direction='DIAGONAL'
    wave.inputs['Scale'].default_value=31
    wave.inputs['Distortion'].default_value=12
    wave.inputs['Detail Scale'].default_value=1.5
    wave.inputs['Detail'].default_value=4.5
    nt.links.new(uv.outputs['Generated'],wave.inputs['Vector'])
    fascicle=ramp(wave.outputs['Fac'],[(.18,.38),(.78,1)])
    n=nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value=12
    n.inputs['Detail'].default_value=4.5
    nt.links.new(uv.outputs['Generated'],n.inputs['Vector'])
    growth=ramp(n.outputs['Fac'],[(.28,.52),(.75,1.08)])
    color2=mix(src,growth,.70,'MULTIPLY')
    color2=mix(color2,(*rgb('8d6977'),1),calc('MULTIPLY',flesh,.4),'MULTIPLY')
    color2=mix(color2,fascicle,calc('MULTIPLY',flesh,.78),'MULTIPLY')
    nt.links.new(color2,color)
    rough=p.inputs['Roughness']
    roughold=rough.links[0].from_socket if rough.links else (.53,.53,.53,1)
    nt.links.new(mix(roughold,(.53,.53,.53,1),flesh),rough)
    # Pore bands are strongest in the hollows. Keep the raised shells narrower and drier.
    bump=nt.nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value=.00115
    bump.inputs['Strength'].default_value=.23
    if p.inputs['Normal'].links: nt.links.new(p.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
    nt.links.new(mix(growth,wave.outputs['Fac'],flesh),bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'],p.inputs['Normal'])
    # Assign the two thick oral rims a darker, wet material. Their original tooth seating is retained.
    srcverts=obj.data.vertices
    idx={v.index for v in srcverts if any(obj.vertex_groups[g.group].name in ('head','jaw') and g.weight>.97 for g in v.groups)}
    parent={i:i for i in idx}
    def root(i):
        while parent[i]!=i: parent[i]=parent[parent[i]];i=parent[i]
        return i
    seen={}
    for i in idx:
        key=tuple(round(q,4) for q in srcverts[i].co)
        if key in seen: parent[i]=seen[key]
        else: seen[key]=i
    for e in obj.data.edges:
        a,b=e.vertices
        if a in idx and b in idx: parent[root(a)]=root(b)
    clusters={}
    for i in idx: clusters.setdefault(root(i),[]).append(i)
    mask=set()
    for part in clusters.values():
        ps=[srcverts[i].co for i in part]
        length=max(p.x for p in ps)-min(p.x for p in ps)
        rise=max(p.y for p in ps)-min(p.y for p in ps)
        width=max(p.z for p in ps)-min(p.z for p in ps)
        if 1.37<length<1.53 and .41<rise<.54 and .72<width<.98: mask.update(part)
    wet=mat('Brood | tightly drawn lips','47323a',.11,.34,.57)
    copy.data.materials.append(wet)
    for p in copy.data.polygons:
        if p.vertices[0] in mask: p.material_index=len(copy.data.materials)-1

def warden_crown(obj,ev):
    """Hairline fractures on the pale fault crown, draped into the sculpted orbital vault."""
    from mathutils.bvhtree import BVHTree
    import random
    world=sculpt_frames(obj)['head']
    coords=[ev.matrix_world @ v.co for v in ev.data.vertices]
    names=[obj.vertex_groups[max(v.groups,key=lambda g:g.weight).group].name if v.groups else '' for v in obj.data.vertices]
    surf=BVHTree.FromPolygons(coords,[tuple(p.vertices) for p in obj.data.polygons if names[p.vertices[0]]=='head'])
    up=(world.to_3x3()@V((0,0,1))).normalized()
    sepia=mat('Fault crown | incised ochre','705a4c',.19,.59,.56)
    light=mat('Fault crown | mineral lip','bdad8e',.27,.45,.36)
    rand=random.Random(67)
    for s in (-1,1):
        for j in range(6):
            x0=1.69+j*.247
            path=[]
            for k in range(8):
                t=k/7
                x=x0+.15*math.sin(math.pi*t*1.35)+rand.uniform(-.041,.041)
                y=s*(.21+1.15*t)
                start=world@V((x,y,5.75))
                q,n,_,_=surf.ray_cast(start,-up,1.22)
                if q is not None:path.append(q+n*.0012)
            if len(path)>3:
                widths=[.0006+.0021*math.sin(math.pi*k/(len(path)-1)) for k in range(len(path))]
                rib('Fault crown | hairline',path,widths,[w*.64 for w in widths],sepia,faces=5)
                p=path[2:5]
                if len(p)==3:rib('Fault crown | scraped lip',[v+up*.002 for v in p],[.0005,.0014,.0005],[.0003,.001,.0003],light,faces=5)
