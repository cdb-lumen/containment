import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit
from math import cos, sin, radians, pi

k = RoomKit("armory", dict(shell=0x686760, dark=0x373c40, edge=0x818883,
    cart=0x9d7850, signal=0x8c9c81, steel=0x647481))
# Take-over frames stay within the horseshoe's annular carved solid.
for i,a in enumerate((-156,-120,-80,-40,-4,20,157)):
    angle=radians(a)
    x=600+253*cos(angle)
    y=448+253*sin(angle)
    k.box(x,y,9,56,44,18,"shell",3,angle+pi/2)
    k.box(x,y,23,50,34,10,"steel",2,angle+pi/2)
    for n in (-1,0,1):
        ax=x+sin(angle)*n*13; ay=y-cos(angle)*n*13
        k.rod((ax-7*cos(angle),ay-7*sin(angle),29),(ax+7*cos(angle),ay+7*sin(angle),29),3.3,"cart",8)
    k.panel(x,y,32,15,10)
    k.asset(f"magazine-shoe-{i}")
k.base(600,126,234,61,height=28)
for x in range(504,707,32):
    k.box(x,126,32,27,50,8,"steel",2)
    k.panel(x,143,37,16,12)
# Brass tally counter and its reset key on the lower lip.
k.box(628,151,32,18,10,5,"dark",1)
for x in (623,629,635): k.rod((x,151,34),(x,151,37),2,"cart",6)
k.rod((642,149,31),(655,151,32),1.7,"edge",6)
k.asset("north-issue-cabinets")
k.base(374,606,66,40,height=13)
k.box(373,602,23,53,26,16,"dark",3)
for y in (592,612):
    k.rod((350,y,25),(395,y,27),4,"steel")
for x in range(353,397,9):
    k.rod((x,592,26),(x,612,27),3.4,"cart",8)
k.plate([(354,588,32),(396,591,33),(382,603,42),(358,600,38)],"edge")
k.box(383,620,23,36,8,8,"signal",2)
k.asset("split-ammunition-feed")
k.save()
