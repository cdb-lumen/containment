from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("safety-interlock-station", 0x635b4d, 0x8d7951)
kit.cabinet((280, 0, 180, 180), "captive-breaker-bank", "breakers")
kit.cabinet((820, 0, 180, 180), "safety-interlock-station-housing-1", "modules")
kit.cabinet((500, 820, 280, 140), "safety-interlock-station-housing-2", "modules")
kit.cabinet((586, 344, 128, 42), "safety-interlock-station-housing-3", "modules")
kit.cabinet_wall((1,340,37,88),'interlock-lockers','locker')
# PPE trays and long hooked masks remain inside the native rack footprint.
kit.box(14,576,20,27,56,40,'base')
kit.box(14,576,41,27,56,4,'rim')
for y in (557,576,595):
    kit.rod((14,y,41),(14,y,48),7,'paper',12,inner=4)
    kit.box(13,y,49,9,11,5,'shell')
kit.asset('respirator-rack')
# Intake columns and the header hug the wall-side cabinet footprint.
for y in (444,516):
    kit.box(20,y,35,36,13,70,'rim')
    kit.box(32,y,38,8,10,52,'line')
kit.box(20,480,73,36,86,8,'shell')
kit.box(24,480,77,17,51,3,'paper')
kit.box(14,480,22,24,57,44,'base')
kit.asset('decontamination-intake')
kit.save()
