"""Bellows spitter. Rear compressor muscles feed a split-cheek siphon and its open orifice."""
from sculpt import *

def sculpt(m):
    elite=m.rank=='elite'
    m.resolution=.62
    # Carried horizontally in the Marauder's vertebral chain; both flanks converge on the upper throat.
    outline=[(-2.79,2.75,.07,.09),(-2.51,2.73,.69,.51),(-2.11,2.81,.98,.77),
             (-1.46,2.91,1.13,.84),(-.84,3.02,1.09,.81),(-.24,3.13,.89,.70),
             (.31,3.23,.64,.57),(.86,3.31,.60,.48),(1.50,3.37,.62,.42),
             (2.03,3.33,.48,.39),(2.36,3.26,.29,.26)]
    # Compression pleats bridge the translating cervical joint. The material and radial
    # changes follow the same interpolated weights when the native strike extends it.
    pleats=12
    ribs=[]
    for i in range(1,pleats+1):
        t=i/(pleats+1)
        ridge=(.10 if i%2 else -.075)
        ribs.append((1.50+.53*t,3.37-.04*t,.62-.14*t+ridge,.42-.03*t+ridge))
    outline=outline[:-2]+ribs+outline[-2:]
    pts=[(x,0,z) for x,z,w,h in outline]
    m.skin('bum',1)
    bone=['bum','bum','bum','bum',{'bum':.7,'spine':.3},'spine',
          {'spine':.5,'spine1':.5},'spine1','spine2','neck','neck']
    bone=bone[:-2]+[{'spine2':1-i/(pleats+1),'neck':i/(pleats+1)} for i in range(1,pleats+1)]+bone[-2:]
    m.sweep(pts,[(w,h) for x,z,w,h in outline],
            lambda i,j: (('7c5668' if i%2 else '563548') if 9<=i<9+pleats else
                        [THROAT,WINE,'83536a','9a6181','895670'][min(4,int((1+sin(tau*j/32)) *2.4))]),
            32,(0,1,0),weights=bone)
    for x,z,l,w,high,b in [(-1.62,3.61,1.09,.96,.38,'bum'),(-.14,3.64,.72,.78,.41,'spine'),
                              (.90,3.68,.68,.66,.33,'spine1')]:
        m.carapace(b,(x,0,z),l,w,high,elite=elite and b=='bum',n=24)
    for s in (-1,1):
        # Each compressor shoe bites into the gland only along one side, leaving the soft belly exposed.
        for i,(x,z,w) in enumerate([(-1.96,2.96,.91),(-1.24,3.01,1.06),(-.55,3.14,.94)]):
            m.carapace('bum' if i<2 else 'spine',(x,s*w*.97,z+.15),.40,.285,.20,
                       roll=-s*.69,pitch=.25,yaw=-s*.26,n=20)
        suffix='R' if s<0 else 'L'
        for row in ['m','b']:
            names=[f'leg_{row}{i}.{suffix}' for i in ('',1,2,3,4,5,6,7)]
            widths=[.30,.19,.28,.28,.23,.155,.125,.105,.035]
            pts=[m.start(b) for b in names]+[m.end(names[-1])]
            for i,b in enumerate(names):
                a,c=pts[i:i+2]
                if i in (1,3,5,6):
                    # The short tarsomeres are continuous flexible links. Only the long
                    # load-bearing segments have both a rigid shell and an articulating cuff.
                    m.tube(b,[a,mix(a,c,.24),mix(a,c,.64),c],
                           [widths[i]*.76,widths[i],widths[i]*.88,widths[i+1]*.78],
                           [widths[i]*.61,widths[i]*.84,widths[i]*.76,widths[i+1]*.69],
                           [THROAT,WINE,'785063',THROAT],finish=1,n=9)
                elif i==7:
                    m.tusk(b,[a,mix(a,c,.3),mix(a,c,.68),c],widths[i])
                else:
                    m.limb(b,a,c,widths[i],widths[i+1]*.78,n=10)
        names=[f'{j}.{suffix}' for j in ('hand','hand1','hand2','claw')]
        m.chain(names,[.24,.18,.25,.265,.035],n=9)
        # Paired platysma bands from neck to skull, slack gular pouch underneath the jaw.
        m.tube('neck',[(1.73,s*.32,3.36),(2.15,s*.44,3.11),(2.55,s*.48,2.94),
               (2.85,s*.40,2.88)],[.17,.238,.215,.13],[.22,.22,.21,.17],WINE,finish=1,n=14)
    for k,(x,z,b) in enumerate([(1.46,3.54,'spine2'),(1.89,3.56,'neck'),(2.30,3.51,'neck')]):
        m.carapace(b,(x,0,z),.32,.46-.035*k,.26,pitch=-.05,n=20)
    m.flesh('neck',(2.45,0,3.03),(.75,.60,.65),'915071',20,10)
    m.flesh('head',(3.12,0,3.00),(.74,.58,.45),THROAT,18,9)
    m.carapace('head',(3.14,0,3.25),.77,.59,.32,pitch=-.19,n=28)
    for s in (-1,1):
        m.carapace('head',(3.23,s*.425,3.035),.62,.24,.21,
                   roll=-s*.90,pitch=-.16,yaw=-s*.17,n=22)
        m.eyes('head',(3.54,s*.37,3.25),.142,.098,s)
    # The sculpted mucosal rim and recessed cavity are opaque, including the distal interior.
    end=4.73 if elite else 4.55
    shape=[(3.25,.32,.265),(3.47,.38,.295),(3.80,.345,.256),(4.08,.272,.223),
           (end-.27,.243,.205),(end-.13,.268,.22),(end-.04,.279,.228),(end,.257,.21),
           (end-.019,.205,.158),(end-.096,.180,.141),(end-.26,.100,.075),(end-.33,.006,.006)]
    rows=[]
    for x,w,h in shape:
        row=[]
        for j in range(28):
            a=tau*j/28
            ripple=1+.067*cos(5*a)
            row.append((x,cos(a)*w*ripple,2.85-.14*(x-3.25)+sin(a)*h*ripple))
        rows.append(row)
    m.skin('jaw')
    color=[THROAT,'67485b',PETROL,'47696b',PETROL,BRONZE,'b49c79','b9a88a',
           '8c555b','633644','3d2630','231c26']
    m.rings(rows,lambda i,j:color[i])
    m.marker('attack',(end,0,2.85-.14*(end-3.25)),'jaw')
    if elite:
        for s in (-1,1):
            m.carapace('bum',(-1.42,s*.57,3.62),1.00,.325,.47,
                       pitch=-.09,yaw=-s*.17,roll=s*.22,rake=.35,elite=True)
            m.tusk('head',[(3.19,s*.49,3.19),(3.29,s*.59,3.41),(3.54,s*.60,3.50),
                           (3.75,s*.56,3.49)],.14)
