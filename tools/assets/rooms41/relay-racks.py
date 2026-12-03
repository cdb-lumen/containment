"""Remodeled Relay Racks room kit: dark gunmetal industrial server & optical relay cabinetry
with recessed louvered cooling bays, fiber-optic cable trays, and crisp hairline status LEDs."""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit(
    "relay-racks",
    0x2E3B3F,  # dark anodized server-rack gunmetal slate
    0x4DB8AA,  # crisp optical-link teal LED indicator
    extra_colors={
        "base": 0x171F23,
        "rim": 0x58686E,
        "steel": 0x6F7F84,
        "inset": 0x12181C,
        "copper": 0x8C6445,
        "glass": 0x16292E,
        "led": 0x4DB8AA,
    },
)


def relay_rack_bank(rect, name, is_spine=False):
    x, y, w, d = rect
    cx, cy = x + w / 2.0, y + d / 2.0
    along_x = w >= d
    length, cross = (w, d) if along_x else (d, w)

    def place(along, across, z, span, breadth, height, color, bevel=0.6, role=None):
        if along_x:
            return kit.box(cx + along, cy + across, z, span, breadth, height, color, bevel=bevel, role=role)
        return kit.box(cx + across, cy + along, z, breadth, span, height, color, bevel=bevel, role=role)

    # Anti-static recessed charcoal plinth + armored dark server enclosure
    kit.box(cx, cy, 4.5, w, d, 9, "base", 0.5, role="polymer")
    kit.box(cx, cy, 24.5, w - 3, d - 3, 32, "shell", 1.5, role="painted")
    # Recessed top service deck & perimeter steel collar
    kit.box(cx, cy, 42.0, w - 2.5, d - 2.5, 3.5, "rim", 0.7, role="metal")
    kit.box(cx, cy, 44.2, w - 10, d - 10, 2.0, "inset", 0.3, role="polymer")

    # Modular 19-inch server bays separated by heavy brushed-steel structural stanchions
    bay_count = max(2, min(8, int(length / (46 if is_spine else 56))))
    bay_span = (length - 14) / bay_count

    for i in range(bay_count + 1):
        along = -length * 0.5 + 7 + i * bay_span
        for side in (-1, 1):
            # Vertical structural H-column corner ribs along cabinet flanks
            place(along, side * (cross * 0.475), 25, 4.2, 4.0, 38, "rim", bevel=0.5, role="metal")

    for i in range(bay_count):
        along = -length * 0.5 + 7 + (i + 0.5) * bay_span
        # Stepped server blade housing + recessed cooling louver grille per bay
        place(along, 0, 46.8, bay_span - 5.5, cross * 0.62, 4.2, "base", bevel=0.5, role="polymer")
        if along_x:
            kit.grate(cx + along, cy, 49.4, bay_span - 10, cross * 0.46, 1.6, 5, "rim", "inset", along_x=True)
        else:
            kit.grate(cx, cy + along, 49.4, cross * 0.46, bay_span - 10, 1.6, 5, "rim", "inset", along_x=False)
        # Optical transceiver patch bezel + tiny crisp hairline teal LED indicator
        place(along, -cross * 0.34, 46.2, bay_span * 0.58, 4.2, 2.4, "glass", bevel=0.2, role="glass")
        place(along, -cross * 0.34, 47.7, bay_span * 0.46, 1.4, 0.7, "led", bevel=0, role="emissive")
        if is_spine:
            # Spine exposes mirrored east/west optical patch ports & copper busbars
            place(along, cross * 0.34, 46.2, bay_span * 0.58, 4.2, 2.4, "glass", bevel=0.2, role="glass")
            place(along, cross * 0.34, 47.7, bay_span * 0.46, 1.4, 0.7, "led", bevel=0, role="emissive")

    # Continuous overhead optical fiber trunk conduits + copper power busbar along crest
    if along_x:
        for across, radius, col in ((-cross * 0.16, 2.4, "steel"), (cross * 0.16, 2.0, "copper")):
            kit.pipe_run(
                [(x + 12, cy + across, 52.0), (cx, cy + across, 52.0), (x + w - 12, cy + across, 52.0)],
                radius,
                col,
                sides=10,
                collar_color="rim",
                role="metal",
            )
    else:
        for across, radius, col in ((-cross * 0.14, 2.8, "steel"), (0, 2.2, "base"), (cross * 0.14, 2.2, "copper")):
            kit.pipe_run(
                [(cx + across, y + 14, 52.2), (cx + across, cy - length * 0.18, 52.2), (cx + across, cy + length * 0.18, 52.2), (cx + across, y + d - 14, 52.2)],
                radius,
                col,
                sides=10,
                collar_color="rim",
                role="metal",
            )

    kit.asset(name)


relay_rack_bank((40, 0, 160, 340), "relay-racks-housing-0")
relay_rack_bank((40, 660, 160, 340), "relay-racks-housing-1")
relay_rack_bank((1080, 0, 160, 340), "relay-racks-housing-2")
relay_rack_bank((1080, 660, 160, 340), "relay-racks-housing-3")
relay_rack_bank((606, 300, 100, 400), "fibre-spine", is_spine=True)
relay_rack_bank((400, 960, 480, 40), "relay-racks-housing-5")
kit.save()
