import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("freight-hold", dict(shell=0x6f6660, dark=0x373f43, edge=0x898277,
    restraint=0x746044, signal=0x6f8b88, paint=0x6e7d83))
for i,(x,y,w,d) in enumerate([(560,160,320,160),(470,848,300,64),(1140,360,120,240),(790,486,260,108)]):
    k.base(x,y,w,d,height=18)
    along_x=w>d
    for n in (-1,0,1):
        cx=x+(n*w*.30 if along_x else 0)
        cy=y+(0 if along_x else n*d*.30)
        width=w*(.272 if along_x else .82)
        depth=d*(.83 if along_x else .271)
        k.box(cx,cy,31,width,depth,27,"paint" if n else "shell",3)
        for offset in (-.36,.36): k.box(cx+width*offset,cy,45,4,depth-2,4,"edge")
        k.box(cx,cy,45,width*.54,depth*.46,2,"restraint",1)
        k.panel(cx,cy+depth*.32,47,min(width*.48,27),min(depth*.22,13))
    k.asset(f"tow-locked-container-{i}")
k.base(366,458,97,39,height=21)
k.rod((329,459,29),(402,459,29),14,"restraint")
for x in (331,398): k.rod((x,459,29),(x+4,459,29),17,"edge")
k.asset("port-tow-restraint")
k.save()
