import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("breached-loading-bay", dict(shell=0x596873, dark=0x2e3e49,
    edge=0x859193, brace=0x8f7757, signal=0x759c9d, pressure=0x687c85))
for i,(x,w) in enumerate(((350,140),(800,200))):
    for j,(cx,width,base) in enumerate(((x,w-12,2),(x+5,w*.73,38))):
        color = "brace" if (i+j)%2 else "pressure"
        k.box(cx,879,base+17,width,63,34,color,3)
        for y in (850,908):
            for h in (base+3,base+31):
                k.box(cx,y,h,width+2,4,4,"edge",1)
            for offset in range(12,int(width)-10,13):
                k.box(cx-width/2+offset,y,base+17,3,4,25,"dark",1)
        for xx in (cx-width/2+3.8,cx+width/2-3.8):
            k.box(xx,879,base+17,9.6,66,35,"shell",2)
    k.asset(f"cargo-stack-{i}")

# The peeled faces are rooted at the void edge and curl inward.
for index,(a,b,inward) in enumerate((
    ((446,304),(608,228),(24,58)),
    ((609,227),(776,343),(-24,63)),
    ((775,343),(926,453),(-38,55)),
    ((918,464),(824,562),(-48,-32)),
    ((817,562),(567,465),(31,-46)),
)):
    ax,ay=a
    bx,by=b
    dx,dy=inward
    for n in range(3):
        t=n/3
        u=(n+.93)/3
        x0,y0=ax+(bx-ax)*t,ay+(by-ay)*t
        x1,y1=ax+(bx-ax)*u,ay+(by-ay)*u
        h=34+12*((index+n)%3)
        root0,root1=(x0,y0,3),(x1,y1,3)
        bend0,bend1=(x0+dx*.48,y0+dy*.48,h),(x1+dx*.38,y1+dy*.38,h*.77)
        tip=(x0*.35+x1*.65+dx,y0*.35+y1*.65+dy,h*.70)
        k.plate([root0,root1,bend1,bend0],"pressure")
        k.plate([bend0,bend1,tip],"edge")
        k.rod(root0,bend0,3,"dark",8)
        k.rod(bend0,tip,2,"shell",8)
k.asset("peeled-hull")

# Asymmetric wheels and fork rails distinguish the loader lying on its side.
k.box(585,458,18,76,54,25,"brace",4,-.12)
k.box(582,449,32,35,23,18,"dark",3,-.12)
k.box(582,448,42,28,16,2,"pressure",1,-.12)
for x in (561,607):
    for z in (13,36):
        k.rod((x,471,z),(x,483,z),10,"dark",12)
        k.rod((x,483,z),(x,485,z),5,"edge",10)
for y in (434,447):
    k.rod((615,y,12),(639,y,12),3.2,"edge",8)
    k.rod((639,y,12),(652,y,5),2.7,"edge",8)
k.panel(603,447,32,16,9)
k.asset("tipped-loader")

# Door shoulders and bumper faces stay along the dock perimeter.
for i,(x,y) in enumerate(((52,380),(52,497),(1139,455),(1139,585))):
    k.box(x,y,32,17,16,63,"shell",2)
    k.box(x,y,64,18,17,5,"edge",1)
    k.box(x+(6 if x<100 else -6),y,21,7,12,24,"dark",2)
    k.box(x,y,53,17,4,6,"brace",0)
k.asset("dock-shoulders")
k.save()
