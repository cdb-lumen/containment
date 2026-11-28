from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("relay-racks", 0x455958, 0x548778)
kit.cabinet((40, 0, 160, 340), "relay-racks-housing-0", "modules")
kit.cabinet((40, 660, 160, 340), "relay-racks-housing-1", "modules")
kit.cabinet((1080, 0, 160, 340), "relay-racks-housing-2", "modules")
kit.cabinet((1080, 660, 160, 340), "relay-racks-housing-3", "modules")
kit.cabinet((606, 300, 100, 400), "fibre-spine", "spine")
kit.cabinet((400, 960, 480, 40), "relay-racks-housing-5", "modules")
kit.save()
