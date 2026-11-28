from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("infested-workshop", 0x5d6255, 0x668456)
kit.cabinet((260, 0, 300, 160), "long-bed-lathe", "lathe")
kit.cabinet((40, 800, 420, 200), "infested-workshop-housing-1", "modules")
kit.cabinet((1120, 200, 160, 280), "infested-workshop-housing-2", "modules")
kit.cabinet((900, 800, 220, 200), "infested-workshop-housing-3", "modules")
kit.cabinet((584, 197, 46, 143), "infested-workshop-housing-4", "modules")
kit.cabinet((590, 309, 120, 42), "infested-workshop-housing-5", "modules")
kit.save()
