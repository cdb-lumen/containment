"""Small, directional paint losses confined to manufactured edges."""
import random
from studio import *

def edge_flecks(name, a,b, normal, width, count, materials, seed):
    rand=random.Random(seed)
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    side=V(normal).cross(axis).normalized()
    pts=[]; faces=[]; ids=[]
    for i in range(count):
        t=rand.random()
        spot=a.lerp(b,t)+side*width*rand.uniform(-.35,.35)
        length=width*rand.uniform(.18,5.3)
        w=width*rand.uniform(.2,1.0)*(.65+.38*math.sin(math.pi*t))
        # Flat islands reveal primer or bright metal. Their long sides follow edge abrasion.
        k=len(pts)
        pts.extend(spot+axis*dx*length+side*dy*w for dx,dy in ((-.52,-.22),(-.27,-.88),(.40,-.39),(.55,.15),(.18,.67),(-.39,.40)))
        faces.append(tuple(range(k,k+6)))
        ids.append(rand.randrange(len(materials)))
    o=mesh(name,pts,faces,materials[0])
    for m in materials[1:]:o.data.materials.append(m)
    for p,idx in zip(o.data.polygons,ids):p.material_index=idx
    return o

def worn_medkit(teal,edge,steel,body,gold,gray):
    bare=mat('Case | abraded undercoat','799287',.55,.47,.54)
    primer=mat('Case | deep scratches','35564e',.38,.58,.61)
    bone=mat('Case | field stencil','c4c6a9',.14,.6,.4)
    for i,(a,b) in enumerate((((-.44,-.375,.385),(.44,-.375,.385)),((-.40,-.280,.416),(.30,-.280,.416)),
                              ((-.485,.379,.378),(.465,.379,.378)),((-.605,-.22,.304),(-.605,.20,.304)))):
        edge_flecks('Case | lid abrasion',a,b,(0,0,1),.0018,40,(bare,primer),91+i)
    edge_flecks('Case | painted belt abrasion',(-.49,-.3816,.20),(.49,-.3816,.20),(0,-1,0),.0025,47,(bare,primer),69)
    for x in (-.405,.405):
        edge_flecks('Latch | worn cam',(x-.046,-.441,.225),(x+.046,-.441,.225),(0,-1,0),.0017,13,(bare,steel),114+int(x*80))
    # A numbered breakaway seal loops through the near clamp, draping against the lower face.
    copper=mat('Case | seal wire','977651',.76,.39,.45)
    tag=mat('Case | release seal','bc693a',.20,.56,.45)
    cable('Case | captive wire',[(.442,-.414,.305),(.473,-.431,.297),(.482,-.436,.254),(.472,-.432,.242),(.454,-.427,.267)],.0030,copper)
    label=slab('Case | breakaway seal',(.474,-.435,.210),(.070,.010,.086),tag,.019,.003,(0,-11,0))
    stamp('Case | batch witness','03',(.473,-.441,.205),.033,bone,(90,-11,0),'CENTER')
    stamp('Case | seal mark','SEALED',(.474,-.442,.193),.009,bone,(90,-11,0),'CENTER')
    # Front face ID remains diegetic, below the seal and above the handle.
    stamp('Case | unit index','M   /   03',(-.282,-.3834,.208),.039,gray,(90,0,0))
    for j in range(5):
        slab('Case | verification dashes',(.094+j*.018,-.3820,.208),(.010,.0019,.014),bare,0,0)
    # Molded lid has two shallow atmospheric relief stations below the service label.
    for j in range(4):
        slab('Lid | recessed service relief',(.102+j*.055,-.223,.4180),(.034,.009,.0023),primer,.003,.001)
