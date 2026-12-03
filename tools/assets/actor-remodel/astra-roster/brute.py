"""Knuckle brute. A barrel chest transfers load into two cantilevered stone-breaking fists."""
from sculpt import *

def foot(m, bone, ankle, s, size=1):
    a=V(ankle)
    m.flesh(bone,a+V((.13,0,.05))*size,(.50*size,.43*size,.24*size),THROAT,14,7)
    m.carapace(bone,a+V((.11,0,.15))*size,.47*size,.41*size,.23*size,pitch=-.12,n=18)
    for j in (-1,0,1):
        base=a+V((.32,j*.23,.02))*size
        m.tusk(bone,[base,base+V((.23,j*.045,-.04))*size,
                     base+V((.43-.08*abs(j),j*.10,-.115))*size],.14*size,n=10)

def fist(m, s, size=1, shield=False):
    bone='shoulder.'+('r' if s<0 else 'l')
    sh=V((.30,s*1.70,6.90/1.8))
    elbow=V((-.21,s*3.28,2.93))
    wrist=V((1.68,s*3.08,1.61))
    palm=V((2.15,s*3.00,1.26))
    m.sleeve('chest',bone,(.16,s*.66,3.80),sh,[.31,.43,.62,.80,.70,.54,.37])
    m.flesh(bone,sh,(.88*size,.78*size,.72*size),WINE,18,8)
    m.limb(bone,sh,elbow,.67*size,.53*size,bow=.11,n=16)
    m.hinge(bone,elbow,.50*size)
    m.limb(bone,elbow,wrist,.64*size,.48*size,bow=.078,n=18)
    m.carapace(bone,mix(elbow,wrist,.54)+V((0,s*.16,.30)),1.08*size,.54*size,.42*size,
               pitch=-.22,roll=-s*.32,yaw=-s*.18,n=22,elite=shield)
    m.flesh(bone,palm,(.79*size,.73*size,.45*size),THROAT,16,8)
    m.carapace(bone,palm+V((.08,0,.21)),.83*size,.74*size,.36*size,pitch=-.19,n=24)
    tip=None
    for j in (-1,0,1):
        base=palm+V((.26,j*.415,-.08))*size
        end=palm+V((1.57-.22*abs(j),j*.55,-.29))*size
        pts=[base,mix(base,end,.23)+V((0,0,.10)),mix(base,end,.48)+V((0,0,.12)),
             mix(base,end,.72)+V((0,0,.03)),mix(base,end,.89),end]
        m.tube(bone,pts,[i*size for i in (.259,.30,.30,.25,.198,.080)],
               [i*size for i in (.26,.31,.27,.21,.17,.062)],
               [THROAT,SHADE,PETROL,'c3ad89','ead8b8','f0dfc2'],n=14,power=.65)
        if j==0:tip=end
    return tip,bone

def sculpt(m):
    elite=m.rank=='elite'
    m.resolution=.60
    # Sloped barrel, short haunch, arched shoulder girth. A saddle of three imbricated plates.
    m.flesh('tail',(-1.38,0,2.80),(1.57,1.19,1.05),THROAT,20,10)
    m.sleeve('tail','chest',(-1.62,0,2.85),(-.03,0,3.55),[.78,.96,1.10,1.13,1.0],n=20)
    m.flesh('chest',(-.05,0,3.59),(1.52,1.54,1.25),WINE,22,10)
    m.carapace('tail',(-1.75,0,3.35),1.24,1.24,.76,pitch=.26)
    m.carapace('chest',(-.83,0,4.17),1.17,1.47,.67,pitch=.13,n=26)
    m.carapace('chest',(.13,0,4.45),1.17,1.59,.63,pitch=-.08,n=26)
    m.carapace('chest',(-.43,0,4.59),1.35,1.67,.67,pitch=.19,rake=.31)
    m.sleeve('chest','head',(.58,0,3.98),(1.73,0,4.08),[.62,.70,.61,.55,.52])
    m.flesh('neck',(1.01,0,4.12),(.96,.84,.68),THROAT)
    m.flesh('head',(1.89,0,4.14),(.88,.78,.59),WINE)
    m.carapace('head',(2.03,0,4.43),1.11,.99,.43,pitch=-.26,n=24)
    m.flesh('jaw',(2.14,0,3.72),(.67,.63,.26),THROAT,14,7)
    m.tube('head',[(2.09,0,4.77),(2.40,0,4.76),(2.71,0,4.59),(2.98,0,4.38)],
           [.13,.20,.17,.047],[.08,.11,.09,.044],['73775d',BRONZE,'c7b68e',IVORY],finish=2,n=14)
    for s,side in [(-1,'r'),(1,'l')]:
        m.tusk('head',[(2.13,s*.55,4.72),(2.47,s*.71,4.91),(2.76,s*.78,4.97),(3.00,s*.79,4.87)],.24,n=14)
        m.eyes('head',(2.78,s*.53,4.48),.17,.138,s,2)
        m.tusk('jaw',[(2.13,s*.56,3.71),(2.43,s*.71,3.64),(2.67,s*.77,3.75),
                      (2.80,s*.74,3.93),(2.83,s*.70,4.09)],.235,n=14)
        # The two forward contacts are the fists. Reserve the walking legs for the haunches.
        a=f'leg.back.{side}';b=f'foot.back.{side}'
        hip,knee,heel=m.start(a),m.start(b),m.end(b)
        heel+=V((-.20,0,.14))
        m.sleeve('tail',a,hip-V((0,s*.45,0)),mix(hip,knee,.35),[.48,.61,.59,.53])
        m.limb(a,hip,knee,.63,.425,bow=.14,n=14)
        m.hinge(b,knee,.43)
        m.limb(b,knee,heel,.43,.282,n=12)
        foot(m,b,heel,s,.87)
        sh=V((.27,s*1.65,3.96))
        m.carapace('shoulder.'+side,sh+V((-.09,s*.11,.14)),.99,.91,.66,
                   pitch=-.10,roll=-s*.51,elite=elite)
        tip,bone=fist(m,s,size=1.04 if s<0 else .9)
        if s<0:
            m.marker('club',tip,bone)
            m.marker('attack',tip,bone)
        if elite:
            p=sh+V((-.35,s*.29,.44))
            m.carapace(bone,p,.98,.68,.43,roll=-s*.43,pitch=-.21,rake=.36,elite=True)
            m.tusk(bone,[p+V((-.30,s*.13,.18)),p+V((-.52,s*.38,.54)),
                   p+V((-.81,s*.69,.68)),p+V((-1.06,s*.84,.65))],.285,n=14)
