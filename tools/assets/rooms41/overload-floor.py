from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("overload-floor", 0x645546, 0x946640)
kit.cabinet((360, 0, 560, 200), "overload-floor-housing-0", "modules")
kit.cabinet((400, 900, 480, 140), "overload-floor-housing-1", "modules")
# Layer the reaction feed inside the indigenous sealed hexagonal core.
for y in (440, 500, 560):
    for x in (581, 819):
        kit.box(x, y, 28, 45, 42, 56, 'shell')
        kit.box(x, y, 59, 35, 34, 6, 'rim')
        kit.box(x, y, 63, 25, 5, 2, 'line')
for radius, bottom, top, color in [(95,0,42,'base'),(80,42,67,'shell'),(62,67,74,'rim'),(52,74,91,'inset'),(42,91,95,'line')]:
    kit.rod((700,505,bottom),(700,505,top),radius,color,12)
kit.asset("reaction-feed-crown")
kit.cabinet_wall((41,396,27,56),'overload-isolator','panel')
kit.cabinet_wall((41,597,21,101),'overload-breakers','locker')
# The outboard return pipes run behind the west hull plane.
for x in (27,34):
    kit.rod((x,334,20),(x,745,20),3,'rim',10)
    for y in range(370,741,54):
        kit.rod((x,y,20),(x,y+7,20),4.8,'paper',10)
kit.asset('wall-feed-return')
# The recessed housings and guard lie inside the west service bay.
kit.box(60,520,12,37,110,24,'base')
for y in (483,518,553):
    kit.box(60,y,26,32,29,6,'rim')
    kit.box(60,y,32,21,18,5,'shell')
    kit.box(60,y,36,15,3,2,'line')
kit.rod((63,470,39),(63,569,39),5,'paper',10)
kit.asset('feed-isolation-bank')
# Half-open feed breakers occupy the two existing buckled-panel footprints.
kit.box(526,346,19,178,81,38,'base')
for x in (463,514,565):
    kit.box(x,346,40,36,72,6,'rim')
    kit.box(x,349,46,25,47,11,'shell')
    kit.box(x,357,53,11,17,4,'line')
    kit.rod((x-10,321,47),(x+10,321,47),4,'paper',9)
kit.box(468,395,11,34,28,22,'rim')
kit.asset('buckled-feed-breakers')
kit.save()
