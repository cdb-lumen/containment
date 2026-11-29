"""Build the Breakwater dock suit, its four equipment sets and both LODs. MIT."""
from math import cos, sin, tau, pi, sqrt
from pathlib import Path
from tempfile import TemporaryDirectory
import struct
import zlib
import sys
import bpy
from mathutils import Matrix, Vector as V

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
K10 = HERE.parents[1] / 'k10-marine'
sys.path[:0] = [str(HERE), str(K10)]
from surfaces import Surface, pigment
from contract import export_marine, read_glb, write_glb

FABRIC, SEAL, WEAVE = '393f41', '242d31', '505c5b'
PLATE, RIM, FACE = 'c3bca7', 'ded3b9', 'd4ccb6'
IRON, STEEL, BRONZE = '475659', '839293', 'ab8661'
LENS, SIGNAL = '213f49', '97f0e1'
ACCENTS = {'breacher':'d69b42','cryo':'63accc','pyro':'d96540','arc':'9d82c3'}
D = Matrix(((0,-6.8,0,0),(6.8,0,0,0),(0,0,6.8,0),(0,0,0,1)))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(K10/'marine-contract.glb'))
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
arm.animation_data_clear()
joints={b.name:D.inverted()@(arm.matrix_world@b.head_local) for b in arm.data.bones}
tails={b.name:D.inverted()@(arm.matrix_world@b.tail_local) for b in arm.data.bones}


class Hull(Surface):
    def __init__(self, low):
        super().__init__()
        self.low=low
        self.paint=False
        self.mask=[]

    def rings(self, rows, color, weights=None):
        before=len(self.faces)
        super().rings(rows,color,weights)
        self.mask.extend([float(self.paint)]*(len(self.faces)-before))

    def sweep(self, points, radii, color, n=14, guide=(0,1,0), weights=None, power=1):
        super().sweep(points,radii,color,max(5,round(n*.64)) if self.low else n,
                      guide,weights,power)

    def object(self,name):
        obj=super().object(name)
        mask=obj.data.attributes.new('rig_paint','FLOAT','FACE')
        mask.data.foreach_set('value',self.mask)
        obj.data.transform(D)
        obj.data.update()
        return obj

    def lathe(self,start,end,profile,colors,n=16,guide=(0,1,0),power=1):
        a,b=V(start),V(end)
        self.sweep([a.lerp(b,t) for t,rx,ry in profile],[(rx,ry) for t,rx,ry in profile],
                   (lambda i,j:colors[i]) if isinstance(colors,list) else colors,n,guide,power=power)

    def tube(self,points,r,color,n=9,guide=(1,0,0)):
        self.sweep(points,[(r,r)]*len(points),color,n,guide)

    def panel(self,center,normal,up,outline,color,depth=.02,curve=0,edge=RIM,patina=None):
        """Convex-backed clipped plate; curvature wraps its sides onto the suit."""
        center,normal,up=V(center),V(normal).normalized(),V(up).normalized()
        right=up.cross(normal).normalized()
        up=normal.cross(right)
        ring=[]
        for i,(x,y) in enumerate(outline):
            a,b=outline[i-1],outline[(i+1)%len(outline)]
            for end in (a,b):
                ring.append((x*.91+end[0]*.09,y*.91+end[1]*.09))
        if self.low:
            ring=list(outline)
        if sum(x*ring[(i+1)%len(ring)][1]-y*ring[(i+1)%len(ring)][0] for i,(x,y) in enumerate(ring))<0:
            ring.reverse()
        radius=max(abs(x) for x,y in ring)
        rows=[]
        for scale,lift in [(.94,-.45),(1,0),(.966,.77),(.9,1),(.49,1.15),(.09,1.19)]:
            rows.append([center+right*x*scale+up*y*scale+
                         normal*(depth*lift-curve*(x*scale/radius)**2)
                         for x,y in ring])
        self.rings(rows,lambda i,j: [IRON,edge,patina or color,color,color,color][i])

    def wrap(self, a, b, outward, sections, color, rim=RIM):
        """Stamped wrap loft. Each end has an arched cutaway at the hinge."""
        a,b=V(a),V(b)
        axis=(b-a).normalized()
        normal=V(outward)
        normal=(normal-axis*axis.dot(normal)).normalized()
        tangent=axis.cross(normal)
        steps=8 if self.low else 14
        rows=[]
        for t,radius,extent,edge_curve in sections:
            row=[]
            for inner in [False,True]:
                for j in (reversed(range(steps+1)) if inner else range(steps+1)):
                    u=2*j/steps-1
                    angle=u*extent
                    # A structural centre rib has a wide shallow bevel. The
                    # hinge cutouts and folded return lip are part of the mesh.
                    ridge=.006*(1-abs(u))**4
                    r=radius+ridge-(.008 if inner else 0)
                    row.append(a.lerp(b,t+edge_curve*u*u)+
                               (normal*cos(angle)+tangent*sin(angle))*r)
            rows.append(row)
        def tone(i,j):
            if j>steps: return IRON
            if i==0 or i==len(rows)-1: return STEEL
            if j in (0,steps): return rim
            return color
        self.rings(rows,tone)

    def print_mark(self,center,normal,up,outline,color):
        """Project stencil vertices onto the finished local hull, with a 0.6mm film."""
        from mathutils.bvhtree import BVHTree
        if not hasattr(self,'stencil_surface'):
            self.stencil_surface=BVHTree.FromPolygons(self.points,self.faces)
        n=V(normal).normalized()
        right=V(up).cross(n).normalized()
        up=n.cross(right)
        contour=[]
        for x,y in outline:
            start=V(center)+right*x+up*y
            loc,local_normal,index,dist=self.stencil_surface.ray_cast(start,-n,.48)
            if loc is None: return
            contour.append(loc+local_normal*.0006)
        # Triangulate in the authored plane to preserve concave stencil shapes.
        from mathutils.geometry import tessellate_polygon
        plane=[V((x,y,0)) for x,y in outline]
        for tri in tessellate_polygon([plane]):
            pts=[contour[j] for j in tri]
            if (pts[1]-pts[0]).cross(pts[2]-pts[0]).dot(n)<0: pts.reverse()
            base=len(self.points)
            for v in pts:
                self.points.append(v)
                self.colors.append(pigment(color))
                self.weights.append(self.bone)
                self.finishes.append(1)
            self.faces.append(tuple(base+k for k in range(3)))
            self.mask.append(0.)

    def can(self,center,axis,length,r,color):
        a,b=V(center)-V(axis)*length/2,V(center)+V(axis)*length/2
        guide=(0,1,0) if abs(V(axis).y)<.9 else (1,0,0)
        self.lathe(a,b,[(t,r*k,r*k) for t,k in [(0,.45),(.04,.76),(.10,.96),(.16,1),(.84,1),(.90,.96),(.96,.76),(1,.45)]],
                   [IRON,STEEL,color,color,color,color,STEEL,IRON],18,guide)

    def dome(self,center,radii,color,n=16,m=8):
        self.ovoid(center,radii,color,n,5 if self.low else m)


def scaled(outline,w,h):
    return [(x*w,y*h) for x,y in outline]


KITE=[(-.84,.80),(-.35,1),(.64,.94),(1,.53),(.77,-.49),(.30,-.98),(-.40,-.89),(-.93,-.27)]
CLIP=[(-.76,1),(.67,1),(1,.69),(1,-.6),(.72,-1),(-.73,-1),(-1,-.72),(-1,.71)]
CHEST=[(-.97,.53),(-.65,.98),(-.30,.88),(0,.75),(.30,.88),(.65,.98),(.97,.53),
       (.86,-.31),(.44,-.69),(0,-1),(-.44,-.69),(-.86,-.31)]


def helmet(h):
    h.bone='head'
    # The rear of the ceramic bell reaches down over the nape. At the front it
    # ends at a forward peak, leaving the curved respirator window exposed.
    n=24 if h.low else 36
    h.finish=0
    h.dome((0,.018,1.868),(.135,.129,.145),SEAL,20,11)
    rows=[]
    for rx,ry,zc in [(.098,.095,1.86),(.148,.157,1.884),(.151,.164,1.892),
                      (.147,.154,1.912),(.129,.133,1.972),(.082,.085,2.008),(.022,.030,2.020)]:
        row=[]
        for i in range(n):
            a=tau*i/n
            f=max(0,sin(a))
            y=(ry+.029*f**5)*sin(a)
            fall=(1-min(1,(zc-1.86)/.15))*(.031*f-.060*(1-f)**2)
            row.append((rx*cos(a),.022+y,zc+fall))
        rows.append(row)
    h.rings(rows,lambda i,j:[SEAL,IRON,STEEL,PLATE,FACE,FACE,'ded4bb'][i])
    # Smoke-glass facepiece has a wide horizontal glint that follows the lens.
    h.finish=3
    rows=[]
    for z,rx,ry,extent in [(1.80,.095,.122,1.12),(1.817,.115,.138,1.31),
                           (1.873,.142,.151,1.44),(1.901,.142,.160,1.40),(1.914,.135,.152,1.31)]:
        front=[(rx*sin(a),.032+ry*cos(a),z+.015*cos(a)) for a in
               [-extent+2*extent*j/16 for j in range(17)]]
        rows.append(list(reversed(front))+[(0,.041,z-.004)])
    h.rings(rows,lambda i,j:['252e33','284149','345562','9b9679','344b50'][i])
    h.finish=1
    h.panel((0,.146,1.802),(0,.93,-.24),(0,0,1),scaled(KITE,.078,.055),IRON,.015,.018,STEEL)
    h.panel((0,.168,1.805),(0,.97,-.2),(0,0,1),scaled(CLIP,.062,.027),STEEL,.007,.008,IRON)
    for lx in [-.025,0,.025]:
        h.panel((lx,.174,1.804),(0,.98,-.18),(0,0,1),scaled(CLIP,.005,.014),SEAL,.003,.001,IRON)
    for side in [-1,1]:
        d=(side,0,0)
        h.lathe((side*.104,.030,1.85),(side*.156,.030,1.85),
                [(0,.057,.063),(.68,.062,.065),(.88,.059,.061),(1,.050,.053)],
                [SEAL,IRON,STEEL,PLATE],16,(0,1,0))
        # Vent cage, recessed under a short earpiece rail.
        for z in (1.832,1.849,1.866):
            h.panel((side*.157,.027,z),d,(0,0,1),scaled(CLIP,.023,.0038),SEAL,.002,0,IRON)
    h.finish=0
    h.panel((0,-.150,1.886),(0,-1,.15),(0,0,1),scaled(CLIP,.069,.041),IRON,.009,.013,STEEL)
    h.finish=1
    h.sweep([(0,-.144,1.915),(0,-.109,1.973),(0,-.048,2.013),
             (0,.027,2.028),(0,.085,2.015),(0,.135,1.988)],
            [(.038,.009),(.052,.014),(.055,.013),(.046,.010),(.032,.008),(.015,.004)],
            lambda i,j: STEEL if j in (0,7) else '9c9f91',14,(1,0,0),power=.70)
    for sign in [-1,1]:
        h.finish=2
        h.panel((sign*.031,-.162,1.89),(0,-1,.2),(0,0,1),
                scaled(CLIP,.017,.006),SIGNAL,.002,.001,LENS)


def suit(h):
    h.finish=0
    centers=[(0,.022,z) for z in [.91,.966,1.048,1.13,1.20,1.29,1.39,1.51,1.60,1.65]]
    widths=[.096,.162,.198,.179,.137,.149,.206,.239,.218,.122]
    depths=[.104,.126,.134,.118,.108,.120,.151,.147,.107,.083]
    skins=['hips','hips','hips',{'hips':.68,'spine':.32},'spine',{'spine':.76,'ribs':.24},
           {'spine':.28,'ribs':.72},'ribs','ribs','ribs']
    h.sweep(centers,list(zip(widths,depths)),FABRIC,24,(1,0,0),skins,.87)
    h.bone='spine'
    for z,w,d in [(1.17,.151,.115),(1.216,.144,.115),(1.26,.153,.119)]:
        h.lathe((0,.025,z-.012),(0,.025,z+.012),[(0,w*.98,d),(.3,w,d+.006),(.7,w,d+.006),(1,w*.98,d)],
                [SEAL,WEAVE,WEAVE,FABRIC],18,(1,0,0),.88)
    h.bone='hips'
    h.lathe((0,.022,1.055),(0,.022,1.126),[(0,.177,.124),(.15,.196,.146),(.86,.193,.143),(1,.178,.132)],
            [SEAL,IRON,IRON,STEEL],24,(1,0,0),.74)
    h.panel((0,.165,1.091),(0,1,0),(0,0,1),scaled(CLIP,.047,.032),BRONZE,.011,0,STEEL)
    h.bone='ribs';h.finish=1
    h.panel((0,.169,1.465),(0,1,.10),(0,0,1),scaled(CHEST,.216,.172),PLATE,.029,.086,RIM)
    # A separate floating gorget overlaps the chest at the clavicles.
    h.panel((0,.143,1.594),(0,.92,.39),(0,0,1),
            [(-.183,.020),(-.130,.063),(-.068,.051),(0,.024),(.068,.051),(.130,.063),
             (.183,.020),(.110,-.017),(0,-.054),(-.110,-.017)],FACE,.018,.063,RIM)
    h.panel((0,-.130,1.46),(0,-1,.05),(0,0,1),scaled(CHEST,.194,.170),IRON,.022,.054,STEEL)
    # Docking collar, paired umbilical latches and an inset sternum split.
    h.tube([(-.196,.094,1.508),(-.132,.163,1.438),(0,.203,1.365),
            (.125,.165,1.433),(.196,.098,1.50)],.007,STEEL,8,(0,0,1))
    for sign in [-1,1]:
        h.panel((sign*.159,.125,1.46),(sign*.45,.89,0),(0,0,1),
                scaled(CLIP,.020,.043),IRON,.008,.003,STEEL)
        h.bone='hips'
        h.panel((sign*.173,-.032,1.054),(sign,-.20,.04),(0,0,1),
                scaled(CLIP,.070,.065),'6a6559',.028,.016,IRON)
        h.bone='ribs'
    # Small inset dark docking latch and a single chipped nacre chevron.
    h.panel((.065,.211,1.502),(0,1,.09),(0,0,1),scaled(CLIP,.037,.024),IRON,.003,.004,STEEL)
    h.finish=2
    h.panel((.065,.223,1.510),(0,1,.10),(0,0,1),scaled(CLIP,.020,.0045),SIGNAL,.002,0,LENS)
    h.finish=0;h.bone='neck'
    h.lathe((0,.008,1.626),(0,.019,1.803),[(0,.100,.088),(.15,.103,.091),(.34,.081,.073),(.78,.075,.072),(1,.082,.071)],
            [STEEL,IRON,SEAL,WEAVE,FABRIC],20,(1,0,0))
    helmet(h)

    for side,suffix in [(1,'.R'),(-1,'.L')]:
        thigh,shin,ankle,foot=[joints[n+suffix] for n in ['thigh','shin','ankle','foot']]
        arm,elbow,wrist=[joints[n+suffix] for n in ['upper_arm','forearm','hand']]
        # From crotch to ankle and shoulder to wrist, the bellows have real
        # blended skin rows. Rigid plates end before each bending zone.
        for top,mid,end,first,second,r0,r1,r2 in [
            (thigh,shin,ankle,'thigh','shin',.138,.089,.071),
            (arm,elbow,wrist,'upper_arm','forearm',.093,.062,.048)]:
            b1,b2=first+suffix,second+suffix
            pts=[top,top.lerp(mid,.14),top.lerp(mid,.37),top.lerp(mid,.74),top.lerp(mid,.91),
                 mid,mid.lerp(end,.11),mid.lerp(end,.33),mid.lerp(end,.67),end]
            rs=[r0*.77,r0,r0*.97,r1*1.16,r1*1.04,r1,r1*1.11,r1*1.25,r2*1.16,r2]
            h.finish=0
            h.sweep(pts,[(r*.94,r) for r in rs],lambda i,j: WEAVE if i==5 else FABRIC,16,(1,0,0),
                    [b1,b1,b1,b1,{b1:.78,b2:.22},{b1:.50,b2:.50},{b1:.10,b2:.90},b2,b2,b2])
        h.finish=1;h.bone='thigh'+suffix
        h.wrap(thigh,shin,(side*.90,.45,0),[
            (.15,.149,1.37,.055),(.18,.151,1.47,.052),(.34,.146,1.65,.025),
            (.58,.130,1.55,-.025),(.74,.116,1.28,-.045),(.765,.109,1.20,-.045)],PLATE)
        h.bone='shin'+suffix
        h.panel(shin+V((side*.007,.094,.004)),(side*.15,.985,.1),(0,0,1),
                scaled(CLIP,.085,.083),FACE,.023,.026)
        h.wrap(shin,ankle,(side*.48,.88,0),[
            (.16,.122,1.41,.06),(.19,.126,1.54,.047),(.32,.127,1.74,.024),
            (.57,.108,1.75,-.01),(.84,.090,1.50,-.04),(.89,.084,1.30,-.05)],PLATE)
        h.wrap(shin,ankle,(side*.30,-.95,0),[
            (.22,.116,.82,.05),(.26,.122,.95,.04),(.43,.120,1.06,.01),
            (.69,.101,.76,-.025),(.73,.096,.60,-.03)],IRON,STEEL)
        h.bone='foot'+suffix
        cx=side*.184
        outline=[(-.068,-.138),(.065,-.138),(.085,-.108),(.082,.077),(.091,.145),(.077,.185),
                 (.042,.207),(-.063,.200),(-.090,.163),(-.084,-.083)]
        for sections,colors in [([(0,.92),(.011,1),(.037,1),(.048,.93)], [SEAL,SEAL,IRON,STEEL]),
                                ([(.040,.93),(.072,.97),(.108,.87),(.147,.61)],[SEAL,WEAVE,IRON,FABRIC])]:
            h.rings([[(cx+x*k,-.006+y*k,z+.006*(1-k)) for x,y in outline] for z,k in sections],
                    lambda i,j:colors[i])
        toe=[(-.080,.039),(.077,.034),(.094,.103),(.087,.162),(.062,.201),(-.049,.207),(-.082,.186),(-.092,.147)]
        h.rings([[(cx+x*k,.123+(y-.123)*k,z+.027*(.205-y)/.17) for x,y in toe]
                 for z,k in [(.055,.93),(.061,1),(.079,1.025),(.100,.94),(.117,.77),(.126,.16)]],
                lambda i,j:[SEAL,IRON,STEEL,PLATE,FACE,FACE][i])
        h.panel((cx,-.119,.096),(0,-1,.03),(0,0,1),scaled(CLIP,.067,.047),IRON,.012,.009,STEEL)
        # Ankle sleeve overlaps the boot top during the running clip.
        h.bone='ankle'+suffix
        h.dome(ankle,(.076,.080,.079),FABRIC,14,7)
        h.bone='upper_arm'+suffix
        h.dome(arm.lerp(elbow,.10),(.100,.104,.097),IRON,16,8)
        h.wrap(arm,elbow,(side*.93,.24,.10),[
            (-.10,.091,1.30,.13),(-.045,.111,1.51,.12),(.10,.118,1.65,.055),
            (.25,.113,1.65,-.02),(.38,.100,1.28,-.075),(.41,.098,1.17,-.08)],PLATE)
        h.bone='forearm'+suffix
        h.wrap(elbow,wrist,(side*.86,.40,0),[
            (.14,.078,1.31,.075),(.23,.088,1.54,.06),(.38,.091,1.80,.02),
            (.63,.078,1.74,-.02),(.81,.067,1.34,-.045),(.84,.065,1.23,-.045)],PLATE)
        h.bone='hand'+suffix
        knuckles=sum((joints['finger_'+finger+'.01'+suffix] for finger in ['index','middle','ring','pinky']),V())/4
        h.lathe(wrist,knuckles,[(0,.047,.045),(.18,.057,.050),(.63,.064,.045),(.93,.061,.041),(1,.043,.031)],
                [SEAL,WEAVE,FABRIC,FABRIC,SEAL],14,(0,1,0),.68)
        h.panel(wrist.lerp(knuckles,.56)+V((side*.033,0,.011)),(side,.05,.13),knuckles-wrist,
                scaled(CLIP,.045,.047),IRON,.011,.011,STEEL)
        for finger in ['finger_index','finger_middle','finger_ring','finger_pinky','thumb']:
            for i in range(1,4):
                b=f'{finger}.0{i}'+suffix
                h.bone=b
                r=(.0159 if finger=='thumb' else .0143)*(1-.105*(i-1))
                h.lathe(joints[b],tails[b],[(0,r*.89,r*.88),(.22,r,r),(.71,r*.93,r*.91),(1,r*.77,r*.75)],
                        [SEAL,WEAVE,FABRIC,SEAL],9,(0,1,0))


    # Permanent off-white pressure shell carries a stencilled dock registration
    # and two oblique dark marks on one greave. The paint inherits the plate bone.
    h.bone='ribs'
    seven=[(-.017,.021),(.016,.021),(.016,.012),(-.002,-.022),(-.014,-.022),
           (.004,.010),(-.017,.010)]
    h.print_mark((-.062,.32,1.489),(0,1,.10),(0,0,1),seven,'3a5155')
    h.print_mark((-.086,.32,1.489),(0,1,.10),(0,0,1),
                 [(-.004,.019),(.004,.019),(.004,-.021),(-.004,-.021)],'3a5155')
    for s,side in [(1,'.R'),(-1,'.L')]:
        h.bone='thigh'+side
        up=V((0,0,1));n=V((s*.88,.47,0))
        h.print_mark(joints['thigh'+side].lerp(joints['shin'+side],.27)+n*.25,
                     n,up,[(-.046,.010),(.045,.010),(.039,-.003),(-.052,-.003)],'647677')
    h.bone='shin.R'
    n=V((.35,.94,.1))
    for k in (0,.027):
        h.print_mark(joints['shin.R'].lerp(joints['ankle.R'],.51)+n*.22+V((0,0,k)),n,(0,0,1),
                     [(-.039,-.021),(.035,.019),(.035,.030),(-.039,-.008)],'596d72')


def outfit(h,rig):
    accent=ACCENTS[rig]
    h.bone='ribs'
    h.finish=1
    h.panel((0,-.151,1.43),(0,-1,.09),(0,0,1),scaled(CLIP,.151,.184),IRON,.055,.028,STEEL)
    # Upper load-transfers slope away from the helmet, leaving the nape exposed.
    for side in [-1,1]:
        h.tube([(side*.115,-.192,1.57),(side*.133,-.110,1.64),
                (side*.148,-.044,1.65),(side*.152,.032,1.62)],.022,IRON,10)
    side=1 if rig=='pyro' else -1
    suffix='.R' if side==1 else '.L'
    upper=joints['upper_arm'+suffix]
    elbow=joints['forearm'+suffix]
    wrist=joints['hand'+suffix]
    h.bone='upper_arm'+suffix
    normal=V((side*.78,-.16,.60)).normalized()
    h.paint=True
    outline=KITE if rig in ('arc','cryo') else CLIP
    h.panel(upper.lerp(elbow,.13)+normal*.122,normal,(0,0,1),
            scaled(outline,.120,.104),accent,.021,.041,STEEL)
    h.paint=False
    h.bone='ribs'
    if rig=='breacher':
        # Offset long-stroke hydraulic tool with twin return rods. The large
        # chamfered load shoe is articulated on the support-side forearm.
        a=V((-.112,-.212,1.235));b=V((.096,-.212,1.64))
        direction=(b-a).normalized()
        h.can(a.lerp(b,.44),direction,.315,.072,IRON)
        h.paint=True
        h.can(a.lerp(b,.72),direction,.13,.079,accent)
        h.paint=False
        h.lathe(b-direction*.075,b+direction*.078,[(0,.041,.041),(.65,.041,.041),(.70,.062,.062),(1,.062,.062)],
                [STEEL,STEEL,IRON,IRON],14)
        for side in [-1,1]:
            offset=V((side*.075,-.01,-side*.025))
            h.tube([a+offset,b+offset],.014,STEEL,10)
        h.bone='forearm.L'
        n=V((-.84,.06,.53))
        c=elbow.lerp(wrist,.47)+n*.094
        shape=[(-.88,-.58),(-.53,-1),(.60,-1),(1,-.48),(.91,.74),(.47,1),(-.62,.95),(-1,.48)]
        h.panel(c+n*.020,n,elbow-wrist,scaled(shape,.133,.198),IRON,.036,.025,STEEL)
        h.paint=True
        h.panel(c+n*.052,n,elbow-wrist,scaled(shape,.117,.18),accent,.014,.023,RIM)
        h.paint=False
        for u in [-1,1]:
            pos=c+n*.073+(elbow-wrist).normalized()*u*.107
            h.panel(pos,n,elbow-wrist,scaled(CLIP,.066,.009),SEAL,.003,.006,IRON)
    elif rig=='cryo':
        # Narrow-necked dewars share a central copper manifold. The rear and
        # top reveal the gap between the cylinders in the game camera.
        for s in [-1,1]:
            x=s*.099
            a=V((x,-.200,1.16));b=V((x+s*.043,-.237,1.75))
            h.paint=True
            h.lathe(a,b,[(t,r,r) for t,r in [(0,.032),(.055,.064),(.13,.078),(.74,.078),
                    (.83,.072),(.90,.041),(.93,.03),(1,.029)]],
                    [IRON,STEEL,accent,accent,'b4c8c5',STEEL,IRON,BRONZE],18)
            h.paint=False
            for t in (.23,.65):
                p=a.lerp(b,t)
                h.can(p,(b-a).normalized(),.029,.081,IRON)
            h.tube([b,b+V((0,-.02,.025)),(.055*s,-.268,1.787),(0,-.259,1.753)],.016,BRONZE,10)
        h.can((0,-.228,1.49),(0,0,1),.21,.039,STEEL)
        h.bone='forearm.L'
        h.can(elbow.lerp(wrist,.37)+V((-.069,-.028,0)),(wrist-elbow).normalized(),.14,.036,accent)
    elif rig=='pyro':
        # Hot-work pack: transverse fuel reservoir below a louvered refractory
        # shroud. Two asymmetric open stacks carry the recognisable exhaust end.
        for z,length,r in [(1.30,.32,.086),(1.45,.34,.078)]:
            h.paint=True
            h.can((0,-.231,z),(1,0,0),length,r,accent)
            h.paint=False
            for s in [-1,1]:
                h.can((s*.095,-.231,z),(1,0,0),.023,r+.003,IRON)
        for s in [-1,1]:
            a=V((s*.099,-.220,1.47));b=V((s*.166,-.252,1.70+(s+1)*.027))
            h.lathe(a,b,[(0,.055,.057),(.36,.062,.062),(.47,.055,.055),(.70,.055,.055),
                         (.86,.071,.068),(.96,.075,.071),(1,.063,.059)],
                    [IRON,BRONZE,IRON,IRON,STEEL,STEEL,SEAL],14,(0,1,0),.73)
            h.panel(b+(b-a).normalized()*.003,(b-a).normalized(),(0,-1,0),scaled(CLIP,.046,.043),
                    SEAL,.002,0,IRON)
        h.bone='forearm.R'
        h.tube([elbow.lerp(wrist,.12)+V((.052,-.027,0)),elbow.lerp(wrist,.47)+V((.081,-.023,0)),
                wrist+V((.043,-.016,.022))],.020,BRONZE,9)
    else:
        # The induction yoke has open, tilted copper-core loops, ceramic
        # terminals and a violet capacitor spine; daylight shows through it.
        for s in [-1,1]:
            rail=[(s*.065,-.223,1.32),(s*.124,-.248,1.38),(s*.190,-.248,1.54),
                  (s*.218,-.235,1.715),(s*.187,-.218,1.782),(s*.125,-.202,1.803),
                  (s*.074,-.193,1.743),(s*.064,-.194,1.61)]
            h.tube(rail,.029,BRONZE,12,(0,1,0))
            h.paint=True
            h.tube(rail[2:7],.034,accent,12,(0,1,0))
            h.paint=False
            for index in (0,-1):
                h.dome(rail[index],(.048,.046,.045),STEEL,12,7)
        a=(0,-.217,1.18);b=(0,-.219,1.65)
        profile=[(0,.051,.049),(.05,.069,.063)]
        colors=[IRON,STEEL]
        for i in range(4):
            for t,r,c in [(.12,.049,'675775'),(.16,.079,accent),(.22,.079,accent),(.25,.050,IRON)]:
                profile.append((t+i*.205,r,r*.92));colors.append(c)
        profile.extend([(.93,.048,.045),(1,.036,.035)]);colors.extend([STEEL,BRONZE])
        h.lathe(a,b,profile,colors,14)
        h.bone='forearm.L'
        h.panel(elbow.lerp(wrist,.50)+V((-.075,.009,.005)),(-1,.04,.16),elbow-wrist,
                scaled(KITE,.047,.080),accent,.022,.016,BRONZE)


def palette_png(path,values):
    def chunk(kind,body):
        raw=kind+body
        return struct.pack('>I',len(body))+raw+struct.pack('>I',zlib.crc32(raw))
    header=struct.pack('>IIBBBBB',len(values),1,8,2,0,0,0)
    pixels=bytes([0]+[v for rgb in values for v in rgb])
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(pixels))+chunk(b'IEND',b''))


meshes=[]
for low in [False,True]:
    suffix='__lod_low' if low else ''
    body=Hull(low)
    suit(body)
    meshes.append(body.object('k10-body'+suffix))
    for rig in ACCENTS:
        equipment=Hull(low)
        outfit(equipment,rig)
        meshes.append(equipment.object('k10-rig-'+rig+suffix))

with TemporaryDirectory() as tmp:
    rough=Path(tmp)/'breakwater-finish.png'
    light=Path(tmp)/'breakwater-signals.png'
    # Unfiltered four-chip palette: pressure fabric, ceramic/hardware, running
    # lights, smoked faceplate. Albedo is independent linear vertex paint.
    palette_png(rough,[(255,191,14),(255,106,54),(255,93,43),(255,41,101)])
    palette_png(light,[(0,0,0),(0,0,0),(120,231,213),(0,0,0)])
    material={'name':'Breakwater dock suit','pbrMetallicRoughness':{'metallicRoughnessTexture':{'index':0}},
              'emissiveTexture':{'index':1},'emissiveFactor':[1,1,1]}
    output=HERE/'marine.glb'
    export_marine(meshes,output,material=material,images=[rough,light])
    doc,binary=read_glb(output)
    doc['asset']['generator']='Containment Breakwater marine / Blender 5.3'
    doc['asset']['copyright']=doc['asset']['copyright'].replace('Original K10 mesh geometry and textures','Original Breakwater mesh geometry and finishes')
    mesh_ids={mesh['name']:i for i,mesh in enumerate(doc['meshes'])}
    for node in doc['nodes']:
        name=node['name']
        if name.endswith('__lod_low'):
            full=name.removesuffix('__lod_low')
            lod={'perf13LOD':'low','perf13SourceMesh':mesh_ids[full]}
            doc['meshes'][node['mesh']]['extras']=lod
            node['extras'].update(**lod,perf13SourceNode=full,perf13Purpose='shadow')
    doc['samplers'][0].update(magFilter=9728,minFilter=9728)
    write_glb(doc,binary[:doc['buffers'][0]['byteLength']],output)
