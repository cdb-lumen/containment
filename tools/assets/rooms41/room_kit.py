"""Shared finish and machine construction for the original DRESS41 models."""
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'rooms40'))
from kit import Kit


class RoomKit(Kit):
    def __init__(self, room, paint, signal):
        super().__init__(room, {
            'base': 0x253036, 'shell': paint, 'rim': 0x5A6262,
            'inset': 0x20282C, 'line': signal, 'paper': 0x777466,
        })

    def cabinet(self, rect, name, style='modules'):
        x, y, w, d = rect
        cx, cy = x + w / 2, y + d / 2
        self.box(cx, cy, 8, w, d, 16, 'base', 0)
        self.box(cx, cy, 28, w - 2, d - 2, 32, 'shell', 1)
        self.box(cx, cy, 44, w - 5, d - 5, 5, 'rim')
        self.box(cx, cy, 47, w - 12, d - 12, 2, 'inset')
        along_x = w >= d
        length, cross = (w, d) if along_x else (d, w)

        def panel(along, across, z, span, breadth, height, color):
            if along_x:
                return self.box(cx + along, cy + across, z, span, breadth, height, color)
            return self.box(cx + across, cy + along, z, breadth, span, height, color)

        panel(0, -cross * .32, 48, length * .78, 4, 2, 'line')
        if style == 'waveguide':
            self.rod((cx, cy, 48), (cx, cy, 68), cross * .32, 'rim', 16)
            self.rod((cx, cy + cross * .28, 74), (cx, cy - cross * .28, 84),
                     cross * .18, 'shell', 16, inner=cross * .13)
        elif style == 'lathe':
            self.rod((x + w * .12, cy, 62), (x + w * .42, cy, 62), 14, 'rim')
            self.rod((x + w * .42, cy, 62), (x + w * .5, cy, 62), 11, 'shell')
            for sign in (-1, 1):
                panel(0, sign * cross * .17, 50, length * .8, 4, 4, 'rim')
            panel(length * .25, 0, 54, length * .20, cross * .44, 12, 'shell')
        else:
            count = max(2, min(12, int(length / (31 if style == 'spine' else 48))))
            for i in range(count):
                along = length * ((i + .5) / count - .5)
                panel(along, 0, 48, length / count - 4, cross * .47, 4, 'shell')
                if style == 'recorder':
                    panel(along, cross * .07, 51, length / count * .58, cross * .28, 2, 'paper')
                elif style == 'breakers':
                    panel(along, 0, 55, 7, cross * .36, 10, 'rim')
                elif style == 'spine':
                    panel(along, 0, 52, length / count * .65, 6, 4, 'line')
            if style in ('recorder', 'breakers'):
                panel(length * .32, cross * .33, 51, 17, 9, 6, 'paper')
        self.asset(name)

    def save(self):
        target = Path(__file__).resolve().parents[3] / 'public' / 'assets' / 'rooms41'
        target.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(target / (self.room + '.glb')),
                                  export_format='GLB', export_apply=True, export_vertex_color='ACTIVE')
