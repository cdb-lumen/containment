"""Shared Lacuna V5 anatomy. Original MIT sculpt geometry."""
from contextlib import contextmanager
from math import cos, sin, pi, tau
from mathutils import Vector as V
from roster_sculpt import Animal
import sculpt as v5

Z = V((0, 0, 1))
PETROL, UNDER, PLUM, WINE, LIP, BONE = '527c7e', '29454d', 'a26283', '6b3857', 'ab8961', 'e7d3ae'
SCUTE = {'under': UNDER, 'lip': LIP, 'groove': '314648', 'shell': PETROL}


@contextmanager
def finish(m, role):
    previous, m.role = m.role, role
    try:
        yield
    finally:
        m.role = previous


class Skin(v5.recording(Animal)):
    """Lofts with per-vertex vent and secondary membrane-emission fields."""

    def __init__(self, *args):
        super().__init__(*args)
        self.resolution = .78
        self.lights = []
        self.light = 0
        self.sac_uv = {}

    def rings(self, rows, color, weights=None, **kw):
        previous = len(self.points)
        super().rings(rows, color, weights, **kw)
        n = len(rows)
        nc = (len(self.points) - previous) // n
        if callable(self.light):
            ns = len(rows[0])
            self.lights.extend(self.light(i, round(j * ns / nc)) for i in range(n) for j in range(nc))
        else:
            self.lights.extend([self.light] * (len(self.points) - previous))

    def object(self, name):
        obj = super().object(name)
        zone = obj.data.color_attributes['Zone2']
        for co, light in zip(zone.data, self.lights):
            c = co.color
            co.color = (c[0], c[1], light, c[3])
        if self.sac_uv:
            # Angular chart of the pressure vessel. Correct the dorsal wrap
            # per corner so the rib shadows and veins don't cross the sac.
            chart=obj.data.uv_layers.new(name='Sac')
            for poly in obj.data.polygons:
                uv=[self.sac_uv.get(i,(0,0)) for i in poly.vertices]
                wraps=any(v>.8 for _,v in uv) and any(v<.2 for _,v in uv)
                for loop,(t,v) in zip(poly.loop_indices,uv):
                    chart.data[loop].uv=(t,v+1 if wraps and v<.2 else v)
        if any(self.region):
            attr = obj.data.attributes.new('k11_region', 'FLOAT2', 'POINT')
            attr.data.foreach_set('vector', [number for mask in self.region for number in (0, mask)])
        return obj

    def rows(self, bone, rows, color, *, role=None, weights=None, outward=None):
        self.skin(bone)
        with finish(self, role):
            self.rings(rows, color, weights, outward=outward)


def lobe(m, bone, center, radii, color=WINE, role='flesh', n=18, r=9):
    m.skin(bone)
    with finish(m, role):
        m.ovoid(center, radii, color, n, r)


def shield(m, bone, center, length, width, height, **shape):
    v5.tergite(m, bone, center, length, width, height, palette=shape.pop('palette', SCUTE), **shape)


def tissue(m, bone, a, b, r, tip, *, bend=0., guide=Z, parent=None, n=14):
    """Asymmetric bunching flexor, with continuous diagonally wound tendon fibers."""
    a, b = V(a), V(b)
    axis = (b-a).normalized()
    g = V(guide)
    if abs(g.dot(axis)) > .90:
        g = V((0, 1, 0))
    u = (g-axis*g.dot(axis)).normalized()
    v = axis.cross(u)
    ts = (-.15, -.045, .12, .29, .45, .62, .83, 1.03, 1.17)
    contour = (.68, .84, 1.03, 1.10, 1.03, .86, .72, .82, .59)
    rings = []
    for t, y in zip(ts, contour):
        radius = ((1-t)*r+t*tip)*y
        center = a.lerp(b, t) + u*(bend*sin(pi*t))
        row = []
        for j in range(n):
            angle = tau*j/n
            rib = 1+.17*cos(5*angle+.7*t)+.06*cos(3*angle-1.6*t)
            row.append(center + u*(cos(angle)*radius*rib) + v*(sin(angle)*radius*.80*rib))
        rings.append(row)
    weights = None
    if parent and parent != bone:
        weights = []
        for t in ts:
            w = min(1,max(0,(t+.13)*1.95))
            weights.append({parent:1-w, bone:w})
    m.rows(bone, rings, lambda i,j: PLUM if (j+2*i)%5 in (0,1) else WINE,
           role='flesh', weights=weights)


def blade(m, bone, points, widths, depths, *, guide=Z, chitin=False, serrations=0, inner=None, patina=None):
    """A tapered laminated blade. Thick ridge, two bevels and a knife edge, never a tube."""
    points = list(map(V, points))
    guide = V(guide).normalized()
    profile = [(-1,0),(-.86,-.14),(.20,-.61),(.72,-.56),(1,-.10),
               (.94,.37),(.53,.87),(.19,1),(-.75,.28)]
    sections = []
    for i, (p, w, h) in enumerate(zip(points,widths,depths)):
        d = (points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        u = guide-d*d.dot(guide)
        if u.length < .18:
            u = V((1,0,0))-d*d.x
        u.normalize()
        v = d.cross(u)
        sections.append([p+w*x*u+h*y*v for x,y in profile])
    rows = [sections[0]]
    for i,(a,b) in enumerate(zip(sections,sections[1:])):
        if inner and 1 <= i <= serrations and i < len(sections)-2:
            inward = V(inner).normalized()
            direction = (points[i+1]-points[i]).normalized()
            inward = (inward-direction*inward.dot(direction)).normalized()
            # Each tooth is part of the ground bevel, not a separate tooth
            # mesh. The quicker return makes it a rear-facing saw edge.
            for f,flare in ((.33,0),(.66,.32),(.78,.04)):
                row=[]
                for j,(p,q) in enumerate(zip(a,b)):
                    k=(1 if j==0 else .44 if j in (1,8) else 0)
                    row.append(p.lerp(q,f)+inward*(widths[i]*flare*k))
                rows.append(row)
        rows.append(b)
    color = (lambda i,j: LIP if i==1 or j in (0,1,8) else UNDER if j in (2,3) else PETROL) if chitin else (
        lambda i,j: BONE if j in (0,1,8) else 'b69b76' if i < 2 else 'd7c099')
    m.rows(bone, rows, patina or color, role=None if chitin else 'ivory')


def carinate(m, bone, a, b, r, tip, *, guide=Z, guard=1, bow=0.):
    """Overlapping shield that sheaths the tendon but leaves its moving ends visible."""
    a,b=V(a),V(b)
    d=b-a
    g=V(guide)
    lateral=g-d.normalized()*d.normalized().dot(g)
    if lateral.length < .1:
        lateral=V((1,0,0))
    lateral.normalize()
    ts=(-.07,.06,.19,.32,.54,.76,.96,1.055)
    pts=[a.lerp(b,t)+lateral*(bow*sin(pi*t)+.22*r) for t in ts]
    w=[.61*r,.94*r,1.28*r,1.22*r,.98*r,.60*r+.34*tip,.99*tip,.60*tip]
    h=[.53*r,.66*r,.98*r,1.04*r,.88*r,.61*r,.70*tip,.5*tip]
    blade(m,bone,pts,[guard*q for q in w],h,guide=lateral,chitin=True)


def hinge(m, parent, child, a, b, r, *, guide=Z):
    """Split cuff with a mixed-weight sinew core extending into both joint sleeves."""
    a,b=V(a),V(b)
    t=(b-a).normalized()
    tissue(m, child, a-t*.62*r, a+t*1.1*r, r, .82*r, parent=parent, guide=guide, n=12)
    carinate(m, child, a-.33*r*t, a+.86*r*t, r, .76*r, guide=guide, guard=1.04)


def eyes(m, bone, points, radius, outward):
    d=V(outward).normalized()
    for i,p in enumerate(map(V,points)):
        r=radius*(1-.15*i)
        lobe(m,bone,p,(1.19*r,1.17*r,1.08*r),UNDER,'shell',12,6)
        lobe(m,bone,p+d*.52*r,(r,r*.90,r*.81),'ffad51','glow',12,6)


def organ(m, shape, weights, *, rings=32, sides=48, tint=('64275b','855387','ba89c8'), outward=Z, chart=False):
    """Continuous pressurized chamber. Orthogonal seams and diagonal microveins light independently."""
    samples=[.003+.994*i/rings for i in range(rings+1)]
    def intensity(i,j):
        t=samples[i]
        a=tau*j/sides
        seam=(.5+.5*cos(6*a+1.6*sin(tau*t)+.7*t))**12
        girdle=(.5+.5*cos(tau*4*t+.45*sin(a*5)))**13
        pulse=.65+.35*(.5+.5*cos(3*a+5*t))
        return .018+.50*pulse*max(seam,girdle*.55)*sin(pi*t)**.4
    m.light=intensity
    start=len(m.points)
    m.rows('root',[[shape(t,tau*j/sides) for j in range(sides)] for t in samples],
           lambda i,j:tint[min(2,int(3*min(.999,intensity(i,j)*2.5)))],
           role='membrane',weights=[weights(t) for t in samples],outward=(rings//2,0,outward))
    if chart:
        count=(len(m.points)-start)//len(samples)
        m.sac_uv={start+i*count+j:(t,round(j*sides/count)/sides)
                  for i,t in enumerate(samples) for j in range(count)}
    m.light=0


def rib(m, bone, points, width, *, guide, pale=True):
    ws=[width*(.32+.68*sin(pi*(.17+.83*i/(len(points)-1)))**.6) for i in range(len(points))]
    ws[-1]=width*.12
    if pale:
        blade(m,bone,points,ws,[r*.57 for r in ws],guide=guide)
    else:
        blade(m,bone,points,ws,[r*.57 for r in ws],guide=guide,chitin=True)


def blends(keys,t):
    for (a, x),(b,y) in zip(keys,keys[1:]):
        if t<=b:
            r=(t-a)/(b-a)
            return {x:1-r,y:r}
    return keys[-1][1]
