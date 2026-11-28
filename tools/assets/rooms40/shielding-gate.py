import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit

kit = Kit("shielding-gate", dict(shell=0x5e657b, edge=0x8b8a98, recess=0x34384e,
    steel=0x707c8c, safety=0x9a8054, readout=0x806c93, scar=0x9c9ba0))

def carriage(x,y,w,d):
    kit.box(x,y,12,w-4,d-4,24,"shell",4)
    for offset in (-.30,.30):
        kit.box(x+w*offset,y,30,w*.18,d-12,18,"recess",2)
        kit.box(x+w*offset,y,40,w*.09,d-14,5,"edge",1)
    kit.box(x,y+2,38,w*.38,d*.76,15,"steel",5)
    for i in range(5):
        kit.box(x,y+(i-2)*d*.14,46,w*.42,4,2,"edge")
    kit.box(x,y+d*.41,38,w*.36,12,4,"recess")
    kit.box(x,y+d*.41,40,w*.27,7,1,"readout",0)

for index,(x,y,w,d) in enumerate([(460,210,200,260),(704,80,288,160),(978,750,140,260)]):
    carriage(x,y,w,d)
    kit.asset(f"shield-machinery-{index}")
# The two disconnected raised pieces fill the L-shaped incident blockers.
kit.box(478,328,10,151,26,20,"recess",2)
for y in (320,335):
    kit.box(478,y,21,149,4,6,"edge",1)
kit.box(407.5,418,10,59,176,20,"shell",2)
kit.box(405,379,31,46,94,32,"steel",3)
kit.box(411,449,42,42,99,26,"edge",4,angle=.08)
for y in (411,428,445,462,479):
    kit.box(410,y,56,36,4,2,"recess",0,angle=.08)
kit.plate([(388,393,49),(429,402,49),(421,415,54),(412,419,56),(399,414,55),(387,408,54)],"scar")
for x in (389,429):
    kit.rod((x-3,380,25),(x+3,380,25),9,"recess")
    kit.rod((x-3,398,25),(x+3,398,25),9,"steel")
kit.box(413,487,55,23,8,2,"safety",0)
kit.asset("jammed-shield-leaf")
kit.save()
