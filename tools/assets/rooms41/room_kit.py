"""Shared finish and machine construction for the original DRESS41 models.

Prevent Z-fighting by embedding socket ends >= MIN_SOCKET_EMBED (1 game
unit, 31.25 mm) into their hosts and keeping exposed faces off host planes.
Use closed-volume plates and enable use_backface_culling on opaque solids.
Foliage and glass may show both sides.
"""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "rooms40"))
from kit import Kit


class RoomKit(Kit):
    def __init__(self, room, paint, signal, extra_colors=None, role_overrides=None):
        palette = {
            "base": 0x1E262B,
            "shell": paint,
            "rim": 0x5A666B,
            "inset": 0x171E22,
            "line": signal,
            "paper": 0x7A786C,
            "growth": 0x51283E,
            "chitinDark": 0x2F1725,
            "chitinHighlight": 0x6B3751,
            "steel": 0x6A767C,
            "copper": 0x8F6344,
            "glass": 0x1C2B32,
            "led": signal,
        }
        if extra_colors:
            palette.update(extra_colors)
        overrides = {"line": "painted", "led": "emissive", "growth": "chitin", "chitinDark": "chitin", "chitinHighlight": "chitin"}
        if role_overrides:
            overrides.update(role_overrides)
        super().__init__(room, palette, role_overrides=overrides)

    def cabinet(self, rect, name, style="modules"):
        x, y, w, d = rect
        cx, cy = x + w / 2.0, y + d / 2.0
        # Heavy recessed industrial toe-kick plinth + chamfered bulkhead cabinet body
        self.box(cx, cy, 5, w, d, 10, "base", 0.6, role="polymer")
        self.box(cx, cy, 25.5, w - 3, d - 3, 34, "shell", 1.8, role="painted")
        # Brushed steel structural upper collar & recessed service bay
        self.box(cx, cy, 43.5, w - 4, d - 4, 4.4, "rim", 0.9, role="metal")
        self.box(cx, cy, 45.8, w - 12, d - 12, 2.2, "inset", 0.4, role="polymer")
        along_x = w >= d
        length, cross = (w, d) if along_x else (d, w)

        def panel(along, across, z, span, breadth, height, color, bevel=0.6, role=None):
            if along_x:
                return self.box(cx + along, cy + across, z, span, breadth, height, color, bevel=bevel, role=role)
            return self.box(cx + across, cy + along, z, breadth, span, height, color, bevel=bevel, role=role)

        # Corner vertical steel pilasters along cabinet flanks
        if length >= 80:
            rib_count = max(2, min(8, int(length / 58)))
            for i in range(rib_count + 1):
                along = -length * 0.46 + i * (length * 0.92 / rib_count)
                for side in (-1, 1):
                    panel(along, side * (cross * 0.48), 26, 3.5, 3.2, 34, "rim", bevel=0.5, role="metal")

        # Slim recessed status bar along cabinet face (small emissive strip, NOT glowing bulkhead)
        panel(0, -cross * 0.34, 47.5, length * 0.68, 2.2, 1.8, "led", bevel=0, role="emissive")

        if style in ("lathe", "infested-lathe"):
            # Detailed industrial spindle, precision bed rails, tailstock & safety hood
            for sign in (-1, 1):
                panel(0, sign * cross * 0.22, 48.5, length * 0.84, 4.5, 4.5, "steel", bevel=0.6, role="metal")
            # Geared headstock casting
            panel(-length * 0.30, 0, 56, length * 0.22, cross * 0.56, 17, "shell", bevel=1.8, role="painted")
            panel(-length * 0.30, -cross * 0.29, 57, length * 0.14, 2.4, 8, "glass", bevel=0.3, role="glass")
            panel(-length * 0.30, -cross * 0.30, 62.5, length * 0.12, 1.4, 1.4, "led", bevel=0, role="emissive")
            # Spindle chuck and stepped work shaft
            if along_x:
                self.rod((x + w * 0.26, cy, 58), (x + w * 0.39, cy, 58), 11.5, "steel", 16, role="metal")
                self.rod((x + w * 0.39, cy, 58), (x + w * 0.45, cy, 58), 8.5, "rim", 16, role="metal")
                self.rod((x + w * 0.45, cy, 58), (x + w * 0.72, cy, 58), 4.2, "copper", 14, role="metal")
            else:
                self.rod((cx, y + d * 0.26, 58), (cx, y + d * 0.39, 58), 11.5, "steel", 16, role="metal")
                self.rod((cx, y + d * 0.39, 58), (cx, y + d * 0.72, 58), 4.2, "copper", 14, role="metal")
            # Sliding tool carriage + tailstock
            panel(length * 0.08, cross * 0.05, 53.5, length * 0.14, cross * 0.42, 9, "rim", bevel=0.9, role="metal")
            panel(length * 0.28, 0, 55, length * 0.16, cross * 0.44, 13, "shell", bevel=1.2, role="painted")
            if style == "infested-lathe":
                for n in range(4):
                    px = x + w * (0.20 + n * 0.18)
                    self.brood_rib(
                        [
                            (px, y + d - 4, 2),
                            (px + 4, y + d * 0.84, 22 + n * 4),
                            (px - 2, y + d * 0.65, 44 + n * 3),
                            (px - 6, y + d * 0.48, 56 + n * 2),
                        ],
                        3.8,
                        1.4,
                        "growth" if n % 2 == 0 else "chitinDark",
                    )
        else:
            count = max(2, min(10, int(length / (36 if style == "spine" else 52))))
            bay_len = (length - 12) / count
            for i in range(count):
                along = (length - 12) * ((i + 0.5) / count - 0.5)
                # Recessed louvered cooling module per bay
                panel(along, 0, 48.2, bay_len - 4.5, cross * 0.52, 4.0, "base", bevel=0.5, role="polymer")
                panel(along, 0, 50.6, bay_len - 8.5, cross * 0.36, 1.4, "rim", bevel=0.3, role="metal")
                if style == "recorder":
                    panel(along, cross * 0.05, 52.0, bay_len * 0.56, cross * 0.28, 2.0, "paper", bevel=0.3, role="polymer")
                    panel(along, -cross * 0.14, 52.2, bay_len * 0.44, 2.0, 1.2, "led", bevel=0, role="emissive")
                elif style == "breakers":
                    panel(along, 0, 55.0, 6.5, cross * 0.36, 9.0, "steel", bevel=0.8, role="metal")
                    panel(along, cross * 0.18, 54.0, 4.5, 3.0, 4.0, "copper", bevel=0.4, role="metal")
                elif style == "spine":
                    panel(along, 0, 52.2, bay_len * 0.68, cross * 0.24, 3.0, "steel", bevel=0.5, role="metal")
                    panel(along, -cross * 0.15, 54.0, bay_len * 0.52, 2.0, 1.2, "led", bevel=0, role="emissive")
            if style in ("recorder", "breakers"):
                panel(length * 0.30, cross * 0.30, 51.5, 16, 9, 5, "paper", bevel=0.4, role="polymer")
        self.asset(name)

    def save(self):
        target = Path(__file__).resolve().parents[3] / "public" / "assets" / "rooms41"
        target.mkdir(parents=True, exist_ok=True)
        self.export_atlas_glb(target / (self.room + ".glb"))

    def bench(self, rect, name, infested=False):
        x, y, w, d = rect
        cx, cy = x + w / 2.0, y + d / 2.0
        for px in (x + 5, x + w - 5):
            for py in (y + 5, y + d - 5):
                self.box(px, py, 14, 6.5, 6.5, 28, "base", 0.6, role="polymer")
                self.box(px, py, 2, 9, 9, 3, "rim", 0.4, role="metal")
                if infested:
                    self.brood_rib(
                        [(px, py, 2), (px + (cx - px) * 0.35, py, 14), (px + (cx - px) * 0.6, py, 26)],
                        3.0,
                        1.1,
                        "chitinDark",
                    )
        # Brushed steel lower crossbar shelf & heavy bolted tabletop
        self.box(cx, cy, 10, w - 8, d - 8, 3.5, "base", 0.5, role="polymer")
        self.box(cx, cy, 29.5, w, d, 4.5, "rim", 0.9, role="metal")
        self.box(cx, cy, 32.0, w - 5, d - 5, 2.0, "inset", 0.2, role="polymer")
        # Mounted heavy machinist vise + clamped stock
        self.box(cx + w * 0.21, cy, 36.5, w * 0.24, d * 0.48, 7.5, "shell", 1.0, role="painted")
        for side in (-1, 1):
            self.box(cx + w * 0.21, cy + side * d * 0.16, 41.5, w * 0.22, 4.2, 4.5, "steel", 0.5, role="metal")
        self.rod((cx + w * 0.21, cy + d * 0.25, 36.5), (cx + w * 0.21, cy + d * 0.36, 36.5), 1.6, "steel", 10, role="metal")
        # Varied cylindrical tool stock on work mat
        for i, radius in enumerate((1.8, 1.3, 2.2)):
            py = y + d * (0.24 + i * 0.24)
            self.rod((x + w * 0.10, py, 34.0), (x + w * (0.34 + i * 0.05), py, 34.0), radius, "steel" if i % 2 == 0 else "copper", 10, role="metal")
        self.asset(name)

    def cabinet_wall(self, rect, name, mode):
        x, y, w, d = rect
        cx, cy = x + w / 2.0, y + d / 2.0
        self.box(cx, cy, 24, w, d, 48, "base", 1.2, role="polymer")
        self.box(cx, cy, 24, w - 2.5, d - 3, 44, "shell", 1.0, role="painted")
        for i in range(3):
            py = y + (i + 0.5) * d / 3.0
            self.box(cx, py, 48.5, w - 3, d / 3.0 - 3.5, 3.6, "rim", 0.6, role="metal")
            self.box(cx, py, 50.6, w * 0.66, d * 0.18, 1.8, "inset", 0.2, role="polymer")
            if mode == "locker":
                self.box(cx, py, 52.0, 3.5, d * 0.13, 2.6, "steel", 0.3, role="metal")
            else:
                for offset in (-0.06, 0, 0.06):
                    self.box(cx, py + d * offset, 52.0, w * 0.36, 1.6, 2.0, "led", 0, role="emissive")
        self.asset(name)
