"""Wave 2A heavy castes. Original sculpture, MIT. Coordinates are Tyrant bind space."""
from math import cos, sin, pi, tau
from mathutils import Vector as V

UP = V((0, 0, 1))
TEAL, EDGE, DARK = '426864', 'a27e50', '233332'
FIBER, TENDON, BONE, EMBER = '76485e', '402938', 'e2d2b3', 'ff821a'


def beam(m, bone, points, widths, depths, color, role, n=12, power=.86):
    m.role = role
    m.tube(bone, points, widths, depths, color, n=n, power=power)
    m.role = None


def horn(m, bone, points, width, flat=.82):
    m.role = 'ivory'
    m.tusk(bone, points, width, n=10, flat=flat)
    m.role = None


def mass(m, bone, center, radii, role='flesh'):
    m.role = role
    col = {'flesh': FIBER, 'membrane': TENDON, 'ivory': BONE, 'glow': EMBER}[role]
    m.flesh(bone, center, radii, col, 16, 8)
    m.role = None


def muscle(m, bones, a, b, belly, *, depth=.82, bow=0, twist=0):
    """Fusiform muscle with helical fascicles cut into its cross section."""
    a, b = V(a), V(b)
    axis = (b-a).normalized()
    u = axis.cross(UP)
    if u.length < .1:
        u = axis.cross(V((0, 1, 0)))
    u.normalize()
    v = axis.cross(u)
    ts = [0, .10, .27, .49, .69, .86, 1]
    widths = [.48, .74, .96, 1, .90, .69, .46]
    rows = []
    for t, w in zip(ts, widths):
        center = a.lerp(b, t) + UP * bow * sin(pi*t)
        ring = []
        for j in range(28):
            ang = tau*j/28
            r = belly*w*(1 + .078*cos(7*ang-twist*t))
            ring.append(center+r*(u*cos(ang)+v*depth*sin(ang)))
        rows.append(ring)
    m.skin(bones[0], 1)
    weights = None if bones[0] == bones[1] else [{bones[0]: 1-t, bones[1]: t} for t in ts]
    m.role = 'flesh'
    m.rings(rows, FIBER, weights)
    m.role = None


def tergum(m, bone, x, z, w, h, stride):
    """Bent dorsal lamina. The trailing edge forms a shallow W across the spine."""
    rows = []
    for t, scale in [(0,.78),(.10,.94),(.40,1),(.81,1.025),(.90,1.038),(.96,1.032),(1,.99)]:
        row = []
        for j in range(20):
            angle = tau*j/20
            y, top = cos(angle), sin(angle)
            crown = max(0, top)
            line = (-.27*crown**7 + .13*abs(y) - .21*abs(y)**5)
            row.append(V((x+stride*(.64-t)+line,
                          w*y*scale, z+h*scale*(top if top<0 else .78*top+.22*crown**8)
                          +.14*t-.12*(1-t))))
        rows.append(row)
    m.skin(bone)
    m.rings(rows, lambda i,j: [DARK, TEAL, TEAL, TEAL, EDGE, EDGE, DARK][i],
            outward=(2,5,(0,0,1)))


def greave(m, bone, a, b, r, *, bone_club=False):
    """Tapered circumferential cuff, two raised edge bands, peaked outer flange."""
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    u=axis.cross(UP).normalized()
    v=axis.cross(u)
    rows=[]
    for t,scale in [(0,.84),(.025,1.06),(.08,1.07),(.11,.99),(.36,1.03),(.77,.89),(.86,.85),(.90,.92),(.96,.91),(1,.80)]:
        ring=[]
        for j in range(16):
            ang=tau*j/16
            flange = (.39*max(0,sin(ang))**4 - .22*cos(2*ang))*(1-t)**3
            ridge=1+.09*cos(3*ang)
            depth=.88
            if bone_club:
                # The socket widens above and outside the arm. Bevel the underside
                # at the wrist to keep the three knuckles as the striking contacts.
                depth-=.30*max(0,sin(ang))*t
                flange+=.37*t**3*cos(5*ang+.4) + .21*(1-t)**3*cos(5*ang-.2)
                ridge+=.07*cos(5*ang+1.1*t)
            ring.append(a.lerp(b,t)+axis*flange+r*scale*ridge*(u*cos(ang)+v*depth*sin(ang)))
        rows.append(ring)
    m.role='ivory' if bone_club else None
    m.skin(bone)
    m.rings(rows, lambda i,j: (['ae9270','cfc0a4',BONE,'c5ad8b',BONE,BONE,'bfaa8c',BONE,BONE,'927e65'] if bone_club
                               else [DARK,EDGE,EDGE,DARK,TEAL,TEAL,DARK,EDGE,EDGE,DARK])[i])
    m.role=None


def foot(m,bone,p,factor,front):
    p=V(p)
    mass(m,bone,p,(.72*factor,.65*factor,.36*factor),'membrane')
    m.carapace(bone,p+UP*.19*factor,.70*factor,.64*factor,.26*factor,pitch=-.16)
    for j in (-1,0,1):
        a=p+V((.15,j*.34,.02))*factor
        b=p+V((.83-.10*abs(j),j*.55,-.12))*factor
        c=p+V((1.39-.17*abs(j),j*.79,-.26))*factor
        beam(m,bone,[a,a.lerp(b,.40)+UP*.10*factor,b,b.lerp(c,.25)],
             [i*factor for i in (.24,.30,.245,.18)],[i*factor for i in (.20,.27,.22,.15)],
             [TENDON,TEAL,TEAL,DARK],None,n=12,power=.66)
        horn(m,bone,[b-UP*.02,b.lerp(c,.42)+UP*.055,c],.216*factor,.73)
    if front:
        return p+V((1.39,0,-.26))*factor
    # Amber-edged calcaneal scale and a short dewclaw silhouette in rear views.
    m.carapace(bone,p+V((-.35,0,.15))*factor,.45*factor,.53*factor,.23*factor,pitch=.38)
    for j in (-1,1):
        a=p+V((-.35,j*.34,.02))*factor
        horn(m,bone,[a,a+V((-.21,j*.12,.07))*factor,a+V((-.40,j*.17,-.10))*factor],.14*factor)



def hindleg(m,s,side,boss):
    thigh='leg.back.'+side
    shin='foot.back.'+side
    # Lower torso overlaps the origin of the haunch even at full extension.
    hip=V((-1.63,s*1.03,2.77))
    knee=V((-1.26,s*1.96,2.06))
    heel=V((-2.66,s*2.15,.66))
    size=1.09 if boss else 1
    muscle(m,('tail',thigh),(-1.68,s*.30,2.78),knee,.96*size,bow=.14,twist=.6)
    muscle(m,(thigh,thigh),hip-V((.28,s*.15,0)),knee+V((.17,s*.12,-.14)),.88*size,depth=1.04)
    muscle(m,(thigh,shin),hip.lerp(knee,.43),knee.lerp(heel,.44),.76*size)
    muscle(m,(shin,shin),knee,heel,.57*size,twist=.8)
    m.carapace(thigh,knee+V((.12,s*.22,.20)),.64,.57,.37,pitch=-.32,roll=-s*.66)
    greave(m,shin,knee.lerp(heel,.44),heel+UP*.02,.54*size)
    foot(m,shin,heel+V((.08,0,-.20)),1.18*size,False)


def forelimb(m,s,side,boss,elite):
    # Base and elite: shoulder (upper arm), forearm (forearm, greave, club) and
    # claw (pad and digits). The boss keeps its front leg chain.
    upper='leg.front.'+side if boss else 'shoulder.'+side
    lower='foot.front.'+side if boss else 'forearm.'+side
    hand=lower if boss else 'claw.'+side
    sh=V((.45,s*1.59,4.00))
    elbow=V((-.04,s*2.71,2.83))
    wrist=V((1.65,s*2.91,1.24 if not boss else .79))
    p=wrist+V((.24,0,-.17))
    club=elite and s<0
    muscle(m,('chest',upper),(.18,s*.49,3.98),sh.lerp(elbow,.49),1.01,depth=.99)
    soft=len(m.points)
    muscle(m,(upper,upper),sh+UP*.28,elbow-UP*.16,.90,depth=.94,bow=.14,twist=1.2*s)
    muscle(m,(upper,lower),sh.lerp(elbow,.60),elbow.lerp(wrist,.45),.70)
    muscle(m,(lower,lower),elbow,wrist,.60,depth=.84,twist=.9)
    if not boss:
        tip_dir=V((1.39*1.10+.24,0,-.26*1.10-.17)).normalized()
        m.forelimbs[side]=dict(bones=(upper,lower,hand),soft=(soft,len(m.points)),
                               shoulder=sh,elbow=elbow,wrist=wrist,hand=tip_dir)
    m.carapace(upper,sh+V((-.12,s*.06,.40)),1.08,1,.63,roll=-s*.58,pitch=.06)
    cuff_part=m._part
    if elite and not club:
        m.slate_cuff=cuff_part
    greave(m,lower,elbow.lerp(wrist,.12),wrist,1.215 if club else .79,bone_club=club)
    if club:
        # The mace is the forearm itself. Three ranks of asymmetrical swept osteoderms.
        axis=(wrist-elbow).normalized()
        lateral=V((0,s,0))
        up=axis.cross(lateral).normalized()
        if up.z<0: up=-up
        for off in (-.68,.04,.74):
            rail=[]
            for k,t in enumerate((.11,.25,.49,.73,.92)):
                rail.append(elbow.lerp(wrist,t)+up*(.98-.075*k)+lateral*(off+.10*sin(pi*t)))
            beam(m,lower,rail,[.18,.27,.25,.18,.052],[.16,.22,.21,.16,.045],
                 ['877156','b79e7a',BONE,'cdbb9e','94795d'],'ivory')
        # A continuous split blade runs out of the outer cortex. A bevel on
        # either side catches the light between the staggered fracture tips.
        rows=[]
        for t,reach in [(0,.72),(.10,1.50),(.19,1.02),(.26,1.48),(.37,1.09),
                        (.44,1.62),(.53,1.14),(.62,1.55),(.71,1.11),(.81,1.39),
                        (.89,1.04),(1.05,.63)]:
            p0=elbow.lerp(wrist,t)
            swept=-.54*max(0,reach-1)
            rows.append([p0+lateral*r+up*h+axis*shift for r,h,shift in [
                (.62,-.13,0),(.86,-.18,0),(reach,-.035,swept),
                (reach+.025,.02,swept),(.94,.20,0),(.62,.27,0)]])
        m.skin(lower)
        m.role='ivory'
        m.rings(rows,lambda i,j: ['8e7862','a58d70',BONE,'eddcbe','c8af8a','998068'][j],
                outward=(3,3,up))
        m.role=None
        for t,ang,length in [(.14,.37,1.50),(.44,.55,1.09),(.72,.80,.93),
                             (.23,1.55,.76),(.55,1.66,.68),(.84,1.60,.53),(.47,-.71,.66)]:
            radial=up*cos(ang)+lateral*sin(ang)
            root=elbow.lerp(wrist,t)+radial*.82
            horn(m,lower,[root,root+radial*.27,root+radial*length*.72-axis*.21,
                          root+radial*length-axis*.64],.37 if length>.8 else .265)
        m.club_parts=list(range(cuff_part,m._part))
    elif not boss and s<0:
        axis=(wrist-elbow).normalized()
        lateral=V((0,s,0))
        up=lateral.cross(axis).normalized()
        for t,length,rise in [(.22,.96,.43),(.51,.81,.29),(.77,.65,.17)]:
            radial=(lateral+rise*up).normalized()
            root=elbow.lerp(wrist,t)+.53*radial
            horn(m,lower,[root,root+.31*radial,root+length*.73*radial-.16*axis,
                          root+length*radial-.46*axis],.255 if t<.4 else .215)
    tip=foot(m,hand,p,1.23 if club else 1.10,True)
    if s<0 and not boss:
        m.marker('attack',tip,hand)
        m.marker('club',tip,hand)


def jaw(m,x,z,boss):
    """Dark recessed throat, arched upper gum and free lower dental arcade."""
    width=1.05 if boss else .78
    def point(dx, y, dz):
        return V((x+dx+(.44 if boss else .10),y*width,z+dz*(1.85 if boss else 1.24)))
    mass(m,'head',(x-.38,0,z+.20),(.79,width*.87,.51),'membrane')
    muscle(m,('chest','head'),(1.0,0,3.80),(x-.39,0,z+.16),.80)
    mass(m,'jaw',point(.08,0,-.46),(.82,width*.86,.235),'membrane')
    for s in (-1,1):
        muscle(m,('head','jaw'),point(-.36,s*.57,.28),point(-.02,s*.67,-.44),.34)
        for upper in [True,False]:
            bone='head' if upper else 'jaw'
            z0=.24 if upper else -.46
            path=[point(dx,s*y,z0+dz) for dx,y,dz in [(-.42,.70,.07),(-.08,.93,.01),(.40,.82,0),(.71,.55,-.04),(.79,.18,-.045)]]
            beam(m,bone,path,[.24,.235,.20,.16,.12],[.21,.20,.155,.14,.115],
                 [TENDON,TENDON,'5d3d4d','85545e',TENDON],'flesh')
            for n,(dx,y) in enumerate([(-.06,.91),(.24,.86),(.51,.76),(.70,.51),(.77,.20)]):
                r=.132 if n in (1,3) else .087
                length=(.56 if n==1 else .40 if n==3 else .27)*(1 if upper else .73)*(1.36 if boss else 1)
                root=point(dx+(.08 if not upper else 0),s*y,z0)
                fall=V((.04,-s*.035,-1 if upper else 1))
                horn(m,bone,[root,root+fall*length*.46,root+fall*length+V((-.08,0,0))],r)
    if boss:
        # Incandescent pleats partially hidden behind the teeth.
        m.mask=.85
        # A concave annulus faces forward inside the gape. Nested hot palatal
        # ridges turn with the jaw and leave a dark, receding central aperture.
        rows=[]
        for scale,depth in [(1,.17),(.93,.26),(.84,.24),(.77,.15),(.72,.18),(.64,.20),
                            (.56,.12),(.48,.12),(.40,.16),(.32,.08),(.20,.015),(.07,0)]:
            row=[]
            for j in range(18):
                a=tau*j/18
                row.append(point(.32+depth,scale*.65*cos(a),-.13+scale*.247*sin(a)))
            rows.append(row)
        start=len(m.points)
        m.skin('jaw')
        m.rings(rows,lambda i,j: [TENDON,'9c4927',EMBER,'83382a','e58239',EMBER,'83382a',
                                  '9c4927',EMBER,'92391c',TENDON,TENDON][i],outward=(2,0,(1,0,0)))

        cols=(len(m.points)-start)//len(rows)
        for i,role in enumerate(['membrane','flesh','glow','flesh','trim','glow','flesh',
                                 'trim','glow','flesh','membrane','membrane']):
            m.v5_role[start+i*cols:start+(i+1)*cols]=[role]*cols
        m.mask=0
        m.marker('attack',point(.81,0,-.39),'jaw')


def brow(m,x,z,boss,elite,kit_surface):
    """Twin fractured vaults converge to a downward beak, opening above the eyes."""
    half=1.76 if boss else .95
    # x, top, half-width, depth, lateral offset of fault; a zigzag shared by facing facets.
    slices=[(-1.05,.48,.54,.42,0),(-.76,.94,.85,.58,-.06),(-.42,1.11,1,.74,.08),
            (-.13,1.08,1.02,.82,-.10),(.10,1.03,.96,.80,.045),(.30,.87,.85,.74,.10),
            (.49,.74,.73,.60,-.045),(.66,.62,.56,.51,.025),(.81,.47,.29,.45,-.04),(.90,.30,.09,.30,0)]
    for s in (-1,1):
        rows=[]
        for dx,top,rad,dep,fault in slices:
            middle=fault*(1 if boss else .3)
            slot=.05 if boss else .012
            # Crown top, temporal ridges, undercut orbital shelf, nasal underside.
            ring=[(middle+s*slot,top-.10),(middle+s*(slot+.08),top),
                  (s*rad*.54,top-.085),(s*rad*.85,top-.28*dep),
                  (s*rad,top-.76*dep),(s*rad*.91,top-1.11*dep),
                  (s*rad*.54,top-.79*dep),(middle+s*slot,top-.57*dep)]
            rows.append([V((x+dx,half*y,z+h)) for y,h in ring])
        if boss:
            for i,row in enumerate(rows):
                # Temporal wings flare past the orbit and terminate in a chiselled point.
                flare=max(0,1-abs(i-3)/3)
                for j,p in enumerate(row):
                    width_gain=1+.22*flare if j in (3,4,5) else 1
                    row[j]=V((x+(p.x-x)*1.23-.31*flare*(j in (3,4,5)),
                              p.y*width_gain,z+(p.z-z)*1.18+.13*flare*(j in (2,3))))

        m.skin('head')
        m.role='ivory' if boss else 'shell'
        crown=BONE if boss else TEAL if elite else '34595b'
        m.rings(rows,lambda i,j: crown if j<5 else DARK,
                outward=(3,1,(0,0,1)))
        m.role=None
        # Hollow orbital socket cut into the slope of the supraorbital boss.
        radius=1.30 if boss else 1
        center=V((x+(.68 if boss else .53),s*half*.67,z+(.48 if boss else .45)))
        outward=V((.61,s*.78,.21)).normalized()
        lateral=V((-.76,s*.62,.38)).normalized()
        vertical=outward.cross(lateral).normalized()
        if vertical.z<0: vertical=-vertical
        socket=[]
        for scale,rise in [(1.12,-.06),(1,.075),(.85,.13),(.70,.068),(.62,.016),(.30,.012),(.065,.025)]:
            socket.append([center+outward*rise+radius*scale*(lateral*(.48*cos(tau*j/14))+
                          vertical*(.255*sin(tau*j/14)*(1-.32*abs(cos(tau*j/14))))) for j in range(14)])
        m.skin('head')
        surround=BONE if boss else TEAL
        m.rings(socket,lambda i,j: [DARK,surround,surround,DARK,TENDON,TENDON,EMBER][i],
                outward=(3,0,outward))
        eye=center+outward*.085
        beam(m,'head',[eye-lateral*.18,eye,eye+lateral*.18],
             [.021,.064,.026],[.018,.06,.02],EMBER,'glow')
        # A sloping brow ridge shelters the orbit. Its pointed nose end breaks
        # the otherwise smooth silhouette between the vault and the face.
        ridge=[eye+lateral*.40+vertical*.14-outward*.10,eye+lateral*.21+vertical*.19,
               eye-lateral*.10+vertical*.14,eye-lateral*.40+vertical*.025-outward*.015]
        beam(m,'head',ridge,[.12,.16,.13,.033],[.10,.14,.12,.028],
             ['95816a',BONE,'c7baa3','8f826b'] if boss else [DARK,TEAL,TEAL,DARK],
             'ivory' if boss else None,n=10,power=.65)
        if boss:
            horn(m,'head',[(x-.53,s*half*.91,z+.69),(x-.31,s*half*1.04,z+.29),
                           (x+.03,s*half*1.04,z-.12),(x+.39,s*half*.84,z-.35)],.40)
        if elite:
            # Sweep laterally across the brow, then turn the tips back in
            # over open air. The negative space survives the native head pitch.
            path=[(x-.18,s*.60,z+.64),(x+.06,s*1.25,z+.61),(x+.28,s*1.87,z+.82),
                  (x+.57,s*2.35,z+1.20),(x+.86,s*2.62,z+1.75),(x+1.08,s*2.66,z+2.25),
                  (x+1.19,s*2.52,z+2.69),(x+1.16,s*2.24,z+3.04),(x+1.01,s*1.88,z+3.28)]
            horn_path(m,'head',path,.44)
    if boss:
        seam=[(x+1.23*dx,half*f,z+1.18*(top-.095)) for dx,top,r,d,f in slices]
        m.mask=1
        beam(m,'head',seam,[.08]*len(seam),[.04]*len(seam),EMBER,'glow')
        m.mask=0
        m.marker('ram',(x+1.23*.90,0,z+.345),'head')
        for s in (-1,1):
            # Two broken thermal sutures follow the vault and taper into the temples.
            points=kit_surface(m,[(x-.37,s*.095),(x-.28,s*.38),(x-.37,s*.58),
                                  (x-.20,s*.82),(x-.25,s*1.04),(x-.12,s*1.39)],.012)
            beam(m,'head',points,[.040,.049,.043,.039,.028,.010],
                 [.020,.025,.023,.020,.013,.007],DARK,'membrane',n=10)


def horn_path(m,bone,path,r):
    path=list(map(V,path))
    pts=[]; widths=[]
    for i in range(len(path)-1):
        for j in range(8):
            t=(i+j/8)/(len(path)-1)
            pts.append(path[i].lerp(path[i+1],j/8))
            widths.append(r*(1-t)**.70*[1,.98,.89,.97][j%4])
    pts.append(path[-1]); widths.append(.009)
    beam(m,bone,pts,widths,[w*.83 for w in widths],lambda i,j: '6b5746' if i%4==2 else 'b4a089' if i%4==1 else BONE,'ivory',n=14)


def vent(m, pos, s, rear):
    """Flared chimney with a returned rim, dark bore and recessed live chamber."""
    p=V(pos)
    axis=V((-.33,.34*s,1)).normalized()
    u=axis.cross(UP).normalized(); v=axis.cross(u)
    r=.37 if rear else .44
    height=1.14*(.97 if rear else 1.18)
    rows=[]
    for t,w in [(0,1.15),(.20,1),(.61,.86),(.86,.96),(.94,1.29),(1,1.23),(.99,.84),(.86,.67),(.49,.53),(.43,.11)]:
        ring=[]
        for j in range(14):
            a=tau*j/14
            ring.append(p+axis*(t*height+.07*sin(3*a)*t**4)+r*w*(1+.05*cos(6*a))*(u*cos(a)+v*.84*sin(a)))
        rows.append(ring)
    m.skin('tail' if rear else 'chest')
    m.rings(rows,lambda i,j: [DARK,'846448','89684c',DARK,EDGE,EDGE,EDGE,'2f2732','9c4629',EMBER][i])
    # Hot throat below the returned lip, aligned to the tilted chimney bore.
    rings=[]
    for t,w in [(.82,.64),(.90,.77),(.95,.74),(.93,.46),(.90,.11)]:
        rings.append([p+axis*t*height+r*w*(u*cos(tau*j/14)+v*.84*sin(tau*j/14)) for j in range(14)])
    m.role='glow'
    m.rings(rings,EMBER,outward=(2,0,axis))
    m.role=None


def smoothstep(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)


def reskin_forelimbs(m):
    """Blend the soft arm muscles across the elbow and wrist.

    Hard parts stay rigid: the shoulder carapace on ``shoulder``, the greave,
    club sleeve and forearm horns on ``forearm``, the pad and digits on
    ``claw``. Muscle weights follow the bisector planes of the anatomical
    elbow and wrist, so a bend about those points creases without a candy
    wrapper. Rest positions are untouched."""
    for limb in m.forelimbs.values():
        upper,lower,hand=limb['bones']
        sh,elbow,wrist=limb['shoulder'],limb['elbow'],limb['wrist']
        arm=(elbow-sh).normalized(); fore=(wrist-elbow).normalized()
        elbow_n=(arm+fore).normalized(); wrist_n=(fore+limb['hand']).normalized()
        start,end=limb['soft']
        for i in range(start,end):
            x=V(m.points[i])
            f=smoothstep(-ELBOW_BLEND,ELBOW_BLEND,(x-elbow).dot(elbow_n))
            c=f*smoothstep(-WRIST_BLEND,WRIST_BLEND,(x-wrist).dot(wrist_n))
            weights={upper:1-f,lower:f-c,hand:c}
            m.weights[i]={k:w for k,w in weights.items() if w>1e-4}


# Half-widths of the weight blends, in authoring units (body height ~4.8).
ELBOW_BLEND, WRIST_BLEND = .36, .22


def sculpt(m,kit):
    boss=m.rank=='boss'; elite=m.rank=='elite'
    m.resolution=.80
    m.slate_cuff=None
    m.club_parts=[]
    m.dorsal_embers=[]
    m.forelimbs={}
    mass(m,'tail',(-1.46,0,2.80),(1.54,1.36,1.12))
    muscle(m,('tail','chest'),(-2.01,0,2.80),(.66,0,3.86),1.52,depth=.92,bow=.14)
    mass(m,'chest',(.03,0,3.73),(1.57,1.73,1.40))
    for s,side in [(-1,'r'),(1,'l')]:
        # Pectoral planes and obliques connect the ventral silhouette to the shoulders.
        muscle(m,('chest','chest'),(1.01,s*.12,3.36),(.44,s*1.43,4.17),.66)
        for i in range(3):
            muscle(m,('tail','chest'),(-1.53+.46*i,s*.65,2.47+.12*i),
                   (-1.60+.49*i,s*1.31,3.26+.20*i),.43,twist=.6*s)
        hindleg(m,s,side,boss)
        forelimb(m,s,side,boss,elite)
    for i,(x,z,w,h) in enumerate([(-2.45,3.13,.91,.67),(-1.94,3.34,1.30,.76),(-1.39,3.63,1.47,.84),
                                   (-.79,3.96,1.61,.91),(-.16,4.20,1.72,1.00),(.50,4.29,1.65,.96),(.99,4.23,1.27,.79)]):
        bone='tail' if i<3 else 'chest'
        tergum(m,bone,x,z,w,h,.99)
        if elite:
            root=V((x-.20,0,z+h+.01))
            size=.42+.08*min(i,6-i)
            horn(m,bone,[root-UP*.13,root+UP*.24,root+V((-.21,0,size)),root+V((-.38,0,size+.16))],.22)
    x,z=(2.65,3.94) if boss else (2.18,4.09)
    jaw(m,x,z,boss)
    brow(m,x,z,boss,elite,kit.drape)
    if boss:
        for s in (-1,1):
            for rear,xx,yy in [(False,.22,1.21),(True,-1.23,1.00)]:
                base=kit.drape(m,[(xx,s*yy)],lift=-.24)[0]
                vent(m,base,s,rear)
            for bone,path in [('chest',[(.67,s*.54),(.43,s*.73),(.47,s*.93),(.27,s*1.16)]),
                              ('tail',[(-1.03,s*.37),(-1.31,s*.53),(-1.28,s*.77),(-1.47,s*.94)]),
                              ('leg.front.'+('r' if s<0 else 'l'),[(.54,s*1.74),(.41,s*1.89),(.49,s*2.06),(.27,s*2.24)])]:
                points=kit.drape(m,path,.009)
                m.dorsal_embers.append(m._part)
                beam(m,bone,points,[.063,.078,.050,.023],[.036,.040,.030,.014],EMBER,'glow',n=10)
    reskin_forelimbs(m)
