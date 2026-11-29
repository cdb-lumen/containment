import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import Kit

kit = Kit("swarm-junction", dict(shell=0x5e6359, edge=0x84907d, dark=0x302e37,
    vane=0x515968, mark=0x8f8263, resin=0x674452, glow=0x667c5a, hole=0x211c28, lip=0x927381))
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
# Recess illusion and bent top metal. All of it is flush on the native deck.
kit.plate([(-36,-24,.60),(37,-24,.60),(37,25,.60),(-36,25,.60)],"vane")
kit.plate([(-27,-15,.62),(29,-17,.62),(19,-6,.62),(26,1,.62),(20,18,.62),(-25,16,.62),(-20,4,.62)],"hole")
for edge in (-1,1):
    kit.plate([(-34,edge*23,.64),(-26,edge*15,.64),(-10,edge*17,.64),(3,edge*12,.64),
               (21,edge*18,.64),(34,edge*23,.64)],"edge")
for x,y,w,d,tilt in [(-30,1,8,27,.21),(27,7,9,28,-.16),
                      (-16,-19,11,4,.45),(13,18,12,5,-.63)]:
    kit.box(x,y,.65,w,d,.035,"mark",0,tilt)
kit.plate([(-14,9,.67),(6,-5,.67),(23,2,.67),(33,19,.67),(61,29,.67),
           (49,34,.67),(32,29,.67),(19,35,.67),(22,22,.67),(-5,23,.67)],"resin")
kit.plate([(4,8,.69),(20,12,.69),(28,22,.69),(49,28,.69),(33,27,.69),(23,20,.69)],"lip")
kit.asset("torn-breach-hatch")

# Jambs sit behind the native void faces, which still define the wide throat.
for index,x in enumerate((410,790)):
    kit.box(x,294,16,20,30,32,"vane",2.5)
    kit.box(x,293,33,18,28,4,"edge",1)
    kit.box(x,305,35.4,13,3,1,"mark",0)
    kit.box(x,281,16,20,4,18,"glow",1)
    kit.asset(f"airway-jamb-{index}")
kit.save()
