from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room_kit import RoomKit

kit = RoomKit("safety-interlock-station", 0x635b4d, 0x8d7951)
kit.cabinet((280, 0, 180, 180), "captive-breaker-bank", "breakers")
kit.cabinet((820, 0, 180, 180), "safety-interlock-station-housing-1", "modules")
kit.cabinet((500, 820, 280, 140), "safety-interlock-station-housing-2", "modules")
kit.cabinet((586, 344, 128, 42), "safety-interlock-station-housing-3", "modules")
kit.save()
