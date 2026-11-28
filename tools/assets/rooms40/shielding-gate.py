import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit

kit = Kit("shielding-gate", dict(shell=0x5e657b, edge=0x8b8a98, recess=0x34384e,
    steel=0x707c8c, safety=0x9a8054, readout=0x806c93))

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
kit.save()
