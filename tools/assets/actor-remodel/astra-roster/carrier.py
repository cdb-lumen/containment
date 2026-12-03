"""Six-legged brood hauler with a load sling, three pairs of short ribs and a caudal valve."""
from sculpt import *

def sculpt(m):
    elite=m.rank=='elite'
    m.resolution=.61
    # A continuous suspended sac, wider in the rear third. The longest axis follows four tail bones.
    def chamber(t,a):
        f=max(.012,sin(pi*t))**.59
        lobes=(1+.035*cos(a*5+.65*t)-.034*cos(tau*(2.8*t+.13*cos(a))))
        return V((2.34-10.00*t,3.03*f*(.88+.30*t)*sin(a)*lobes,
                  8.97+1.43*t+2.88*f*cos(a)*lobes))
    def support(t):
        anchors=[(0,'body'),(.22,'body.001'),(.42,'body.002'),(.59,'tail'),(.77,'tail.001'),(1,'tip')]
        for (lo,b),(hi,c) in zip(anchors,anchors[1:]):
            if t <= hi:
                w=(t-lo)/(hi-lo)
                return {b:1-w,c:w}
        return 'tip'
    m.skin('body',1)
    # Cross section traced toward -X: +Y from the dorsal pole gives an outward surface.
    rows=[[chamber(.002+.996*i/21,tau*j/36) for j in range(36)] for i in range(22)]
    colors=['643c53','7a4767','8e5076','a2628b','b1779c']
    m.rings(rows,lambda i,j:colors[min(4,max(0,int(2.3+.95*cos(tau*2.8*i/21+.7*cos(tau*j/36))
                                               +.88*cos(5*tau*j/36+.68*i/21))))],
            [support(i/21) for i in range(22)],outward=(10,0,(0,0,1)))
    for t in (.22,.49,.74):
        p=chamber(t,0)
        m.carapace(support(t),p+V((0,0,-.17)),1.13,1.05,.37,pitch=.08,n=20,elite=elite and t>.4)
        for s in (-1,1):
            # Short sickle-shaped rib slings turn back into the sidewall, revealing most of the chamber.
            points=[]
            for k in range(9):
                u=k/8
                a=s*(.18+1.53*u)
                mid=t+.063*sin(pi*u)-.024*u
                p=chamber(mid,a)
                p+=V((0,sin(a),cos(a)))*.09
                points.append(p)
            w=[.17,.30,.38,.42,.40,.36,.27,.17,.026]
            m.tube(support(t),points,w,[i*.43 for i in w],
                   lambda i,j:BRONZE if j in (0,1) else JADE if 2<=j<=6 else PETROL,
                   guide=(1,0,.03),n=16)
    m.flesh('body',(2.15,0,8.61),(2.30,1.94,1.64),THROAT,18,9)
    m.carapace('body',(2.19,0,9.33),2.12,2.10,1.12,pitch=-.12)
    m.sleeve('body','head',(2.18,0,8.67),(4.97,0,8.19),[.80,.97,.85,.91,.72],n=18)
    m.flesh('head',(4.94,0,8.22),(1.75,1.29,1.02),WINE)
    m.carapace('head',(5.12,0,8.58),1.8,1.42,.79,pitch=-.20,n=24)
    for s,side in [(-1,'R'),(1,'L')]:
        m.eyes('head',(6.37,s*.68,8.58),.348,.228,s,2)
        for row in ('front','middle','back'):
            names=[f'leg_{row}{j}.{side}' for j in ('','.001','.002','.003','.004')]
            pts=[m.start(b) for b in names]+[m.end(names[-1])]
            for i,b in enumerate(names):
                a,c=pts[i:i+2]
                if i == 0:
                    m.sleeve('body' if row=='front' else 'body.002',b,a-V((0,s*.45,0)),mix(a,c,.46),[.47,.65,.63,.54])
                if i in (0,2):  # exposed flexor from body to coxa and knee to tibia
                    m.tube(b,[a,mix(a,c,.25),mix(a,c,.67),c],
                           [.66,.83,.70,.54],[.53,.70,.61,.49],[THROAT,WINE,'86526c',THROAT],finish=1,n=10)
                elif i==4:
                    ankle=mix(a,c,.81)
                    m.limb(b,a,ankle,.59,.40,n=12)
                    for j in [-1,1]:
                        tip=c+V((.23,.20*j,.005))
                        m.tusk(b,[mix(a,c,.73),mix(a,c,.87)+V((0,.12*j,0)),tip],.236,n=9)
                else:m.limb(b,a,c,1.01 if i==1 else .72,.68 if i==1 else .51,n=12)
        for row in ('low','up'):
            b=f'mandible_{row}.{side}'
            c=f'mandible_{row}.001.{side}'
            a=m.start(b);k=m.start(c);end=m.end(c)
            m.limb(b,a,k,.34,.27,n=10)
            m.tusk(c,[k,mix(k,end,.38)+V((0,s*.22,0)),mix(k,end,.72),end],.29)
        names=[f'{j}.{side}' for j in ('upper_arm','upper_arm.001','upper_arm.002','claw')]
        pts=m.chain(names,[.75,.59,.61,.61,.09],n=10)
        if s<0:m.marker('attack',pts[-1],names[-1])
        # The posterior delivery flaps follow the terminal bone during the brood pulse.
        mid=chamber(.89,s*1.18)
        tip=V((-7.56,s*.31,10.12))
        m.tube('tip',[mid,mix(mid,tip,.33)+V((0,s*.25,.16)),mix(mid,tip,.72),tip],
               [.43,.62,.46,.09],[.30,.43,.34,.10],[PETROL,JADE,'63776e',BRONZE])
        if elite:
            for i,t in enumerate([.36,.65]):
                p=chamber(t,s*.69)
                m.carapace(support(t),p,1.26,.84,1.08,roll=-s*.47,pitch=-.18,
                           yaw=s*.17,rake=.36,elite=True,n=20)
                m.tusk(support(t),[p+V((-.46,0,.39)),p+V((-.98,s*.19,.80)),
                       p+V((-1.88,s*1.18,1.84))],.52)
    m.marker('brood',(-7.58,0,10.1),'tip')
