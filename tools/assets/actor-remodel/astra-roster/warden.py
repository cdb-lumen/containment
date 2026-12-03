"""The Warden. A swept cranial buckler, ramming boss and mobile lower arcade on a quadruped chassis."""
from sculpt import *
from brute import foot

def buckler(m,bone,origin,outline,rise,*,material=PETROL,lift=0):
    """Closed, bevelled shell bounded by a Catmull-Rom perimeter and low medial vault."""
    o=V(origin)
    line=list(map(V,outline))
    perimeter=[]
    for i,p in enumerate(line):
        q=line[(i+1)%len(line)]
        a=line[(i-1)%len(line)]
        b=line[(i+2)%len(line)]
        for k in range(5):
            t=k/5
            perimeter.append((2*p+(-a+q)*t+(2*a-5*p+4*q-b)*t*t+(-a+3*p-3*q+b)*t**3)*.5)
    # Perimeter is counterclockwise as viewed from above.
    rows=[]
    for scale,height in ((.78,-.25),(.965,-.14),(1,-.05),(.993,.03),(.95,.15),
                         (.81,.43),(.63,.68),(.38,.89),(.095,1)):
        row=[]
        for p in perimeter:
            row.append(o+V((scale*p.x+.15*(1-scale),scale*p.y,
                            scale*p.z+height*rise+lift*(1-scale))))
        rows.append(row)
    colors=[SHADE,'675d4c',BRONZE,'a08d6e','607771',material,'456c6a','547775','658580']
    m.skin(bone)
    m.rings(rows,lambda i,j:colors[i],outward=(6,0,(0,0,1)))

def sculpt(m):
    m.resolution=.75
    # Low, broad masses: the shield flares beyond a compact head, while the tail counterbalances it.
    m.flesh('tail',(-2.10,0,2.40),(1.92,1.48,.98),WINE,24,12)
    m.flesh('chest',(-.16,0,3.15),(2.24,1.78,1.23),THROAT,24,12)
    for i,(x,z,w,l,h,b) in enumerate([(-2.86,2.89,1.22,1.07,.63,'tail'),(-1.85,3.46,1.57,1.27,.64,'tail'),
            (-.50,3.84,1.83,1.37,.78,'chest'),(.69,3.80,1.70,1.27,.70,'chest')]):
        m.carapace(b,(x,0,z),l,w,h,pitch=.14 if i<2 else -.09,rake=.32,n=32)
        # A textured articulation line between dorsal and lateral shell; broad scales stay clean.
        for s in (-1,1):
            m.carapace(b,(x-.15,s*(w*.78),z-.18),l*.68,w*.35,.39,
                       yaw=s*.13,roll=-s*.84,pitch=.06,n=22)
    for s,side in [(-1,'r'),(1,'l')]:
        for row in ['front','back']:
            upper=f'leg.{row}.{side}';lower=f'foot.{row}.{side}'
            front=row=='front'
            hip=V((.36 if front else -2.28,s*(1.25 if front else .98),3.09 if front else 2.44))
            knee=V((.80 if front else -1.73,s*(2.23 if front else 1.87),2.03 if front else 1.84))
            heel=V((2.31 if front else -2.61,s*(2.67 if front else 2.26),.32))
            r=1.11 if front else .84
            core='chest' if front else 'tail'
            m.sleeve(core,upper,hip-V((0,s*.46,0)),hip+V((0,s*.35,0)),[.62*r,.76*r,.81*r,.74*r,.62*r])
            m.limb(upper,hip,knee,r,r*.64,bow=.08,n=20)
            m.carapace(upper,hip+V((-.07,s*.31,.37)),1.57*r,1.09*r,.83*r,
                       pitch=-.13,roll=-s*.57,n=26)
            m.sleeve(upper,lower,mix(hip,knee,.76),mix(knee,heel,.22),[.49*r,.60*r,.61*r,.57*r,.46*r])
            m.limb(lower,knee,heel,.67*r,.42*r,n=16)
            m.carapace(lower,mix(knee,heel,.40)+V((0,.13*s,.22)),.75*r,.53*r,.39*r,
                       pitch=-.44,roll=-s*.48,n=18)
            foot(m,lower,heel,s,1.65 if front else 1.30)
        # Stacked collar armour covers the shield's load path into the shoulder.
        m.carapace('chest',(.94,s*.96,3.68),1.14,.66,.59,yaw=-s*.38,
                   roll=-s*.33,pitch=-.1,n=28)
        m.tusk('tail',[(-2.80,s*.65,3.09),(-3.40,s*.77,3.24),(-3.90,s*.90,3.19),
                       (-4.31,s*.96,2.96)],.29,n=16)
    m.sleeve('chest','head',(.93,0,3.36),(3.12,0,3.40),[.83,.94,.81,.90,.79,.82,.68],n=24)
    m.flesh('head',(3.47,0,3.63),(1.22,1.13,.64),THROAT,22,10)
    # Shield rim curls backward at its corners. A central striker projects forward above the mouth.
    outline=[(1.10,0,-.17),(.72,.80,-.15),(.20,1.56,-.01),(-.42,1.88,.10),(-.99,2.04,.35),
             (-.91,1.41,.40),(-1.21,.92,.48),(-1.05,.52,.41),(-1.22,0,.36),
             (-1.05,-.52,.41),(-1.21,-.92,.48),(-.91,-1.41,.40),(-.99,-2.04,.35),
             (-.42,-1.88,.10),(.20,-1.56,-.01),(.72,-.80,-.15)]
    buckler(m,'head',(3.30,0,3.96),outline,.59)
    for s in [-1,1]:
        m.carapace('head',(3.11,s*1.27,4.21),1.02,.68,.46,
                   yaw=-s*.40,roll=-s*.30,pitch=-.16,n=24)
        m.eyes('head',(4.02,s*.80,3.91),.18,.137,s)
    # Opaque split jaw; the lower lip, tongue and lower teeth follow the native stun hinge.
    m.flesh('jaw',(4.25,0,3.10),(1.24,.91,.28),THROAT,24,11)
    m.mask=.85
    m.flesh('jaw',(4.65,0,3.30),(.98,.70,.24),'a65629',22,10)
    m.mask=0
    for side in [-1,1]:
        # The buccal commissure connects the cheeks through the displaced native ram hinge.
        # Keep the back of the gape bridged while leaving the pressure pad visible overhead.
        m.sleeve('head','jaw',(3.43,side*.69,3.58),(4.11,side*.67,3.18),
                 [.26,.335,.30,.31,.23,.21],n=16)
        m.tube('head',[(3.68,side*.70,3.70),(4.05,side*.82,3.70),(4.44,side*.76,3.71),
                       (4.82,side*.62,3.72),(5.04,side*.35,3.71),(5.16,side*.08,3.72)],
               [.23,.21,.20,.158,.14,.092],[.185,.168,.17,.145,.125,.085],
               ['573b4b',SHADE,PETROL,'60736a',BRONZE,'89785f'],n=16)
        m.carapace('jaw',(4.20,side*.69,3.12),1.10,.28,.24,pitch=-.05,
                   yaw=-side*.11,roll=-side*.41,n=22)
        for i,(x,yy,sz) in enumerate([(4.05,.82,.23),(4.44,.78,.22),(4.81,.62,.20),(5.01,.35,.18)]):
            for bone,z,direction in [('jaw',3.23,1),('head',3.62,-1)]:
                a=V((x+(.11 if bone=='jaw' else 0),side*yy,z))
                m.tusk(bone,[a,a+V((.025,side*.033,direction*sz*.52)),
                       a+V((.097,side*.036,direction*sz*1.12)),
                       a+V((.10,side*.010,direction*sz*1.48))],sz*.46,n=12)
    # Keratin battering block, narrow polished cutting arris and amber pressure fissures.
    line=[(3.30,0,4.22),(3.63,0,4.29),(4.02,0,4.24),(4.47,0,4.13),
          (4.81,0,3.99),(5.14,0,3.88),(5.39,0,3.87)]
    for side in (-1,1):
        rail=[(x,side*(.44+.25*i/(len(line)-1)),z+.10) for i,(x,_,z) in enumerate(line)]
        m.tube('head',rail,[.20,.32,.34,.31,.26,.23,.12],[.20,.37,.39,.34,.265,.20,.11],
           ['6e6858','9c876a','beaa84','d1bd97','dfcda7','e8d5b1','bbad91'],finish=2,n=26,power=.64)
    m.mask=1
    for s in [-1,1]:
        points=[(3.82,s*.31,4.51),(4.15,s*.33,4.43),(4.54,s*.29,4.27),
                (4.86,s*.24,4.13),(5.16,s*.15,4.014)]
        m.tube('head',points,[.034,.070,.071,.055,.012],[.029,.041,.042,.033,.010],
               ['b0804a','cd9756','ebb16b','eaad65','bd8f59'],finish=2,n=12)
    # A pressure pad lining the lower arcade becomes visible as the wall recoil parts the jaws.
    m.skin('jaw',1)
    m.ovoid((4.86,0,3.50),(.73,.56,.17),'ea9851',16,6)
    m.mask=0
    m.marker('ram',line[-1],'head')
    m.marker('attack',(5.34,0,3.22),'jaw')
