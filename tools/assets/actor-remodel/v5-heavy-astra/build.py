"""Rebuild with K11_THREADS=3 blender -b -t 3 -P <this file> -- [--preview]. MIT."""
import importlib.util
import numpy as np
from pathlib import Path
import sys
import tempfile
import subprocess

import bpy
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
KIT = ROOT / 'tools/assets/v5-pbr-kit'
sys.path.insert(0, str(HERE))
import heavy
import finish

spec = importlib.util.spec_from_file_location('v5_foundation', KIT / 'proof_brute.py')
foundation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(foundation)
S, B = foundation.S, foundation.B
K11 = foundation.K11
PALETTES = {
    'base': {**B.BRUTE, 'shell':'284f51', 'shell_hi':'486e69', 'edge':'748783',
             'flesh':'452e47', 'flesh_hi':'855771', 'glow':'e78621'},
    'elite': {**B.BRUTE, 'shell':'661d2b', 'shell_hi':'a13c45', 'edge':'ab7767',
              'trim':'a66a32', 'trim_hi':'ddad63','flesh':'48283e','flesh_hi':'84536a','glow':'eb801c'},
    'boss': {**B.BRUTE, 'shell':'29484a','shell_hi':'3f6260','edge':'6f746a','flesh':'422c42',
             'flesh_hi':'775568','ivory':'eee0c2','ivory_root':'9b8c76','glow':'f84a08','glow_hi':'ff961d'},
}


def ranks():
    foundation.kit.reset_scene()
    arm = foundation.kit.load_contract('tyrant')
    sk = foundation.kit.Skeleton(arm, 1)
    lows, markers, accents, limbs = [], {}, [], {}
    for rank in ('base','elite','boss'):
        m = foundation.Heavy(sk,rank)
        heavy.sculpt(m,S)
        if rank=='base':
            limbs={side:{k:list(limb[k]) for k in ('shoulder','elbow','wrist')} for side,limb in m.forelimbs.items()}
        obj = m.object('k11-brute-'+rank)
        if rank=='boss':
            obj['k11RankScale']=2.3
            region=obj.data.attributes.new('k11_region','FLOAT2','POINT')
            region.data.foreach_set('vector',[c for mask in m.region for c in (mask,0)])
        for name,marker in m.sockets.items():
            if rank=='base' or rank=='boss':
                markers['attack_warden' if name=='attack' and rank=='boss' else name]=marker
        lows.append(obj)
        accents.append(dict(slate_cuff=m.slate_cuff,club_parts=m.club_parts,dorsal_embers=m.dorsal_embers))
    arm.hide_render=True
    return lows,markers,accents,limbs


def transfer_separate(low,high):
    # Nearest-face colour and UV transfer must not cross from bone into the
    # muscle underneath it. Match parts in isolated cells before displacement.
    src,dst=low.data,high.data
    src.calc_loop_triangles()
    faces=np.array([list(t.vertices) for t in src.loop_triangles])
    corners=np.array([list(t.loops) for t in src.loop_triangles])
    ids=np.array([v.value for v in src.attributes['v5_part'].data])
    tri_part=ids[[t.polygon_index for t in src.loop_triangles]]
    low_pos=np.array([list(v.co) for v in src.vertices])
    high_pos=np.empty((len(dst.vertices),3),np.float32)
    dst.vertices.foreach_get('co',high_pos.ravel())
    part=B._vertex_parts(high)
    tri=np.empty(len(high_pos),np.int32)
    near=np.empty_like(high_pos)
    for k in np.unique(part):
        group=np.flatnonzero(tri_part==k)
        vertex_ids,local_faces=np.unique(faces[group],return_inverse=True)
        tree=BVHTree.FromPolygons(low_pos[vertex_ids].tolist(),local_faces.reshape(-1,3).tolist(),all_triangles=True)
        for i in np.flatnonzero(part==k):
            point,_,index,_=tree.find_nearest(high_pos[i])
            tri[i]=group[index]
            near[i]=point
    a,b,c=low_pos[faces[tri]].transpose(1,0,2)
    u,v,d=b-a,c-a,near-a
    dot=lambda a,b: np.einsum('ij,ij->i',a,b)
    uu,vv,uv=dot(u,u),dot(v,v),dot(u,v)
    inv=1/np.maximum(uu*vv-uv*uv,1e-16)
    x=(vv*dot(d,u)-uv*dot(d,v))*inv
    y=(uu*dot(d,v)-uv*dot(d,u))*inv
    bary=np.stack([1-x-y,x,y],axis=1)
    def interpolate(values,indices):
        return np.einsum('ijk,ij->ik',values[indices],bary).astype(np.float32)
    for name in ('Patina','Zone','Zone2'):
        col=S._point_colors(src,name)
        attr=dst.color_attributes.new(name=name,type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',interpolate(col,faces[tri]).ravel())
    uv=np.empty((len(src.loops),2),np.float32)
    src.uv_layers['Loft'].data.foreach_get('uv',uv.ravel())
    vi=np.empty(len(dst.loops),np.int32)
    dst.loops.foreach_get('vertex_index',vi)
    dst.uv_layers.new(name='Loft').data.foreach_set('uv',interpolate(uv,corners[tri])[vi].ravel())


S._transfer_surface_data=transfer_separate


def build(work):
    lows, markers, accents, limbs = ranks()
    if '--preview' in sys.argv:
        foundation.preview(lows, HERE/'preview')
        return
    highs=[S.build_high(low,target_tris=410000,seed=i) for i,low in enumerate(lows)]
    for high,accent in zip(highs,accents):
        finish.pigment(high,S,B._vertex_parts(high),**accent)
    B.zone_material=finish.tint_shader(B.zone_material)
    # The low skins contain many occluded caps. A tight atlas plus extra surface
    # area for each brow, shoulder and forearm keeps their fibre work legible.
    S.atlas_uv(lows,margin=.0021)
    for low in lows:
        uv=low.data.uv_layers['Atlas']
        coords=np.empty((len(low.data.loops),2),np.float32)
        uv.data.foreach_get('uv',coords.ravel())
        parts=np.array([p.value for p in low.data.attributes['v5_part'].data])
        loop_parts=np.repeat(parts,[p.loop_total for p in low.data.polygons])
        vertex_parts=B._vertex_parts(low)
        for part in np.unique(parts):
            vertex=low.data.vertices[int(np.flatnonzero(vertex_parts==part)[0])]
            bone=low.vertex_groups[max(vertex.groups,key=lambda g:g.weight).group].name
            # Forearm and claw parts were shoulder-skinned when this atlas was tuned.
            arm_part=any(k in bone for k in ('shoulder','forearm','claw'))
            factor=1.36 if bone=='head' else 1.15 if arm_part else .80 if bone in ('tail','chest') else 1
            rows=loop_parts==part
            center=coords[rows].mean(axis=0)
            coords[rows]=center+(coords[rows]-center)*factor
        uv.data.foreach_set('uv',coords.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0021,margin_method='FRACTION',shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    B.FINISH.update(shell=(.30,.025),flesh=(.72,0))
    paths=finish.bake(lows,highs,PALETTES,B,work)
    # ORM encodes correlated scalar data. A 256-entry RGB palette preserves
    # distinct metallic and organic finishes while leaving room for the skins.
    compact=work/'heavy-finish.png'
    subprocess.run(['node','-e',"require('sharp')(process.argv[1]).png({palette:true,colours:256,dither:0}).toFile(process.argv[2])",
                    str(paths['orm']),str(compact)],cwd=ROOT,check=True)
    paths['orm']=compact
    for o in highs:
        bpy.data.objects.remove(o)
    for o in lows:
        foundation.strip_for_export(o)
    raw=work/'heavy.glb'
    foundation.export_creature(lows,raw,B.gltf_material('Fault-crown, bronze, sinew and chitin',emissive_strength=2.1,normal_scale=.72),
                               B.map_order(paths),K11/'contracts/tyrant.glb',
                               {'k11Aspect':1.55,'k11Family':'brute','authoredActorFinish':True})
    doc,data=foundation.read_glb(raw)
    foundation.sockets(doc,data,markers)
    doc['asset']['generator']='Containment / Wave 2A / Astra heavy castes'
    doc['asset']['copyright']='Original heavy caste sculpture and materials MIT. Retained Unvanquished skeleton and legacy motion CC BY-SA. See public/asset-credits.html.'
    foundation.write_glb(doc,data,raw)
    rig(raw,raw,limbs,work)
    print(B.pack_actor_glb(raw,'brute',stage=work/'stage'),flush=True)


def rig(source,outputs,limbs,work,weights=None,pack=False):
    """Move pad sockets to the claw and publish pivots without changing the bind."""
    import json
    path=Path(work)/'forelimbs.json'
    path.write_text(json.dumps(limbs))
    command=['node',str(HERE/'rig.mjs'),f'--input={source}',f'--limbs={path}',
             '--output='+','.join(str(o) for o in ([outputs] if isinstance(outputs,(str,Path)) else outputs))]
    if weights: command.append(f'--weights={weights}')
    if pack: command.append('--pack')
    subprocess.run(command,cwd=ROOT,check=True)


if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=HERE,prefix='.bake-') as work:
        build(Path(work))
