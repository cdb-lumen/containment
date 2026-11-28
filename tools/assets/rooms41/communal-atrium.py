import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit("communal-atrium", dict(shell=0x756957, dark=0x393c34, edge=0x98836a,
    leaf=0x637859, soil=0x424940, signal=0x879477, root=0x88734f))
k.base(487,125,590,90,height=22)
for x in range(224,770,51):
    k.box(x,125,27,45,73,13,"edge",2)
    k.box(x,125,34,38,57,2,"soil",0)
    for offset in (-10,6,14):
        k.rod((x+offset,122,35),(x+offset/2,133,45),5,"leaf",6)
    k.box(x,157,33,43,3,2,"root",0)
k.rod((204,152,25),(769,152,25),6,"root")
k.panel(300,151,33,24,12)
k.asset("steward-grow-bed")
k.base(216,186,48,32,height=17); k.panel(215,187,20,29,18)
# Garden shears rest against a ledger-shaped service tablet.
k.box(208,179,21,13,9,1,"edge",0,.15)
for x in (209,214,219): k.box(x,178,22,1,6,.4,"dark",0)
k.rod((205,190,20),(222,194,23),1.5,"root",6)
k.rod((205,197,20),(222,192,23),1.5,"root",6)
k.asset("garden-valve")
for i,y in enumerate((398,430)):
    k.box(1072,y,10,7.5,19,20,"edge",1)
    k.asset(f"dining-seat-foot-{i}")
# The drain heel is a solid native garden border.
k.base(590,355,210,86,height=24)
for x in range(502,680,32):
    k.box(x,356,30,27,68,14,"edge",2)
    k.box(x,352,38,20,52,2,"soil")
    k.rod((x,348,39),(x-3,357,49),7,"leaf",6)
k.asset("garden-irrigation-basin")
k.base(556.5,411.5,107,57,height=13)
k.box(541,409,20,71,43,16,"edge",3)
k.box(541,409,29,58,31,3,"soil")
k.rod((507,424,16),(564,424,16),6,"root")
k.rod((569,423,18),(601,419,27),6,"root",inner=3.5)
for x in (519,535,550):
    k.rod((x,409,28),(x+5,399,40),6,"leaf",6)
k.plate([(561,389,27),(583,390,24),(574,408,30),(559,421,34)],"edge")
k.asset("split-irrigation-trough")
k.save()
