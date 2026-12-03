"""Build one original skin family with the unmodified K11 inverse binds and takes."""
from pathlib import Path
import importlib
import json
import struct
import sys
import tempfile
import bpy
from mathutils import Matrix, Vector

HERE=Path(__file__).resolve().parent
K11=HERE.parent.parent/'k11-creatures'
sys.path[:0]=[str(HERE),str(K11)]
from sculpt import Animal
import kit
from contract import read_glb, write_glb, export_creature

FAMILIES={'crawler':('dretch',1.10),'stalker':('basilisk',1.16),'spitter':('marauder',1.28),
          'carrier':('dragoon',1.24),'brute':('tyrant',1.55),'warden':('tyrant',1.55)}


def finish_images(directory):
    # Linear data map and sRGB light map; UV samples at texel centres.
    out=[]
    for name,pixels,space in [
            ('polish',[(1,.31,.26),(1,.50,.035),(1,.37,.11),(1,.21,.09)],'Non-Color'),
            ('photophores',[(0,0,0)]*3+[(1,.34,.025)],'sRGB')]:
        image=bpy.data.images.new(name,4,1,alpha=False)
        image.colorspace_settings.name=space
        image.pixels[:]=[v for rgb in pixels for v in (*rgb,1)]
        dest=directory/(name+'.png')
        image.filepath_raw=str(dest)
        image.file_format='PNG'
        image.save()
        out.append(dest)
    return out


def sockets(doc, raw, markers):
    """A marker at the bind-space tip becomes a child in its joint's local frame."""
    skin=doc['skins'][0]
    acc=doc['accessors'][skin['inverseBindMatrices']]
    view=doc['bufferViews'][acc['bufferView']]
    offset=view.get('byteOffset',0)+acc.get('byteOffset',0)
    lookup={doc['nodes'][node]['name']:(idx,node) for idx,node in enumerate(skin['joints'])}
    for name,(point,bone) in markers.items():
        idx,node=lookup[bone]
        values=struct.unpack_from('<16f',raw,offset+64*idx)
        inv=Matrix([values[i:i+4] for i in range(0,16,4)]).transposed()
        local=inv @ Vector(point)
        doc['nodes'][node].setdefault('children',[]).append(len(doc['nodes']))
        doc['nodes'].append({'name':'socket_'+name,'translation':list(local)})


def build(family, include_warden=False):
    if include_warden and family!='brute':
        raise ValueError('--with-warden requires the brute family')
    asset,aspect=FAMILIES[family]
    kit.reset_scene()
    arm=kit.load_contract(asset)
    volumes=json.loads((K11/'reference'/f'{asset}-volumes.json').read_text())['parts']
    sk=kit.Skeleton(arm,1,volumes)
    meshes=[]
    markers={}
    ranks=['boss'] if family=='warden' else ['base','elite']
    if family=='brute' and include_warden:
        ranks.append('boss')
    for rank in ranks:
        skin=Animal(sk,rank)
        skin.family=family
        artist='warden' if rank=='boss' else family
        importlib.import_module(artist).sculpt(skin)
        name='brute' if family=='warden' else family
        obj=skin.object(f'k11-{name}-{rank}')
        if rank=='boss':
            obj['k11RankScale']=2.3
        if any(skin.region):
            region=obj.data.attributes.new('k11_region','FLOAT2','POINT')
            region.data.foreach_set('vector',[v for val in skin.region for v in (val,0)])
        for key,val in skin.sockets.items():
            if rank=='boss' and key in markers:
                markers[key+'_warden']=val
            elif key not in markers or rank!='elite':
                markers[key]=val
            elif (markers[key][0]-val[0]).length>.0001 or markers[key][1]!=val[1]:
                markers[key+'_elite']=val
        meshes.append(obj)
    mat={'name':'Lacuna ceramic, flexion, ivory and amber','extras':{'authoredActorFinish':True},
         'pbrMetallicRoughness':{'metallicRoughnessTexture':{'index':0}},
         'emissiveTexture':{'index':1},'emissiveFactor':[1,1,1]}
    output=(HERE.parents[3]/'artifacts/nextgen/astra-roster/tyrant.glb' if include_warden else HERE/(family+'.glb'))
    with tempfile.TemporaryDirectory() as tmp:
        export_creature(meshes,output,mat,finish_images(Path(tmp)),K11/'contracts'/(asset+'.glb'),
                        {'k11Aspect':aspect,'k11Family':name,'authoredActorFinish':True})
    doc,raw=read_glb(output)
    sockets(doc,raw,markers)
    doc['samplers'][0].update(magFilter=9728,minFilter=9728)
    doc['asset']['generator']='Containment / Lacuna brood / Blender'
    doc['asset']['copyright']='Original Lacuna geometry and finish MIT. Retained Unvanquished skeleton and legacy motion CC BY-SA. See public/asset-credits.html.'
    write_glb(doc,raw,output)

if __name__=='__main__':
    build(sys.argv[sys.argv.index('--')+1], '--with-warden' in sys.argv)
