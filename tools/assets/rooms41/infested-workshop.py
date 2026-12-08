"""Remodeled Infested Workshop room kit: varied industrial CNC machining benches,
gantry tooling, and sculpted dark wine-chitin organic brood ribs (zero bubblegum spheres)."""
import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit(
    "infested-workshop",
    0x4B5C5A,  # industrial olive-slate machinery enamel
    0x98C672,  # crisp amber-green CNC display indicator LED
    extra_colors={
        "base": 0x222B2E,
        "rim": 0x798A8D,
        "steel": 0x94A4A7,
        "inset": 0x1B2327,
        "paper": 0x8F8874,
        "copper": 0xA4714A,
        "growth": 0x582741,          # dark wine-chitin body
        "chitinDark": 0x311424,      # deep burgundy-obsidian sinew
        "chitinHighlight": 0x7A3A5B, # satin wine-chitin dorsal crest
        "glass": 0x1D3338,
        "led": 0x98C672,
    },
)

# 1. North long-bed CNC gantry machining center (260, 0, 300, 160)
x0, y0, w0, d0 = 260, 0, 300, 160
cx0, cy0 = x0 + w0 / 2.0, y0 + d0 / 2.0
kit.box(cx0, cy0, 5, w0, d0, 10, "base", 0.6, role="polymer")
kit.box(cx0, cy0, 23.5, w0 - 4, d0 - 4, 30, "shell", 1.8, role="painted")
kit.box(cx0, cy0, 39.5, w0 - 8, d0 - 8, 4.4, "rim", 0.8, role="metal")
kit.box(cx0, cy0, 42.0, w0 - 18, d0 - 18, 2.4, "inset", 0.3, role="polymer")
# Twin machined linear guideways & T-slot milling bed
for dy in (-32, 32):
    kit.box(cx0 + 18, cy0 + dy, 45, 224, 6, 5, "steel", 0.5, role="metal")
kit.box(cx0 + 20, cy0, 43.8, 210, 50, 4.8, "rim", 0.6, role="metal")
for sy in (-16, -5, 5, 16):
    kit.box(cx0 + 20, cy0 + sy, 46.2, 204, 2.2, 0.8, "inset", 0, role="polymer")
# Heavy CNC headstock & spindle column on west side
kit.box(316, cy0, 55, 78, 92, 30, "shell", 2.0, role="painted")
kit.box(316, cy0, 71, 70, 82, 4, "rim", 0.8, role="metal")
kit.grate(316, cy0 - 20, 73.5, 48, 28, 2, 5, "rim", "inset")
kit.rod((354, cy0, 57), (382, cy0, 57), 13.5, "steel", 16, role="metal")
kit.rod((382, cy0, 57), (402, cy0, 57), 9.0, "rim", 16, role="metal")
kit.rod((402, cy0, 57), (468, cy0, 57), 4.5, "copper", 14, role="metal")
# Overhead CNC gantry bridge & vertical quill carriage
for gy in (cy0 - 52, cy0 + 52):
    kit.box(445, gy, 60, 18, 12, 36, "base", 1.0, role="polymer")
kit.box(445, cy0, 76, 22, 118, 10, "rim", 1.0, role="metal")
kit.box(445, cy0 - 6, 68, 26, 28, 14, "shell", 1.2, role="painted")
kit.rod((445, cy0 - 6, 48), (445, cy0 - 6, 63), 5.2, "steel", 12, role="metal")
# Recessed CNC operator control bezel on south-west face
kit.sloped_box(294, 142, 54, 40, 20, 16, 36, 12, "base", shift_y=-2, bevel=0.8, role="polymer")
kit.box(294, 143, 61, 28, 10, 1.5, "glass", 0, role="glass")
kit.box(294, 143, 62.1, 22, 2.2, 0.8, "led", 0, role="emissive")
# Creeping dark wine-chitin brood ribs wrapping the east end of the gantry
kit.brood_rib([(542, 148, 3), (534, 126, 24), (514, 108, 46), (484, 98, 52)], 4.8, 1.6, "growth")
kit.brood_rib([(524, 152, 3), (510, 134, 28), (492, 116, 45), (468, 112, 48)], 3.8, 1.3, "chitinDark")
kit.asset("long-bed-lathe")

# 2. Varied peripheral workshop machinery housings (1..5)
# Housing 1: South-west coolant filtration & twin pump bay (40, 800, 420, 200)
kit.cabinet((40, 800, 420, 200), "infested-workshop-housing-1", "modules")

# Housing 2: East hydraulic power pack & manifold (1120, 200, 160, 280)
kit.cabinet((1120, 200, 160, 280), "infested-workshop-housing-2", "breakers")

# Housing 3: South-east compressed-air receiver & compressor cabinet (900, 800, 220, 200)
kit.cabinet((900, 800, 220, 200), "infested-workshop-housing-3", "modules")

# Housing 4: Mid-north CNC electrical switchgear & conduit trunk (584, 197, 46, 143)
cx4, cy4 = 584 + 23, 197 + 71.5
kit.box(cx4, cy4, 5, 46, 143, 10, "base", 0.5, role="polymer")
kit.box(cx4, cy4, 26.5, 42, 139, 36, "shell", 1.4, role="painted")
kit.box(cx4, cy4, 45.5, 40, 135, 4.4, "rim", 0.7, role="metal")
for py in (225, 268, 311):
    kit.grate(cx4, py, 48.2, 30, 32, 2.0, 5, "rim", "inset", along_x=True)
kit.box(cx4 - 14, 268, 49.4, 3, 96, 1.4, "led", 0, role="emissive")
kit.pipe_run([(cx4 + 12, 208, 49), (cx4 + 12, 268, 49), (cx4 + 12, 328, 49)], 2.8, "copper", 10, collar_color="steel", role="metal")
kit.brood_rib([(cx4 + 18, 336, 4), (cx4 + 16, 320, 26), (cx4 + 6, 302, 48), (cx4 - 8, 290, 51)], 3.8, 1.4, "growth")
kit.asset("infested-workshop-housing-4")

# Housing 5: Infested rear workbay enclosure (590, 309, 120, 42) — replaces floating pink shell!
cx5, cy5 = 590 + 60, 309 + 21
kit.box(cx5, cy5, 5, 120, 42, 10, "base", 0.5, role="polymer")
kit.box(cx5, cy5, 22.5, 116, 38, 28, "shell", 1.5, role="painted")
kit.box(cx5, cy5, 37.5, 112, 34, 4.4, "rim", 0.7, role="metal")
kit.box(cx5, cy5, 40.2, 98, 24, 2.4, "inset", 0.3, role="polymer")
# Ruptured industrial coolant conduits + heavy steel rail
kit.rod((602, cy5 - 7, 42), (696, cy5 - 7, 42), 3.6, "steel", 12, role="metal")
kit.rod((606, cy5 + 6, 42), (664, cy5 + 6, 42), 3.0, "copper", 12, role="metal")
# Sculpted dark wine-chitin brood ribs & overlapping ridged carapace plates (ZERO spheres!)
kit.brood_carapace_plate(644, 332, 38, 52, 24, 15, 0.18, -0.08, "growth")
kit.brood_carapace_plate(668, 324, 40, 40, 20, 12, -0.25, 0.06, "chitinDark")
kit.brood_carapace_plate(624, 336, 36, 34, 16, 10, 0.42, -0.10, "chitinHighlight")
for idx, (rx, ry_start, ry_end, h_peak) in enumerate([
    (608, 349, 316, 48),
    (626, 350, 314, 54),
    (648, 350, 312, 58),
    (670, 348, 316, 52),
    (690, 346, 320, 45),
]):
    col = ("growth", "chitinDark", "chitinHighlight")[idx % 3]
    kit.brood_rib(
        [(rx, ry_start, 2), (rx - 4, ry_start - 7, 22), (rx + 2, (ry_start + ry_end) * 0.5, h_peak), (rx + 6, ry_end, 40)],
        4.2,
        1.5,
        col,
    )
kit.asset("infested-workshop-housing-5")

# 3. Unified multi-station industrial workbench along west loading bay (x: 2..44, y: 266..414)
# Three completely distinct, asymmetric work stations (NO copy-pasted identical desks/wrenches!)
for py in (268, 314, 364, 412):
    kit.box(8, py, 13, 8, 7, 26, "base", 0.5, role="polymer")
    kit.box(38, py, 13, 6.5, 7, 26, "rim", 0.5, role="metal")
# Lower heavy shelf & continuous brushed steel worktop with inset anti-slip rubber pad
kit.box(23, 340, 9, 34, 142, 3.5, "base", 0.4, role="polymer")
kit.box(23, 340, 27.5, 42, 148, 4.5, "rim", 0.8, role="metal")
kit.box(23, 340, 30.1, 26, 134, 0.8, "inset", 0.2, role="polymer")
kit.box(41, 340, 30.2, 4, 144, 0.9, "steel", 0.2, role="metal")
# Station A (North y=289): Heavy cast-iron machinist vise clamping stepped drive shaft
kit.box(26, 286, 34, 18, 16, 7, "shell", 0.9, role="painted")
for vy in (281, 291):
    kit.box(26, vy, 38.5, 16, 3.8, 4.2, "steel", 0.4, role="metal")
kit.rod((14, 286, 38.5), (38, 286, 38.5), 2.4, "copper", 10, role="metal")
kit.rod((26, 295, 34), (26, 304, 34), 1.5, "steel", 8, role="metal")
kit.rod((21, 304, 34), (31, 304, 34), 1.3, "steel", 8, role="metal")
# Angled tool rack tray
kit.box(12, 302, 32.5, 11, 16, 3.5, "base", 0.4, role="polymer")
kit.rod((9, 297, 34.5), (15, 308, 34.5), 1.1, "steel", 8, role="metal")
# Station B (Center y=340): Recessed parts organizer, dial gauge stand & gooseneck task lamp
kit.box(14, 336, 33, 14, 26, 4.5, "base", 0.5, role="polymer")
for by in (327, 336, 345):
    kit.box(14, by, 35.6, 10, 6.5, 1.2, "rim", 0.2, role="metal")
kit.box(31, 334, 31.5, 9, 12, 1.4, "paper", 0, angle=0.14, role="polymer")
# Articulated steel task lamp arm
kit.box(9, 354, 33, 8, 8, 4, "base", 0.4, role="polymer")
kit.pipe_run([(9, 354, 35), (14, 354, 49), (26, 351, 52)], 1.4, "steel", 8, role="metal")
kit.box(28, 350, 51, 7, 5, 3, "shell", 0.5, angle=-0.2, role="painted")
# Dark wine-chitin tendrils creeping up center bench legs
kit.brood_rib([(5, 340, 1), (11, 336, 15), (16, 328, 28)], 2.6, 0.9, "chitinDark")
kit.brood_rib([(7, 356, 1), (13, 352, 17), (10, 347, 29)], 2.2, 0.8, "growth")
# Station C (South y=391): Portable industrial arc-welder power pack & open tool drawer
kit.box(17, 388, 37, 19, 22, 12, "shell", 1.2, role="painted")
kit.grate(17, 388, 43.4, 14, 15, 1.4, 4, "rim", "inset")
kit.rod((28, 384, 35), (34, 384, 35), 2.4, "copper", 10, role="metal")
kit.rod((28, 392, 35), (34, 392, 35), 2.4, "copper", 10, role="metal")
kit.box(24, 398, 41.2, 7, 2.2, 1.0, "led", 0, role="emissive")
# Open slide-out steel tray on south front
kit.box(38, 402, 23, 12, 18, 5, "base", 0.4, role="polymer")
kit.box(43, 402, 23, 2, 14, 2, "steel", 0.3, role="metal")
kit.asset("wall-vice-bench")

# 4. Cast-iron C-frame arbor press on north shoulder (x: 248..272, y: 320..340)
kit.box(260, 330, 3, 23, 19, 6, "base", 0.6, role="polymer")
kit.box(253, 329, 17, 7.5, 14, 26, "shell", 1.2, role="painted")
kit.box(258, 329, 31, 18, 12, 7, "shell", 1.2, role="painted")
kit.box(261, 329, 35.5, 10, 8, 2.5, "rim", 0.4, role="metal")
kit.rod((263, 332, 6), (263, 332, 10), 6.2, "steel", 12, role="metal")
kit.rod((263, 332, 13), (263, 332, 34), 2.6, "steel", 10, role="metal")
kit.rod((263, 332, 27), (271, 337, 36), 1.4, "rim", 8, role="metal")
kit.rod((270, 336, 36), (272, 338, 37), 2.3, "copper", 8, role="metal")
kit.asset("loading-bay-arbor-press")

# 5. Multi-tier steel spare-parts shelving (x=11, y=506..552)
kit.box(11, 529, 3, 21, 44, 6, "base", 0.5, role="polymer")
for sy in (509, 549):
    for sx in (3, 19):
        kit.box(sx, sy, 17, 2.6, 2.6, 26, "rim", 0.3, role="metal")
for sz in (13, 25):
    kit.box(11, 529, sz, 19, 42, 2.2, "rim", 0.4, role="metal")
kit.box(11, 517, 18, 15, 12, 7, "shell", 0.8, role="painted")
kit.box(11, 535, 18, 14, 15, 6, "base", 0.6, role="polymer")
kit.rod((6, 520, 29), (16, 520, 29), 3.0, "copper", 10, role="metal")
kit.box(11, 538, 29.5, 13, 14, 6, "shell", 0.7, role="painted")
kit.asset("parts-shelf")

# 6. Lathe tool bench (372, 161, 88, 37)
kit.bench((372, 161, 88, 37), "lathe-tool-bench", True)

# 7. Perforated steel wall tool board (x=-8, y=270..460)
kit.box(-8, 365, 46, 12, 190, 62, "base", 0.8, role="polymer")
kit.box(-2, 365, 46, 2.5, 182, 54, "inset", 0.3, role="polymer")
for idx, py in enumerate(range(288, 446, 24)):
    kit.box(-1, py, 50, 3, 5, 22 if idx % 2 == 0 else 16, "rim", 0.3, role="metal")
    kit.rod((-0.5, py, 43), (-0.5, py, 60 + (idx % 3) * 4), 1.6, "steel" if idx % 2 == 0 else "copper", 8, role="metal")
for py in (332, 372, 412):
    kit.box(-4, py, 27, 10, 28, 9, "shell", 0.8, role="painted")
kit.asset("wall-tool-board")

# 8. Hero infested CNC lathe carriage (x: 526..586, y: 270..346)
# Detailed cast-iron CNC lathe with twin precision ways, geared headstock, 3-jaw chuck,
# sliding turret carriage, tailstock quill & sculpted dark wine-chitin organic ribs!
kit.box(556, 308, 5, 60, 76, 10, "base", 0.6, role="polymer")
kit.box(556, 308, 16.5, 56, 72, 16, "shell", 1.6, role="painted")
kit.box(556, 308, 25.5, 54, 70, 4.0, "inset", 0.4, role="polymer")
# Twin precision ground steel guideways
for gx in (541, 571):
    kit.box(gx, 308, 29, 5.2, 68, 5.5, "steel", 0.5, role="metal")
# Geared CNC headstock housing (north end y=274..296)
kit.box(555, 283, 41, 46, 24, 24, "shell", 2.0, role="painted")
kit.box(555, 283, 54, 40, 18, 3, "rim", 0.6, role="metal")
kit.box(555, 271.5, 42, 26, 2.2, 11, "glass", 0, role="glass")
kit.box(555, 283, 56.2, 24, 2.8, 1.0, "led", 0, role="emissive")
# Stepped 3-jaw machined steel chuck & turned copper-alloy workpiece shaft
kit.rod((555, 295, 40), (555, 305, 40), 10.5, "steel", 16, role="metal")
for jaw in range(3):
    ang = jaw * math.tau / 3.0 + 0.4
    jx = 555 + math.cos(ang) * 8.2
    jz = 40 + math.sin(ang) * 8.2
    kit.box(jx, 303, jz, 3.6, 5.0, 3.6, "rim", 0.4, role="metal")
kit.rod((555, 305, 40), (555, 330, 40), 4.2, "copper", 14, role="metal")
# Sliding turret toolpost carriage & tailstock with spoked handwheel
kit.box(544, 318, 35, 16, 14, 9, "rim", 0.7, role="metal")
kit.box(544, 318, 41, 10, 10, 5, "steel", 0.5, role="metal")
kit.box(555, 336, 36, 30, 15, 14, "shell", 1.2, role="painted")
kit.rod((555, 326, 40), (555, 344, 40), 4.8, "steel", 12, role="metal")
kit.rod((555, 344, 40), (555, 346.5, 40), 7.5, "rim", 14, inner=5.2, role="metal")
# Sculpted dark wine-chitin organic brood ribs & dorsal carapace plates (ZERO pink balloons!)
kit.brood_carapace_plate(570, 328, 28, 34, 18, 12, -0.35, 0.10, "growth")
kit.brood_carapace_plate(538, 338, 26, 28, 15, 10, 0.55, -0.08, "chitinDark")
for idx, pts in enumerate([
    [(530, 346, 2), (533, 338, 18), (542, 326, 34), (552, 312, 45)],
    [(568, 346, 2), (574, 334, 20), (572, 318, 38), (562, 298, 50)],
    [(582, 338, 2), (584, 322, 18), (576, 304, 34), (566, 290, 44)],
    [(580, 302, 2), (582, 292, 18), (575, 282, 36), (564, 279, 53)],
]):
    col = ("growth", "chitinDark", "chitinHighlight", "growth")[idx]
    kit.brood_rib(pts, 3.6, 1.2, col)
kit.asset("infested-lathe-carriage")

# 9. Industrial rolling tool trolley (x: 497..521, y: 309..343)
for y in (312, 340):
    for cx in (500, 518):
        kit.rod((cx, y, 2.5), (cx, y, 5.0), 2.5, "base", 10, role="polymer")
        kit.box(cx, y, 13, 3.2, 3.2, 18, "rim", 0.3, role="metal")
kit.box(509, 326, 7.5, 23, 33, 2.5, "base", 0.4, role="polymer")
kit.box(509, 326, 21.5, 24, 34, 3.0, "rim", 0.5, role="metal")
kit.box(509, 326, 23.2, 20, 30, 1.0, "inset", 0.2, role="polymer")
# Machined tool shafts & parts tray on top shelf
kit.box(509, 318, 25.5, 16, 12, 4.0, "shell", 0.6, role="painted")
kit.rod((502, 333, 25.0), (516, 333, 25.0), 1.8, "steel", 10, role="metal")
kit.rod((502, 337, 25.0), (514, 337, 25.0), 1.5, "copper", 10, role="metal")
# Tubular steel push handle
kit.pipe_run([(501, 310, 22), (501, 305, 28), (517, 305, 28), (517, 310, 22)], 1.3, "steel", 8, role="metal")
kit.asset("parts-trolley")

# 10. Stranded tool cart (606, 282, 77, 41)
kit.bench((606, 282, 77, 41), "stranded-tool-cart", True)

kit.save()
