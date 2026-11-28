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
# An array on the eastern chancel screen spans the visible uplink.
kit.box(816,348,35,111,23,70,'base')
for x in (785,814,843):
    kit.box(x,348,72,17,22,18,'shell')
kit.rod((766,348,83),(866,348,83),10,'rim',16)
kit.rod((815,348,84),(815,348,117),9,'shell',14)
# A flat-faced reflector is shallow enough to stay inside the 24-unit screen.
kit.rod((815,345,120),(815,351,120),36,'rim',24,inner=31)
kit.rod((815,346,120),(815,349,120),31,'shell',24)
kit.rod((815,349,120),(815,352,120),20,'inset',20)
kit.rod((815,352,120),(815,359,120),8,'line',14)
for x,z in ((790,108),(840,108),(815,146)):
    kit.rod((x,350,z),(815,354,120),2.2,'paper',8)
kit.asset('array-feed-mast')
# Terminal, headset and logbook all sit on the existing two-piece blocker.
kit.box(872,470,12,67,31,24,'base')
kit.box(872,470,28,68,31,8,'rim')
kit.box(885,461,40,35,11,18,'shell')
kit.box(885,458,48,29,5,2,'line')
kit.box(851,477,34,15,11,3,'paper')
kit.rod((862,470,35),(862,470,37),6,'inset',12,inner=4)
kit.box(849,490,12,25,15,25,'shell')
kit.asset('operator-log-station')
# The transmitter drawers occupy the first screen wall and follow its outline.
for x in (442,472,503,534,562):
    kit.box(x,332,39,24,23,78,'shell')
    kit.box(x,332,78,21,20,4,'rim')
    kit.box(x,339,80,13,5,2,'line')
kit.asset('transmitter-drawers')
kit.save()
