from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("diagnostic-gallery", 0x555d58, 0x589284)
kit.cabinet((260, 0, 260, 130), "chart-recorder", "recorder")
kit.cabinet((40, 40, 160, 180), "diagnostic-gallery-housing-1", "modules")
kit.cabinet((1080, 40, 160, 180), "diagnostic-gallery-housing-2", "modules")
kit.cabinet((40, 740, 160, 180), "diagnostic-gallery-housing-3", "modules")
kit.cabinet((1080, 740, 160, 180), "diagnostic-gallery-housing-4", "modules")
kit.cabinet((600, 830, 220, 90), "diagnostic-gallery-housing-5", "modules")
kit.cabinet((726, 319, 128, 42), "diagnostic-gallery-housing-6", "modules")
# Reader and examination trolley use the two west clinical cabinet blockers.
kit.box(218,260,13,34,78,26,'base')
kit.box(218,260,29,34,76,7,'rim')
kit.box(219,269,34,25,43,5,'line')
kit.rod((202,240,34),(234,240,34),7,'shell',16)
kit.box(218,229,39,25,15,14,'shell')
kit.box(218,235,44,17,5,3,'line')
kit.asset('scanner-bed')
kit.box(18,400,18,34,78,36,'base')
for y in (374,400,426):
    kit.box(18,y,36,34,23,5,'rim')
    kit.box(18,y,41,22,15,6,'line')
kit.asset('diagnostic-trolley')
# The solid partition supports mullions, shallow frosted panels and their strip housings.
kit.box(188,270,23,23,99,46,'base')
for y in (234,254,274,294,313):
    kit.box(188,y,51,7,15,20,'line')
    kit.box(188,y+8,52,13,3,24,'rim')
kit.box(188,270,64,22,99,5,'rim')
kit.box(188,270,67,10,95,2,'line')
kit.asset('observation-partition')
kit.save()
