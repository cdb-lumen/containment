"""Project-space modelling tools for the DRESS41 Blender generators.

Prevent Z-fighting by embedding socket ends >= MIN_SOCKET_EMBED (1 game
unit, 31.25 mm) into their hosts and keeping exposed faces off host planes.
Use closed-volume plates and enable use_backface_culling on opaque solids.
Foliage and glass may show both sides.
"""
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
        self.box(x, y, 3.8 + (height - 3.8) / 2, w - 2.5, d - 2.5, max(4, height - 3.8), color, min(2.2, w / 10, d / 10))
        # Subtle brushed coping lip at top edge
        if "edge" in self.colors:
            self.box(x, y, height + 0.5, w - 4.5, d - 4.5, 2.6, "edge", 0.5, role="metal")

    def panel(self, x, y, z, w, d, angle=0):
        # Sleek recessed telemetry bezel: matte dark housing, thin glazed screen, tiny emissive status strip
        self.box(x, y, z, w, d, 2.4, "dark", 0.5, angle=angle, role="polymer")
        self.box(x, y, z + 1.20, w * 0.84, d * 0.72, 1.0, "dark", 0, angle=angle, role="glass")
        self.box(x, y, z + 1.80, w * 0.62, max(1.2, d * 0.18), 0.70, "signal", 0, angle=angle, role="emissive")
