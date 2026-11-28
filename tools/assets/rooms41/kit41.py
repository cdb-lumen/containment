"""Project-space modelling tools for the DRESS41 Blender generators."""
from pathlib import Path
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "rooms40"))
from kit import Kit
import bpy

class RoomKit(Kit):
    def save(self):
        asset_path = Path(__file__).resolve().parents[3] / "public" / "assets" / "rooms41"
        asset_path.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(asset_path / (self.room + ".glb")),
            export_format="GLB", export_apply=True, export_vertex_color="ACTIVE")

    def base(self, x, y, w, d, color="shell", height=18):
        self.box(x,y,height/2,w-2,d-2,height,color,min(2,w/9,d/9))
        self.box(x,y,3,w-1,d-1,6,"dark",1)

    def panel(self, x, y, z, w, d):
        self.box(x,y,z,w,d,3,"dark")
        self.box(x,y,z+1.7,w*.82,d*.68,.5,"signal",0)
        for n in (-1,0,1):
            self.box(x+n*w*.20,y,z+2,w*.075,d*.37,.2,"dark",0)
