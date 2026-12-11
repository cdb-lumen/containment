"""Rebuild the KA12 shotgun's existing visual castings at illustration resolution.
Run separately once, before render.py. The independent writer only stores a .blend library.
"""
import ast
import math
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio import *

def restore_castings(subject='shotgun'):
    source=ROOT/'tools/assets/ka12-weapons/weapons.py'
    module=ast.parse(source.read_text())
    # The source file also exports shipping models at module scope. Import just its modelling functions.
    wanted={'MUZZLES','EJECTIONS'}
    body=[n for n in module.body if isinstance(n,ast.FunctionDef) or
          (isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in wanted for t in n.targets))]
    env={'bpy':bpy,'math':math,'parts':[],'Vector':V,'Matrix':Matrix}
    exec(compile(ast.Module(body=body,type_ignores=[]),str(source),'exec'),env)
    palette={
        'plate':mat('KA12 | cell-coated alloy','607070',.68,.37,.45),
        'graphite':mat('KA12 | reinforced graphite','273137',.19,.57,.45),
        'ivory':mat('KA12 | light ceramic','9ca49a',.57,.38,.42),
        'steel':mat('KA12 | darkened steel','38444d',.87,.29,.45),
        'amber':mat('KA12 | forged brass','c49549',.74,.35,.4),
        'port':mat('KA12 | recess','141c22',.24,.73,.45),
        'cyan':mat('KA12 | front bead','98dfda',.08,.31,0,1.4)
    }
    palette['heat']=mat('KA12 | thermal ceramic','f07228',.16,.5,0,1.20)
    palette['core']=mat('KA12 | plasma cores','39c9ed',.12,.4,0,1.55)
    env['mats']=palette
    basecyl=env['cylinder']
    def lathe(name,p,radius,length,zone='steel',vertices=12,axis='forward',bevel=None):
        sides=48 if vertices>=12 else vertices
        return basecyl(name,p,radius,length,zone,sides,axis,bevel)
    env['cylinder']=lathe
    oldring=env['ring']
    def ring(name,p,radius,wall,length,zone='steel',vertices=14,bore=True,bevel=.004):
        return oldring(name,p,radius,wall,length,zone,max(48,vertices),bore,bevel)
    env['ring']=ring
    env[subject]()
    for o in env['parts']:
        for b in o.modifiers:
            if b.type=='BEVEL':
                b.segments=4
                b.harden_normals=True
        if any(m.type=='BEVEL' for m in o.modifiers):
            o.modifiers.new('Clean casting normals','WEIGHTED_NORMAL')
        n=o.name
        if 'Buttstock recessed' in n or 'Solid angled breacher' in n:
            o.data.materials[0]=mat('KA12 | unpainted butt','48534e',.31,.53,.48)
        elif 'Spare shotshell hull' in n:
            o.data.materials[0]=mat('KA12 | shell lacquer','883c27',.29,.43,.44)
        elif 'Upper breech' in n or 'upper breech' in n:
            o.data.materials[0]=mat('KA12 | receiver ceramic','697673',.57,.39,.45)
    return env['parts']

def details():
    ink=mat('KA12 | transfer ink','d4cbb1',.16,.60,.48)
    amber=mat('KA12 | patched stripe','b28239',.31,.53,.48)
    carbon=mat('KA12 | graphite transfer','263031',.16,.56,.45)
    metal=mat('KA12 | exposed steel','9aa39c',.79,.39,.35)
    dark=mat('KA12 | oxidised socket','20292b',.59,.48)
    # Work in the x-forward display frame, then rotate back to the held asset's local basis.
    before=set(bpy.data.objects)
    for s in (-1,1):
        rotation=(90,0,180 if s==1 else 0)
        x=lambda v: -v if s==1 else v
        stamp('Armoury | issue mark','B / 07',(-.562,s*.0597,-.015),.040,ink,rotation,'CENTER')
        stamp('Armoury | receipt mark','SERVICE DIVISION',(-.56,s*.060,-.039),.013,ink,rotation,'CENTER')
        for j in range(3):
            slab('Butt | witness stripe',(-.73+.012*j,s*.0532,.025),(.0061,.001,.084),amber,0,0,(0,-11,0))
        stamp('Armoury | alloy stamp','C O N T A I N M E N T',(.024,s*.075,.134),.018,ink,rotation,'CENTER')
        stamp('Armoury | model','K–12  /  BREACH',(.021,s*.075,.110),.010,ink,rotation,'CENTER')
        for j in range(3):
            slab('Shield | warning paint',(.292+.026*j,s*.0923,.153),(.0095,.0011,.041),amber,0,0,(0,-17,0))
        stamp('Heat shield | type','K–12',(.63,s*.0923,.141),.023,carbon,rotation,'CENTER')
        for j,(f,h) in enumerate(((-.274,.047),(.254,.048),(.326,.154),(.669,.153),(-.694,.069),(-.366,.070))):
            y=(.075 if j<2 else .092 if j<4 else .054)*s
            cyl('Casting | recessed washer',(f,y+s*.0002,h),.0095,.0029,dark,(90,0,0),24)
            cyl('Casting | screw',(f,y+s*.0018,h),.0064,.0020,metal,(90,0,0),24)
            cyl('Casting | hex socket',(f,y+s*.0031,h),.0032,.0008,carbon,(90,0,0),6,0)
        for j in range(14):
            slab('Receiver | serial bars',(-.15+j*.006,s*.076,.157),(.002+(j%3)*.0008,.001,.019),carbon,0,0)
        # Sparse abrasion at exposed machined edges, short and directional.
        import random
        rng=random.Random(44+s)
        for k in range(42):
            f=rng.uniform(-.255,.256)
            h=rng.uniform(.028,.168)
            if k%3: h=rng.choice([.031,.163])+rng.uniform(-.005,.005)
            length=rng.uniform(.003,.019)
            cable('Receiver | edge score',[(f,s*.0747,h),(f+length,s*.0747,h+rng.uniform(-.003,.003))],
                  rng.uniform(.00018,.00055),metal,False)
        for f in (.402,.485,.568):
            slab('Pump | molded seam',(f,s*.0777,-.056),(.013,.0011,.061),dark,0,.001,(0,-8,0))
    bpy.context.view_layer.update()
    tx=Matrix.Rotation(-math.pi/2,4,'Z')
    for o in set(bpy.data.objects)-before: o.matrix_world=tx @ o.matrix_world

if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    restore_castings()
    details()
    bpy.context.view_layer.update()
    lib=bpy.data.collections.new('KA12 beauty cast')
    bpy.context.scene.collection.children.link(lib)
    for o in list(bpy.context.scene.objects): lib.objects.link(o)
    folder=OUT/'work'
    folder.mkdir(exist_ok=True,parents=True)
    bpy.data.libraries.write(str(folder/'arsenal.blend'),{lib},path_remap='ABSOLUTE',compress=True)
