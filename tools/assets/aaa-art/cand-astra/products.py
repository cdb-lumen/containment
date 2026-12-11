"""The service bench, original rescue case and the gun's armoury stand."""
import math
from mathutils import Matrix, Vector as V
from studio import *

def bench(kind):
    skin=mat('Counter | blue black ceramic','26383e',.42,.38,.35)
    seam=mat('Counter | inset','0f191e',.30,.72)
    metal=mat('Counter | edge','47575c',.76,.36)
    printink=mat('Counter | graphite stencils','506264',.16,.60)
    amber=mat('Counter | caution paint','a2692b',.22,.62)
    slab('Counter subframe',(0,0,-.139),(18,16,.22),seam)
    for i in range(-2,3):
        slab('Coated service board',(i*1.95,-.30,-.025),(1.942,4.0,.049),skin,.035,.01)
    for y in (.60,.88,-.80):
        slab('Instrument slot',(0,y,-.0002),(11,.016,.0018),seam,.004,.0002)
    for i in range(-20,21):
        x=i*.094
        slab('Index tick',(x,.615,.0023),(.003,.022 if i%5 else .045,.0019),printink,0,0)
    for i in range(-4,5):
        x=.385*i
        bolt(x,.785,.002,.013,metal,seam)
    if kind=='service':
        stamp('Bench designation','TRIAGE    /    04',(-1.06,.27,.003),.070,printink)
        for i in range(7):
            slab('Tray caution hatch',(-1.10+i*.041,-.44,.002),(.016,.095,.0015),amber,0,0,(0,0,-24))
    else:
        stamp('Bench designation','ORDNANCE    /    07',(-1.24,.32,.003),.062,printink)

def medkit(product=False):
    teal=mat('Enamel | rescue petrol','227d78',.32,.42,.36)
    darkteal=mat('Enamel | inset green','205853',.4,.51,.35)
    edge=mat('Enamel | edge rub','54998b',.62,.38,.3)
    body=mat('Moulded impact rubber','1d292c',.08,.72,.26)
    steel=mat('Stainless | brushed','869493',.82,.31,.26)
    black=mat('Parkerised metal','253239',.65,.43,.22)
    bone=mat('Rescue marking | ivory','eae9d9',.14,.51,.17)
    gray=mat('Case | pad print','9cad9d',.12,.6,.25)
    gold=mat('Release | ochre','d09439',.5,.4,.32)
    light=mat('Status | LED','b7ffe2',.05,.26,0,2.4)
    slab('Case | bottom bumper',(0,0,.066),(1.23,.76,.125),body,.115,.024)
    slab('Case | lower shell',(0,0,.16),(1.21,.75,.22),darkteal,.105,.023)
    slab('Case | exterior belt',(0,0,.207),(1.226,.762,.106),teal,.109,.015)
    slab('Case | gasket',(0,0,.270),(1.242,.777,.042),body,.115,.007)
    slab('Case | lid lip',(0,0,.300),(1.249,.778,.045),edge,.118,.007)
    slab('Case | armoured lid',(0,0,.341),(1.245,.775,.109),teal,.116,.018)
    # Stepped plate and continuous protective shoulders. The ridge follows the lid seal.
    slab('Case | lid insert',(0,0,.394),(1.08,.663,.019),darkteal,.087,.008)
    slab('Case | raised panel',(-.045,-.012,.405),(.892,.568,.021),teal,.079,.011)
    for x in (-.553,.553):
        slab('Case | end guard',(x,.011,.351),(.105,.595,.151),body,.04,.016)
        for y in (-.175,-.124,.137,.188):
            slab('Case | positive grip',(x,y,.424),(.102,.021,.011),black,.004,.004)
        for y in (-.256,.254): bolt(x,y,.429,.016,steel,body)
    # Cross printed on a bevelled, serviceable plate.
    slab('Rescue field',(-.168,.030,.419),(.441,.395,.012),body,.054,.006)
    r=.142
    a=.050
    outline=[(-a,-r),(a,-r),(a,-a),(r,-a),(r,a),(a,a),(a,r),(-a,r),(-a,a),(-r,a),(-r,-a),(-a,-a)]
    prism('Ivory enamel rescue cross',outline,.004,(-.168,.03,.427),bone,.001)
    for x in (-.35,.014):
        for y in (-.123,.182): bolt(x,y,.427,.008,black,body)
    stamp('Lid | issue name','FIELD MEDICAL',(.095,.12,.418),.047,bone)
    stamp('Lid | issue code','TRAUMA UNIT   /   03',(.095,.075,.418),.023,gray)
    slab('Lid | foil seal',(.22,-.008,.416),(.254,.066,.005),bone,.005,.0015)
    stamp('Foil | ID','M   048  -  C',(.106,-.019,.420),.026,black)
    for i,w in enumerate((2,1,1,3,1,2,3,1,2,1)):
        slab('Serial marking',(.253+i*.0073,-.008,.420),(.0019*w,.038,.0016),black,0,0)
    slab('Status rail',(.208,-.139,.419),(.236,.043,.012),body,.011,.004)
    for i in range(5):
        slab('Readiness window',(.130+.034*i,-.139,.427),(.023,.011,.005),light if i<4 else black,.003,.0015)
    # Front carry bow and two cam clamps.
    for x in (-.405,.405):
        slab('Latch | backing',(x,-.388,.251),(.155,.036,.189),body,.013,.008)
        slab('Latch | cam',(x,-.416,.248),(.113,.050,.149),steel,.014,.009,(-7,0,0))
        slab('Latch | keeper',(x,-.426,.294),(.140,.018,.036),black,.004,.003)
        slab('Latch | finger plate',(x,-.438,.22),(.074,.010,.046),gold,.004,.003)
        cyl('Latch | hinge',(x,-.42,.319),.015,.145,steel,(0,90,0),24)
    for x in (-.205,.205):
        slab('Handle | pivot block',(x,-.385,.145),(.075,.078,.099),black,.013,.007)
        cable('Handle | return',[(x,-.4,.15),(x*1.04,-.462,.15),(x*.95,-.50,.155)],.020,steel)
    slab('Handle | soft grip',(0,-.495,.155),(.414,.073,.065),body,.025,.014)
    for i in range(-4,5):
        slab('Handle | ribs',(i*.031,-.496,.158),(.008,.074,.065),black,.017,.006)
    for x in (-.50,-.31,.30,.50):
        for y in (-.355,.355): bolt(x,y,.398,.010,black,body)
    for i in range(3):
        slab('Medical | diagonal mark',(-.30+i*.043,-.265,.417),(.013,.052,.002),edge,0,0,(0,0,-25))
    for s in (-1,1):
        for y in (-.19,-.12,-.05,.02,.09,.16):
            slab('Side | grip rib',(s*.608,y,.16),(.019,.019,.13),body,.004,.003)
    from wear import worn_medkit
    worn_medkit(teal,edge,steel,body,gold,gray)
    bench('service')
    # A sealed, crimped dressing and a capped single-use ampoule sit on the adjacent tray.
    foil=mat('Dressing | matt foil','a2a59a',.49,.48,.38)
    ink=mat('Dressing | print','374e4b',.12,.64,.22)
    for j in range(1 if product else 2):
        x=(-.87 if product else -.96)-.10*j
        y=-.12+.128*j
        before=set(bpy.data.objects)
        slab('Triage | sterile pouch',(0,0,.015),(.31,.188,.021),foil,.018,.006)
        slab('Triage | pocket',(0,0,.025),(.237,.147,.020),foil,.023,.009)
        for side in (-1,1):
            for i in range(7):
                slab('Foil crimp',(side*(.132+i*.0028),0,.024),(.0018,.155,.0023),steel,0,0)
        if product:
            # One partly peeled packet. The folded foil leading edge catches the hood light.
            cloth=mat('Dressing | woven gauze','c4bca3',.03,.86,.28)
            slab('Dressing | folded gauze',(.033,-.006,.044),(.124,.115,.033),cloth,.014,.006,(0,0,-12))
            for k in range(4):
                cable('Dressing | selvedge',[(.004,-.055+k*.005,.061),(.084,-.067+k*.005,.061)],.0014,ink,False)
            verts=[(-.114,.062,.041),(-.114,-.065,.041),(-.025,-.068,.046),(-.010,.061,.061),
                   (.018,-.054,.088),(.043,.056,.087),(-.032,-.049,.101),(-.051,.045,.099)]
            mesh('Dressing | turned back foil',verts,[(0,1,2,3),(3,2,4,5),(5,4,6,7)],foil)
        stamp('Pouch | face','STERILE',(-.092,.014,.037),.037,ink)
        stamp('Pouch | size','FIELD DRESSING',(-.092,-.025,.037),.015,ink)
        bpy.context.view_layer.update()
        tx=Matrix.Translation((x,y,j*.025+.015)) @ Matrix.Rotation(math.radians(-18+36*j),4,'Z')
        for o in set(bpy.data.objects)-before: o.matrix_world=tx @ o.matrix_world
    metaltray=mat('Triage | steel lip','78898a',.78,.44,.28)
    slab('Triage | specimen tray',(-.99,-.045,.002),(.64,.53,.026),metaltray,.037,.006,(0,0,-5))
    if product:
        liner=mat('Triage | tray liner','38474a',.06,.81,.21)
        slab('Triage | inset liner',(-.99,-.045,.016),(.607,.497,.008),liner,.032,.004,(0,0,-5))



def weapon(product=None,port_side=False):
    frame=(Matrix.Translation((0,.027,.331)) @ Matrix.Rotation(math.pi,4,'Z')
           @ Matrix.Rotation(math.radians(42),4,'X') @ Matrix.Rotation(math.pi/2,4,'Z'))
    if product:
        from tray_cast import lay_cast
        footprint=lay_cast(product,port_side)
    else:
        arsenal(frame)
    mats={'shell':mat('KA12 | shell lacquer','883c27',.29,.43,.44),
          'brass':mat('KA12 | forged brass','c49549',.74,.35,.4),
          'rubber':mat('KA12 | recess','141c22',.24,.73,.45)}
    stencil=mat('Armoury | foil lettering','d2c8a9',.18,.61)
    yellow=mat('Armoury | tamper stripe','ac803f',.36,.52)
    bench('armoury')
    metal=mat('Travel case | edges','616c65',.68,.37,.45)
    skin=mat('Travel case | painted alloy','303d3d',.54,.48,.55)
    foam=mat('Travel case | cut foam','182529',.025,.91,.69)
    nt=foam.node_tree
    p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    po=nt.nodes.new('ShaderNodeTexVoronoi')
    po.feature='F1'
    po.inputs['Scale'].default_value=740
    nt.links.new(nt.nodes.new('ShaderNodeTexCoord').outputs['Object'],po.inputs['Vector'])
    bump=nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.57
    bump.inputs['Distance'].default_value=.0016
    nt.links.new(po.outputs['Distance'],bump.inputs['Height'])
    nt.links.new(bump.outputs[0],p.inputs['Normal'])
    recess=mat('Travel case | shadow foam','192324',.03,.86,.54)
    seam=mat('Travel case | extrusion','26302f',.49,.50)
    # A continuous cutout and a lower foam bed keep the silhouette embedded in the case.
    slab('Arsenal | travel case',(0,.015,.008),(2.20,1.13,.124),skin,.104,.021)
    slab('Arsenal | flange',(0,.015,.073),(2.202,1.134,.034),metal,.092,.008)
    slab('Arsenal | sealed rebate',(0,.015,.091),(2.17,1.11,.029),seam,.092,.006)
    inside=slab('Arsenal | fitted foam',(0,.015,.128),(2.094,1.024,.065),foam,.071,.011)
    slab('Arsenal | well bed',(0,.015,.104),(2.025,1.0,.017),recess,.067,.002)
    profile=[(-.86,-.171),(-.78,-.235),(-.28,-.085),(-.242,-.385),(-.12,-.404),(-.038,-.30),
             (-.002,-.1),(.054,-.082),(.068,-.29),(.121,-.324),(.299,-.303),(.337,-.225),
             (.341,-.143),(.679,-.154),(.708,.011),(.894,.018),(.92,.10),(.904,.192),(.77,.215),
             (.76,.251),(.27,.246),(.20,.271),(-.251,.281),(-.334,.168),(-.84,.152)]
    def cut_foam(name,outline):
        cutter=prism(name,outline,.25,(0,0,.14),recess,.011)
        b=inside.modifiers.new(name,'BOOLEAN')
        b.operation='DIFFERENCE'
        b.object=cutter
        cutter.hide_render=True
        cutter.display_type='WIRE'
    shape=footprint if product else [(-x,.79*z+.010) for x,z in reversed(profile)]
    cut_foam('Gun | fitted silhouette',shape)
    if product:
        # Soft piping outlines the cut edge and separates the dark bodywork from the foam.
        piping=mat('Travel case | rolled cut edge','283438',.04,.89,.30)
        cable('Cradle | pocket binding',[(x,y,.161) for x,y in shape+[shape[0]]],.0034,piping,False)
    if product and product!='shotgun':
        from tray_cast import case_tag
        case_tag(product,port_side)
    for i in range(3 if product in (None,'shotgun') else 0):
        x=.431+i*.150
        y=-.282
        cut_foam('Cartridge | fitted silhouette',[(x-.044,y-.119),(x+.044,y-.119),(x+.048,y+.115),(x-.048,y+.115)])
        for dy,length,rad,m in ((0,.164,.037,mats['shell']),(-.085,.029,.038,mats['brass']),
                                (-.101,.006,.040,mats['brass']),(.080,.006,.034,mats['rubber'])):
            cyl('Spare | armoury cartridge',(x,y+dy,.155),rad,length,m,(90,0,0),32)
        for k in (-.032,.04):
            cyl('Spare | lacquer band',(x,y+k,.155),.0375,.005,stencil,(90,0,0),32)
    for x in (-1.005,1.005):
        for y in (-.426,.45): bolt(x,y,.162,.015,metal,recess)
    for x in (-.77,.77):
        slab('Travel case | latch',(x,-.558,.038),(.143,.041,.092),seam,.016,.005)
        slab('Travel case | latch clasp',(x,-.580,.053),(.098,.014,.056),metal,.009,.003)
    # Narrow gauge and batch stamp die-cut into the foam perimeter.
    label_x=.59 if port_side else -.59
    slab('Arsenal | inventory tag',(label_x,-.399,.163),(.49,.089,.006),skin,.010,.001)
    if not port_side: stamp('Arsenal | cradle serial','ARMOURY     /     07',(label_x-.220,-.413,.167),.042,stencil)
    for i in range(6):
        slab('Arsenal | check hashes',((1 if port_side else -1)*(.27-i*.019),-.396,.163),(.006,.044,.002),yellow,0,0,(0,0,-13))
    # Raised lid recedes out of focus behind the installed foam tray.
    before=set(bpy.data.objects)
    slab('Travel case | raised lid',(0,.391,.008),(2.19,.783,.093),skin,.087,.013)
    slab('Travel case | lip',(0,.391,.055),(2.17,.758,.029),metal,.079,.006)
    slab('Travel case | inner lid',(0,.391,.073),(2.10,.702,.024),recess,.073,.009)
    # Continuous convoluted foam, under one stitched perimeter.
    pts=[]; faces=[]; nx,ny=153,54
    for j in range(ny):
        for i in range(nx):
            x=-.988+1.976*i/(nx-1);y=.106+.562*j/(ny-1)
            surface=(.5+.5*math.cos(52*x)*math.cos(52*y))**1.5
            edge_gain=min(1,i/3,(nx-1-i)/3,j/3,(ny-1-j)/3)
            pts.append((x,y,.089+edge_gain*(.006+(.009 if product else .021)*surface)))
            k=len(pts)-1
            if i and j: faces.append((k-nx-1,k-nx,k,k-1))
    pad=mesh('Travel case | convolution',pts,faces,foam)
    for f in pad.data.polygons:f.use_smooth=True
    bpy.context.view_layer.update()
    tx=Matrix.Translation((0,.542,.103)) @ Matrix.Rotation(math.radians(39),4,'X')
    for o in set(bpy.data.objects)-before: o.matrix_world=tx @ o.matrix_world
