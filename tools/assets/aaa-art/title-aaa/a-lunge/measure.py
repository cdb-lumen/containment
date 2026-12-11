"""Projected size of the original heavy rig's jaw, head and two attacking limbs."""
import json
from bpy_extras.object_utils import world_to_camera_view
from studio import *

def record(scene,cam,work):
    src=next(o for o in scene.objects if o.name=='k11-brute-base')
    frozen=next(o for o in scene.objects if o.name.startswith('Frozen k11-brute-base'))
    bpy.context.view_layer.update()
    bound={}
    names={g.index:g.name for g in src.vertex_groups}
    for v in src.data.vertices:
        if not v.groups:continue
        role=names[max(v.groups,key=lambda g:g.weight).group]
        if role not in ('jaw','head','shoulder.l','shoulder.r','forearm.l','forearm.r','claw.l','claw.r'):continue
        p=world_to_camera_view(scene,cam,frozen.matrix_world @ frozen.data.vertices[v.index].co)
        box=bound.setdefault(role,[1,1,0,0])
        box[0],box[1]=min(box[0],p.x),min(box[1],1-p.y)
        box[2],box[3]=max(box[2],p.x),max(box[3],1-p.y)
    (work/'cast-bounds.json').write_text(json.dumps(bound,indent=2))
