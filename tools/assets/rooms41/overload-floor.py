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
kit.save()
