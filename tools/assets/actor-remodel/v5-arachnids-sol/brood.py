"""Original Brood Matron and hatch pod geometry, Z-up / -Y forward."""
from math import cos, sin, pi, tau
from anatomy import *


def matron(m):
    # The retained walk pins the eight tarsi. Author around the rest joints,
    # then use the same metre conversion as the original choreography.
    def shell(bone,p,l,w,h,**shape):
        shield(m,bone,p,l,w,h,yaw=-pi/2,**shape)
    lobe(m,'mantle',(0,-.43,.79),(.568,.80,.473),'804a68',n=24,r=11)
    tissue(m,'skull',(0,-.54,.87),(0,-1.16,.90),.34,.29,parent='mantle')
    for y,z,w,l,h in [(.09,1.05,.51,.34,.241),(-.18,1.12,.616,.39,.267),
                       (-.46,1.15,.659,.414,.275),(-.73,1.13,.584,.37,.277)]:
        shell('mantle',(0,y,z),l,w,h,rake=.34,keel=.49,pitch=.12,cut=.16,n=26)
    lobe(m,'skull',(0,-1.16,.92),(.374,.417,.289),'7a4c67',n=22)
    shell('skull',(0,-1.17,1.075),.381,.445,.255,rake=.48,keel=.48,pitch=-.16,n=28)
    blade(m,'skull',[(0,-1.32,1.22),(0,-1.47,1.12),(0,-1.57,.96),(0,-1.59,.897)],
          [.088,.151,.093,.017],[.081,.083,.061,.009],guide=(1,0,0),chitin=True)
    for s in (-1,1):
        # The billowed crest is lateral to the eyes and leaves the central keel clear.
        p=[(s*.25,-1.25,1.183),(s*.435,-1.18,1.275),(s*.593,-1.09,1.389),
           (s*.691,-1.04,1.54),(s*.675,-1.035,1.685),(s*.602,-1.09,1.770)]
        blade(m,'skull',p,[.162,.180,.150,.100,.051,.003],[.084,.097,.083,.067,.039,.002],
              guide=(s*.7,.20,-.61),chitin=True)
        for k in (0,1):
            q=V((s*(.146+.111*k),-1.024+.075*k,1.347-.006*k))
            blade(m,'skull',[q,q+V((s*.040,.016,.103)),q+V((s*.065,.078,.197+.019*k))],
                  [.079,.060,.002],[.051,.042,.002],guide=(s,.16,0),chitin=True)
        eyes(m,'skull',[(s*.163,-1.506,1.041),(s*.234,-1.473,1.093),
                        (s*.290,-1.412,1.132),(s*.109,-1.53,.968)],.061,(s*.59,-.84,.26))
        joint=f'mandible_{s}'
        a=V((s*.22,-1.32,.85))
        tissue(m,joint,a+V((-s*.072,.09,.028)),a+V((s*.10,-.18,-.045)),.124,.100,parent='skull')
        p=[a+V((s*.022,-.051,.002)),(s*.352,-1.473,.818),(s*.367,-1.562,.734),(s*.311,-1.628,.668),
           (s*.243,-1.685,.65),(s*.169,-1.724,.669),(s*.094,-1.738,.718)]
        blade(m,joint,p,[.111,.113,.109,.084,.066,.032,.002],[.079,.088,.084,.068,.054,.028,.002],
              guide=(-s,0,.2),serrations=4,inner=(-s,0,.24))
        for i in range(3):
            x=s*(.05+.054*i)
            blade(m,'skull',[(x,-1.48+.018*i,.829),(x+s*.012,-1.53+.025*i,.759),(x+s*.016,-1.54+.027*i,.721)],
                  [.034,.026,.002],[.024,.016,.002],guide=(1,0,0))

    def sac(t,a):
        f=max(.008,sin(pi*t))**.64*(1+.18*t)
        pleat=1+.061*cos(9*a+2.7*t)+.073*cos(10*pi*t+.5*sin(a*3))
        return V((.81*f*sin(a)*pleat,.01+1.93*t,.88+.32*t+.12*sin(pi*t)**2+.82*f*cos(a)*pleat))
    organ(m,sac,lambda t:blends([(0,'mantle'),(.30,'brood_sac'),(1,'brood_sac')],t),
          rings=36,sides=52,outward=Z)
    for i,t in enumerate((.17,.304,.449,.589,.727,.844)):
        p=sac(t,0)
        shell('brood_sac',p+V((0,0,.018)),.139,.143 if i<5 else .108,.061,rake=.24,keel=.45,n=20)
        for s in (-1,1):
            points=[]
            for j in range(15):
                u=j/14
                a=s*(.12+1.95*u)
                points.append(sac(t+sin(pi*u)*.052+.039*u,a)+V((sin(a),0,cos(a)))*(.038-.040*u**5))
            rib(m,'brood_sac',points,.060 if i<4 else .048,guide=(0,1,0),pale=True)
    for s in (-1,1):
        for i,t in enumerate((.40,.53,.66,.79)):
            a=s*(1.97-.085*i)
            p=sac(t,a)
            out=V((sin(a),.12,cos(a))).normalized()
            lobe(m,'brood_sac',p,(.085,.102,.089),UNDER,'shell',14,7)
            m.mask=1
            m.light=.19
            lobe(m,'brood_sac',p+out*.050,(.062,.066,.057),'ff9c54','glow',14,7)
            m.light=0
            m.mask=0
        joint=f'valve_{s}'
        p=V((s*.23,1.53,1.043))
        q=V((s*.074,1.944,1.102))
        tissue(m,joint,p,q,.137,.073,parent='brood_sac',guide=(s,0,.6))
        blade(m,joint,[p+V((s*.032,.05,.06)),p.lerp(q,.47)+V((s*.13,.018,.065)),q+V((s*.060,0,.023))],
              [.116,.172,.003],[.092,.131,.003],guide=(0,0,1),chitin=True)

    for s in (-1,1):
        for i,(root_y,knee_y,toe_y,kx,tx,kz) in enumerate([
            (-.77,-1.02,-1.38,1.02,1.26,1.18),(-.48,-.57,-.73,1.23,1.56,1.26),
            (-.12,.12,.32,1.29,1.59,1.28),(.15,.63,1.10,1.13,1.40,1.19),
        ]):
            upper,lower=f'coxa_{s}_{i}',f'tibia_{s}_{i}'
            a=V((s*(.38+.016*i),root_y,.78))
            b=V((s*kx,knee_y,kz))
            c=V((s*tx,toe_y,0))
            guide=(s*.45,-.58,.85)
            tissue(m,upper,a+V((-s*.18,.029,.012)),a.lerp(b,.40),.174,.143,parent='mantle',guide=guide)
            tissue(m,upper,a,b,.155,.132,bend=.062,guide=guide)
            carinate(m,upper,a.lerp(b,.13),a.lerp(b,.94),.159,.120,guide=guide,guard=1.13,bow=.043)
            hinge(m,upper,lower,b,c,.141,guide=(s*.66,-.32,.78))
            d=c-b
            tissue(m,lower,b,b+d*.86,.128,.071,bend=.067,guide=(s,0,.05))
            for j in range(3):
                lo=.015+j*.233
                p=b+d*lo+V((s*.079*sin(pi*lo),0,0))
                q=b+d*(lo+.335)+V((s*.08*sin(pi*(lo+.335)),0,0))
                carinate(m,lower,p,q,.142-j*.023,.097-j*.015,guide=(s*.81,-.55,.14),guard=1.22,bow=.035)
            blade(m,lower,[b+d*t+V((s*.047*sin(pi*t),0,0)) for t in (.73,.82,.90,.96,1)],
                  [.069,.074,.057,.036,.004],[.061,.059,.044,.026,.002],guide=(s*.55,-.77,0),chitin=i<2)
    m.points=[V((p.x*.83,p.y*.83,max(0,p.z)*.83)) for p in m.points]


def pod(m, hinges):
    # Exact gameplay footprint is the tip radius of the five static root
    # claws. Design the movable leaf around the original hinge centre, not
    # around a scale derived from the new exterior outline.
    N=5
    R=.546875
    angles=[-.5*pi+i*tau/N for i in range(N)]

    def polar(a,r,z):
        return V((cos(a)*r,sin(a)*r,z))

    def basal(t,a):
        r,z=t
        return polar(a,r*(1+.105*cos(N*(a+.5*pi))+.022*cos(2*N*a)),z)
    basal_rings=[(.078,.002),(.232,.002),(.331,.007),(.367,.025),
                 (.345,.060),(.285,.098),(.227,.121),(.081,.118),(.009,.108)]
    m.rows('socket_floor',[[basal(e,tau*j/50) for j in range(50)] for e in basal_rings],
           lambda i,j:'5c314c' if i in (0,1,8) else '975572',role='flesh',outward=(3,0,(1,0,0)))
    nodes=[(.00,.211,.084),(.095,.257,.153),(.231,.304,.254),(.389,.329,.365),(.545,.315,.471),
           (.68,.268,.557),(.805,.195,.631),(.914,.102,.684),(1,.020,.716)]

    def contour(t):
        # Catmull-Rom interpolation in profile space for crease-free pole normals.
        for i,(a,r,z) in enumerate(nodes[:-1]):
            b,r0,z0=nodes[i+1]
            if t<=b:
                f=min(1,max(0,(t-a)/(b-a)))
                p=V((r,z))
                q=V((r0,z0))
                dp=(V(nodes[i+1][1:])-V(nodes[max(i-1,0)][1:]))*((b-a)/(b-nodes[max(i-1,0)][0]))
                dq=(V(nodes[min(i+2,len(nodes)-1)][1:])-p)*((b-a)/(nodes[min(i+2,len(nodes)-1)][0]-a))
                return p*(2*f**3-3*f*f+1)+dp*(f**3-2*f*f+f)+q*(-2*f**3+3*f*f)+dq*(f**3-f*f)
        return nodes[-1][1:]

    def surface(a,t,x,offset=0):
        r,z=contour(t)
        width=(pi/N)*(.991-.117*max(0,(t-.70)/.30)**2)
        sweep=.060*sin(pi*t)+.039*t
        rib=.013*(.6*cos(2*pi*x+.55*t)+.4*cos(4*pi*x))*sin(pi*t)**.54
        if offset<0:
            offset*=min(1,r/.076)
        r+=.020*(1-x*x)*sin(pi*t)+rib+offset
        z-=.010*x*x*sin(pi*t)
        return polar(a+sweep+width*x,r,z)

    for i,a in enumerate(angles):
        bone=f'valve_{i}'
        hinge_at=hinges[bone]
        p=polar(a,.31,.043)
        q=polar(a,.47,.031)
        tissue(m,'socket_floor',hinge_at,p,.069,.061,guide=Z)
        tissue(m,'socket_floor',p,q,.056,.031,bend=-.018,guide=Z)
        blade(m,'socket_floor',[polar(a,.254,.067),polar(a,.333,.085),polar(a,.418,.070),
                               polar(a,.482,.035),polar(a,R,.004)],
              [.071,.096,.083,.049,.0005],[.038,.052,.044,.029,.0004],guide=polar(a+pi/2,1,0),chitin=True)
        for s in (-1,1):
            points=[polar(a+s*.21,.234,.096),polar(a+s*.22,.316,.065),
                    polar(a+s*.32,.390,.034),polar(a+s*.42,.442,.014)]
            m.tube('socket_floor',points,[.040,.033,.024,.004],[.026,.022,.016,.003],
                   ['8c4b65','804a67','68334d','68334d'],finish=1,n=10,guide=(0,0,1))
        ns=14
        ts=[i/23 for i in range(24)]
        cross=[-1+2*j/ns for j in range(ns+1)]
        rows=[[surface(a,t,x) for x in cross]+[surface(a,t,x,-.021) for x in cross[::-1]] for t in ts]
        def lit(u,k):
            t=ts[u]
            x=cross[k if k<=ns else 2*ns+1-k]
            if k>ns:
                vein=(.5+.5*cos(6*pi*t+3.1*x))**12
                return (.025+.10*abs(x)**5+.09*vein)*sin(pi*t)**.5
            edge=abs(x)**12
            vein=(.5+.5*cos(tau*(1.8*x+1.29*t)+.66*sin(tau*(2.2*t+x))))**14
            return (.023+.49*edge +.27*vein)*sin(pi*t)**.32
        m.light=lit
        m.rows(bone,rows,lambda i,j:'ba78b1' if j>ns else '8e538f',role='membrane',outward=(9,ns//2,polar(a,1,0)))
        m.light=0
        # The dorsal petal plate tapers away to expose wet tissue and hot seams.
        back=[]
        for j in range(16):
            u=j/15
            t=.035+.69*u
            w=(.22+.60*sin(pi*(.10+.87*u))**.53)*(1-.05*u)
            row=[surface(a,t,x*w,.007+.029*(1-x*x)*sin(pi*u)**.58) for x in cross]
            row+=[surface(a,t,x*w,-.003) for x in cross[::-1]]
            back.append(row)
        m.rows(bone,back,lambda j,k:LIP if k in (0,1,ns-1,ns) else PETROL if k<ns else UNDER,
               outward=(7,ns//2,polar(a,1,0)))
        for s in (-1,1):
            # Two supporting ribs follow each mobile shell, inside and outside.
            p=[surface(a,t,s*w,-.025) for t,w in [(0.16,.43),(.29,.51),(.46,.51),(.62,.44),(.78,.32),(.91,.17)]]
            m.light=.025
            m.tube(bone,p,[.011,.020,.022,.020,.016,.004],[.010,.012,.014,.013,.010,.003],
                   'a35a7d',finish=1,n=10,guide=Z)
            m.light=0
        teeth=[surface(a,t,0,off) for t,off in ((.64,.002),(.77,.012),(.88,.017),(.96,.012),(1,.006))]
        blade(m,bone,teeth,[.042,.059,.050,.031,.003],[.019,.021,.016,.007,.002],
              guide=polar(a+pi/2,1,0),chitin=True)
    # Hollow fluted inner chamber. Mouth remains open after the petals peel.
    rz=[(.075,.095),(.162,.143),(.19,.228),(.143,.330),(.118,.437),
        (.107,.454),(.086,.435),(.079,.393),(.095,.277),(.074,.190),(.004,.158)]
    m.light=lambda i,j: [.006,.015,.037,.052,.23,.74,.46,.106,.067,.028,.005][i]
    m.rows('siphon',[[polar(a,r*(1+.081*cos(5*a)),z+.015*sin(5*a)) for a in [tau*j/44 for j in range(44)]] for r,z in rz],
           lambda i,j:['693151','6e3d61','743b6e','995285','b67488','e9a16d','e39764','b87476','6e3961','58314e','372335'][i],
           role='membrane',outward=(3,0,(1,0,0)))
    m.light=0
    # Clamp the microscopic tip bevel to the exact radial support boundary.
    # This leaves real, non-degenerate triangles at each root claw tip.
    for i,p in enumerate(m.points):
        radial=(p.x*p.x+p.y*p.y)**.5
        if radial>=R-4e-8:
            if abs(p.x)<1e-6 and p.y<-.54:
                m.points[i]=V((0,-R,max(0,p.z)))
                continue
            # A sub-micron inset prevents float32 rounding on oblique claw
            # tips from exceeding the exactly representable forward tip.
            scale=(R-1e-7)/radial
        else:
            scale=1
        m.points[i]=V((p.x*scale,p.y*scale,max(0,p.z)))
