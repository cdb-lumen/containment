"""Remodeled Communal Atrium room kit: dark-slate recessed hydroponic planters,
multi-tiered faceted sci-fi foliage canopies (zero spheres), and clean timber/slate seating."""
import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit(
    "communal-atrium",
    dict(
        shell=0x323A3E,      # dark architectural slate planter concrete
        dark=0x1D2327,       # deep charcoal plinths & recessed troughs
        edge=0x606D72,       # brushed gunmetal coping rails & trellis steel
        timber=0x6E543E,     # weathered warm cedar bench slats
        soil=0x232721,       # rich damp hydroponic humus
        leafDark=0x2F5C3E,   # deep understory pine/fern foliage
        leaf=0x4E8253,       # mid-tier arched botanical fronds
        leafBright=0x7BB066, # sunlit upper crown shoots
        root=0x875F40,       # brushed copper irrigation pipes & woody stems
        glass=0x1C3136,      # glazed dark-teal water recirculation channel
        signal=0x7BC796,     # tiny recessed grow-controller LED strips only
    ),
    role_overrides=dict(
        shell="painted",
        dark="polymer",
        edge="metal",
        timber="polymer",
        soil="polymer",
        leafDark="foliage",
        leaf="foliage",
        leafBright="foliage",
        root="metal",
        glass="glass",
        signal="emissive",
    ),
)

# 1. North hydroponic grow-bed gallery (x: 192..782, y: 80..170)
# Continuous recessed dark-slate architectural planter bulkhead with 5 partitioned soil bays.
k.box(487, 125, 3, 588, 88, 6, "dark", 0.5, role="polymer")
k.box(487, 125, 15.5, 584, 84, 22, "shell", 1.8, role="painted")
# Brushed gunmetal perimeter coping walls framing recessed soil bed
k.box(487, 86, 28, 582, 7, 5, "edge", 0.8, role="metal")
k.box(487, 164, 28, 582, 7, 5, "edge", 0.8, role="metal")
k.box(198, 125, 28, 7, 74, 5, "edge", 0.8, role="metal")
k.box(776, 125, 28, 7, 74, 5, "edge", 0.8, role="metal")
# Recessed dark humus floor inside planter
k.box(487, 125, 26, 566, 68, 3, "soil", 0, role="polymer")
# Architectural slate dividers creating 5 distinct hydroponic bays
for i in range(6):
    dx = 204 + i * 113.2
    k.box(dx, 125, 28, 6.5, 76, 6, "edge", 0.6, role="metal")
    if i < 5:
        bx = dx + 56.6
        # Recessed aluminum irrigation nozzle bar & water channel strip
        k.box(bx, 155, 27.6, 98, 5, 1.4, "glass", 0, role="glass")
        k.rod((bx - 42, 150, 29.5), (bx + 42, 150, 29.5), 1.6, "root", 10, role="metal")
        # Multi-tiered faceted botanical foliage clusters (varied height, spread, rotation)
        seed = 1.4 + i * 2.17
        h_main = 34 + (i % 3) * 7
        sp_main = 30 + ((i + 1) % 3) * 4
        k.foliage_cluster(bx - 16, 118 + (i % 2) * 8, 27, h_main, sp_main, seed, "timber", "leafDark", "leaf", "leafBright")
        k.foliage_cluster(bx + 22, 126 - (i % 2) * 7, 27, h_main * 0.78, sp_main * 0.78, seed + 3.1, "timber", "leafDark", "leaf", "leafBright")
# Brushed copper main irrigation header along south face with flanged collars
k.pipe_run([(204, 165, 21), (360, 165, 21), (520, 165, 21), (680, 165, 21), (770, 165, 21)], 3.8, "root", sides=12, collar_color="edge", role="metal")
# Sleek overhead grow-light gantry arch over center bays
for gx in (317, 544, 657):
    k.box(gx, 92, 54, 4.5, 4.5, 52, "edge", 0.5, role="metal")
    k.box(gx, 122, 79, 4.5, 62, 4.2, "edge", 0.5, role="metal")
k.box(487, 134, 79, 344, 6.5, 4.2, "dark", 0.6, role="polymer")
k.box(487, 134, 76.6, 326, 2.4, 0.8, "signal", 0, role="emissive")
# Compact recessed hydro-controller telemetry panel
k.panel(304, 162, 31.2, 22, 9)
k.asset("steward-grow-bed")

# 2. Garden valve & pressure manifold station (x: 192..240, y: 170..202)
k.box(216, 186, 3, 46, 30, 6, "dark", 0.5, role="polymer")
k.box(216, 186, 13, 43, 27, 15, "shell", 1.4, role="painted")
k.box(216, 186, 21.2, 41, 25, 2, "edge", 0.5, role="metal")
# Copper valve drum & spoked handwheel
k.rod((203, 186, 22), (203, 186, 29), 5.5, "root", 12, role="metal")
k.rod((203, 186, 29.5), (203, 186, 31.5), 7.5, "edge", 12, inner=5.2, role="metal")
k.box(203, 186, 30.5, 13, 1.4, 1.4, "edge", 0, role="metal")
k.box(203, 186, 30.5, 1.4, 13, 1.4, "edge", 0, role="metal")
k.panel(224, 187, 23.0, 17, 14)
k.asset("garden-valve")

# 3. Dining court seating stanchions (x=1072, y=398 & y=430)
for i, y in enumerate((398, 430)):
    k.box(1072, y, 2, 7.5, 19, 4, "dark", 0.4, role="polymer")
    k.box(1072, y, 10, 5.5, 15, 13, "edge", 0.5, role="metal")
    k.box(1072, y, 18, 7.5, 19, 3.2, "timber", 0.6, role="polymer")
    k.asset(f"dining-seat-foot-{i}")

# 4. Hero central conservatory hydroponic planter (shared-garden footprint x: 480..698, y: 310..400)
# Extends up to Z=98 (3.06m) across the full garden void so OriginalRoomInteriors cleanly
# replaces the old spherical trees from CommunalAtrium.ts with sculpted faceted canopies!
gx0, gx1 = 480, 698
gy0, gy1 = 308, 400
gcx, gcy = (gx0 + gx1) / 2.0, (gy0 + gy1) / 2.0
gw, gd = gx1 - gx0, gy1 - gy0

# Dark charcoal recessed toe-kick + stepped chamfered dark-slate retaining wall
k.box(gcx, gcy, 3.5, gw, gd, 7, "dark", 0.5, role="polymer")
k.box(gcx, gcy, 15.0, gw - 3, gd - 3, 19, "shell", 1.8, role="painted")
# Perimeter brushed-gunmetal coping frame enclosing recessed hydroponic trough
k.box(gcx, gy0 + 5, 26.5, gw - 4, 8, 5, "edge", 0.8, role="metal")
k.box(gcx, gy1 - 5, 26.5, gw - 4, 8, 5, "edge", 0.8, role="metal")
k.box(gx0 + 5, gcy, 26.5, 8, gd - 14, 5, "edge", 0.8, role="metal")
k.box(gx1 - 5, gcy, 26.5, 8, gd - 14, 5, "edge", 0.8, role="metal")
# Warm timber bench ledge inlaid along south coping edge
k.box(gcx, gy1 - 3.5, 29.4, gw - 24, 6.2, 1.8, "timber", 0.5, role="polymer")
# Recessed dark damp soil bed + glazed dark-teal recirculation water trough along south edge
k.box(gcx, gcy - 5, 24.5, gw - 16, gd - 26, 3, "soil", 0, role="polymer")
k.box(gcx, gy1 - 14, 25.0, gw - 20, 9, 2.2, "glass", 0, role="glass")
# Architectural slate cross-baffles dividing 3 generous terraced planter cells
for div_x in (553, 625):
    k.box(div_x, gcy - 3, 27.0, 5.5, gd - 16, 5.5, "shell", 0.6, role="painted")
    k.box(div_x, gcy - 3, 30.0, 4.5, gd - 18, 1.2, "edge", 0.3, role="metal")
# Brushed copper hydroponic misting header & drop feeds
k.pipe_run([(gx0 + 14, gy0 + 13, 29), (553, gy0 + 13, 29), (625, gy0 + 13, 29), (gx1 - 14, gy0 + 13, 29)], 2.4, "root", sides=10, collar_color="edge", role="metal")
# Open dark-steel conservatory lighting frame (sleek architectural posts & crossbars to Z=96)
for px in (gx0 + 12, 589, gx1 - 12):
    k.box(px, gy0 + 7, 61, 4.2, 4.2, 66, "edge", 0.4, role="metal")
    k.box(px, gy0 + 26, 94.5, 4.2, 42, 3.6, "edge", 0.4, role="metal")
k.box(gcx, gy0 + 28, 95.5, gw - 20, 5.5, 3.5, "dark", 0.5, role="polymer")
k.box(gcx, gy0 + 28, 93.4, gw - 36, 2.0, 0.8, "signal", 0, role="emissive")
# 4 Distinct multi-tiered faceted sci-fi botanical canopies (reaching Z=82..97, ZERO spheres!)
k.foliage_cluster(516, 344, 25.5, 58, 36, 0.7, "timber", "leafDark", "leaf", "leafBright")
k.foliage_cluster(562, 356, 25.5, 67, 40, 2.4, "timber", "leafDark", "leaf", "leafBright")
k.foliage_cluster(616, 342, 25.5, 63, 38, 4.1, "timber", "leafDark", "leaf", "leafBright")
k.foliage_cluster(664, 352, 25.5, 54, 34, 5.8, "timber", "leafDark", "leaf", "leafBright")
# Low understory ferns in front bays for organic visual layering
k.foliage_cluster(536, 372, 25.5, 22, 18, 7.2, "timber", "leafDark", "leaf", "leafBright")
k.foliage_cluster(644, 372, 25.5, 24, 19, 8.9, "timber", "leafDark", "leaf", "leafBright")
k.asset("garden-irrigation-basin")

# 5. South seating curb & ruptured copper irrigation drain trough (footprint x: 504..608, y: 396..436)
k.box(556, 412, 3.5, 102, 38, 7, "dark", 0.5, role="polymer")
k.box(546, 410, 12.0, 76, 32, 14, "shell", 1.5, role="painted")
k.box(546, 410, 19.4, 72, 28, 2.8, "edge", 0.5, role="metal")
# Recessed drainage grille & dark-teal sump
k.box(546, 410, 19.2, 56, 18, 1.5, "glass", 0, role="glass")
k.grate(546, 410, 20.5, 58, 20, 1.8, 7, "edge", "dark", along_x=False)
# Warm timber seating plank bolted along west shoulder
k.box(522, 424, 16, 34, 9, 3, "timber", 0.6, role="polymer")
# Ruptured copper supply pipe & detached flanged elbow
k.rod((506, 424, 13), (566, 424, 13), 4.4, "root", 12, role="metal")
k.rod((563, 424, 13), (567, 424, 13), 6.0, "edge", 12, role="metal")
k.rod((571, 422, 14), (602, 417, 22), 4.4, "root", 12, inner=2.8, role="metal")
# Displaced botanical fronds beside the ruptured pipe
k.frond((520, 408, 21.5), 18, 7, 6, -0.5, 0.25, "leaf", segments=3)
k.frond((534, 405, 21.5), 16, 6.5, 5, 0.35, 0.20, "leafDark", segments=3)
k.frond((552, 404, 21.5), 14, 6, 4, 0.9, 0.18, "leafBright", segments=3)
k.asset("split-irrigation-trough")

k.save()
