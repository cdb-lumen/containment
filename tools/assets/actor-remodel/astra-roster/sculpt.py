"""Lofted exoskeleton, soft anatomy and attachment helpers for the Lacuna brood. MIT."""
from math import cos, sin, pi, tau
from pathlib import Path
import sys
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'astra'))
from surfaces import Surface

PETROL, JADE, SHADE = '385e62', '507775', '1d373e'
BRONZE, BRASS, IVORY = '9f825e', 'b49e78', 'e2cba2'
WINE, PLUM, THROAT = '693c53', '9e6287', '402e3d'
EYE = 'ffba55'
Z = V((0, 0, 1))


def mix(a, b, t):
    return V(a).lerp(V(b), t)


class Animal(Surface):
    def __init__(self, skeleton=None, rank='base'):
        super().__init__()
        self.sk, self.rank = skeleton, rank
        self.sockets = {}
        self.region = []
        self.mask = 0
        self.resolution = .68

    def rings(self, rows, color, weights=None, *, outward=None):
        # A reflected thin patch can reverse its exterior. Resolve its winding from
        # a known face on the visible side before remapping radial samples.
        reverse=False
        if outward is not None:
            i,j,normal=outward
            origin=V(rows[i][j])
            across=V(rows[i][(j+1)%len(rows[i])])-origin
            along=V(rows[i+1][j])-origin
            reverse=across.cross(along).dot(V(normal))<0
        first_face=len(self.faces)
        count=len(rows[0])
        sides=min(count,max(6,round(count*self.resolution)))
        order=[round(i*count/sides) for i in range(sides)]
        rows=[[row[j] for j in order] for row in rows]
        original=color
        if callable(original):
            color=lambda i,j: original(i,order[j])
        self.region.extend([self.mask] * (len(rows)*len(rows[0])))
        super().rings(rows, color, weights)
        if reverse:
            self.faces[first_face:]=[tuple(reversed(f)) for f in self.faces[first_face:]]

    def skin(self, bone, finish=0):
        self.bone, self.finish = bone, finish

    def start(self, name):
        return V(self.sk.heads[name])

    def end(self, name):
        return V(self.sk.end(name))

    def marker(self, name, point, bone):
        self.sockets[name] = (V(point), bone)

    def flesh(self, bone, center, radii, color=WINE, n=16, m=8):
        self.skin(bone, 1)
        self.ovoid(center, radii, color, n, m)

    def carapace(self, bone, center, length, width, height, *, yaw=0, roll=0,
                 pitch=0, rake=.17, cut=.055, elite=False, n=28):
        """Flanged convex scute. Two trailing scallops interrupt the bronze contact lip."""
        self.skin(bone)
        rows = []
        ca, sa = cos(yaw), sin(yaw)
        along = V((ca*cos(pitch), sa*cos(pitch), sin(pitch)))
        out = V((-sa, ca, 0))
        up = along.cross(out)
        side, normal = out*cos(roll)+up*sin(roll), up*cos(roll)-out*sin(roll)
        for scale, lift in ((.75,-.35),(.965,-.17),(1,-.06),(.99,.01),(.94,.14),(.79,.52),(.53,.83),(.25,.98),(.035,1)):
            row=[]
            for j in range(n):
                a=tau*j/n
                x,y=cos(a),sin(a)
                feather=1-cut*max(0,1-abs(x+.48)*5)
                back=max(0,-x)
                u=length*(scale*(x-rake*back**5)+.17*(1-scale))
                v=width*y*scale*(1-.14*back)*feather
                h=height*(lift-.29*y*y*scale+.11*x*scale)
                row.append(V(center)+along*u+side*v+normal*h)
            rows.append(row)
        colors=([SHADE,'6e6050',BRASS,'9a8b6d','69817c','5c8380','628780','64877f','6b8c85']
                if elite else [SHADE,'4d4843',BRONZE,'71715d',PETROL,'3c6164','466c6b','49716e','4d7472'])
        if getattr(self, 'family', None) == 'brute' and self.rank != 'boss':
            colors = [SHADE,'675d55',BRASS,'9a998b','68868e','708e98','7896a0','809da5','86a1aa']
        self.rings(rows, lambda i,j: colors[i],outward=(6,0,normal))

    def tube(self, bone, points, widths, depths, colors, *, finish=0, n=14, guide=(0,1,0), power=.9):
        self.skin(bone, finish)
        color=colors if isinstance(colors,str) or callable(colors) else lambda i,j: colors[i]
        self.sweep(points, list(zip(widths, depths)), color, n, guide, power=power)

    def limb(self, bone, a, b, r, tip, *, bow=0., n=12, elite=False):
        """A flush tendon cuff followed by a convex, distally tapering tibial shell."""
        a,b=V(a),V(b)
        offset=Z*bow
        pts=[mix(a,b,t)+offset*sin(pi*t) for t in (-.035,.025,.12,.17,.28,.50,.77,.91,1.025)]
        widths=[.67*r,.82*r,.94*r,1.04*r,1.12*r,.99*r,.45*r+.53*tip,tip,.71*tip]
        self.tube(bone,pts,widths,[w*.82 for w in widths],
                  [THROAT,WINE,'84475e',BRASS if elite else '998368',JADE if elite else PETROL,
                   '416765',PETROL,SHADE,'583847'],n=n)

    def sleeve(self, start_bone, end_bone, a, b, widths, *, n=14):
        """Continuous pectoral/neck muscle bridging a translating native joint."""
        count=len(widths)
        rings=[i/(count-1) for i in range(count)]
        self.skin(start_bone,1)
        self.sweep([mix(a,b,t) for t in rings],[(r,r*.82) for r in widths],
                   lambda i,j: [THROAT,WINE,'78465c','634052'][min(3,int(4*i/count))],
                   n,(0,1,0),weights=[{start_bone:1-t,end_bone:t} for t in rings])

    def hinge(self, bone, p, r):
        self.flesh(bone,p,(r,r*.88,r*.89),WINE,12,6)

    def tusk(self,bone,points,r,*,n=12,flat=.73):
        count=len(points)
        widths=[r*(1-(i/(count-1))**1.2)**.76+.012*r for i in range(count)]
        palette=['77654f','a38b68','cbb38a','d9c49c',IVORY]
        self.tube(bone,points,widths,[w*flat for w in widths],
                  lambda i,j:palette[round(4*i/(count-1))],finish=2,n=n)

    def eyes(self,bone,center,spacing,r,side,count=3):
        for i in range(count):
            p=V(center)+V((-spacing*i,side*spacing*i*.41,spacing*i*.23))
            size=r*(1-.15*i)
            self.skin(bone)
            self.ovoid(p,(1.4*size,1.24*size,1.19*size),SHADE,12,7)
            self.skin(bone,3)
            self.ovoid(p+V((.51*size,side*.39*size,.54*size)),(size,.95*size,.89*size),EYE,12,7)

    def chain(self, names, radii, *, shift=None, n=10, heel=True):
        pts=[self.start(b) for b in names]+[self.end(names[-1])]
        if shift:
            pts=[p+V(d) for p,d in zip(pts,shift)]
        for i,b in enumerate(names):
            a,c=pts[i:i+2]
            if heel and i==len(names)-1:
                middle=mix(a,c,.68)
                self.limb(b,a,middle,radii[i],radii[i]*.59,n=n)
                self.tusk(b,[mix(a,c,.61),mix(a,c,.78),mix(a,c,.92),c],radii[i]*.63,n=n)
            else:
                self.limb(b,a,c,radii[i],radii[i+1]*.82,n=n)
            if (c-a).length>radii[i]*1.4 and i<len(names)-1:
                self.hinge(names[i+1],c,radii[i+1]*1.08)
        return pts
