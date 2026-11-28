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
            'inset': 0x20282C, 'line': signal, 'paper': 0x777466, 'growth': 0x795970,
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
        if style in ('lathe', 'infested-lathe'):
            self.rod((x + w * .12, cy, 62), (x + w * .42, cy, 62), 14, 'rim')
            self.rod((x + w * .42, cy, 62), (x + w * .5, cy, 62), 11, 'shell')
            for sign in (-1, 1):
                panel(0, sign * cross * .17, 50, length * .8, 4, 4, 'rim')
            panel(length * .25, 0, 54, length * .20, cross * .44, 12, 'shell')
            if style == 'infested-lathe':
                for n in range(4):
                    px=x+w*(.2+n*.18)
                    foot=(px,y+d-5,2)
                    knot=(px+3,y+d*.83,26+n*4)
                    head=(px-5,y+d*.52,49+n*3)
                    self.rod(foot,knot,3,'growth',7)
                    self.rod(knot,head,5,'growth',7)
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

    def bench(self, rect, name, infested=False):
        x, y, w, d = rect
        cx, cy = x + w/2, y + d/2
        for px in (x+5, x+w-5):
            for py in (y+5, y+d-5):
                self.box(px, py, 15, 8, 8, 30, 'shell')
                if infested:
                    self.rod((px,py,2),(cx,py,24),3,'growth',7)
        self.box(cx,cy,31,w,d,6,'rim')
        self.box(cx,cy,11,w-6,d-6,6,'base')
        self.box(cx+w*.21,cy,38,w*.29,d*.55,9,'shell')
        for side in (-1,1):
            self.box(cx+w*.21,cy+side*d*.17,44,w*.27,5,5,'inset')
        for i in range(3):
            py=y+d*(.22+i*.26)
            self.rod((x+w*.12,py,36),(x+w*.41,py,36),1.6,'paper',6)
        self.asset(name)

    def cabinet_wall(self, rect, name, mode):
        x, y, w, d = rect
        cx, cy = x+w/2, y+d/2
        self.box(cx,cy,24,w,d,48,'shell',2)
        for i in range(3):
            py=y+(i+.5)*d/3
            self.box(cx,py,49,w-4,d/3-3,3,'rim')
            self.box(cx,py,51,w*.68,d*.18,2,'inset')
            if mode=='locker':
                self.box(cx,py,53,4,d*.15,4,'paper')
            else:
                for offset in (-.06,0,.06):
                    self.box(cx,py+d*offset,53,w*.39,2,2,'line')
        self.asset(name)
