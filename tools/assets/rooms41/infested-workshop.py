from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("infested-workshop", 0x5d6255, 0x668456)
kit.cabinet((260, 0, 300, 160), "long-bed-lathe", "lathe")
kit.cabinet((40, 800, 420, 200), "infested-workshop-housing-1", "modules")
kit.cabinet((1120, 200, 160, 280), "infested-workshop-housing-2", "modules")
kit.cabinet((900, 800, 220, 200), "infested-workshop-housing-3", "modules")
kit.cabinet((584, 197, 46, 143), "infested-workshop-housing-4", "modules")
kit.cabinet((590, 309, 120, 42), "infested-workshop-housing-5", "modules")
kit.bench((1,264,43,152), 'wall-vice-bench', True)
kit.bench((372,161,88,37), 'lathe-tool-bench', True)
# The west manifold footprint houses a compact pedestal press.
kit.box(11,500,9,21,100,18,'base')
for y in (462,538):
    kit.box(11,y,32,15,16,56,'shell')
kit.box(11,500,57,21,91,11,'rim')
kit.rod((11,500,17),(11,500,53),9,'paper',12)
kit.box(11,500,25,18,31,7,'shell')
kit.asset('pedestal-press')
# Tool board and bins mount outside the deck envelope, against the west hull.
kit.box(-8,365,46,14,191,63,'shell')
for y in range(284,456,22):
    kit.box(-1,y,47,4,8,29,'inset')
    kit.rod((-1,y,44),(-1,y,66),2,'paper',7)
for y in (333,371,408):
    kit.box(-5,y,31,10,27,10,'rim')
kit.asset('wall-tool-board')
kit.cabinet((497,267,94,79), 'infested-lathe-carriage', 'infested-lathe')
kit.bench((606,282,77,41), 'stranded-tool-cart', True)
kit.save()
