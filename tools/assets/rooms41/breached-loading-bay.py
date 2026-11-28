import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("breached-loading-bay", dict(shell=0x596873, dark=0x2e3e49,
    edge=0x859193, brace=0x8f7757, signal=0x759c9d, pressure=0x687c85))
for i,(x,y,w,d) in enumerate([(350,880,140,80),(800,880,200,80),(607,181,99,199)]):
    k.base(x,y,w,d,height=22)
    k.rod((x-w*.36,y,29),(x+w*.35,y,29),min(22,d*.26),"pressure")
    for n in (-.31,-.16,0,.16,.31):
        k.rod((x+n*w,y,29),(x+n*w+3,y,29),min(25,d*.30),"edge")
    k.panel(x,y+d*.34,26,33,14)
    k.box(x,y-d*.34,23,w*.80,3,3,"brace",0)
    k.asset(f"pressure-winch-{i}")
# First solid section of the breached hull cheek, clear of its playable edge.
k.base(630,346,118,100,height=12)
for y in (319,346,374): k.box(630,y,17,115,12,10,"pressure",2)
k.box(629,343,19,10,82,5,"brace",1)
k.panel(647,371,24,27,10)
# Survey seals cluster around the crack gauge.
for i in range(3):
    k.box(650+i*7,383-i*2,19+i*.2,6,9,1,"brace",0,.2)
k.rod((657,388,16),(676,389,18),1.6,"edge",6)
k.asset("breach-cheek")
k.save()
