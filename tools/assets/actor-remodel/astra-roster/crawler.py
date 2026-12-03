"""The skimmer: a low sagittate beetle, with a forward pair of shearing mouthparts."""
from sculpt import *

def sculpt(m):
    elite=m.rank=='elite'
    m.flesh('chest',(.04,0,.46),(.51,.32,.235),n=24,m=11)
    m.flesh('tail',(-.40,0,.48),(.52,.29,.208),THROAT,22,10)
    m.sleeve('chest','tail',(.08,0,.46),(-.39,0,.50),[.21,.25,.25,.24,.21])
    # Two swept elytra converge into one narrow posterior. Their sutural lips stay visible when it turns.
    for s in (-1,1):
        m.carapace('tail',(-.355,s*.124,.57),.56,.164,.18,yaw=-s*.155,roll=s*.26,
                   pitch=-.045,rake=.30,n=28,elite=elite)
    m.carapace('chest',(.105,0,.59),.378,.394,.185,pitch=-.135,rake=.23,n=30)
    m.carapace('chest',(.390,0,.528),.272,.277,.147,pitch=-.18,n=26,elite=elite)
    for s,side in ((1,'left'),(-1,'right')):
        m.eyes('chest',(.576,s*.137,.555),.057,.044,s)
        # Lower chelicera has a sickle tip turning towards the opposite jaw.
        b='antenna_'+side+'0'
        end=(.928 if elite else .88,s*.30,.357)
        points=[(.457,s*.171,.455),(.55,s*.233,.439),(.687,s*.365,.39),
                (.787,s*.391,.354),(.842,s*.365,.342),end]
        m.tube(b,points,[.092,.11,.09,.065,.040,.002],[.076,.104,.081,.048,.033,.002],
               ['684651','9e8669','c2a983','e0ceaa','edddc3','f4e8d0'],finish=2,n=16)
        m.tusk(b,[(.691,s*.325,.381),(.713,s*.286,.396),(.738,s*.252,.410)],.036)
        if s<0:m.marker('attack',end,b)
        m.tusk('antenna_lower_'+side+'0',[(.532,s*.114,.398),(.591,s*.134,.329),
               (.629,s*.106,.304),(.672,s*.075,.338)],.054)
    for i in range(6):
        upper=f'leg{i}_upper'
        lower=f'leg{i}_lower'
        a,b,c=m.start(upper),m.start(lower),m.end(lower)
        s=1 if b.y>0 else -1
        # Six articulated legs in three distinct fans. Leave clear slots around the biting end.
        c.y+=s*(.36 if i in (0,5) else .17)
        if i in (0,5): c.x+=.13
        if i in (2,3): c.x-=.12
        m.sleeve('chest' if i in (0,1,4,5) else 'tail',upper,
                 a-V((0,s*.075,0)),mix(a,b,.30),[.070,.089,.092,.078])
        m.limb(upper,a,b,.092,.075,bow=.045,n=16)
        m.sleeve(upper,lower,mix(a,b,.78),mix(b,c,.17),[.063,.081,.078,.061])
        k=mix(b,c,.73)
        m.limb(lower,b,k,.073,.034,n=14)
        m.tusk(lower,[mix(b,c,.69),mix(b,c,.81),mix(b,c,.92),c],.038)
        m.carapace(upper,mix(a,b,.64)+V((0,0,.033)),.10,.074,.062,yaw=s*.57)
    for s in (-1,1):
        m.carapace('chest',(-.01,s*.255,.64),.33,.16,.12,yaw=-s*.43,roll=s*.43,n=20)
    if elite:
        for s in (-1,1):
            m.carapace('chest',(.036,s*.237,.67),.33,.126,.135,yaw=-s*.29,roll=s*.40,
                       pitch=-.17,rake=.44,elite=True)
            m.tusk('chest',[(-.12,s*.27,.73),(-.24,s*.34,.81),(-.35,s*.39,.85),
                   (-.56,s*.51,.97)],.104,flat=.57)
    m.marker('prow',(.52,0,.53),'chest')
    m.marker('tail',(-.83,0,.51),'tail')
