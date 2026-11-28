from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("containment-annulus", 0x495e62, 0x628c84)
kit.cabinet((160, 0, 1120, 140), "containment-annulus-housing-0", "modules")
kit.cabinet((160, 900, 1120, 140), "containment-annulus-housing-1", "modules")
# Inscribed in the sealed core; segments expose withdrawal joints.
for x in (652, 750, 850, 948):
    for y in (365, 675):
        kit.box(x, y, 25, 104, 48, 50, 'shell')
        kit.box(x, y, 52, 88, 35, 6, 'rim')
        kit.box(x, y, 56, 70, 5, 2, 'line')
for y in (435, 505, 575):
    for x in (588, 1012):
        kit.box(x, y, 23, 44, 60, 46, 'shell')
        kit.box(x, y, 47, 34, 51, 5, 'rim')
kit.asset("segmented-containment-collar")
kit.cabinet_wall((1,348,37,88),'annulus-pressure-monitors','panel')
kit.cabinet_wall((1,588,27,56),'annulus-valve-locker','locker')
# The near vessel wall is clad in a stepped pressure jacket inside the core.
kit.box(577,520,27,32,277,54,'shell')
for y in range(401,647,28):
    kit.box(566,y,23,11,8,46,'rim')
    kit.box(576,y,48,30,9,5,'rim')
kit.rod((576,390,57),(576,650,57),6,'rim',12)
for y in (435,492,548,605):
    kit.rod((576,y,53),(576,y,62),10,'paper',12,inner=6)
kit.asset('ribbed-pressure-jacket')
# Service regulator occupies the west service-bay collider.
kit.box(20,520,21,37,111,42,'base')
for y in (482,520,558):
    kit.rod((20,y,38),(20,y,46),15,'rim',14)
    kit.rod((20,y,46),(20,y,50),9,'line',14,inner=6)
kit.asset('annulus-regulator')
kit.save()
