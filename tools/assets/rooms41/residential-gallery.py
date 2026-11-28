import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("residential-gallery", dict(shell=0x746958, dark=0x373739, edge=0x98826b,
    fabric=0x626b68, blanket=0x596676, signal=0x859383, metal=0x77736d))

for i,(left,width) in enumerate([(64,328),(440,344),(832,328)]):
    for j,y in enumerate((20,940)):
        k.base(left+width/2,y,width,40,height=21)
        for x in range(left+24,left+width-19,46):
            k.box(x,y,22,40,30,3,"edge",2)
            k.box(x,y+(-8 if j else 8),24,14,2,1,"metal",0)
        k.panel(left+width*.8,y,24,22,12)
        k.asset(f"cabin-storage-{i}-{j}")
    for j,y in enumerate((90,870)):
        x=left+35
        k.base(x,y,70,100,height=15)
        k.box(x,y,19,61,91,8,"fabric",4)
        k.box(x,y+(-29 if j else 29),25,50,22,7,"edge",3)
        k.box(x,y+(11 if j else -11),24,55,47,5,"blanket",3)
        for offset in (-11,2,14): k.box(x,y+offset,27,54,2,1,"fabric")
        k.asset(f"cabin-bunk-{i}-{j}")
    for j,y in enumerate((70,890)):
        x=left+width-34
        k.base(x,y,68,60,height=28)
        k.box(x,y,29,59,51,4,"edge",2)
        k.panel(x,y,32,32,17)
        k.asset(f"cabin-locker-{i}-{j}")
k.base(20,480,40,160,height=27)
for y in range(415,551,30): k.panel(20,y,29,25,18)
k.asset("gallery-mail-locker")
k.base(670,260,196,38,height=24)
for x in range(598,751,35): k.panel(x,260,29,26,20)
# Two low tile coasters and an open folded note.
k.box(646,252,26,18,13,1,"edge",0,.18)
k.box(649,255,27,12,9,1,"metal",0,.18)
k.box(688,257,28,20,12,1.4,"fabric",0,-.13)
k.box(687,263,29,16,2,1,"metal",0,-.13)
k.asset("housekeeping-console")
k.save()
