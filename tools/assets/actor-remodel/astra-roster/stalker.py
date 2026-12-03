"""Reaping mantis. Long recurved sickles frame a pinched, mobile neck and high mask."""
from sculpt import *

def sculpt(m):
    elite=m.rank=='elite'
    m.resolution=.68
    m.flesh('torso',(-.05,0,1.43),(.62,.29,.30),THROAT,20,9)
    # The dorsal keel trails behind while the folded sickles run down either flank.
    m.flesh('big_butt',(-.74,0,1.55),(.72,.33,.32),WINE,20,10)
    m.carapace('big_butt',(-.72,0,1.71),.67,.35,.21,pitch=-.055,rake=.31)
    m.carapace('mid_butt',(-1.19,0,1.68),.39,.245,.15,pitch=.09,n=22)
    m.tusk('sting',[(-1.38,0,1.6),(-1.53,0,1.50),(-1.59,0,1.38),(-1.55,0,1.27)],.13)
    m.carapace('chest',(.13,0,1.61),.47,.344,.208,pitch=.27,n=28)
    m.sleeve('torso','big_butt',(-.12,0,1.44),(-.69,0,1.54),[.22,.25,.27,.25])
    # The ivory keel stays visible through the hood from the rear and overhead.
    m.tube('big_butt',[(-1.39,0,1.79),(-1.01,0,1.91),(-.59,0,1.94),(-.27,0,1.87)],
           [.023,.093,.083,.045],[.02,.049,.044,.023],['b0a393','e5d7bd','e9ddc6','c8bba2'],finish=2)
    for joint,child,r in [('neck_lo','neck_hi',.235),('neck_hi','head',.191)]:
        m.limb(joint,m.start(joint),m.start(child),r,.155,n=16)
    # Hammer-shaped compound eye mask, coin-sized mouth at the bottom of the wedge.
    m.flesh('head',(.805,0,2.064),(.258,.287,.238),THROAT)
    m.carapace('head',(.813,0,2.186),.30,.41,.171,pitch=-.24,rake=.32,elite=elite)
    for s,side in [(-1,'R'),(1,'L')]:
        m.eyes('head',(.999,s*.222,2.17),.064,.052,s,2)
        m.tusk(f'mandible.{side}',[(.963,s*.129,1.97),(1.058,s*.17,1.89),
                (1.117,s*.126,1.82),(1.112,s*.077,1.80)],.073)
        for row in ['front','back']:
            chain=[f'leg_{row}_{j}.{side}' for j in ('up','up1','mid','lo','lo1')]
            m.chain(chain,[.142,.144,.12,.079,.055,.015],n=10)
        upper,mid,blade=[f'{x}.{side}' for x in ('arm_up','arm_mid','claw')]
        a,b,c=map(m.start,(upper,mid,blade))
        m.sleeve('chest',upper,a-V((0,s*.12,0)),mix(a,b,.24),[.13,.16,.16,.14])
        m.limb(upper,a,b,.178,.12,n=14)
        m.hinge(mid,b,.141)
        m.limb(mid,b,c,.143,.122,bow=.032,n=16)
        m.carapace(upper,a+V((-.06,s*.07,.08)),.285,.182,.156,roll=s*.48,pitch=.18)
        m.hinge(blade,c,.146)
        # Cambered blade face with a thick dorsal spine and a ground ivory cutting edge.
        end=V((-1.36-(.13 if elite else 0),s*1.96,1.15))
        stations=[(c,.13),(c+V((-.12,s*.34,.20)),.23),(V((.57,s*1.26,1.33)),.31),
                  (V((.06,s*1.51,1.45)),.30),(V((-.54,s*1.70,1.43)),.23),
                  (V((-1.02,s*1.85,1.32)),.12),(end,.003)]
        rows=[]
        for j,(p,w) in enumerate(stations):
            w*= 1.16*(1.12 if elite else 1)
            row=[p+V((0,s*lat*w,h*w)) for lat,h in
                 [(-.95,0),(-.82,-.17),(.47,-.25),(.91,-.10),(1,0),(.79,.07),(.48,.24),(-.33,.26),(-.86,.1)]]
            if s>0: row.reverse()
            rows.append(row)
        colors=['9c876b','bba98f','cfbea1','e5d5b9','faf0db','f5e9d1','eddfc5','d4c3a6','bda989']
        m.skin(blade,2)
        # Preserve the nine sculpted corner normals across both ranks.
        res=m.resolution;m.resolution=1
        m.rings(rows,lambda i,j:colors[8-j if s>0 else j],outward=(3,1 if s>0 else 6,(0,0,1)))
        m.resolution=res
        if s<0:m.marker('attack',end,blade)
        if elite:
            m.carapace(upper,a+V((-.17,s*.12,.145)),.41,.171,.16,roll=s*.56,
                       pitch=-.23,yaw=-s*.37,elite=True)
            m.tusk('head',[(.74,s*.25,2.24),(.65,s*.34,2.35),(.54,s*.39,2.41),
                           (.44,s*.41,2.42)],.079)
