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
for i, x in enumerate((208,668)):
    for y, direction in ((358.5,1),(521.45,-1)):
        k.base(x,y,38,19,height=63)
        k.box(x,y,66,35,18,8,"edge",2)
        k.box(x,y+direction*7,42,28,3,24,"amber",1)
        k.box(x,y+direction*8,49,17,4,11,"dark",1)
        k.box(x,y+direction*10,50,12,1,5,"signal",0)
        k.box(x-11,y,64,4,16,6,"signal",1)
    # The crosspiece clears the lane while the readers face the queue.
    k.box(x,440,77,24,176,10,"dark",2)
    k.box(x,440,83,19,173,3,"edge",1)
    for y in (383,497):
        k.box(x-12,y,77,2,26,4,"signal",0)
    k.asset(f"scanner-portal-{i}")

k.base(830,306,88,44,height=21)
k.box(830,289,42,81,6,43,"dark",1)
for x in (792,830,868):
    k.box(x,302,45,5,25,49,"edge",1)
k.box(830,294,56,76,4,20,"panel",1)
k.box(830,293,56,71,1,14,"signal",0)
k.box(830,294,69,81,6,5,"edge",1)
k.panel(817,316,25,33,15)
k.asset("watch-officer-desk")

# Queue rails sit on the existing inspection rack reservations.
for i,y in enumerate((116,764)):
    for x in (244,304,364,424,484):
        k.rod((x,y,4),(x,y,35),3,"dark",8)
    for z in (20,34):
        k.rod((244,y,z),(484,y,z),2.4,"amber",8)
    k.asset(f"queue-rail-{i}")
k.save()
