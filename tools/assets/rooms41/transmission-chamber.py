from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("transmission-chamber", 0x4a555c, 0x688c85)
kit.cabinet((480, 0, 240, 180), "transmission-chamber-housing-0", "modules")
kit.cabinet((200, 720, 180, 160), "transmission-chamber-housing-1", "modules")
kit.cabinet((1040, 640, 160, 160), "transmission-chamber-housing-2", "modules")
# The starboard face of the chancel screen doubles as a waveguide cradle.
# The native screen is (420, 320)–(580, 344).
kit.box(500, 332, 34, 157, 22, 68, 'base', 0)
kit.box(500, 332, 70, 153, 22, 7, 'shell')
for x in (449, 491, 545):
    kit.box(x, 332, 79, 16, 21, 13, 'rim')
kit.rod((428, 332, 86), (571, 332, 86), 9, 'shell', 16)
for x in (448, 490, 507, 545):
    kit.rod((x, 332, 86), (x + 4, 332, 86), 11, 'rim', 16)
for x in (453, 550):
    kit.box(x, 332, 96, 13, 7, 2, 'line')
kit.asset("gimballed-waveguide")
kit.save()
