"""Rebuild V5 Crawler and Spitter material atlases and meshopt GLBs. MIT."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import struct
import time

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
K11 = ROOT / 'tools/assets/k11-creatures'
PBR = ROOT / 'tools/assets/v5-pbr-kit'
sys.path[:0] = [str(HERE), str(ROOT / 'tools/assets/actor-remodel/astra-roster'), str(K11)]

import anatomy
import finish
import kit
from contract import export_creature, read_glb, write_glb


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, PBR / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


S = load('v5_sculpt', 'sculpt.py')
B = load('v5_baker', 'pbr_baker.py')
Brood = anatomy.make_artist(S)

ASSETS = {'dretch': ('crawler', 1.10, 290_000, .80), 'marauder': ('spitter', 1.0, 280_000, .76)}
PALETTES = {
    'crawler-base': dict(B.BRUTE, shell='1e474c', shell_hi='3a7170', edge='847562',
                        trim='916444', trim_hi='d4a674', flesh='4b2540', flesh_hi='7c4761',
                        ivory='dcc393', ivory_root='987454', glow='ff7011', glow_hi='ffc358'),
    'crawler-elite': dict(B.BRUTE, shell='254653', shell_hi='416e7a', edge='ac9c73',
                         trim='a37a43', trim_hi='e0b577', flesh='532741', flesh_hi='803f60',
                         ivory='e4cda0', ivory_root='886649', glow='ff581c', glow_hi='ffac3a'),
    'spitter-base': dict(B.BRUTE, shell='233d46', shell_hi='497173', edge='8a896a',
                        trim='8c653e', trim_hi='caa571', flesh='49263f', flesh_hi='75425b',
                        membrane='507f35', ivory='e9d3a6', glow='ffa829', glow_hi='ffd25e'),
    'spitter-elite': dict(B.BRUTE, shell='25443e', shell_hi='4e7570', edge='9f946d',
                         trim='9e7746', trim_hi='e1b273', flesh='502943', flesh_hi='84415e',
                         membrane='528530', ivory='f1dcb4', glow='ffa226', glow_hi='ffd46b'),
}
BASE_ZONE_MATERIAL = B.zone_material
BASE_DEVICE = B.choose_render_device


def metal(scene):
    if BASE_DEVICE(scene) != 'METAL':
        raise RuntimeError('Metal Cycles is required for the V5 Swarm bakes')
    return 'METAL'


def swarm_material(name, palette, mode):
    return finish.material(B, BASE_ZONE_MATERIAL, name, palette, mode)


def tris(obj):
    return sum(len(p.vertices)-2 for p in obj.data.polygons)


def skin_pair(asset):
    family, _, target, low_ratio = ASSETS[asset]
    kit.reset_scene()
    arm = kit.load_contract(asset)
    volumes = json.loads((K11/'reference'/f'{asset}-volumes.json').read_text())['parts']
    sk = kit.Skeleton(arm, 1, volumes)
    lows, highs = [], []
    for i, rank in enumerate(('base', 'elite')):
        artist = Brood(sk, rank)
        artist.resolution = .84 if family=='crawler' else .79
        getattr(anatomy, family)(artist)
        low = artist.object(f'k11-{family}-{rank}')
        low['v5FinishParts'] = json.dumps(artist.finish_parts)
        reg = low.data.attributes.new('k11_region', 'FLOAT2', 'POINT')
        reg.data.foreach_set('vector', [x for t in artist.region for x in (t,0.)])
        relief = dict(S.DEFAULT_RELIEF)
        if family=='crawler':
            relief = {k:(f,m*3,amp*.23,micro*.15) for k,(f,m,amp,micro) in relief.items()}
            relief['shell'] = ('chitin-carapace', 1.65, .00070, .00012)
            relief['trim'] = (None, 1.0, 0., .00011)
        else:
            relief['membrane'] = ('biomembrane-veins', .78, .008, .0008)
        high = S.build_high(low, target_tris=target, relief_table=relief, seed=i)
        count = tris(high)
        if not 250_000 <= count <= 450_000:
            # Remesh density is shape-dependent. Correct once using observed
            # density rather than decimating the high source to fake the budget.
            bpy.data.objects.remove(high, do_unlink=True)
            adjusted = int(target * 330_000 / count)
            high = S.build_high(low, target_tris=adjusted, relief_table=relief, seed=i)
        if not 250_000 <= tris(high) <= 450_000:
            raise RuntimeError(f'{high.name}: {tris(high)} tris outside the authored source budget')
        lows.append(low)
        highs.append(high)
    S.atlas_uv(lows, margin=.003)
    for low in lows:
        bpy.context.view_layer.objects.active = low
        S.decimate_clean(low, low_ratio, weighted=False)
    return lows, highs


def add_sockets(doc, binary, asset):
    sockets = json.loads((HERE/'sockets.json').read_text())[asset]
    nodes = doc['nodes']
    joint = {n['name']:n for n in nodes}
    if asset == 'marauder':
        sockets['socket_mouth'] = sockets['socket_attack']
    else:
        skin = doc['skins'][0]
        index = skin['joints'].index(nodes.index(joint['chest']))
        acc = doc['accessors'][skin['inverseBindMatrices']]
        view = doc['bufferViews'][acc['bufferView']]
        offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0) + index*64
        inv = Matrix([struct.unpack_from('<4f', binary, offset+i*16) for i in range(4)]).transposed()
        sockets['socket_mouth'] = {'joint': 'chest', 'translation': list(inv @ Vector((.59, 0, .443)))}
    for name, spec in sockets.items():
        joint[spec['joint']].setdefault('children', []).append(len(nodes))
        payload = {'name': name, 'translation': spec['translation']}
        if asset=='marauder' and name=='socket_attack':
            payload['extras'] = {'opusSocket': True}
        nodes.append(payload)


def build(asset, args):
    family, aspect, _, _ = ASSETS[asset]
    started=time.monotonic()
    work = Path(args.work).resolve() / asset
    work.mkdir(parents=True, exist_ok=True)
    names = [f'k11-{family}-{r}' for r in ('base','elite')]
    slot = work / 'source.blend'
    if args.resume:
        bpy.ops.wm.open_mainfile(filepath=str(slot))
        lows = [bpy.data.objects[n] for n in names]
        highs = [bpy.data.objects[n+'-high'] for n in names]
    else:
        lows, highs = skin_pair(asset)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(slot),compress=True)
    metrics = {low.name: {'openvdbTriangles':tris(high), 'fullTriangles':tris(low)}
               for low,high in zip(lows,highs)}
    print(json.dumps(metrics),flush=True)
    B.zone_material, B.choose_render_device = swarm_material, metal
    os.environ['V5_THREADS'] = '3'
    for low, high in zip(lows, highs):
        if family=='spitter':
            finish.extend_spitter_talons(low, high, B)
        finish.tagged_surface(low, high, S, B, family=='crawler')
    paths = B.bake_pbr([(l,h,PALETTES[l.name[4:]]) for l,h in zip(lows,highs)], work/'maps', name=family,
                       samples=16 if args.draft else 32, sizes={'basecolor':512,'normal':512,'orm':256,'emissive':256} if args.draft else None,
                       cage=.031 if family=='crawler' else .095, ray=.090 if family=='crawler' else .26,
                       contact_distance=.42 if family=='crawler' else .7)
    for low in lows:
        mesh=low.data
        mesh.uv_layers.active = mesh.uv_layers['Atlas']
        for name in ('Finish','Loft'):
            mesh.uv_layers.remove(mesh.uv_layers[name])
        for attr in list(mesh.color_attributes):
            mesh.color_attributes.remove(attr)
        mesh.attributes.remove(mesh.attributes['v5_part'])
        mesh.materials.clear()
    material = B.gltf_material('V5 '+family, emissive_strength=2.45 if family=='crawler' else 1.82,
                               normal_scale=.57 if family=='crawler' else .70)
    material['occlusionTexture']['texCoord'] = 1
    raw = work/f'{asset}-raw.glb'
    export_creature(lows,raw,material,B.map_order(paths),K11/'contracts'/f'{asset}.glb',
                    {'k11Aspect':aspect,'k11Family':family,'authoredActorFinish':True})
    doc,binary = read_glb(raw)
    add_sockets(doc,binary,asset)
    doc['asset']['generator']='Containment / V5 Swarm / Blender OpenVDB and Metal Cycles'
    doc['asset']['copyright']='Original V5 geometry and finish MIT. Retained Unvanquished skeleton and legacy motion CC BY-SA. See public/asset-credits.html.'
    write_glb(doc,binary,raw)
    sizes=B.pack_actor_glb(raw,asset,stage=work/'stage')
    limit = 3_000_000 if asset=='marauder' else 2_621_440
    if len(sizes)!=2 or max(sizes.values())>limit:
        raise RuntimeError(f'Packed {asset} exceeds the {limit}-byte limit: {sizes}')
    shipped,_=read_glb(ROOT/f'public/assets/models/{asset}.glb')
    for mesh in shipped['meshes']:
        if mesh['name'].endswith('__lod_low'):
            metrics[mesh['name'].removesuffix('__lod_low')]['lodTriangles']=sum(
                shipped['accessors'][p['indices']]['count']//3 for p in mesh['primitives'])
    (work/'metrics.json').write_text(json.dumps({'cyclesDevice':'METAL','skins':metrics,'packedBytes':sizes,
                                                'bakeSeconds':round(time.monotonic()-started)},indent=2)+'\n')
    print((work/'metrics.json').read_text(),flush=True)


def main():
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('asset', choices=(*ASSETS,'all'))
    parser.add_argument('--work', default=os.environ.get('V5_SWARM_WORK','/tmp/containment-v5-swarm-sol'))
    parser.add_argument('--draft',action='store_true',help='Bake half-scale review maps')
    parser.add_argument('--resume',action='store_true',help='Reuse the selected work directory’s prepared .blend')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    for asset in ASSETS if args.asset=='all' else [args.asset]:
        build(asset,args)


if __name__=='__main__':
    main()
