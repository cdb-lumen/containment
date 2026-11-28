import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit

kit = Kit("swarm-junction", dict(shell=0x5e6359, edge=0x84907d, dark=0x302e37,
    vane=0x515968, mark=0x8f8263, resin=0x674452, glow=0x667c5a))
for index,center in enumerate((300,900)):
    kit.box(center,361.728,11,151,42,22,"shell",2.8)
    kit.box(center,361.728,23,148,40,4,"edge",1.4)
    for dx in (-47,0,47):
        kit.rod((center+dx,361,25),(center+dx,361,27),15,"dark")
        kit.rod((center+dx,361,27),(center+dx,361,29),15,"vane",inner=12)
        for dy in (-6,0,6):
            kit.box(center+dx,361+dy,28,20,1.7,1.4,"edge")
    kit.box(center,379,24,30,4,3,"glow")
    kit.asset(f"brood-plenum-{index}")
kit.save()
