import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("awakening-bay", dict(shell=0x657580, dark=0x2d3c44, edge=0x899b9b,
    ceramic=0x78868b, signal=0x629b91, pipe=0x9a7d57, frost=0x8ea6a7))
k.base(640,190,400,100,height=26)
for x in range(484,816,78):
    k.box(x,196,31,62,83,13,"ceramic",3)
    k.rod((x,170,35),(x,224,35),14,"edge")
    k.rod((x,204,35),(x,207,35),15,"pipe")
    k.panel(x,229,37,35,11)
k.rod((454,155,28),(826,155,28),7,"frost")
k.asset("thaw-header")
k.base(365,635,170,30,height=17)
for x in (310,350,390,429):
    k.panel(x,635,20,31,17)
k.asset("west-recovery-tray")
# The cutaway immediate west of the release spawn is an actual solid panel.
k.base(136,440,89,118,height=19)
for y in (406,440,474):
    k.box(155,y,26,43,27,13,"ceramic",2)
    k.panel(161,y,33,28,18)
k.asset("release-monitor-column")
k.save()
