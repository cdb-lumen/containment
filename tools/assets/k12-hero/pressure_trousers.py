"""One crotch gusset and two continuous pressure legs for the close-up suit. MIT."""
import math
import bmesh
from mathutils import Vector as V

import kit
import materials


def trousers(suit):
    verts, weights, faces, finishes = [], [], [], []
    def point(p,w):
        verts.append(V(p))
        weights.append(w)
        return len(verts)-1
    def face(indices,role=0):
        faces.append(indices)
        finishes.append(role)
    def join(a,b,roles):
        for i in range(len(a)):
            j = (i+1)%len(a)
            face((a[i],a[j],b[j],b[i]),roles[i])

    # The outer loop runs rear to front over the right hip and back over
    # the left. A saddle-shaped gusset splits it below the seat; there are
    # no capped cylinders intersecting the waistband or the other thigh.
    half = 12
    waist = None
    profiles = [
        (1.123,.164,.112,.103), (1.109,.168,.117,.109),
        (1.078,.178,.128,.116), (1.057,.187,.136,.122),
        (1.042,.193,.139,.125), (1.013,.202,.139,.126),
        (.973,.211,.144,.123)]
    for row,(z,width,rear,front) in enumerate(profiles):
        ring = []
        for i in range(half*2):
            angle = i*math.pi/half
            x, y = math.sin(angle),-math.cos(angle)
            blend = row/(len(profiles)-1)
            offset = .026*abs(x) - (.042 if y<0 else .058)*abs(y)**1.4
            w = {'hips':1}
            if row>=2:
                side = 'R' if x>=0 else 'L'
                share = (.10+.51*abs(x))*(blend**1.5)
                if abs(x)<.01:
                    w = {'hips':1-share,'thigh.R':share/2,'thigh.L':share/2}
                else:
                    w = {'hips':1-share,'thigh.'+side:share}
            # Paired gluteal volumes turn into the upper hamstrings;
            # keep a shallower centre seam and a concave lower seat.
            seat = math.exp(-((abs(x)-.48)/.34)**2)*max(0,-y)
            swell = math.sin(blend*math.pi*.69)
            py = y*(rear if y<0 else front) - seat*.047*swell
            pz = z + blend*offset - seat*.039*blend
            ring.append(point((x*width,py,pz),w))
        if waist is None:
            face(tuple(reversed(ring)))
        else:
            # Bias-cut seat yoke sweeps down from the iliac crest and gives
            # the large rear textile plane a change of weave at grazing light.
            roles = [1 if row in (3,4) else 0
                     for i in range(half*2)]
            join(waist,ring,roles)
        waist = ring

    back,front = verts[waist[0]],verts[waist[half]]
    gusset = []
    across = 8
    for i in range(1,across):
        t = i/across
        p = front.lerp(back,t)
        p.z -= .036*math.sin(math.pi*t)
        gusset.append(point(p,{'hips':.36,'thigh.L':.32,'thigh.R':.32}))

    for side,sign in [('R',1),('L',-1)]:
        outer = [waist[(i*sign)%(half*2)] for i in range(half+1)]
        prev = outer+gusset
        count = len(prev)
        rows = suit.trouser_sections[side]
        hip,knee = suit.j['thigh.'+side],suit.j['shin.'+side]
        # The inner edge rises into the gusset while the greater trochanter
        # and quadriceps retain their own outer silhouette.
        lower = [(hip.lerp(knee,.35),.100,.108,{'thigh.'+side:.88,'hips':.12})]+rows[2:]
        for row,(centre,rx,ry,w) in enumerate(lower):
            c = V(centre)
            a = V(lower[max(0,row-1)][0])
            b = V(lower[min(len(lower)-1,row+1)][0])
            axis = (b-a).normalized()
            forward = (V((0,1,0))-axis*axis.y).normalized()
            lateral = axis.cross(forward).normalized()*sign
            ring = []
            for i in range(count):
                # The outer and medial hem have different sampling densities.
                angle = math.pi*i/half if i<=half else math.pi*(1+(i-half)/across)
                x,y = math.sin(angle),-math.cos(angle)
                # The fabric under the front casting is compressed by its
                # backing. Blend that seat into the exposed rear thigh and
                # release it before the knee bellows.
                recess = (.003, .005, .006, .002)[row] if row < 4 else 0
                p = c + lateral*(rx*x) + forward*(ry*y - recess*max(0., y))
                if row==0:
                    p.z += .029*max(0,x)-.050*max(0,-x)
                ring.append(point(p,w))
            roles = [1 if i in (0,1,count-1) and row<=3 else 0 for i in range(count)]
            join(prev,ring,roles)
            prev = ring
        face(tuple(prev))

    obj = kit.new_mesh('Joined pressure trousers',verts,faces,suit.col)
    suit.add(obj,'fabric')
    obj.data.materials.append(materials.get('webbing'))
    for poly,idx in zip(obj.data.polygons,finishes):
        poly.material_index = idx
    groups = {}
    for i,ws in enumerate(weights):
        for bone,value in ws.items():
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([i],value,'REPLACE')
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    sub = obj.modifiers.new('Continuous seat and leg folds','SUBSURF')
    sub.levels = 2
    kit.apply_all(obj)
    suit.bvh['trousers'] = kit.bvh_of(obj)
    suit.lofts['trousers'] = obj

    # Scuff-resistant stretch panels follow the actual seated surface and
    # continue diagonally into the hamstrings, with a central expansion seam.
    plane = kit.Planar((0,-.32,0),(0,-1,0),(0,0,1))
    shape = [(.018,1.017),(.036,1.039),(.107,1.047),(.167,1.020),
             (.178,.986),(.162,.950),(.122,.930),(.078,.935),(.042,.955)]
    for sign,side in ((1,'R'),(-1,'L')):
        rim = kit.fillet([(sign*x,z) for x,z in shape],.009,3)
        patch = kit.plate('Stretch seat panel '+side,rim,plane,suit.bvh['trousers'],
                          .0018,.0018,[(0,0),(.002,.00065)],.0007,True,
                          count=42,chamfer=.00045,collection=suit.col)
        kit.transfer_weights(patch,obj)
        suit.add(patch,'webbing')
