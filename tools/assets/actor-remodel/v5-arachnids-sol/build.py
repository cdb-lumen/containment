"""Sculpt, bake and pack the Lacuna V5 arachnids. Run from repository root with Blender."""
import argparse
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import time

import bpy
from mathutils import Vector as V

sys.dont_write_bytecode = True

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
ASSETS = ROOT / 'tools/assets'
K11 = ASSETS / 'k11-creatures'
sys.path[:0] = [str(ASSETS/'v5-pbr-kit'), str(K11), str(HERE.parent/'astra'), str(HERE)]

# The original loft recorder and V5 part/atlas code have the same module name.
spec = importlib.util.spec_from_file_location('roster_sculpt', HERE.parent/'astra-roster/sculpt.py')
roster_sculpt = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = roster_sculpt
spec.loader.exec_module(roster_sculpt)

import kit
import sculpt as S
import pbr_baker as B
from anatomy import Skin
from carrier_finish import emphasize_sac_uv, glaze
from high_source import build_high
from brood import matron, pod
from roster import carrier, stalker
from contract import export_creature, make_contract, read_glb, write_glb

FAMILIES = {'basilisk': ('stalker', 1.16, stalker), 'dragoon': ('carrier', 1.24, carrier)}
WORK = HERE / 'work'
REVIEW = HERE / 'review'
PALETTE = dict(B.BRUTE, shell='355b64',shell_hi='517e82',edge='a49b82',
               trim='876744',trim_hi='c5a57a',flesh='50253e',flesh_hi='864468',
               ivory='eddbb3',ivory_root='826c55',glow='ff9a42',glow_hi='ffd783')
MEMBRANES = {
    'basilisk': ('603456','a759c3','d58af4'),
    'dragoon': ('7744a0','a546ed','e794fa'),
    'matron': ('693486','a442dc','e378ff'),
    'brood-pod': ('864c86','ff6d15','ffd271'),
}
# Distances in authoring units (retained leg rigs use game-source scale).
DISTANCE = {'basilisk':(.035,.18,.27),'dragoon':(.18,.95,1.42),
            'matron':(.028,.127,.24),'brood-pod':(.012,.050,.065)}
RELIEF_UNIT = {'basilisk':.56,'dragoon':1.34,'matron':.40,'brood-pod':.135}
ALIAS = {'matron':{'birth':'attack','brace':'bite'}, 'brood-pod':{'open':'brood-hatch'}}


def native_contract(name, work):
    raw=work/'native-unpacked.glb'
    subprocess.run(['node',str(HERE/'bridge-contract.mjs'),name,str(raw)],cwd=ROOT,check=True)
    source=work/'contract.glb'
    make_contract(raw,source)
    doc,bin=read_glb(source)
    doc['asset']['copyright']='Original Lacuna skeleton, pose and surface: MIT (Containment).'
    write_glb(doc,bin,source)
    return source


def sockets(doc, raw, markers):
    """Add bind-space endpoints as children of the exact native joint transforms."""
    from mathutils import Matrix
    from struct import unpack_from
    skin=doc['skins'][0]
    acc=doc['accessors'][skin['inverseBindMatrices']]
    view=doc['bufferViews'][acc['bufferView']]
    offset=view.get('byteOffset',0)+acc.get('byteOffset',0)
    lookup={doc['nodes'][n]['name']:(i,n) for i,n in enumerate(skin['joints'])}
    for name,(point,bone) in markers.items():
        i,n=lookup[bone]
        cols=unpack_from('<16f',raw,offset+64*i)
        inv=Matrix([cols[j:j+4] for j in range(0,16,4)]).transposed()
        doc['nodes'][n].setdefault('children',[]).append(len(doc['nodes']))
        doc['nodes'].append({'name':'socket_'+name,'translation':list(inv@point)})


def build_surfaces(name, work):
    kit.reset_scene()
    if name in FAMILIES:
        family, aspect, build=FAMILIES[name]
        arm=kit.load_contract(name)
        volumes=json.loads((K11/'reference'/f'{name}-volumes.json').read_text())['parts']
        sk=kit.Skeleton(arm,1,volumes)
        skins=[]
        markers={}
        for rank in ('base','elite'):
            m=Skin(sk,rank)
            m.family=family
            build(m)
            skins.append(m.object(f'k11-{family}-{rank}'))
            for key, value in m.sockets.items():
                if key not in markers:
                    markers[key]=value
                elif (markers[key][0]-value[0]).length>.0001 or markers[key][1]!=value[1]:
                    markers[key+'_elite']=value
        # The rig is now sampled into bind-space weights. Do not repeatedly
        # evaluate the imported animation graph during each sculpt-part remesh.
        for obj in list(bpy.data.objects):
            if obj not in skins:
                bpy.data.objects.remove(obj,do_unlink=True)
        return skins,markers,K11/'contracts'/f'{name}.glb',{'k11Family':family,'k11Aspect':aspect}
    source=native_contract(name,work)
    m=Skin()
    if name=='matron':
        matron(m)
        low=m.object('Lacuna carapace')
    else:
        doc,_=read_glb(source)
        # The deck bone retains the Blender-to-glTF rotation. Its children
        # therefore store the original Blender pivot coordinates directly.
        hinges={}
        for n in doc['nodes']:
            if n['name'].startswith('valve_'):
                hinges[n['name']]=V(n['translation'])
        pod(m,hinges)
        low=m.object('Brood pod')
    return [low],{},source,{}


def show_preview(lows, name, revision):
    scene=bpy.context.scene
    scene.render.engine='BLENDER_WORKBENCH'
    scene.display.shading.light='STUDIO'
    scene.display.shading.color_type='VERTEX'
    scene.display.shading.show_cavity=True
    scene.display.shading.cavity_type='BOTH'
    scene.display.shading.background_type='WORLD'
    scene.world=scene.world or bpy.data.worlds.new('preview')
    scene.world.color=(.055,.084,.093)
    scene.view_settings.view_transform='Standard'
    cam=kit.camera()
    views=[('front',(7,-5,4)),('side',(0,-9,1.8)),('top',(.03,-.01,10)),('rear',(-6,5,4))]
    if name not in FAMILIES:
        views=[('front',(4,-7,4)),('side',(7,0,1.8)),('top',(.02,-.01,10)),('rear',(-5,7,5))]
    out=REVIEW/revision/name
    out.mkdir(parents=True,exist_ok=True)
    for low in lows:
        for other in lows: other.hide_render=other != low
        for view,direction in views:
            kit.frame_objects(cam,[low],direction,pad=1.40,depsgraph=False)
            kit.render(out/f'{low.name.lower().replace(" ","-")}-{view}.png',(720,540))



def isolate_transfer():
    """Limit nearest-face UV and finish transfer to the matching sculpt part."""
    transfer=S._transfer_surface_data
    def from_matching_part(low,high):
        if 'Sac' in low.data.uv_layers:
            high.data.uv_layers.new(name='Sac')
        explode=B.Exploder([[low,high]])
        explode(True)
        try:
            transfer(low,high)
        finally:
            explode(False)
    S._transfer_surface_data=from_matching_part


def tune_material(name):
    """Keep the foundation shader, with independent amber eyes and wet sac veins."""
    original=B.zone_material
    _,vein,crest=MEMBRANES[name]
    def material(label,palette,mode):
        mat=original(label,palette,mode)
        if name=='dragoon':
            return glaze(mat,mode)
        if mode!='emissive':
            return mat
        tree=mat.node_tree
        light=next(n for n in tree.nodes if n.bl_idname=='ShaderNodeEmission')
        source=light.inputs['Color'].links[0].from_socket
        zone=next(n for n in tree.nodes if getattr(n,'attribute_name','')=='Zone2')
        split=tree.nodes.new('ShaderNodeSeparateColor')
        tree.links.new(zone.outputs['Color'],split.inputs[0])
        ramp=tree.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].color=B.hexrgb(vein)
        ramp.color_ramp.elements[1].color=B.hexrgb(crest)
        tree.links.new(split.outputs['Blue'],ramp.inputs[0])
        scale=tree.nodes.new('ShaderNodeVectorMath')
        scale.operation='SCALE'
        tree.links.new(ramp.outputs['Color'],scale.inputs[0])
        tree.links.new(split.outputs['Blue'],scale.inputs['Scale'])
        add=tree.nodes.new('ShaderNodeVectorMath')
        add.operation='ADD'
        tree.links.new(source,add.inputs[0])
        tree.links.new(scale.outputs[0],add.inputs[1])
        tree.links.new(add.outputs[0],light.inputs['Color'])
        return mat
    B.zone_material=material
    B.FINISH.update(shell=(.304,0.),flesh=(.72,0.),membrane=(.231,0.),glow=(.27,0.))
    if name in FAMILIES:
        B.FINISH.update(trim=(.28,.92),edge=(.24,0.))



WET_CELLS = {'matron':(2.42,1.58,1)}


def capillary_pass(lows,name,palette,maps_dir,samples):
    """Emit warped capillary cells only on membrane, preserving lantern emission."""
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    B.choose_render_device(scene)
    scene.cycles.samples=min(samples,16)
    scene.render.threads_mode='FIXED'
    scene.render.threads=3
    target=B._image(name+' capillaries',512,(0,0,0,1))
    for low in lows:
        for obj in bpy.context.scene.objects:
            if obj.type=='MESH':
                obj.hide_set(obj!=low)
                obj.hide_render=obj!=low
        bpy.ops.object.select_all(action='DESELECT')
        low.select_set(True)
        bpy.context.view_layer.objects.active=low
        mat=B.zone_material(low.name+'-capillary',palette,'emissive')
        low.data.materials.clear()
        low.data.materials.append(mat)
        tree=mat.node_tree
        nodes=tree.nodes
        texture=nodes.new('ShaderNodeTexImage')
        texture.image=target
        nodes.active=texture
        loft=nodes.new('ShaderNodeUVMap')
        loft.uv_map='Loft'
        mapping=nodes.new('ShaderNodeVectorMath')
        mapping.operation='MULTIPLY'
        mapping.inputs[1].default_value=WET_CELLS[name]
        tree.links.new(loft.outputs[0],mapping.inputs[0])
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=1.89
        noise.inputs['Detail'].default_value=3.0
        tree.links.new(mapping.outputs[0],noise.inputs['Vector'])
        warp=nodes.new('ShaderNodeVectorMath')
        warp.operation='SCALE'
        warp.inputs['Scale'].default_value=.60
        tree.links.new(noise.outputs['Color'],warp.inputs[0])
        flow=nodes.new('ShaderNodeVectorMath')
        flow.operation='ADD'
        tree.links.new(mapping.outputs[0],flow.inputs[0])
        tree.links.new(warp.outputs[0],flow.inputs[1])
        cells=nodes.new('ShaderNodeTexVoronoi')
        cells.feature='DISTANCE_TO_EDGE'
        cells.voronoi_dimensions='2D'
        cells.inputs['Scale'].default_value=1.
        tree.links.new(flow.outputs[0],cells.inputs['Vector'])
        contour=nodes.new('ShaderNodeMapRange')
        contour.interpolation_type='SMOOTHERSTEP'
        contour.inputs['From Min'].default_value=.013
        contour.inputs['From Max'].default_value=.091
        contour.inputs['To Min'].default_value=1.
        contour.inputs['To Max'].default_value=0.
        tree.links.new(cells.outputs['Distance'],contour.inputs['Value'])
        zones=next(n for n in nodes if getattr(n,'attribute_name','')=='Zone2')
        split=nodes.new('ShaderNodeSeparateColor')
        tree.links.new(zones.outputs['Color'],split.inputs[0])
        mask=nodes.new('ShaderNodeMath')
        mask.operation='MULTIPLY'
        tree.links.new(split.outputs['Red'],mask.inputs[0])
        tree.links.new(contour.outputs[0],mask.inputs[1])
        color=nodes.new('ShaderNodeVectorMath')
        color.operation='SCALE'
        color.inputs[0].default_value=B.hexrgb('a455de' if name=='dragoon' else 'ac49dc')[:3]
        tree.links.new(mask.outputs[0],color.inputs['Scale'])
        emit=next(n for n in nodes if n.bl_idname=='ShaderNodeEmission')
        base=emit.inputs['Color'].links[0].from_socket
        add=nodes.new('ShaderNodeVectorMath')
        add.operation='ADD'
        tree.links.new(base,add.inputs[0])
        tree.links.new(color.outputs[0],add.inputs[1])
        tree.links.new(add.outputs[0],emit.inputs['Color'])
        bpy.ops.object.bake(type='EMIT',margin=4,use_clear=False)
    for low in lows:
        low.hide_set(False)
        low.hide_render=False
    return B.write_png(maps_dir/f'{name}-emissive.png', B._soften(B._pixels(target)),srgb=True)


def strip(low, rotate_y_up):
    mesh=low.data
    for name in ('Finish','Loft','Sac'):
        if name in mesh.uv_layers:
            mesh.uv_layers.remove(mesh.uv_layers[name])
    mesh.uv_layers.active=mesh.uv_layers['Atlas']
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    mesh.attributes.remove(mesh.attributes['v5_part'])
    mesh.materials.clear()
    if rotate_y_up:
        # The two original rigs are already in glTF coordinates. Legacy IQE
        # meshes instead use their retained Z-up bind-space convention.
        from mathutils import Matrix
        from math import pi
        mesh.transform(Matrix.Rotation(-pi/2,4,'X'))


def output_paths(name):
    models=ROOT/'public/assets/models'
    if name=='brood-pod':
        p=models.parent/'brood-growth'
        return [p/'brood-pod.glb',p/'brood-pod-ktx.glb']
    return [models/(name+'.glb')]+([] if name=='matron' else [models/'plain'/(name+'.glb')])


def pack(raw,name,work):
    B.pack_actor_glb(raw,name,stage=work/'stage')
    report={}
    for path in output_paths(name):
        d,bin=read_glb(path)
        # write_glb is for a single buffer. Packed scenes include the EXT
        # fallback buffer declaration, so reserialize only the JSON chunk.
        if name in ALIAS:
            for alias,native in ALIAS[name].items():
                action=next(a for a in d['animations'] if a['name']==native)
                d['animations'].append({**action,'name':alias,'extras':{'sameTakeAs':native}})
            rewrite_json_only(d,path)
        report[str(path.relative_to(ROOT))]={
            'bytes':path.stat().st_size,
            'tris':{mm['name']:sum(d['accessors'][p['indices']]['count']//3 for p in mm['primitives']) for mm in d['meshes']},
        }
    return report



def finish_pod_tip(doc,binary):
    """Make the forward claw's packed support exactly 0.546875 metres."""
    from struct import iter_unpack,pack_into

    pos=doc['meshes'][0]['primitives'][0]['attributes']['POSITION']
    acc=doc['accessors'][pos]
    view=doc['bufferViews'][acc['bufferView']]
    start=view.get('byteOffset',0)+acc.get('byteOffset',0)
    payload=bytearray(binary)
    points=list(iter_unpack('<3f',payload[start:start+12*acc['count']]))
    p=max((v for v in points if abs(v[0])<.001),key=lambda q:q[2])
    if not .5468 < p[2] <= .546875:
        raise ValueError(f'Unexpected Pod forward support {p}')
    for i,point in enumerate(points):
        if point==p:
            pack_into('<3f',payload,start+12*i,0.,point[1],.546875)
    acc['max'][2]=.546875
    return payload


def rewrite_json_only(doc,path):
    import struct
    raw=path.read_bytes()
    length=struct.unpack_from('<I',raw,12)[0]
    tail=raw[20+length:]
    data=json.dumps(doc,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    path.write_bytes(struct.pack('<4sIIII',b'glTF',2,20+len(data)+len(tail),len(data),0x4e4f534a)+data+tail)


def tri(obj):
    return sum(len(p.vertices)-2 for p in obj.data.polygons)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('actor',choices=(*FAMILIES,'matron','brood-pod'))
    parser.add_argument('--preview',metavar='PASS')
    parser.add_argument('--samples',type=int,default=24)
    parser.add_argument('--target-tris',type=int)
    cage_args=parser.add_mutually_exclusive_group()
    cage_args.add_argument('--save-cage',action='store_true',help='Save temporary low + high surfaces for finish iteration')
    cage_args.add_argument('--reuse-cage',action='store_true',help='Bake the last temporary low + high surfaces again')
    parser.add_argument('--refresh-emission',action='store_true',
                        help='Reuse this actor’s baked atlas for a capillary/emission-only pass')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    started=time.monotonic()
    name=args.actor
    out=WORK/name
    out.mkdir(parents=True,exist_ok=True)
    lows,markers,source,extras=build_surfaces(name,out)
    counts={low.name:tri(low) for low in lows}
    print('V5 low triangles',counts,flush=True)
    if args.preview:
        show_preview(lows,name,args.preview)
        return
    relief={zone:(file,mult,amp*RELIEF_UNIT[name],micro*RELIEF_UNIT[name])
            for zone,(file,mult,amp,micro) in S.DEFAULT_RELIEF.items()}
    target=args.target_tris or (142_000 if name=='brood-pod' else 231_000)
    if args.refresh_emission and name not in WET_CELLS:
        parser.error('--refresh-emission requires matron')
    isolate_transfer()
    if name=='basilisk':
        relief['flesh']=('sinew-muscle',1.22,.014,.0008)
    if name=='dragoon':
        relief['membrane']=('biomembrane-veins',1.17,.053,.0010)
    checkpoint=out/'bake-cage.blend'
    if args.reuse_cage:
        names=[o.name for o in lows]
        bpy.ops.wm.open_mainfile(filepath=str(checkpoint))
        lows=[bpy.data.objects[n] for n in names]
        highs=[bpy.data.objects[n+'-high'] for n in names]
    else:
        highs=[] if args.refresh_emission else [
            build_high(low,target_tris=target,relief_table=relief,seed=1729+i) for i,low in enumerate(lows)]
        if name=='brood-pod':
            # Split the thin leaf faces from their lining to avoid tangent pinching.
            S.atlas_uv(lows,margin=.0045,method='smart')
        else:
            S.atlas_uv(lows,margin=.0045)
        if name=='dragoon':
            emphasize_sac_uv(lows)
        if args.save_cage:
            bpy.ops.wm.save_as_mainfile(filepath=str(checkpoint),compress=True)
    tune_material(name)
    base,_,_=MEMBRANES[name]
    palette=dict(PALETTE,membrane=base)
    if name=='basilisk':
        palette.update(glow='ff6c14',glow_hi='ffb22a',ivory='e6cda0',ivory_root='786047',
                       flesh='290c21',flesh_hi='682743',trim='92633b',trim_hi='d8aa71')
    elif name=='dragoon':
        palette.update(trim='966331',trim_hi='d9a465',edge='ac9170',shell='304f59',shell_hi='517881')
    cage,ray,ao=DISTANCE[name]
    formats={'orm':'png','emissive':'png'}
    if name=='dragoon':
        formats.update(basecolor=('jpeg',86),normal=('jpeg',84))
    maps=out/'maps'
    if args.refresh_emission:
        old_high=json.loads((out/'metrics.json').read_text())['sculpt']
        paths={kind: maps/f'{name}-{kind}.{ext}' for kind,ext in
               [('basecolor','jpg'),('normal','jpg'),('orm','png'),('emissive','png')]}
    else:
        paths=B.bake_pbr([(low,high,palette) for low,high in zip(lows,highs)],maps,name=name,
            samples=args.samples,cage=cage,ray=ray,contact_distance=ao,formats=formats)
    if name in WET_CELLS:
        paths['emissive']=capillary_pass(lows,name,palette,maps,args.samples)
    for low in lows:
        strip(low,name not in FAMILIES)
    raw=out/(name+'-raw.glb')
    export_creature(lows,raw,B.gltf_material(f'V5 {name} carapace and sinew',
        emissive_strength={'basilisk':1.48,'dragoon':1.65,'matron':2.22,'brood-pod':2.28}[name],normal_scale=.82),
        B.map_order(paths),source,{**extras,'authoredActorFinish':True})
    d,bin=read_glb(raw)
    sockets(d,bin,markers)
    d['asset']['generator']='Containment V5 Arachnids / OpenVDB and Cycles'
    d['asset']['copyright']=('Original geometry and textures: MIT. Retained Unvanquished skeleton and legacy motion: CC BY-SA.'
                           if name in FAMILIES else 'Original Lacuna geometry, textures, rig and animation: MIT.')
    if name=='brood-pod':
        d['asset'].setdefault('extras',{})['nativeRadiusMetres']=.546875
        bin=finish_pod_tip(d,bin)
    write_glb(d,bin,raw)
    metrics={'full':counts,'sculpt':old_high if args.refresh_emission else {o.name:tri(o) for o in highs},'packed':pack(raw,name,out),
             'elapsedSeconds':round(time.monotonic()-started)}
    (out/'metrics.json').write_text(json.dumps(metrics,indent=2)+'\n')
    print('V5 final',json.dumps(metrics),flush=True)


if __name__=='__main__':
    main()
