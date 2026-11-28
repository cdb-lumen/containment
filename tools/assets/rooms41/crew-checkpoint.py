import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("crew-checkpoint", dict(shell=0x626f75, dark=0x303e45, edge=0x8b938c,
    amber=0x9d8052, signal=0x80a19b, panel=0x49646b))
for i,(x,y,w,d) in enumerate([(364,100,264,40),(364,780,264,40),(848,272,144,24)]):
    k.base(x,y,w,d,height=22)
    for step in range(6):
        cx=x+(step-2.5)*w*.15
        k.box(cx,y,26,w*.13,d-5,9,"panel",2)
        k.panel(cx,y,31,w*.10,d*.49)
    k.box(x,y+d*.40,23,w-13,3,2,"amber",0)
    k.asset(f"inspection-rack-{i}")
for i,(x,y) in enumerate([(208,358.5),(208,521.45),(668,358.5),(668,521.45)]):
    k.base(x,y,38,19,height=39)
    k.box(x,y,42,32,15,5,"edge",2)
    k.panel(x,y,46,23,10)
    side = 1 if i%2==0 else -1
    k.box(x,y+side*7,24,27,2,19,"amber",0)
    k.box(x,y,45,21,16,2,"signal",1)
    k.box(x,y-side*3,46,15,3,.8,"dark",0)
    k.asset(f"scanner-head-{i}")
k.base(830,306,88,44,height=23)
k.panel(825,311,27,62,21)
# Unclaimed baggage tags stacked at the watch position.
for i in range(3):
    k.box(850+i*3,295+i*2,25+i*.7,13,8,1,"amber",0,.18-i*.10)
k.rod((847,292,24),(851,293,28),1.1,"edge",6)
k.asset("watch-officer-desk")
k.save()
