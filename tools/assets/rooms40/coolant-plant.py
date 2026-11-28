import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit

kit = Kit("coolant-plant", dict(shell=0x577577, edge=0x7d9998, dark=0x314a53, frost=0x95a8a1,
    copper=0x946b49, dial=0x83a9a3, cold=0x698e90, seal=0x263b3d))

def pump(x,y,width,depth):
    kit.box(x,y,11,width-5,depth-5,22,"shell",3)
    for index,dx in enumerate((-width*.24,width*.24)):
        r=min(width*.152,depth*.22,25)
        start=y-depth*.37
        end=y+depth*.38
        kit.rod((x+dx,start,33),(x+dx,end,33),r,"cold")
        for f in [.12,.34,.67,.87]:
            z=start+(end-start)*f
            kit.rod((x+dx,z-2,33),(x+dx,z+2,33),r+2,"frost" if f==.87 else "edge")
        valve_y=y+depth*.22
        kit.rod((x+dx,valve_y,44),(x+dx,valve_y,54),4,"copper")
        kit.rod((x+dx,valve_y,55),(x+dx,valve_y,58),10,"copper",inner=7)
        kit.box(x+dx,valve_y,56.5,16,2,2,"copper")
        kit.rod((x+dx,end+3,34),(x+dx,end+4,34),r*.45,"seal")
        kit.rod((x+dx,end+4,34),(x+dx,end+5,34),r*.32,"dial")

slots = [(x,y,220,300) for x in (150,1210) for y in (150,810)]
slots.extend([(680,350,160,100),(680,610,160,100)])
for index,(x,y,w,d) in enumerate(slots):
    pump(x,y,w,d)
    kit.asset(f"coolant-pump-{index}")
kit.save()
