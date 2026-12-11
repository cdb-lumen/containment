"""Cycles illustration renderer; the shot list owns composition and output specifications."""
import argparse
import json
import sys
import time
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio import *
from cast import hero, creature, broken_lock
from products import weapon, medkit

args=argparse.ArgumentParser()
args.add_argument('images',nargs='+')
args.add_argument('--pass',dest='quality',choices=('rough','review','final'),default='review')
args.add_argument('--book',type=Path,default=HERE/'shots.json')
cli=args.parse_args(sys.argv[sys.argv.index('--')+1:])
book=json.loads(cli.book.read_text())
for name in book if cli.images==['all'] else cli.images:
    spec=book[name]
    w,h=spec['size']
    scale={'rough':min(640/w,1),'review':min(960/w,1),'final':spec.get('ss',1.25)}[cli.quality]
    samples={'rough':8,'review':24,'final':spec.get('samples',48)}[cli.quality]
    start=time.monotonic()
    scene=init(spec,round(w*scale),round(h*scale),samples)
    stage=spec['stage']
    cam=camera(scene,spec['camera'])
    bpy.context.view_layer.update()
    if stage=='breach': broken_lock()
    if stage=='object' and spec.get('bench'):
        from products import bench
        bench(spec['bench'])
    for asset in spec.get('objects',[]): cast_asset(asset)
    if stage=='object' and spec.get('product'):
        from service_casts import build_service
        build_service(spec['product'])
    if stage=='medical': medkit(bool(spec.get('product')))
    if stage=='armoury': weapon(spec.get('product'),spec.get('portSide',False))
    if spec.get('product'):
        if stage in ('object','medical'):
            from product_scenery import service_bay
            service_bay()
        from press import prepare_print
        prepare_print(stage)
    for desc in spec.get('brood',[]):
        before=set(bpy.data.objects)
        group=creature(desc)
        if 'eye' in desc:
            bpy.context.view_layer.update()
            objects=[o for o in set(bpy.data.objects)-before if o.type in ('MESH','CURVE') and not o.hide_render]
            place_eye(scene,cam,objects,group['eye'],desc['loc'],desc['eye'])
    if 'hero' in spec: hero(spec['hero'])
    if 'fit' in spec['camera']:
        predicate=(lambda o:o.name.startswith(('Case |','Handle |','Latch |'))) if stage=='medical' else None
        if stage=='armoury': predicate=lambda o:o.get('arsenal casting',False)
        if stage=='object': predicate=lambda o:o.get('catalogue subject',False)
        fit_cast(scene,cam,spec['camera']['fit'],predicate,spec['camera'].get('center',(.5,.5)),
                 include_curves=bool(spec.get('product')) and stage=='object')
    for light in spec['lights']: area(*light)
    if spec.get('contours',True) and cli.quality!='rough':
        from printwork import contours
        contours(scene,stage,spec.get('print',{}).get('press',False))
    destination=OUT/'work'/cli.quality
    destination.mkdir(parents=True,exist_ok=True)
    scene.render.filepath=str(destination/(name+'.png'))
    bpy.ops.render.render(write_still=True)
    elapsed=time.monotonic()-start
    print(f'ILLUSTRATION {name} {cli.quality} {scene.render.resolution_x}x{scene.render.resolution_y} {samples} samples {elapsed:.1f} s',flush=True)
