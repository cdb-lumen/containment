import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit
from math import cos, sin, tau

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
# The two incident solids own the severed header and the detached impeller case.
kit.box(280.5,302.5,7.1,141,28,9.8,"dark",1)
kit.box(393,313,7.1,110,37,9.8,"dark",1)
kit.rod((214,302.5,22),(334,302.5,22),11,"cold",inner=7.8)
for x in (234,263,292,320):
    kit.rod((x,302.5,22),(x+3,302.5,22),13.6,"edge")
kit.rod((331,302.5,22),(334,302.5,22),14,"frost",inner=8.4)

def torn_flange(x, y, z, direction, radius, inner):
    tooth = [3, 10, 6, 1, 14, 2, 7, 3, 12, 1, 6, 8]
    for index, offset in enumerate(tooth):
        side = (index+1) % len(tooth)
        a, b = index*tau/len(tooth), side*tau/len(tooth)
        tip = x+direction*offset
        end = x+direction*tooth[side]
        kit.plate([(x,y+radius*cos(a),z+radius*sin(a)),
                   (tip,y+radius*cos(a),z+radius*sin(a)),
                   (end,y+radius*cos(b),z+radius*sin(b)),
                   (x,y+radius*cos(b),z+radius*sin(b))],
                   "frost" if index%3==0 else "edge")
        kit.plate([(tip,y+radius*cos(a),z+radius*sin(a)),
                   (tip,y+inner*cos(a),z+inner*sin(a)),
                   (end,y+inner*cos(b),z+inner*sin(b)),
                   (end,y+radius*cos(b),z+radius*sin(b))],"seal")

torn_flange(334,302.5,22,1,12.7,8.4)
kit.rod((354,309,24),(382,309,24),13.3,"cold",inner=8)
torn_flange(354,309,24,-1,13.3,8)
kit.box(414,313,17,63,33,21,"shell",3)
kit.rod((407,312,24),(407,312,31),16.5,"edge",inner=12.5)
kit.rod((407,312,24),(407,312,29),11.2,"seal")
for angle in (0, tau/6, tau/3, tau/2, tau*2/3, tau*5/6):
    kit.box(407+6*cos(angle),312+6*sin(angle),30,10,2.5,1.6,"copper",0,angle+.2)
kit.rod((407,312,27),(407,312,34),3.2,"frost")
kit.box(431,314,37,24,22,8,"dark",2)
kit.box(431,315,42,18,15,3,"dial",1)
kit.asset("ruptured-header-and-pump")
kit.save()
