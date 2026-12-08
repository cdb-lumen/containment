"""Remodeled Armory room kit: sleek recessed dark-steel weapon racks with recognizable
racked rifles, armored ordnance lockers, and industrial belt-feed chute."""
from math import cos, pi, radians, sin
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit41 import RoomKit

k = RoomKit(
    "armory",
    dict(
        shell=0x383F44,   # tactical dark gunmetal armored casing
        dark=0x1B2024,    # deep charcoal recessed racks & rubber pads
        edge=0x829199,    # brushed machined steel clamps & rails
        cart=0xAA8250,    # brass/copper ammunition & energy magazines
        signal=0x74B88A,  # tiny recessed security-lock LEDs only
        steel=0x6A7A84,   # blued ordnance steel rifle barrels & doors
        glass=0x19272D,   # dark security display glass
    ),
    role_overrides=dict(
        shell="painted",
        dark="polymer",
        edge="metal",
        cart="metal",
        signal="emissive",
        steel="metal",
        glass="glass",
    ),
)

# 1. Seven radial recessed dark-steel weapon rack bays seated around the horseshoe ring
for i, a in enumerate((-156, -120, -80, -40, -4, 20, 157)):
    angle = radians(a)
    rot = angle + pi / 2.0
    ca, sa = cos(rot), sin(rot)
    x = 600 + 253 * cos(angle)
    y = 448 + 253 * sin(angle)

    def local(lx, ly):
        return x + lx * ca - ly * sa, y + lx * sa + ly * ca

    # Stepped dark gunmetal armored base & recessed rack well
    k.box(x, y, 4, 56, 44, 8, "dark", 0.6, rot, role="polymer")
    k.box(x, y, 13.5, 54, 42, 14, "shell", 1.5, rot, role="painted")
    # Raised perimeter armor rails forming a recessed weapon cradle
    k.box(*local(0, -18), 23.5, 52, 5.5, 6.5, "edge", 0.6, rot, role="metal")
    k.box(*local(0, 18), 23.5, 52, 5.5, 6.5, "edge", 0.6, rot, role="metal")
    k.box(*local(-23.5, 0), 23.5, 5, 32, 6.5, "shell", 0.6, rot, role="painted")
    k.box(*local(23.5, 0), 23.5, 5, 32, 6.5, "shell", 0.6, rot, role="painted")
    # Dark padded foam cradle floor
    k.box(x, y, 21.5, 42, 30, 2.0, "dark", 0.2, rot, role="polymer")
    # Three racked sci-fi combat rifles seated horizontally across the cradle
    for n in (-1, 0, 1):
        lx = n * 12.5
        # Buttstock & dark polymer receiver body
        k.box(*local(lx, -7.5), 24.5, 3.8, 9.5, 3.2, "dark", 0.4, rot, role="polymer")
        k.box(*local(lx, 0.5), 25.2, 4.4, 11.0, 3.8, "shell", 0.5, rot, role="painted")
        # Brushed steel optic rail & barrel shroud extending forward
        k.box(*local(lx, 1.0), 27.5, 1.8, 8.0, 1.2, "edge", 0.2, rot, role="metal")
        p0 = local(lx, 5.5)
        p1 = local(lx, 14.5)
        k.rod((p0[0], p0[1], 25.4), (p1[0], p1[1], 25.4), 1.4, "steel", 10, role="metal")
        # Brass/copper power magazine pack
        k.box(*local(lx + 2.6, 2.5), 24.4, 1.8, 4.2, 2.6, "cart", 0.2, rot, role="metal")
    # Twin transverse brushed-steel weapon retaining clamps + tiny security status LED
    k.box(*local(0, -10), 26.8, 44, 2.0, 1.4, "edge", 0.2, rot, role="metal")
    k.box(*local(0, 9), 26.8, 44, 2.0, 1.4, "edge", 0.2, rot, role="metal")
    k.box(*local(0, -18), 27.1, 14, 1.6, 0.6, "signal", 0, rot, role="emissive")
    k.asset(f"magazine-shoe-{i}")

# 2. North armored ordnance issue cabinets (x=600, y=126, w=234, d=61)
k.box(600, 126, 4, 232, 60, 8, "dark", 0.6, role="polymer")
k.box(600, 126, 16.5, 228, 56, 20, "shell", 1.6, role="painted")
k.box(600, 126, 27.4, 226, 54, 3.2, "edge", 0.5, role="metal")
# 6 armored locker modules with ribbed doors, steel lock bars & recessed issue counter
for x in range(504, 707, 38):
    k.box(x, 118, 34, 33, 36, 11, "steel", 1.0, role="metal")
    k.grate(x, 116, 40.2, 26, 24, 1.6, 5, "edge", "dark", along_x=True)
    k.box(x, 134, 40.0, 16, 1.8, 0.8, "signal", 0, role="emissive")
# South ordnance tally counter lip with brass ammunition cassettes
k.box(600, 147, 30.5, 218, 14, 3.0, "dark", 0.4, role="polymer")
for mx in (530, 544, 558):
    k.box(mx, 147, 33.2, 9, 8, 2.8, "cart", 0.3, role="metal")
k.sloped_box(634, 147, 33.5, 28, 12, 5, 24, 8, "dark", shift_y=-1, bevel=0.4, role="polymer")
k.box(634, 147, 36.2, 18, 5, 0.6, "glass", 0, role="glass")
k.box(634, 147, 36.6, 12, 1.4, 0.4, "signal", 0, role="emissive")
k.asset("north-issue-cabinets")

# 3. Industrial split ammunition belt-feed chute (x=374, y=606, w=66, d=40)
k.box(374, 606, 3.5, 64, 38, 7, "dark", 0.5, role="polymer")
k.box(374, 605, 13, 60, 34, 13, "shell", 1.4, role="painted")
k.box(373, 602, 22, 52, 26, 6, "dark", 0.8, role="polymer")
# Twin machined steel guide rails & linked brass ordnance drum belt
for y in (592, 612):
    k.rod((349, y, 25), (397, y, 26.5), 3.4, "steel", 12, role="metal")
for x in range(353, 396, 7):
    k.rod((x, 593, 25.5), (x, 611, 26.2), 2.5, "cart", 10, role="metal")
# Hinged brushed-steel armored feed cover angled open
k.box(372, 594, 31, 40, 16, 2.8, "edge", 0.5, angle=-0.12, role="metal")
# Compact recessed feed counter housing (dark polymer + tiny LED — NO giant glowing green box!)
k.box(383, 620, 21.5, 34, 7, 7, "shell", 0.8, role="painted")
k.box(383, 620, 25.4, 16, 2.2, 0.7, "signal", 0, role="emissive")
k.asset("split-ammunition-feed")

k.save()
