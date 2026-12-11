"""Film-scale practical costume pieces, attached on the frozen posed body."""
import math
from mathutils.bvhtree import BVHTree
from studio import *

def costume(group):
    body=next(o for o in group.objects if 'body-high' in o.name)
    verts=[body.matrix_world @ v.co for v in body.data.vertices]
    faces=[tuple(p.vertices) for p in body.data.polygons]
    roles=[body.data.materials[p.material_index].get('k12Role','') for p in body.data.polygons]
    tree=BVHTree.FromPolygons(verts,faces)
    shell=BVHTree.FromPolygons(verts,[f for f,r in zip(faces,roles) if r=='ceramic' and min(verts[i].z for i in f)>1.82])
    visor=BVHTree.FromPolygons(verts,[f for f,r in zip(faces,roles) if r=='visor'])
    ink=mat('Rig | transfer graphite','2a3033',.15,.66,.23)
    ochre=mat('Rig | warning ochre','cc922e',.28,.49,.42)
    steel=mat('Rig | parkerised steel','536063',.75,.34,.36)
    web=mat('Rig | web belt','313b3b',.08,.81,.45)
    hem=mat('Rig | stitched tape','66685b',.12,.73,.32)
    pads=mat('Rig | woven pouches','4b5651',.04,.87,.41)
    edge=mat('Rig | piping','273130',.1,.69,.27)
    ivory=mat('Rig | paint','cdc9ac',.12,.55,.3)
    mid=V((-.082,-.145,1.94))
    fwd=V((.980,-.200,0))
    left=V((.200,.980,0))
    matrix=list(group.get('helmet relative', [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]))
    helmet=Matrix([matrix[k:k+4] for k in range(0,16,4)])
    from practicals import practicals
    practicals(helmet,shell,mid,fwd,left,ink,ochre,steel,ivory)
    def dome(x,y):
        origin=mid+fwd*x+left*y+V((0,0,.4))
        hit,n,_,_=shell.ray_cast(helmet @ origin,helmet.to_3x3() @ V((0,0,-1)),1)
        if hit is None or (helmet.inverted() @ hit).z<1.99: return None
        return hit+n*.0009
    # Interrupted racing stripe on the actual curved ceramic crown.
    def tape(name,start,stop,y,width,material):
        v=[]
        faces=[]
        for j in range(32):
            t=j/31
            x=start+(stop-start)*t
            a,b=dome(x,y-width/2),dome(x,y+width/2)
            if a is None or b is None: continue
            if len(v)>=2:
                k=len(v)
                faces.append((k-2,k,k+1,k-1))
            v.extend((a,b))
        if faces: mesh(name,v,faces,material)
    for start,stop in [(-.119,-.092),(-.088,.082),(.087,.113)]:
        tape('Helmet | survival stripe',start,stop,.013,.024,ochre)
        tape('Helmet | pin line',start,stop,.036,.004,ink)
    # Tiny edge markings conform to the glass; extreme edges stay clear of the main reflection.
    def glass(t,z):
        ray=V((math.cos(t),math.sin(t),0))
        pp=V((mid.x,mid.y,z))+ray*.47
        hit,n,_,_=visor.ray_cast(helmet @ pp,helmet.to_3x3() @ -ray,.55)
        return hit+n*.0008 if hit is not None else None
    dim=mat('Visor | internal technical marking','a0ccc4',.16,.5,0,.1)
    for i in range(8):
        t=-.90+.035*i
        z=1.924+.0007*i
        corners=[glass(t+dt,z+dz) for dt,dz in ((0,0),(.016,0),(.016,.006 if i%3==0 else .0028),(0,.006 if i%3==0 else .0028))]
        if all(v is not None for v in corners): mesh('Visor | calibration ticks',corners,[(0,1,2,3)],dim)
    # A rescue identification band curves across the near shoulder shell. Gaps follow the real joints.
    if 'upper_arm.R' in group:
        shoulder=V(group['upper_arm.R']);elbow=V(group['forearm.R'])
        axis=(elbow-shoulder).normalized()
        side=V((0,-1,0)) if shoulder.y<0 else V((0,1,0))
        side=(side-axis*side.dot(axis)).normalized()
        cross=axis.cross(side).normalized()
        for start,width in ((.22,.075),(.32,.021)):
            vertices=[]; quads=[]; last=None
            for j in range(56):
                angle=math.radians(-65+2.55*j)
                radial=side*math.cos(angle)+cross*math.sin(angle)
                coords=[]
                for t in (start,start+width):
                    origin=shoulder.lerp(elbow,t)+radial*.27
                    q,n,idx,d=tree.ray_cast(origin,-radial,.27)
                    if q is None or roles[idx]!='ceramic': break
                    coords.append(q+n*.0011)
                if len(coords)!=2:
                    last=None
                    continue
                k=len(vertices);vertices.extend(coords)
                if last is not None: quads.append((last,last+1,k+1,k))
                last=k
            if quads: mesh('Upper arm | search party identification',vertices,quads,ochre)
    # Wrap the belt to the actual posed waist and keep its centreline gently sloped over the leading hip.
    center=V((-.225,.041,1.24))
    def waist(a,z):
        rad=V((math.cos(a),math.sin(a),0))
        point=V((center.x,center.y,z))+rad*1.1
        hit,n,_,_=tree.ray_cast(point,-rad,1.12)
        return (hit if hit is not None else point-rad*.86)+rad*.013
    def belt(name,z0,z1,out,m):
        pts=[]; faces=[]; count=112
        for i in range(count):
            a=math.tau*i/count
            rad=V((math.cos(a),math.sin(a),0))
            incline=.019*math.cos(a-.3)
            for z in (z0,z1): pts.append(waist(a,z+incline)+out*rad)
        for i in range(count):
            j=(i+1)%count
            faces.append((2*i,2*j,2*j+1,2*i+1))
        o=mesh(name,pts,faces,m)
        thick=o.modifiers.new('Leather thickness','SOLIDIFY')
        thick.thickness=.006
        for p in o.data.polygons: p.use_smooth=True
    belt('Load belt | webbing',1.208,1.281,0,web)
    for z in (1.211,1.27):
        belt('Load belt | bound edge',z,z+.006,.003,hem)
    for deg in (-156,-105,-63,7,54,93,135):
        a=math.radians(deg)
        r=V((math.cos(a),math.sin(a),0))
        pos=waist(a,1.245+.019*math.cos(a-.3))
        m=Matrix.Translation(pos) @ Matrix.Rotation(a+math.pi/2,4,'Z')
        before=set(bpy.data.objects)
        if deg==7:
            slab('Load belt | release',(0,-.013,0),(.093,.031,.072),steel,.008,.005)
            slab('Release | face',(0,-.032,0),(.059,.011,.036),ink,.004,.002)
            slab('Release | indicator',(.016,-.039,.002),(.016,.004,.009),ochre,.002,.001)
        elif deg in (-105,54,93):
            slab('Load belt | hip pocket',(0,-.018,-.042),(.093,.072,.15),pads,.015,.013)
            slab('Pocket | fold',(0,-.057,-.005),(.097,.024,.064),web,.010,.008)
            slab('Pocket | web tab',(0,-.074,-.028),(.024,.012,.056),hem,.003,.003)
            slab('Pocket | closure',(0,-.082,-.043),(.022,.010,.019),steel,.004,.002)
            for x in (-.039,.039):
                cable('Pocket | seam',[(x,-.052,-.100),(x,-.055,-.052),(x,-.055,-.022)],.0014,hem,False)
        else:
            slab('Belt | web keeper',(0,-.005,0),(.030,.022,.090),edge,.005,.004)
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects)-before: o.matrix_world=m @ o.matrix_world
    # Grazing scratches on the crown following its curvature, not full-frame white noise.
    import random
    rand=random.Random(301)
    scratches=mat('Rig | exposed primer','878b82',.48,.41,.42)
    for _ in range(32):
        x=rand.uniform(-.135,.112); y=rand.uniform(-.112,.105)
        length=rand.uniform(.003,.019)
        a,b=dome(x,y),dome(x+length,y+rand.uniform(-.007,.009))
        if a is not None and b is not None:
            cable('Helmet | scoring',[a,b],rand.uniform(.00012,.00034),scratches,False)
