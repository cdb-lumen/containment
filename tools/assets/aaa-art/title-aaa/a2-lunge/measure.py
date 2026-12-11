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
    # Project actual geometry in bulk. This includes the equipment behind the shield.
    import numpy as np
    graph=bpy.context.evaluated_depsgraph_get()
    projection=np.asarray(cam.calc_matrix_camera(graph,x=scene.render.resolution_x,
        y=scene.render.resolution_y)) @ np.asarray(cam.matrix_world.inverted())
    for o in scene.objects:
        if o.type!='MESH' or o.hide_render or not o.visible_camera:
            continue
        if o.name.startswith('Frozen k11-stalker-base'):
            key='stalker'
        elif o.get('plate')=='hero':
            key='upperMarine'
        else:
            continue
        obj=o.evaluated_get(graph)
        pts=np.empty(len(obj.data.vertices)*3,dtype=np.float32)
        obj.data.vertices.foreach_get('co',pts)
        pts=pts.reshape(-1,3)
        mw=np.asarray(obj.matrix_world)
        world=pts @ mw[:3,:3].T + mw[:3,3]
        if key=='upperMarine':
            world=world[world[:,2]>1.55]
        if not len(world): continue
        ndc=world @ projection[:,:3].T + projection[:,3]
        xy=ndc[:,:2]/ndc[:,3,None]
        uv=xy*np.array([.5,-.5])+.5
        rect=[*uv.min(axis=0),*uv.max(axis=0)]
        if key in bound:
            box=bound[key]
            rect=[min(box[0],rect[0]),min(box[1],rect[1]),
                  max(box[2],rect[2]),max(box[3],rect[3])]
        bound[key]=rect
    (work/'cast-bounds.json').write_text(json.dumps(bound,indent=2))
