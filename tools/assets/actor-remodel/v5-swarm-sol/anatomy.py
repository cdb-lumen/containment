"""Original V5 Swarm geometry in the retained skeletons' Z-up space. MIT."""
from contextlib import contextmanager
from math import cos, sin, pi, tau

from mathutils import Vector as V

from sculpt import Animal

SHELL = {'under': '223b3d', 'lip': 'a88152', 'groove': '33302b', 'shell': '426e70'}


@contextmanager
def zone(m, role, mask=0):
    before = m.role, m.mask
    m.role, m.mask = role, mask
    try:
        yield
    finally:
        m.role, m.mask = before


FINISH_TAGS = {'plate': 1, 'copper': 2, 'shoulder': 3, 'oral': 4,
               'reservoir': 5, 'vial': 6, 'throat': 7, 'bronze': 8, 'ankle': 9,
               'muzzle': 10, 'bore': 11, 'spitter_leg': 12}


def make_artist(kit):
    class Brood(kit.recording(Animal)):
        def __init__(self, *args):
            super().__init__(*args)
            self.finish_parts = {}

        def tag(self, kind, origin=(0, 0, 0), axis=(0, 0, 1), depth=1):
            self.finish_parts[self._part] = (FINISH_TAGS[kind], tuple(origin), tuple(axis), depth)

        def plate(self, bone, center, length, width, height, *, tag=None, **shape):
            if tag:
                yaw, pitch, roll = (shape.get(k, 0) for k in ('yaw','pitch','roll'))
                along = V((cos(yaw)*cos(pitch), sin(yaw)*cos(pitch), sin(pitch)))
                out = V((-sin(yaw), cos(yaw), 0))
                normal = along.cross(out)*cos(roll) - out*sin(roll)
                self.tag(tag, center, normal, height)
            kit.tergite(self, bone, center, length, width, height, palette=SHELL, **shape)
    return Brood


def loft(m, centers, radii, weights, *, n=16, base='633350', colors=None, guide=(0, 1, 0), power=.94):
    """One closed, continuously skinned loft. Each ring is tied to a station in the joint chain."""
    m.skin(weights[0] if isinstance(weights[0], str) else next(iter(weights[0])), 1)
    m.sweep(centers, radii, colors or (lambda i, j: base), n, guide, weights=weights, power=power)


def limb(m, joints, points, radii, *, n=12, major=(), horns=(), front=False, cuff=False, shoulder=False):
    """An uninterrupted flexor underlay with flush sleeves on the loaded lengths."""
    r = list(radii)
    p = [V(a) for a in points]
    rings, widths, weights, colors = [p[0]], [r[0]], [joints[0]], ['5c2d49']
    major = tuple(major)
    for i, (a, b) in enumerate(zip(p, p[1:])):
        parent, current = joints[max(i-1, 0)], joints[min(i, len(joints)-1)]
        for t, swell in ((.22, 1.07), (.56, 1.12), (.83, 1.02), (1., 1.)):
            rings.append(a.lerp(b, t))
            widths.append(((1-t)*r[i]+t*r[i+1])*swell)
            w = .54*(1-t)**2
            weights.append({parent: w, current: 1-w} if parent != current else current)
            colors.append('a3835a' if i == len(p)-2 else ('79465d' if t == .56 else '60304a'))
    # Move the joint loop's weights halfway between its siblings; the same vertices
    # then close the fold when the preserved attack and gait take it through rotation.
    for i in range(1, len(joints)):
        prev, cur = joints[i-1:i+1]
        weights[i*4] = {prev: .47, cur: .53} if prev != cur else cur
    with zone(m, 'flesh'):
        loft(m, rings, [(w,w*.79) for w in widths], weights, n=n,
             colors=lambda i,j: colors[i])
    for i in major:
        a,b = p[i:i+2]
        current=joints[i]
        # Both ends of the armor dive into the flexible underlay, not a second joint.
        ts=(.18,.24,.31,.48,.67,.80,.85)
        ws=[(r[i]*(1-t)+r[i+1]*t)*f for t,f in zip(ts,(.79,1.12,1.31,1.32,1.23,1.08,.72))]
        if shoulder and i==major[0]:
            m.tag('shoulder', a, (b-a).normalized(), (b-a).length)
        m.tube(current,[a.lerp(b,t) for t in ts],ws,[w*.88 for w in ws],
               ['352d36','a47a51','426d70','426d70','365960','92724c','472f38'],n=n,power=.74)
    if horns:
        a,b = p[-2:]
        start = horns[0]
        if cuff:
            end = min(.91, start + (.065 if front else .19))
            begin = start - (.22 if front else .35)
            station = [begin+(end-begin)*i/12 for i in range(13)]
            ridges = [.92,1.02,1.07,1.28,1.03,1.25,1.02,1.24,1.01,1.19,1.04,1.15,.84]
            radius = [(r[-2]*(1-max(0,t))+r[-1]*max(0,t))*w for t,w in zip(station,ridges)]
            points = [a.lerp(b,t) if t>=0 else a.lerp(p[-3],-t) for t in station]
            hues = ['573c47','694654','503638','91704f','443238','aa8461','513740',
                    'ac8259','543943','9b7756','583d41','87664c','634938']
            axis=(points[-1]-points[0]).normalized()
            m.tag('ankle',points[0],axis,(points[-1]-points[0]).length)
            m.tube(joints[-1],points,radius,[w*.87 for w in radius],hues,n=n,power=.93)
        points = [a.lerp(b, t) for t in horns]
        radius = (r[-2]*(1-start)+r[-1]*start)*(1.36 if front else 1.24) if cuff else r[-2]*1.18
        with zone(m, 'ivory'):
            m.tusk(joints[-1], points, radius, n=n, flat=.74 if front else .86)


def lens(m, joint, p, radius, *, cyan=False, vent=False):
    """Set a lens mostly inside intersecting anatomy, with a ceramic socket and bright crown."""
    r = radius
    p=V(p)
    m.skin(joint)
    m.ovoid(p,(1.28*r,1.30*r,1.05*r),'192c31',12,6)
    with zone(m,'glow',.7 if cyan else 1):
        m.skin(joint,3)
        m.ovoid(p+V((r*.28,0,r*.44)),(r*(1.34 if vent else 1),.84*r,.64*r),
                '39868d' if cyan else 'ffb75a',12,6)


def sickle(m, bone, path, width, s, *, teeth=5):
    """A sharpened curved edge with continuous, in-mesh serrations rather than floating teeth."""
    p = [V(x) for x in path]
    centers, scalars = [], []
    for i in range(len(p)-1):
        for sub in range(3):
            centers.append(p[i].lerp(p[i+1],sub/3))
            scalars.append((i+sub/3)/(len(p)-1))
    centers.append(p[-1]); scalars.append(1.)
    n=14
    rows=[]
    for i,(center,t) in enumerate(zip(centers,scalars)):
        axis=(centers[min(i+1,len(centers)-1)]-centers[max(0,i-1)]).normalized()
        cross=axis.cross(V((0,0,1))).normalized()
        if cross.y*s<0:
            cross.negate()
        up=axis.cross(cross).normalized()
        broad=(.64+.57*sin(pi*t**.74))*(1-t**2.25)**.64+.013
        row=[]
        shoulder=1+.8*(i%3==2 and i//3<teeth and i>=3)*sin(pi*t)**.52
        for j in range(n):
            angle=tau*j/n
            k=cos(angle)
            side=k*(shoulder if k<0 else 1)
            row.append(center+cross*(width*broad*side)+up*(width*broad*.36*sin(angle)))
        rows.append(row)
    with zone(m,'ivory'):
        m.skin(bone,2)
        m.rings(rows,lambda i,j: '8f6b51' if i<3 else 'd8c49d' if cos(tau*j/n)>-.36 else 'f0e2c2')


def crawler(m):
    elite=m.rank=='elite'
    with zone(m,'flesh'):
        outline=[(-.92,.48,.028,.028,'tail'),(-.78,.49,.18,.12,'tail'),(-.54,.48,.29,.177,'tail'),
                 (-.30,.46,.31,.205,{'tail':.77,'chest':.23}),(-.06,.47,.33,.204,{'tail':.30,'chest':.70}),
                 (.18,.47,.34,.19,'chest'),(.37,.45,.28,.15,'chest'),(.53,.44,.20,.10,'chest'),
                 (.625,.427,.054,.042,'chest')]
        loft(m,[(x,0,z) for x,z,w,h,b in outline],[(w,h) for x,z,w,h,b in outline],
             [b for x,z,w,h,b in outline],n=28)
    plates=[(.37,.585,.285,.307,.146,'chest'),(.083,.651,.233,.345,.128,'chest'),
            (-.132,.658,.218,.323,.126,{'chest':.68,'tail':.32}),
            (-.34,.628,.216,.297,.118,'tail'),(-.54,.596,.195,.251,.105,'tail'),
            (-.708,.556,.172,.177,.081,'tail'),(-.821,.522,.129,.100,.060,'tail')]
    for i,(x,z,l,w,h,b) in enumerate(plates):
        m.plate(b,(x,0,z),l,w*(1.07 if elite else 1),h*(1.14 if elite else 1),
                pitch=-.24 if i==0 else .13,keel=.41,rake=.29 if i else .14,n=22,
                tag='copper' if i==1 else 'plate')
    for s,side in ((1,'left'),(-1,'right')):
        root=f'antenna_{side}0'
        # The retained idle folds both jaws inward. Bow the blade outward in bind
        # space and keep its pointed contact end on the original attack anchor.
        blade=[(.413,s*.136,.447),(.506,s*.267,.453),(.624,s*.421,.447),
               (.730,s*.476,.417),(.814,s*.407,.378),(.928 if elite else .88,s*.30,.357)]
        sickle(m,root,blade,(.067 if elite else .059)*1.18,s,teeth=5)
        with zone(m,'flesh'):
            m.tube(root,[(.336,s*.066,.475),(.419,s*.158,.459),(.527,s*.285,.449)],
                   [.063,.090,.061],[.055,.065,.044],'60344c',finish=1,n=14)
        with zone(m,'ivory'):
            m.tusk(f'antenna_lower_{side}0',[(.447,s*.084,.417),(.524,s*.110,.367),(.558,s*.084,.334),
                   (.610,s*.041,.365)],.053,n=10)
        for k,r in enumerate((.047,.031,.023)):
            lens(m,'chest',(.553-.081*k,s*(.175+.050*k),.542+.027*k),r)
        for k,r in enumerate((.033,.026,.022)):
            lens(m,'tail',(-.25-.15*k,s*(.324-.022*k),.480-.014*k),r,cyan=elite or k==1,vent=True)
        if elite:
            for x,z,r in ((.033,.69,.085),(-.232,.68,.080),(-.51,.64,.06)):
                with zone(m,'ivory'):
                    m.tusk('chest' if x>-.1 else 'tail',[(x,s*.254,z-.025),(x-.065,s*.307,z+.068),
                           (x-.155,s*.353,z+.095),(x-.211,s*.423,z+.080)],r,n=12)
    for i in range(6):
        upper,lower=f'leg{i}_upper',f'leg{i}_lower'
        a,k,c=m.start(upper),m.start(lower),m.end(lower)
        s=1 if k.y>0 else -1
        fore=i in (0,5)
        mid=i in (1,4)
        c.y+=s*(.22 if fore else .085 if mid else .17)
        c.x+=.22 if fore else -.05 if not mid else .025
        c.z=.018 if fore else .012
        hip=a+V((.001,-s*.058,0))
        sh=a.lerp(k,.25)
        shin=k.lerp(c,.70)
        core='chest' if fore or mid else 'tail'
        limb(m,[core,upper,lower,lower],[hip,sh,k,shin,c],
             [.077,.079,.090 if fore else .081,.054 if fore else .043,.008],
             major=(1,2),horns=() if fore else (.14,.40,.73,1),front=fore,shoulder=fore)
        if fore:
            sickle(m,lower,[k.lerp(c,.55),k.lerp(c,.72)+V((.015,s*.025,0)),
                   k.lerp(c,.86)+V((.06,s*.043,0)),c+V((.056,s*.041,.043)),
                   c+V((.108,-s*.052,.011))],.059 if elite else .052,s,teeth=3)
    with zone(m,'glow',1):
        m.skin('chest',3)
        m.tag('oral')
        m.ovoid((.603,0,.442),(.052,.085,.054),'ff9e38',20,10)


def gland(m,bone,x,y,z,length,width,height,*,n=30, phase=0, kind='reservoir'):
    """Lobed pressure organ. An axial loft gives the vein relief a coherent flow."""
    with zone(m,'membrane',1):
        m.skin(bone,1)
        m.tag(kind)
        rows=[]
        for i in range(19):
            u=pi*(i+.07)/18.14
            for_row=sin(u)**.82
            row=[]
            for j in range(n):
                a=tau*j/n
                lobe=1+.152*cos(3*a+phase)*sin(u)**1.4+.062*sin(3*u+2*a+phase)
                row.append((x-length*cos(u),y+width*cos(a)*for_row*lobe,
                            z+height*sin(a)*for_row*lobe + .15*cos(u)))
            rows.append(row)
        m.rings(rows,lambda i,j:'708f48')


def acid_snout(m, elite):
    """Single opaque armored tube, with its bore wrapped around the old jaw socket."""
    end=4.03 if elite else 3.98
    profile=[
        (2.92,.25,.23,'3a323c'),(3.21,.36,.33,'314d50'),(3.43,.34,.32,'345457'),
        (end-.25,.315,.285,'385c60'),(end-.16,.344,.311,'624830'),
        (end-.08,.354,.318,'604a36'),(end,.330,.303,'4d4736'),
        (end+.012,.249,.220,'292820'),(end-.054,.221,.192,'221e20'),
        (end-.164,.172,.151,'202521'),(end-.355,.096,.086,'20271f'),
        (end-.486,.012,.013,'191f1b'),
    ]
    n=24
    rows=[]
    for x,w,h,_ in profile:
        t=max(0,min(1,(x-2.92)/(end-2.92)))
        cy=-.049*t
        cz=2.415+.25*(1-t)
        rows.append([(x,cy+w*cos(tau*j/n)*(1+.052*cos(tau*j/n*6)),
                      cz+h*sin(tau*j/n)*(1+.052*cos(tau*j/n*6))) for j in range(n)])
    m.tag('muzzle',(end,-.049,2.415),(1,0,0),1.)
    m.skin('jaw')
    m.rings(rows,lambda i,j:profile[i][3])
    # A recessed seam on the floor of the bore. It reads as fluid, not a pupil.
    with zone(m,'glow',1):
        m.tag('bore')
        m.skin('jaw',3)
        m.ovoid((end-.285,-.058,2.397),(.089,.128,.030),'a4d834',18,8)


def armored_shank(m, bone, a, b, near, far, s, studs):
    """Cuticle plate with a beveled raised keel, rooted flush in the flexor."""
    axis=(b-a).normalized()
    outward=V((.15,s,.43))
    outward=(outward-axis*outward.dot(axis)).normalized()
    across=axis.cross(outward).normalized()
    # Ring begins at the outside ridge and winds around the chamfered section.
    profile=[(1.09,0),(.93,.36),(.65,.73),(.23,.94),(-.32,.82),(-.58,.50),
             (-.60,0),(-.58,-.50),(-.32,-.82),(.23,-.94),(.65,-.73),(.93,-.36)]
    steps=(.13,.19,.26,.45,.67,.83,.89)
    widths=[((1-t)*near+t*far)*swell for t,swell in zip(steps,(.76,1.12,1.29,1.35,1.26,1.08,.76))]
    rows=[[a.lerp(b,t)+outward*(w*r)+across*(w*q) for r,q in profile] for t,w in zip(steps,widths)]
    m.tag('spitter_leg',a.lerp(b,.49),outward,max(near,far))
    m.skin(bone)
    m.rings(rows,lambda i,j:'344f51')
    for t in ((.33,.52,.70) if studs else (.41,.64)):
        width=((1-t)*near+t*far)*1.31
        base=a.lerp(b,t)+outward*width*1.04
        r=min(.125,max(.055,width*.31))
        m.tag('bronze',base,outward,r)
        with zone(m,'trim'):
            m.tube(bone,[base-outward*.036,base+outward*.008,base+outward*(r*.40),base+outward*(r*.61)],
                   [r*.82,r,r*.75,r*.19],[r*.67,r*.87,r*.70,r*.17],'a78051',n=10)


def toe(m, bone, a, tip, radius, s):
    """Bronze collars and a laterally cupped ivory talon, both on the plantar joint."""
    axis=(tip-a).normalized()
    m.tag('ankle',a-axis*radius*.65,axis,radius*1.55)
    stations=(-.60,-.37,-.17,.04,.22,.46,.58,.76,.93)
    r=[radius*j for j in (.70,.92,1.16,.94,1.10,.88,1.02,.85,.67)]
    m.tube(bone,[a+axis*(t*radius) for t in stations],r,[w*.88 for w in r],
           ['54364a','8b6846','ac8454','503744','a0794c','5a3d45','a88155','795344','4c3038'],n=14)
    points=[a+axis*radius*.40,a.lerp(tip,.33)+V((.016,s*.036,.025)),
            a.lerp(tip,.67)+V((.034,s*.028,-.02)),tip]
    with zone(m,'ivory'):
        m.tusk(bone,points,radius*.98,n=16,flat=.78)


def spitter_leg(m, key, side, s, elite):
    from_body='spine2' if key=='f' else 'spine1' if key=='m' else 'bum'
    if key=='f':
        # The old long shafts extended from the animated claw leaf, which
        # rotates outward over the middle knee during the spit load. Keep the
        # proximal gait, but take the support toe down from hand2 instead.
        bones=[f'{j}.{side}' for j in ('hand','hand1','hand2')]
        hi, joint, hock=[m.start(b) for b in bones]
        knee=hi.lerp(joint,.28)+V((.32,s*.73,.05))
        toe_base=hock+V((.62,s*.33,-.43))
        tip=hock+V((1.02,s*.35,-.84))
        tip.z=max(.055,tip.z)
        points=[hi+V((.02,-s*.30,.02)),hi,knee,joint,hock,toe_base,tip]
        radii=[.34,.33,.31,.23,.234,.184,.023]
        joints=[from_body,bones[0],bones[0],bones[1],bones[2],bones[2]]
        armor=(2,4)
        toe_bone=bones[2]
    else:
        bones=[f'leg_{key}{i}.{side}' for i in ('',1,2,3,4,5,6,7)]
        raw=[m.start(b) for b in bones]
        leaf=m.end(bones[-1])
        toe_base=raw[-1].lerp(raw[-2],.18)
        tip=toe_base.lerp(leaf,.84)+V((.15,-s*.07,-.19))
        tip.z=max(.06,tip.z)
        anchor=raw[0]+V((.04,-s*.35,.018))
        points=[anchor,*raw[:-1],toe_base,tip]
        joints=[from_body,*bones]
        radii=[.35,.32,.229,.267,.285,.245,.173,.153,.144,.024]
        armor=(1,3,5)
        toe_bone=bones[-1]
    limb(m,joints,points,radii,n=16)
    for i in armor:
        armored_shank(m,joints[i],points[i],points[i+1],radii[i],radii[i+1],s,elite)
    toe(m,toe_bone,points[-2],points[-1],(.186 if key=='f' else .155)*(1.07 if elite else 1),s)


def dorsal_vial(m, s):
    """Paired outward-canted pressure ampules, seated in raised bronze ferrules."""
    origin=V((.89,s*.69,3.98))
    direction=V((.07,s*.40,.914)).normalized()
    length=1.43

    def tube(bands, radius, colors, role, kind):
        with zone(m,role,1 if kind=='vial' else 0):
            m.tag(kind, origin, direction, length)
            points=[origin+direction*(t*length) for t in bands]
            m.tube('spine1',points,radius,radius,colors,finish=1 if kind=='vial' else 0,n=20)

    tube((-.13,.05,.11,.14,.26,.30),
         [.25,.34,.36,.33,.278,.235],'9b744c','trim','bronze')
    tube((.20,.26,.31,.41,.69,.78,.85,.89),
         [.188,.227,.235,.226,.226,.237,.222,.187],'a0dc4b','membrane','vial')
    tube((.77,.82,.86,.92,.95,.97,1.02,1.05),
         [.232,.269,.288,.248,.251,.285,.268,.206],'a57d4a','trim','bronze')


def spitter(m):
    elite=m.rank=='elite'
    outline=[(-3.01,2.52,.105,.15,'bum'),(-2.70,2.65,.58,.54,'bum'),(-2.1,2.76,.99,.80,'bum'),
             (-1.35,2.91,1.13,.91,'bum'),(-.70,3.04,1.05,.82,{'bum':.6,'spine':.4}),
             (-.12,3.13,.94,.71,'spine'),(.58,3.24,.81,.62,'spine1'),
             (1.18,3.20,.68,.56,'spine2')]
    for k in range(13):
        t=k/12
        rise=.08 if k%2 else -.045
        outline.append((1.41+1.14*t,3.19-.11*t,.66-.11*t+rise,.56-.08*t+rise,{'spine2':1-t,'neck':t}))
    outline.extend([(2.81,3.10,.51,.47,{'neck':.64,'head':.36}),(3.18,3.02,.57,.45,'head'),
                    (3.49,2.87,.45,.38,'head'),(3.60,2.74,.19,.15,'head')])
    with zone(m,'flesh'):
        loft(m,[(x,0,z) for x,z,w,h,b in outline],[(w,h) for x,z,w,h,b in outline],
             [b for x,z,w,h,b in outline],n=32,colors=lambda i,j:'834965' if i%2 else '4e2a43')
    # One central reservoir emerging from the thorax, plus two flanking pressure chambers.
    volume_scale=1.30**(1/3)
    gland(m,'bum',-1.89,0,3.24,(1.43 if elite else 1.33)*volume_scale,1.13*volume_scale,
          (1.19 if elite else 1.08)*volume_scale,phase=.4)
    for s in (-1,1):
        gland(m,'bum',-1.51,s*.80,3.04,1.21*volume_scale,.64*volume_scale,
              (.91 if elite else .86)*volume_scale,phase=s*.85)
        gland(m,{'bum':.72,'spine':.28},-.69,s*.78,2.91,
              .73*volume_scale,.60*volume_scale,.63*volume_scale,phase=s*1.65,n=24)
    gland(m,{'spine2':.69,'neck':.31},1.88,0,2.47,.95,.54,.60,kind='throat',phase=.7)
    if elite:
        for s in (-1,1):
            m.plate('spine1',(.84,s*.58,3.80),.65,.43,.29,roll=-s*.32,pitch=-.12,rake=.31,n=19)
            dorsal_vial(m,s)
    for i,(x,z,l,w,h,b) in enumerate([
        (.70,3.73,.79,.92,.35,'spine1'),(-.20,3.87,.84,1.08,.37,'spine'),
        (-1.02,4.00,.75,.98,.46,'bum'),(-2.46,3.74,.54,.73,.31,'bum'),
        (1.38,3.66,.47,.66,.30,'spine2'),(1.94,3.58,.40,.58,.27,'neck')]):
        m.plate(b,(x,0,z),l,w,h,keel=.31,pitch=-.10 if x>0 else .13,rake=.28,n=26)
    m.plate('head',(2.98,0,3.30),.81,.68,.43,pitch=-.21,keel=.3,n=27)
    acid_snout(m,elite)
    for s,side in ((1,'L'),(-1,'R')):
        m.plate('head',(2.84,s*.49,3.01),.68,.37,.31,roll=-s*.69,pitch=-.18,yaw=-s*.19,n=18)
        for k,r in enumerate((.092,.070,.050)):
            lens(m,'head',(3.46-.21*k,s*(.47+.041*k),3.288+.086*k),r)
        with zone(m,'ivory'):
            # Head-local tusks can curl freely around the cannon without
            # following the foreleg gait. The short jaw-local inner guards
            # keep the two mandible silhouettes tucked inside that envelope.
            m.tusk('head',[(3.07,s*.57,2.77),(3.29,s*.72,2.42),(3.62,s*.78,2.18),
                          (3.92,s*.71,2.34),(4.16,s*.64,2.72),(4.18,s*.59,2.91)],
                   .244 if elite else .215,n=19)
            m.tusk('jaw',[(3.06,s*.31,2.48),(3.32,s*.48,2.33),(3.60,s*.48,2.31),
                         (3.75,s*.39,2.46)],.124,n=13)
        # Two short shoulders cup each side. The rear pressure bulb stays exposed.
        for j in range(2):
            x=-.42-j*.78
            m.tube('bum',[(x+.35,s*.76,4.14-j*.06),(x+.10,s*1.07,4.08-j*.08),
                         (x-.13,s*1.34,3.96-j*.13),(x-.26,s*1.49,3.72-j*.17)],
                   [.16,.15,.118,.020],[.14,.125,.095,.017],
                   ['a68057','527c76','608b80','8e7958'],n=14,power=.86)
        for key in ('m','b','f'):
            spitter_leg(m,key,side,s,elite)
