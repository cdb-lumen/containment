"""Project-space modelling tools for the DRESS41 Blender generators."""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "rooms40"))
from kit import Kit


class RoomKit(Kit):
    def save(self):
        asset_path = Path(__file__).resolve().parents[3] / "public" / "assets" / "rooms41"
        asset_path.mkdir(parents=True, exist_ok=True)
        self.export_atlas_glb(asset_path / (self.room + ".glb"))

    def base(self, x, y, w, d, color="shell", height=18):
        # Stepped armored plinth: recessed dark toe-kick + chamfered upper chassis
        self.box(x, y, 2.5, w - 0.5, d - 0.5, 5, "dark", 0.6, role="polymer")
        self.box(x, y, 5 + (height - 5) / 2, w - 2.5, d - 2.5, max(4, height - 5), color, min(2.2, w / 10, d / 10))
        # Subtle brushed coping lip at top edge
        if "edge" in self.colors:
            self.box(x, y, height + 0.5, w - 4.5, d - 4.5, 1.4, "edge", 0.5, role="metal")

    def panel(self, x, y, z, w, d, angle=0):
        # Sleek recessed telemetry bezel: matte dark housing, thin glazed screen, tiny emissive status strip
        self.box(x, y, z, w, d, 2.4, "dark", 0.5, angle=angle, role="polymer")
        self.box(x, y, z + 1.35, w * 0.84, d * 0.72, 0.45, "dark", 0, angle=angle, role="glass")
        self.box(x, y, z + 1.62, w * 0.62, max(1.2, d * 0.18), 0.35, "signal", 0, angle=angle, role="emissive")
