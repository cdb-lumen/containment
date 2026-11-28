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
kit.save()
