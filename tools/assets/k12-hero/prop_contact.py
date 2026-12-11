"""Containment of glove samples in overlapping authored prop shells. MIT."""
import math
from collections import defaultdict

from mathutils import Vector
from mathutils.bvhtree import BVHTree


class PropSolid:
    """Retain the original prop surface for distances and intersections.

    A nearest triangle can face inward, or belong to an open strip at a hard
    edge. Its shading normal alone cannot tell whether a glove is inside the
    prop. Use per-piece crossings so a decoration overlapping the housing
    does not cancel the underlying solid.
    """
    direction = Vector((.791,.523,.317)).normalized()
    cell = .12

    def __init__(self, vertices, polygons):
        self.bins = defaultdict(list)
        weld, parent = {}, []
        def root(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i
        points, ids = [], []
        for v in vertices:
            key = tuple(round(axis,6) for axis in v)
            if key not in weld:
                weld[key] = len(points)
                parent.append(len(points))
                points.append(v)
            ids.append(weld[key])
        triangles = []
        for poly in polygons:
            face = tuple(ids[i] for i in poly)
            if len(set(face))<3:
                continue
            triangles.append(face)
            r = root(face[0])
            for i in face[1:]:
                parent[root(i)] = r
        groups = defaultdict(list)
        for tri in triangles:
            groups[root(tri[0])].append(tri)
        for faces in groups.values():
            used = sorted({i for face in faces for i in face})
            local = [points[i] for i in used]
            lo = [min(v[i] for v in local) for i in range(3)]
            hi = [max(v[i] for v in local) for i in range(3)]
            if min(b-a for a,b in zip(lo,hi)) < .00001:
                continue
            remap = {i:j for j,i in enumerate(used)}
            surface = BVHTree.FromPolygons(local,[tuple(remap[i] for i in p) for p in faces])
            component = (lo,hi,surface)
            ranges = [range(math.floor(a/self.cell),math.floor(b/self.cell)+1) for a,b in zip(lo,hi)]
            for x in ranges[0]:
                for y in ranges[1]:
                    for z in ranges[2]:
                        self.bins[x,y,z].append(component)

    @staticmethod
    def odd(surface, p, direction):
        count = 0
        while True:
            hit = surface.ray_cast(p,direction)[0]
            if hit is None:
                return count%2 == 1
            count += 1
            p = hit + direction*.00001

    def penetration(self,p):
        key = tuple(math.floor(x/self.cell) for x in p)
        depth = 0.
        for lo,hi,surface in self.bins.get(key,()):
            if all(a<x<b for a,x,b in zip(lo,p,hi)):
                if self.odd(surface,p,self.direction) and self.odd(surface,p,-self.direction):
                    depth = max(depth,surface.find_nearest(p)[3])
        return depth


class ContactSurface:
    def __init__(self,bvh,solid,frame):
        self.solid = solid
        self.to_local = frame.inverted()
        self.scale = frame.to_scale()[0]
        self.overlap = bvh.overlap
        self.find_nearest = bvh.find_nearest

    def signed_distance(self,p,limit):
        depth = self.solid.penetration(self.to_local @ p)
        if depth:
            return -depth*self.scale
        distance = self.find_nearest(p,limit)[3]
        return limit if distance is None else distance


def fit_palm(weapon, hand, model_to_prop, pl, n, k, f, scale):
    """Fit the soft palm into the prop recess using its actual textile shape."""
    samples = hand.palm_cloud_all
    # Uniformly cover the palm surface rather than letting dense decorative
    # bevel vertices determine the contact point.
    voxels = {}
    for pt in samples:
        v = model_to_prop @ pt
        key = tuple(round(axis*scale/.008) for axis in v)
        voxels[key] = v
    pads = list(voxels.values())
    # Use the neutral index on the trigger side as an additional clearance
    # sample; it lies along the guard and must have room to stay extended.
    if hand.side == 'R':
        inv = hand.world(hand.bone).inverted()
        for joint in (1,2,3):
            bone = hand.arm.pose.bones[f'finger_index.0{joint}.R']
            m = model_to_prop @ inv @ hand.world(bone)
            pads.extend(m @ v for v in hand.cloud[bone.name][::6])
    solver = weapon.solid
    best = None
    # Translate in the tangent plane before lifting the heel. The tapered
    # foregrips often seat lower or farther forward than their centreline.
    for down in (0,.012,-.012,.025,-.025):
        for along in (0,.012,-.012,.025,-.025):
            delta = (k*down + f*along)/scale
            # Reseat the centre on the actual local wall after the slide.
            anchor = pl+delta
            hit = weapon.bvh_local.ray_cast(anchor-n*.034/scale,n,.068/scale)[0]
            if hit is None:
                continue
            delta = hit-pl
            pts = [p+delta for p in pads]
            push = 0.
            for attempt in range(5):
                deep = max(solver.penetration(p-n*push) for p in pts)
                if deep*scale < .00015 or push*scale >= .009:
                    break
                push = min(.009/scale,push+max(.0012/scale,deep))
            centre_gap = weapon.bvh_local.find_nearest(hit-n*push)[3]*scale
            damp = abs(along)*.14 + abs(down)*.12 + centre_gap*.8
            cost = deep*scale*12 + damp
            if best is None or cost < best[0]:
                best = cost,pl+delta-n*push
    return best[1] if best else pl


def settle_digits(hand, chain, surface, axis, extended):
    """Choose one bounded three-joint pose against the virtual prop.

    Cache prefix transforms in world space so the Blender graph is updated
    once per joint after selecting the pose. Use gap at the fingertip and
    side of the finger, clearance along its full length and a mild preference
    for a relaxed bend when the little finger extends past a short foregrip.
    """
    from functools import lru_cache
    from itertools import product
    from mathutils import Matrix

    limits = ((-20,18),(-6,18),(-4,12)) if extended else ((-15,84),(-3,96),(0,72))
    samples = ((-16,-7,0,8,17),(0,9,16),(0,8)) if extended else (
        (-12,0,18,36,54,74),(0,22,44,66,90),(0,23,46,68))
    rest = (3,6,3) if extended else (26,43,30)
    worlds = [hand.world(b) for b in chain]
    clouds = [[m @ p for p in hand.cloud[b.name]] for b,m in zip(chain,worlds)]
    # Only the distal half of the terminal pad can establish fingertip
    # contact. Its knuckle often touches first on a deeply recessed handle.
    tip = worlds[-1] @ Vector((0,chain[-1].length,0))
    distal = sorted(range(len(clouds[2])), key=lambda i:(clouds[2][i]-tip).length_squared)
    distal = set(distal[:max(5,len(distal)//2)])

    @lru_cache(None)
    def prefix(angles):
        j = len(angles)-1
        before,prior = prefix(angles[:-1]) if j else (Matrix.Identity(4),0.)
        h = worlds[j].translation
        m = before @ Matrix.Translation(h) @ Matrix.Rotation(math.radians(angles[j]),4,axis) @ Matrix.Translation(-h)
        closest, near = .07,.07
        for i,p in enumerate(clouds[j]):
            d = surface.signed_distance(m @ p,.07)
            closest = min(closest,d)
            if j<2 or i in distal:
                near = min(near,abs(d))
        # Count millimetres of textile/prop overlap more heavily than free
        # air. A shallow resting crease is preferable to a hovering finger.
        fit = max(0,.00115-closest)*18 + max(0,near-.0014)*(2 if j==2 else .30)
        relax = .0000019*(angles[j]-rest[j])**2
        return m,prior+fit+relax

    best = min(product(*samples),key=lambda a:prefix(a)[1])
    for step in (8,4,2):
        neighbours = [sorted({max(lo,min(hi,current+d)) for d in (-step,0,step)})
                      for current,(lo,hi) in zip(best,limits)]
        best = min(product(*neighbours),key=lambda a:prefix(a)[1])
    for b,a in zip(chain,best):
        hand._rotate(b,axis,a)
    return list(best)


def oppose_thumb(hand, surface, normal, lateral, target):
    """Fit the opposite pulp while keeping MCP and IP within the glove's range."""
    from mathutils import Matrix

    bones = [hand.arm.pose.bones[f'thumb.0{i}.{hand.side}'] for i in (1,2,3)]
    frames = [hand.world(b) for b in bones]
    clouds = [[m @ p for p in hand.cloud[b.name]] for b,m in zip(bones,frames)]
    def rotate(p,axis,a):
        return Matrix.Translation(p) @ Matrix.Rotation(math.radians(a),4,axis) @ Matrix.Translation(-p)
    def bend(m,i,angle):
        d = (m.to_3x3() @ frames[i].to_3x3() @ Vector((0,1,0))).normalized()
        axis = d.cross(normal)
        if axis.length < .0001:
            axis = lateral
        return rotate(m @ frames[i].translation,axis.normalized(),angle) @ m
    tip = frames[-1] @ Vector((0,bones[-1].length,0))
    def loss(m,i,fine):
        pts = clouds[i]
        stride = max(1,len(pts)//(150 if fine else 26))
        distances = [surface.signed_distance(m @ p,.07) for p in pts[::stride]]
        aim = max(0.,(m @ tip-target).length-.006) if i==2 and target is not None else 0.
        return 20*max(0,.001-min(distances)) + (.96 if i==2 else .13)*min(map(abs,distances)) + 1.8*aim
    def choose(angles,fine):
        best = (float('inf'),None)
        for a in angles[0]:
            around = rotate(frames[0].translation,normal,a)
            for c in angles[1]:
                root = rotate(frames[0].translation,lateral,c) @ around
                heel = loss(root,0,fine) + .0000012*(a*a+c*c)
                if heel>=best[0]:
                    continue
                for d in angles[2]:
                    proximal = bend(root,1,d)
                    mid = heel+loss(proximal,1,fine)+.000001*(d-16)**2
                    if mid>=best[0]:
                        continue
                    for e in angles[3]:
                        score = mid+loss(bend(proximal,2,e),2,fine)+.0000011*(e-14)**2
                        if score<best[0]:
                            best = score,(a,c,d,e)
        return best[1]
    limits = ((-50,50),(-45,55),(-8,55),(-8,56))
    best = choose(((-48,-24,0,24,48),(-40,-20,0,24,50),(-6,16,36,52),(-6,12,32,52)),False)
    for step in (10,4):
        choices = [sorted({max(lo,min(hi,value+d)) for d in (-step,0,step)})
                   for value,(lo,hi) in zip(best,limits)]
        best = choose(choices,True)
    a,c,d,e = best
    hand._rotate(bones[0],normal,a)
    hand._rotate(bones[0],lateral,c)
    for bone,angle in zip(bones[1:],(d,e)):
        direction = (hand.world(bone).to_3x3() @ Vector((0,1,0))).normalized()
        axis = direction.cross(normal)
        hand._rotate(bone,axis.normalized() if axis.length>.0001 else lateral,angle)
    return list(best)
