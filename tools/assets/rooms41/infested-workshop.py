from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("infested-workshop", 0x708678, 0xa9ae68)
kit.cabinet((260, 0, 300, 160), "long-bed-lathe", "lathe")
kit.cabinet((40, 800, 420, 200), "infested-workshop-housing-1", "modules")
kit.cabinet((1120, 200, 160, 280), "infested-workshop-housing-2", "modules")
kit.cabinet((900, 800, 220, 200), "infested-workshop-housing-3", "modules")
kit.cabinet((584, 197, 46, 143), "infested-workshop-housing-4", "modules")
kit.cabinet((590, 309, 120, 42), "infested-workshop-housing-5", "modules")
# Three work bays share the loading-dock plenum collider. Keep the worktops
# low so the player can see a marine approaching along the dock aisle.
for y in (289, 340, 391):
    for py in (y-19, y+19):
        kit.box(9,py,13,12,9,26,'shell')
        kit.box(36,py,13,8,9,26,'rim')
        kit.rod((8,py,1),(17,py,24),2.8,'growth',7)
    kit.box(22,y,27,42,47,5,'shell')
    kit.box(42,y,26,3,47,4,'line')
    kit.box(27,y-11,31,18,15,4,'rim')
    for py in (y-16, y-6):
        kit.box(27,py,35,15,4,5,'paper')
    kit.rod((27,y+3,33),(27,y-6,33),2,'rim',8)
    kit.rod((23,y+3,33),(31,y+3,33),1.6,'paper',8)
    # Scattered combination wrench and clipped work ticket.
    kit.rod((13,y+9,31),(29,y+16,31),1.4,'paper',6)
    kit.rod((12,y+9,30),(12,y+9,32),3,'paper',8,inner=1.5)
    kit.box(32,y+9,30,9,8,1,'line',0,angle=.2)
    kit.box(10,y-13,31,12,15,4,'rim')
    kit.box(10,y-13,34,9,10,1,'inset')
    kit.box(10,y-8,33,8,2,2,'line')
kit.asset('wall-vice-bench')

# The north shoulder of the cutaway threshold is already non-walkable
# (x 248–272, y 320–340). Use that cheek for a small arbor press.
kit.box(260,330,3,23,19,6,'base')
kit.box(253,329,16,8,15,28,'shell')
kit.box(258,328,32,18,13,7,'shell')
kit.box(261,327,37,12,8,3,'line')
kit.box(262,332,11,17,13,4,'rim')
kit.rod((263,333,14),(263,333,31),3,'paper')
kit.rod((263,333,26),(270,337,34),1.6,'rim',8)
kit.rod((269,335,35),(269,338,35),2,'line',8)
kit.rod((263,332,13),(263,332,16),4,'line',10)
kit.asset('loading-bay-arbor-press')

# Low spare-part shelving in the old west manifold footprint.
kit.box(11,529,10,21,43,6,'base')
for y in (515, 529, 543):
    kit.box(11,y,16,17,11,8,'shell')
    kit.box(11,y,20,12,7,1,'inset')
    kit.box(11,y+4,19,8,2,2,'line')
kit.asset('parts-shelf')
kit.bench((372,161,88,37), 'lathe-tool-bench', True)
# Tool board and bins mount outside the deck envelope, against the west hull.
kit.box(-8,365,46,14,191,63,'shell')
for y in range(284,456,22):
    kit.box(-1,y,47,4,8,29,'inset')
    kit.rod((-1,y,44),(-1,y,66),2,'paper',7)
for y in (333,371,408):
    kit.box(-5,y,31,10,27,10,'rim')
kit.asset('wall-tool-board')
# Turn the lathe axis toward the loading floor. The native incident
# reservation also has room for the rolling side cart at its west edge.
kit.box(556,308,7,59,76,14,'base')
kit.box(556,308,19,57,74,14,'shell')
for x in (540, 570):
    kit.box(x,308,29,5,72,7,'rim')
kit.box(555,280,37,46,24,25,'shell',3)
kit.box(554,284,51,29,9,2,'line')
kit.rod((555,292,39),(555,304,39),11,'rim',16)
kit.rod((555,304,39),(555,326,39),4.5,'paper',12)
kit.box(555,335,33,36,18,15,'shell')
kit.rod((555,321,39),(555,343,39),5.5,'rim',12)
kit.rod((555,343,39),(555,346,39),8,'line',12,inner=4)
for x in (531, 570, 580):
    kit.rod((x,345,1),(x-3,340,17),2.4,'growth',7)
    kit.rod((x-3,340,17),(x+5,329,29),2.6,'growth',7)
kit.asset('infested-lathe-carriage')

for y in (312, 341):
    kit.rod((500,y,3),(505,y,3),3,'rim',10)
    kit.rod((514,y,3),(519,y,3),3,'rim',10)
    kit.box(509,y,10,22,5,12,'shell')
kit.box(509,326,9,24,34,4,'base')
kit.box(509,326,20,24,34,4,'shell')
for y in (317, 335):
    kit.box(509,y,24,18,13,5,'rim')
    kit.box(509,y,27,13,8,1,'inset')
    kit.box(509,y+5,26,8,2,2,'line')
kit.rod((509,310,20),(509,305,25),1.5,'paper',8)
kit.asset('parts-trolley')
kit.bench((606,282,77,41), 'stranded-tool-cart', True)
kit.save()
