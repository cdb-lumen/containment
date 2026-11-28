from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("transmission-chamber", 0x4a555c, 0x688c85)
kit.cabinet((480, 0, 240, 180), "gimballed-waveguide", "waveguide")
kit.cabinet((200, 720, 180, 160), "transmission-chamber-housing-1", "modules")
kit.cabinet((1040, 640, 160, 160), "transmission-chamber-housing-2", "modules")
kit.save()
