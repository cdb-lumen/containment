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
kit.plate([(-36,-24,.70),(37,-24,.70),(37,25,.70),(-36,25,.70)],"vane")
kit.plate([(-27,-15,.90),(29,-17,.90),(19,-6,.90),(26,1,.90),(20,18,.90),(-25,16,.90),(-20,4,.90)],"hole")
for edge in (-1,1):
    kit.plate([(-34,edge*23,1.10),(-26,edge*15,1.10),(-10,edge*17,1.10),(3,edge*12,1.10),
               (21,edge*18,1.10),(34,edge*23,1.10)],"edge")
for x,y,w,d,tilt in [(-30,1,8,27,.21),(27,7,9,28,-.16),
                      (-16,-19,11,4,.45),(13,18,12,5,-.63)]:
    kit.box(x,y,1.30,w,d,.24,"mark",0,tilt)
kit.plate([(-14,9,1.50),(6,-5,1.50),(23,2,1.50),(33,19,1.50),(61,29,1.50),
           (49,34,1.50),(32,29,1.50),(19,35,1.50),(22,22,1.50),(-5,23,1.50)],"resin")
kit.plate([(4,8,1.70),(20,12,1.70),(28,22,1.70),(49,28,1.70),(33,27,1.70),(23,20,1.70)],"lip")
kit.asset("torn-breach-hatch")

# Jambs sit behind the native void faces, which still define the wide throat.
for index,x in enumerate((410,790)):
    kit.box(x,294,16,20,30,32,"vane",2.5)
    kit.box(x,293,33,18,28,4,"edge",1)
    kit.box(x,305,35.4,13,3,1,"mark",0)
    kit.box(x,279.5,16,16,5,18,"glow",1)
    kit.asset(f"airway-jamb-{index}")
kit.save()
