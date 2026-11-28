from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("diagnostic-gallery", 0x555d58, 0x589284)
kit.cabinet((260, 0, 260, 130), "chart-recorder", "recorder")
kit.cabinet((40, 40, 160, 180), "diagnostic-gallery-housing-1", "modules")
kit.cabinet((1080, 40, 160, 180), "diagnostic-gallery-housing-2", "modules")
kit.cabinet((40, 740, 160, 180), "diagnostic-gallery-housing-3", "modules")
kit.cabinet((1080, 740, 160, 180), "diagnostic-gallery-housing-4", "modules")
kit.cabinet((600, 830, 220, 90), "diagnostic-gallery-housing-5", "modules")
kit.cabinet((726, 319, 128, 42), "diagnostic-gallery-housing-6", "modules")
kit.save()
