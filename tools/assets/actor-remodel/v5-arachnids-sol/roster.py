"""V5 Stalker and Brood Carrier design-space sculpts on the shipped bind rigs."""
from math import atan2, cos, sin, pi
from anatomy import *


def leg(m, names, radii, hip, *, heavy=False, fore=False, rear_clearance=False):
    points=[m.start(b) for b in names]+[m.end(names[-1])]
    sign=1 if points[0].y>0 else -1
    if rear_clearance:
        # Draw up the lower stilt progressively. Keep the knee and the
        # rooted silhouette, with roughly 2 cm of additional fitted toe lift.
        for i,z in zip((3,4,5),(.047,.065,.077)):
            points[i]+=V((.006,sign*.014,z))
    out=V((.15, sign, .4))
    for i,bone in enumerate(names):
        a,b=points[i:i+2]
        r,tip=radii[i:i+2]
        if i==0:
            anchor=a-V((0,sign*r*.95,-r*.23))
            tissue(m,bone,anchor,a.lerp(b,.40),r*1.17,r,guide=out,parent=hip)
            carinate(m,bone,anchor,a.lerp(b,.24),r,tip,guide=out,guard=1.04)
        else:
            hinge(m,names[i-1],bone,a,b,max(r,radii[i-1]*.70)*.84,guide=out)
        if i==len(names)-1:
            c=a.lerp(b,.38)
            tissue(m,bone,a,c,r,r*.79,guide=out)
            blade(m,bone,[a.lerp(b,t)+V((.23,0,0))*r*sin(pi*t) for t in (.23,.43,.58,.77,.93,1)],
                  [r*x for x in (.74,.85,.77,.59,.30,.027)], [r*x for x in (.57,.62,.56,.42,.18,.02)],
                  guide=V((1,0,0)))
            continue
        tissue(m,bone,a,b,r*.9,max(tip,r*.59),bend=-r*.30,guide=out)
        if i>0 or fore:
            carinate(m,bone,a.lerp(b,.09),a.lerp(b,.94),r,tip,guide=out,guard=1.24 if heavy and fore else 1.05,bow=.33*r)
        if i==2 and heavy:
            # One swept lance per knee, grown from the same cuirass.
            p=a.lerp(b,.24)+out.normalized()*r*.55
            rib(m,bone,[p,p+out*r*.58,p+out*r*.84+V((-.35*r,0,.81*r))],r*.40,guide=Z,pale=fore)


def stalker(m):
    elite=m.rank=='elite'
    lobe(m,'torso',(-.10,0,1.43),(.63,.290,.275))
    lobe(m,'big_butt',(-.76,0,1.58),(.76,.318,.286),color='794358')
    tissue(m,'big_butt',(.06,0,1.46),(-.74,0,1.59),.268,.252,parent='torso')
    # A thin, downward-raked waist fans out into a five-plate dorsal silhouette.
    for x,z,w,h,bone,pitch in [
        (.28,1.66,.319,.205,'chest',.20),(.00,1.635,.314,.184,'torso',.10),
        (-.32,1.696,.332,.177,'big_butt',-.12),(-.62,1.744,.35,.175,'big_butt',-.12),
        (-.91,1.755,.321,.161,'big_butt',-.045),(-1.20,1.726,.263,.147,'mid_butt',.072),
        (-1.43,1.64,.183,.111,'mid_butt',.22),
    ]:
        shield(m,bone,(x,0,z),.275 if x>-.9 else .246,w*(1.08 if elite else 1),h,
               pitch=pitch,rake=.36,keel=.56,cut=.16,n=22)
    for bone,child,r in [('neck_lo','neck_hi',.206),('neck_hi','head',.153)]:
        a,b=m.start(bone),m.start(child)
        tissue(m,bone,a,b,r,r*.83,bend=.035,parent='chest' if bone=='neck_lo' else 'neck_lo')
        shield(m,bone,(a.x-.14,0,a.z+.096),.238,.228,.136,pitch=.50,rake=.32,keel=.51,n=22)
    lobe(m,'head',(.827,0,2.095),(.277,.264,.217),'78506c')
    shield(m,'head',(.825,0,2.226),.296,.373,.164,pitch=-.36,rake=.52,keel=.48,n=26)
    lobe(m,'jaw',(.969,0,1.916),(.171,.146,.114),'674052')
    for s,side in [(-1,'R'),(1,'L')]:
        if elite:
            # Stag profile: flared pedicle, tall swept slate face, then a
            # hook of old bronze. The Base keeps the low lateral brow spur.
            horn=[(.821,s*.273,2.218),(.758,s*.365,2.396),(.704,s*.510,2.603),
                  (.661,s*.628,2.841),(.616,s*.671,3.073),(.578,s*.641,3.261),
                  (.581,s*.544,3.405)]
            blade(m,'head',horn,[.137,.151,.117,.090,.073,.047,.003],
                  [.077,.078,.063,.047,.039,.025,.002],guide=(.15,s,.05),chitin=True,
                  patina=lambda i,j:LIP if i>=5 or j in (0,1,8) else UNDER if j in (2,3) else PETROL)
        else:
            horn=[(.786,s*.29,2.246),(.661,s*.434,2.350),(.553,s*.514,2.456),(.471,s*.531,2.51)]
            blade(m,'head',horn,[.137,.128,.081,.003],[.075,.061,.041,.002],guide=(0,s,-.15),chitin=True)
        eyes(m,'head',[(1.023,s*.183,2.151),(.986,s*.239,2.180),(.943,s*.267,2.200)],.056,(.82,s*.63,.32))
        jaw='mandible.'+side
        a=m.start(jaw)
        blade(m,jaw,[a,a+V((.074,.039*s,-.068)),a+V((.116,.021*s,-.137)),a+V((.142,-.039*s,-.177))],
              [.074,.067,.041,.002],[.041,.039,.028,.002],guide=(0,-s,0))
        for row in ['front','back']:
            names=[f'leg_{row}_{j}.{side}' for j in ('up','up1','mid','lo','lo1')]
            leg(m,names,[.141,.135,.119,.078,.054,.021] if row=='back' else
                [.123,.132,.125,.069,.056,.021],'torso',rear_clearance=row=='back')
        upper,mid,wrist=[f'{j}.{side}' for j in ('arm_up','arm_mid','claw')]
        a,b,c=map(m.start,(upper,mid,wrist))
        tissue(m,upper,a+V((-.18,-.034*s,.08)),a.lerp(b,.46),.178,.142,parent='neck_lo')
        tissue(m,upper,a,b,.155,.132,bend=.055,guide=(0,s,0))
        shield(m,upper,a+V((-.05,s*.085,.054)),.225,.175,.126,roll=s*.58,pitch=.29,keel=.55,n=22)
        hinge(m,upper,mid,b,c,.142,guide=(0,s,.6))
        tissue(m,mid,b,c,.149,.124,bend=-.035,guide=(0,s,.6))
        carinate(m,mid,b.lerp(c,.08),c,.145,.117,guide=(0,s,.7),guard=1.15,bow=.057)
        end=V((-1.37-(.19 if elite else 0), s*(1.94 if elite else 1.79),1.10))
        hinge(m,mid,wrist,c,c+V((-.08,s*.44,.22)),.157,guide=(0,s,.85))
        points=[c,c+V((-.08,s*.29,.16)), V((.63,s*1.16,1.185)),V((.26,s*1.39,1.32)),
                V((-.13,s*1.52,1.33)),V((-.52,s*1.64,1.31)),V((-.89,s*1.75,1.23)),
                V((-1.16,s*1.81,1.16)),end]
        # Preserve the sweep while drawing the aft knife tips inboard. This
        # gives the unused scythe more deck clearance through the lunge.
        points=[V((c.x+(p[0]-c.x)*.89,c.y+(p[1]-c.y)*.95,p[2])) for p in points]
        end=points[-1]
        blade(m,wrist,points,[x*(1.12 if elite else 1) for x in [.100,.151,.201,.237,.239,.201,.140,.075,.003]],
              [.068,.077,.081,.078,.066,.059,.046,.026,.002],guide=(0,s,.27),
              serrations=6,inner=(0,-s,-.28))
        carinate(m,wrist,c,c.lerp(points[2],.81),.129,.098,guide=(0,s,.73),guard=1.02,bow=.014)
        if elite:
            # The inner knife shares the wrist root, then draws a real open
            # fork. Its curved cutting edge carries its own recessed teeth.
            inner=[c+V((.015,s*.014,.020)),c+V((-.035,s*.102,.083)),
                   V((.719,s*.708,1.008)),V((.494,s*.797,1.110)),
                   V((.224,s*.888,1.166)),V((-.035,s*.989,1.150)),
                   V((-.256,s*1.082,1.083)),V((-.467,s*1.149,.957))]
            blade(m,wrist,inner,[.078,.106,.133,.151,.142,.110,.064,.003],
                  [.049,.056,.058,.056,.051,.041,.023,.002],guide=(0,s,.34),
                  serrations=5,inner=(0,-s,-.34))
        if s<0:
            m.marker('attack',end,wrist)
    blade(m,'sting',[(-1.39,0,1.675),(-1.58,0,1.61),(-1.73,0,1.486),(-1.76,0,1.394)],
          [.143,.151,.092,.003],[.074,.066,.049,.002],chitin=True,guide=(0,1,0))


def carrier(m):
    elite=m.rank=='elite'
    def chamber(t,a):
        f=max(.01,sin(pi*t))**.61
        lobes=1+.075*cos(5*a+1.55*t)+.042*cos(8*pi*t+.62*cos(a))
        return V((2.72-10.83*t,3.54*f*(.90+.35*t)*sin(a)*lobes,
                  8.67+1.65*t+3.1*f*cos(a)*lobes))
    supports=[(0,'body'),(.18,'body.001'),(.36,'body.002'),(.55,'tail'),(.74,'tail.001'),(1,'tip')]
    def support(t):
        return blends(supports,t)
    organ(m,chamber,support,rings=30,sides=48,chart=True)
    lobe(m,'body.001',(1.18,0,8.35),(2.65,2.15,1.63),'7e4a64',n=24)
    tissue(m,'body',(1.45,0,8.58),(4.95,0,8.36),1.51,1.13,parent='body.001')
    for x,z,w,l,h,bone,pitch in [
        (-2.92,11.86,2.4,1.47,.72,'tail',-.14),(-1.43,11.65,2.52,1.54,.80,'body.002',-.17),
        (.13,11.16,2.56,1.71,.96,'body.001',-.21),(1.88,10.48,2.50,1.92,1.19,'body',-.24),
        (3.77,9.81,1.97,1.75,1.08,'head',-.23),(5.09,9.19,1.39,1.42,.78,'head',-.26),
    ]:
        shield(m,bone,(x,0,z),l,w,h,pitch=pitch,keel=.44,rake=.33,cut=.15,n=25)
    lobe(m,'head',(4.90,0,8.27),(1.71,1.44,.95),'6e3a58')
    lobe(m,'jaw',(5.56,0,7.77),(1.06,1.01,.60),'713d57')
    for s,side in [(-1,'R'),(1,'L')]:
        eyes(m,'head',[(6.38,s*.61,8.59),(6.09,s*.88,8.79),(5.77,s*1.055,8.94)],.243,(.83,s*.59,.37))
        for n,t in enumerate((.33,.46,.59,.72)):
            points=[]
            for j in range(10):
                u=j/9
                a=s*(.33+1.76*u)
                p=chamber(t+.072*sin(pi*u)+.055*u,a)
                p+=V((0,sin(a),cos(a)))*(.23+.10*sin(pi*u)-.24*u**8)
                points.append(p)
            rib(m,support(t),points,.34*(1.1-.12*n),guide=(1,0,0),pale=True)
        for row in ('front','middle','back'):
            names=[f'leg_{row}{i}.{side}' for i in ('','.001','.002','.003','.004')]
            leg(m,names,[.76,.88,.79,.69,.52,.13] if row=='front' else [.67,.78,.70,.60,.47,.12],
                'body.002' if row=='back' else 'body.001',heavy=True,fore=row=='front')
        for where,sizes in [('low',(.34,.277)),('up',(.48,.38))]:
            b=f'mandible_{where}.{side}'
            c=f'mandible_{where}.001.{side}'
            a,k,end=m.start(b),m.start(c),m.end(c)
            tissue(m,b,a,k,*sizes,guide=(0,s,0),parent='head')
            hinge(m,b,c,k,end,sizes[0]*.89,guide=(0,s,.8))
            p=end+V((.35,-s*.43,.08))
            blade(m,c,[k,k.lerp(p,.23)+V((0,s*.14,-.11)),k.lerp(p,.49)+V((0,s*.15,-.13)),k.lerp(p,.77),p],
                  [sizes[0]*x for x in (.90,1,.77,.49,.016)],[sizes[0]*x for x in (.70,.69,.63,.36,.02)],guide=(0,-s,.35))
        upper,elbow,wrist,claw=[f'{j}.{side}' for j in ('upper_arm','upper_arm.001','upper_arm.002','claw')]
        a,b,c,d=map(m.start,(upper,elbow,wrist,claw))
        tissue(m,upper,a+V((-.27,-s*.66,.14)),b,.94,.74,bend=.25,guide=(0,s,.7),parent='body')
        carinate(m,upper,a,a.lerp(b,.68),1.15,.85,guard=1.15,bow=.14,guide=(0,s,.75))
        hinge(m,upper,elbow,b,c,.80,guide=(0,s,.8))
        tissue(m,elbow,b,c,.78,.69,guide=(0,s,.8))
        carinate(m,elbow,b,c,1.14,.86,guard=1.15,bow=.30,guide=(0,s,.8))
        hinge(m,elbow,wrist,c,d,.78,guide=(0,s,.8))
        tissue(m,wrist,c,d,.84,.66,guide=(0,s,.8))
        carinate(m,wrist,c,d,.97,.66,guard=1.14,bow=.17,guide=(0,s,.8))
        end=m.end(claw)
        hinge(m,wrist,claw,d,end,.67,guide=(0,s,.8))
        for j in (-1,1):
            p=d+V((0,.24*j,0))
            q=end+V((.34,.40*j,.22 if j>0 else 0))
            blade(m,claw,[p,p.lerp(q,.31)+V((.56,.14*j,0)),p.lerp(q,.54)+V((.49,.20*j,0)),p.lerp(q,.8),q],
                  [.48,.48,.39,.25,.016],[.41,.42,.32,.20,.012],guide=(1,0,0))
        if s<0:
            m.marker('attack',end,claw)
        p=chamber(.875,1.32*s)
        q=V((-8.13,s*.38,10.33))
        blade(m,'tip',[p,p.lerp(q,.24)+V((.05,.11*s,.14)),p.lerp(q,.62)+V((0,.34*s,.4)),q],
              [.47,.57,.45,.033],[.37,.52,.40,.03],chitin=True,guide=Z)
        if elite:
            for i,t in enumerate((.40,.56)):
                b=chamber(t,s*.64)
                blade(m,support(t),[b+V((.22,0,-.18)),b+V((-.16,s*.50,.49)),b+V((-.75,s*.75,.95)),
                                   b+V((-1.39,s*.83,1.83 if i==0 else 1.31))],
                      [.44,.56,.34,.014],[.26,.33,.23,.012],guide=Z,chitin=True,
                      patina=lambda i,j:LIP if i>=2 or j in (0,1,8) else UNDER if j in (2,3) else PETROL)
    m.marker('brood',(-8.04,0,10.28),'tip')
