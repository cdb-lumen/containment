import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit

kit = Kit("manual-control-chamber", dict(shell=0x59666d, edge=0x8d8874, panel=0x343e43,
    rubber=0x222b31, amber=0xa57e49, screen=0x528b86, screenDark=0x2e5c5a, paper=0xb0a082), vertex_palette=True)

def bank(x, y, width, depth):
    kit.box(x,y,12,width-4,depth-4,24,"shell",3)
    kit.box(x,y+depth*.20,28,width-12,depth*.57,12,"edge",3)
    for col in range(4):
        cx=x+(col-1.5)*width*.22
        kit.box(cx,y+depth*.34,37,width*.185,min(29,depth*.28),14,"panel",2)
        kit.box(cx,y+depth*.34,44.6,width*.152,min(21,depth*.24),2.4,"screen",0)
        for row in range(3):
            kit.box(cx-6,y+depth*.34+(row-1)*min(5,depth*.07),46.1,width*(.07+.02*row),1.6,1.0,"screenDark",0)
        kit.box(cx,y+depth*.43,30,width*.16,min(6,depth*.10),1.8,"amber",0)
    for side in [-1,1]:
        kit.box(x+side*(width*.46),y,25,8,depth-9,8,"panel",1)
        kit.box(x,y+side*(depth*.46),11,width-13,5,10,"rubber",1)

for index,(x,y,w,d) in enumerate([(290,140,260,280),(990,140,260,280),(640,980,260,120),(640,380,144,44)]):
    bank(x,y,w,d)
    kit.asset(f"authorization-bank-{index}")
# Dispatch position fits the west vestibule furnishing collider.
kit.box(13,406,18,23,81,36,"panel",2)
kit.box(14,406,38,25,82,5,"edge",2)
for y in (380,406,432):
    kit.box(8,y,53,12,22,24,"panel",1)
    kit.box(13.6,y,55,2.2,18,18,"screen",0)
    for h in (50,54,58):
        kit.box(14.9,y-1,h,1.0,12,1,"screenDark",0)
kit.box(25,410,41,13,22,2,"screenDark")
kit.box(30,429,17,14,15,4,"edge",1)
kit.box(36,429,24,4,16,18,"rubber",1)
kit.rod((30,429,2),(30,429,16),2,"panel")
kit.box(28,427,2,17,19,3,"panel")
kit.box(10,420,43,9,12,1.2,"paper",0)
kit.asset("authorization-bank-4")
kit.save()
