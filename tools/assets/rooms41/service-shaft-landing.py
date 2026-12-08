from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("service-shaft-landing", 0x56636a, 0x8f7953)
# All geometry stays within the existing shaft. The guides descend into the well.
for x in (410, 525):
    kit.box(x, 430, -29, 18, 288, 60, 'shell')
    kit.box(x, 430, 2, 11, 280, 4, 'line')
kit.rod((425, 426, -15), (510, 426, -15), 44, 'rim', 20)
kit.rod((406, 426, -15), (430, 426, -15), 25, 'shell', 16)
kit.rod((505, 426, -15), (530, 426, -15), 25, 'shell', 16)
for x in (439, 450, 461, 472, 483, 494):
    kit.rod((x, 426, -15), (x + 3, 426, -15), 46, 'inset', 20)
kit.asset("hoist-drum")
kit.save()
