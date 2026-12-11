"""Original display sculptures for the game's requisition counter, in the Props14 palette."""
from studio import *
from products import bench
from wear import edge_flecks

def palette():
    return dict(
        boot=mat('Service | molded bumper','222d32',.035,.85,.25),
        seam=mat('Service | graphite seal','162129',.11,.66,.27),
        iron=mat('Service | blued frame','495c66',.55,.47,.29),
        steel=mat('Service | polished edges','99a6a6',.72,.34,.22),
        ivory=mat('Service | bone ceramic','d1ccaf',.19,.51,.22),
        paint=mat('Service | muted unit stencil','c4b998',.07,.72,.26),
        amber=mat('Service | ochre enamel','c28d3b',.26,.55,.31),
        brass=mat('Service | brass ferrule','bd9556',.67,.41,.29),
        teal=mat('Service | rescue green','247a74',.23,.54,.24),
        mint=mat('Service | mint phosphor','73e6bc',.09,.34,.1,.76),
        blue=mat('Service | slate ceramic','567482',.26,.55,.27),
        pale=mat('Service | ice ceramic','9bb8be',.25,.49,.25),
        lilac=mat('Service | violet enamel','796491',.30,.53,.27),
        lamp=mat('Service | violet phosphor','be9be9',.04,.36,.1,1.05),
        olive=mat('Service | cartridge drab','64705a',.26,.54,.24),
        orange=mat('Service | rescue orange','b96434',.25,.48,.31))

def beam(name, a,b, width,depth, material, bevel=.008):
    a,b=V(a),V(b)
    obj=slab(name,(a+b)*.5,(width,depth,(b-a).length),material,width*.12,bevel)
    obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return obj

def stripe(name,points,width,material):
    return cable(name,points,width,material,False)

def panel_mark(x,y,z,material):
    stamp('Unit | transfer','07',(x,y,z),.055,material,align='CENTER')

def transform_since(previous,tx):
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-previous:
        o.matrix_world=tx @ o.matrix_world

def med_cross(x,y,z,r,material):
    a=r*.34
    pts=[(-a,-r),(a,-r),(a,-a),(r,-a),(r,a),(a,a),(a,r),(-a,r),(-a,a),(-r,a),(-r,-a),(-a,-a)]
    return prism('Inlaid ceramic cross',pts,.006,(x,y,z),material,.002)

def turned(name, x,y, rings, materials, facets=40):
    """Continuous silhouette with indexable rings for the cast body and banded enamel."""
    pts=[]; faces=[]; indices=[]
    for z,r,_ in rings:
        pts.extend((x+r*math.cos(math.tau*i/facets),y+r*math.sin(math.tau*i/facets),z) for i in range(facets))
    faces.append(tuple(reversed(range(facets)))); indices.append(0)
    for k in range(len(rings)-1):
        for i in range(facets):
            a=k*facets+i; b=k*facets+(i+1)%facets
            faces.append((a,b,b+facets,a+facets));indices.append(rings[k][2])
    faces.append(tuple(range((len(rings)-1)*facets,len(rings)*facets)));indices.append(rings[-1][2])
    ob=mesh(name,pts,faces,materials[0],bevel=.002)
    for m in materials[1:]: ob.data.materials.append(m)
    for poly,idx in zip(ob.data.polygons,indices):
        poly.material_index=idx
    return ob

def ammo(m):
    # Four ochre-capped packs fan across an open-sided courier rack.
    slab('Rack | impact base',(0,0,.048),(1.24,.71,.092),m['boot'],.1,.017)
    slab('Rack | cast chassis',(0,0,.103),(1.20,.69,.095),m['olive'],.091,.011)
    for x in (-.556,.556):
        slab('Rack | cheek',(x,0,.193),(.102,.66,.235),m['olive'],.04,.010)
        slab('Rack | handle slot',(x,-.013,.310),(.073,.32,.017),m['seam'],.023,.004)
        for y in (-.22,.22): bolt(x,y,.312,.019,m['steel'],m['seam'])
    edge_flecks('Rack | abraded guide',(-.49,-.344,.143),(.49,-.344,.143),(0,-1,0),.0025,32,(m['steel'],m['iron']),94)
    for side in (-1,1):
        slab('Rack | perimeter rail',(0,side*.298,.159),(1.06,.062,.105),m['iron'],.022,.008)
    for i in range(4):
        old=set(bpy.data.objects)
        slab('Pack | black gasket',(0,0,.164),(.202,.442,.316),m['seam'],.042,.010)
        slab('Pack | stamped alloy sleeve',(0,0,.235),(.198,.440,.278),m['blue'],.035,.013)
        for y in (-.209,.209):
            for x in (-.054,.054):
                slab('Pack | pressed rib',(x,y,.218),(.024,.024,.195),m['iron'],.008,.004)
        slab('Pack | crown seam',(0,0,.380),(.204,.451,.023),m['seam'],.044,.004)
        slab('Pack | open crown',(0,0,.395),(.201,.441,.027),m['iron'],.039,.006)
        for side in (-1,1):
            slab('Pack | lip',(side*.091,0,.416),(.017,.337,.044),m['blue'],.008,.003)
        # Exposed copper ends and brass bodies make the contents legible across the four bays.
        rounds=set(bpy.data.objects)
        for cx in (-.039,.039):
            cyl('Pack | visible brass round',(cx,-.006,.426),.035,.254,m['brass'],(90,0,0),24,.003)
            cyl('Pack | raised rim',(cx,-.138,.426),.039,.023,m['amber'],(90,0,0),24,.002)
            old_nose=set(bpy.data.objects)
            turned('Pack | copper end',0,0,[(0,.033,0),(.025,.034,0),(.064,.025,0),(.094,.010,0),(.104,.003,0)],[m['orange']],24)
            transform_since(old_nose,Matrix.Translation((cx,.12,.426)) @ Matrix.Rotation(-math.pi/2,4,'X'))
        transform_since(rounds,Matrix.Rotation(math.pi,4,'Z'))
        for dx in (-.048,.048):
            slab('Pack | face channel',(dx,-.222,.262),(.018,.008,.157),m['steel'],.003,.002)
        stripe('Sleeve | stripe',[(-.10,-.140,.283),(-.10,.121,.283)],.004,m['ivory'])
        transform_since(old,Matrix.Translation(((i-1.5)*.255,-.02,.079)) @ Matrix.Rotation(math.radians(-9),4,'X'))
    stamp('Unit | transfer','07',(.330,-.332,.163),.050,m['paint'],(90,0,0))
    for i in range(3):
        slab('Rack | witness dash',(-.4+.040*i,-.332,.173),(.016,.004,.046),m['amber'],0,.001,(0,-19,0))

def armor(m):
    # Inset multi-curve strike faces and a visibly padded carrier underneath.
    outline=[(-.47,-.29),(-.32,-.46),(0,-.61),(.32,-.46),(.47,-.29),(.47,.16),(.394,.23),(.285,.50),(.173,.544),(.119,.463),(-.119,.463),(-.173,.544),(-.285,.50),(-.394,.23),(-.47,.16)]
    for i,key in enumerate(('boot','iron','pale','blue')):
        y=(i-1.5)*.086; z=.012+i*.055
        rings=[(1,0),(1,.034),(.965,.051),(.83,.059),(.55,.078)]
        pts=[]; faces=[]; idx=[]
        for scale,h in rings:
            for x,dy in outline:
                pts.append((x*scale,dy*scale+y,z+h+.035*(1-(abs(x)/.48)**1.7)))
        n=len(outline)
        faces.append(tuple(reversed(range(n))));idx.append(0)
        for k in range(len(rings)-1):
            for j in range(n):
                a=k*n+j; b=k*n+(j+1)%n
                faces.append((a,b,b+n,a+n));idx.append(1 if k==1 else 0)
        faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)));idx.append(0)
        coat=mat('Plate | marine blue strike ceramic','344e60',.22,.55,.18) if i==3 else m[key]
        ob=mesh('Layer | compound strike plate',pts,faces,coat,bevel=.006)
        ob.data.materials.append(m['iron'] if i<3 else m['steel'])
        for poly,j in zip(ob.data.polygons,idx):poly.material_index=j
    # Project the graphic inlays onto the compound crown so every segment sits on the face.
    bpy.context.view_layer.update()
    top=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    def face(x,y,offset=.003):
        hit,co,_,_=top.ray_cast(V((x,y,.9)),V((0,0,-1)))
        return (x,y,(co.z if hit else .24)+offset)
    for y,thickness,key in ((.05,.111,'ivory'),(-.086,.034,'iron')):
        verts=[]; faces=[]; columns=42; rows=6
        for i in range(columns+1):
            x=-.34+.68*i/columns
            base=y-.103+.240*abs(x/.34)
            for j in range(rows+1):
                verts.append(face(x,base+thickness*j/rows,.0026))
                if i and j:
                    k=len(verts)-1
                    faces.append((k-rows-2,k-1,k,k-rows-1))
        mesh('Strike face | swept chevron',verts,faces,m[key])
    for side in (-1,1):
        for j in range(3):
            x=side*(.376+.018*j)
            stripe('Plate | swept seam',[face(x,-.034),face(x,.236),face(x-side*.059,.345)],.003,m['iron'])
        x=side*.226; y=.438; z=face(x,y)[2]
        slab('Carrier | lifting loop',(x,y,z+.004),(.089,.138,.022),m['boot'],.028,.006,(0,side*6,0))
        for dy in (-.048,.048):
            bolt(x,y+dy,z+.017,.013,m['steel'],m['seam'])
    x,y,z=face(0,.387)
    panel_mark(x,y,z,m['paint'])
    tx=Matrix.Rotation(math.radians(-20),4,'Z')
    return tx

def grenade(m):
    slab('Twin cradle | shoe',(0,0,.041),(1.14,.55,.082),m['boot'],.105,.016)
    slab('Twin cradle | pressed lip',(0,0,.086),(1.10,.51,.037),m['iron'],.088,.009)
    for x,y,angle in ((-.268,.035,-20),(.267,-.006,18)):
        old=set(bpy.data.objects)
        # Two lobed enamel capsules share a display cradle.
        turned('Capsule | cast envelope',0,0,[(.085,.14,0),(.106,.195,0),(.15,.202,1),(.190,.212,1),
            (.236,.216,1),(.362,.205,1),(.404,.182,2),(.423,.175,2),(.442,.12,0)],
            [m['boot'],m['olive'],m['orange']],16)
        for k in range(12):
            a=math.tau*k/12
            pts=[(.203*math.cos(a),.203*math.sin(a),.163),
                 (.212*math.cos(a),.212*math.sin(a),.225),(.202*math.cos(a),.202*math.sin(a),.351)]
            stripe('Capsule | cast flute',pts,.008,m['olive'])
        cyl('Capsule | ferrule',(0,0,.459),.102,.067,m['brass'],sides=12,bevel=.007)
        slab('Capsule | dark crown',(0,-.011,.516),(.162,.143,.093),m['iron'],.036,.008)
        points=[(0,.056,.553),(0,-.070,.56),(0,-.168,.447),(0,-.21,.298)]
        for a,b in zip(points,points[1:]):
            beam('Capsule | flattened carry spine',a,b,.055,.021,m['iron'],.004)
        for z,r in ((.182,.214),(.279,.214)):
            turned('Capsule | recessed enamel joint',0,0,[(z,r,0),(z+.008,r+.001,0)],[m['seam']],16)
        slab('Capsule | caution flash',(.109,-.170,.320),(.064,.009,.052),m['amber'],.008,.002,(0,0,32))
        # Perforated flat identification bow with a generous inked opening.
        pts=[(.014+.088*math.cos(math.tau*i/32),.036+.022*math.cos(math.tau*i/32),.624+.083*math.sin(math.tau*i/32)) for i in range(33)]
        cable('Capsule | carry eye',pts,.015,m['steel'],False)
        transform_since(old,Matrix.Translation((x,y,0)) @ Matrix.Rotation(math.radians(angle),4,'Z'))
    for x in (-.48,.48):
        for y in (-.15,.15):bolt(x,y,.107,.015,m['steel'],m['seam'])

def heal(m):
    # High, caged single-dose ampoule with a luminous central reservoir, cross and protective twist cap.
    turned('Ampoule | unit body',0,0,[(.006,.17,0),(.026,.216,0),(.095,.222,1),(.114,.205,1),
        (.13,.163,2),(.151,.169,2),(.324,.169,4),(.335,.171,2),(.342,.169,5),(.414,.169,5),(.438,.157,1),(.456,.199,1),(.480,.214,3),
        (.548,.207,3),(.573,.183,0),(.583,.165,3)], [m['boot'],m['iron'],
        mat('Ampoule | green reservoir','4bad91',.22,.28,.14,.26),m['teal'],m['mint'],
        mat('Ampoule | smoked glass','275b56',.44,.29,.12)],32)
    for a in (0,90,180,270):
        a=math.radians(a)
        rib=slab('Ampoule | ceramic cage',(.173*math.cos(a),.173*math.sin(a),.283),
            (.037,.063,.335),m['ivory'],.013,.007,(0,0,math.degrees(a)))
    for i in range(12):
        a=math.tau*i/12
        slab('Ampoule | cap knurl',(.207*math.cos(a),.207*math.sin(a),.512),(.015,.021,.051),
            m['teal'],.004,.003,(0,0,math.degrees(a)))
    for z in (.124,.436):
        turned('Ampoule | swaged rim',0,0,[(z,.188,0),(z+.012,.188,0)],[m['steel']],32)
    med_cross(0,0,.585,.119,m['ivory'])
    for a in (0,180):
        ang=math.radians(a)
        slab('Ampoule | small tamper seal',(.193*math.cos(ang),0,.440),(.029,.053,.08),m['amber'],.006,.003)
    # A foil blister with a circular peeled well sits behind the vial.
    slab('Blister | bottom leaf',(-.286,.120,.013),(.38,.244,.019),m['steel'],.027,.007,(0,0,11))
    foil=mat('Blister | matte foil','8a9791',.46,.65,.23)
    for k in range(2):
        xx=-.35+.14*k
        turned('Blister | embossed foil',xx,.117,[(.023,.062,0),(.029,.059,0),(.047,.046,0),
            (.055,.029,0),(.057,.016,0)],[foil],24)
    for k in range(4):
        slab('Blister | sealed end',(-.446+k*.008,.091,.026),(.003,.149,.003),m['iron'],0,0,(0,0,11))
    for k in range(4):
        slab('Vial | fill index',(.066,-.153,.202+.042*k),(.035 if k%2 else .057,.008,.007),m['teal'],.002,.001,(0,0,19))

def reroll(m):
    # Preserve the hexagonal cartridge. Its central violet die and paired arrows identify the effect.
    turned('Redraft | hex housing',0,0,[(.008,.415,0),(.034,.449,0),(.102,.447,1),(.126,.45,1),
        (.138,.438,2),(.166,.435,2),(.188,.401,1)],[m['boot'],m['iron'],m['lilac']],6)
    cyl('Redraft | die socket',(0,0,.192),.273,.038,m['seam'],sides=12,bevel=.012)
    cyl('Redraft | triangular bearing',(0,0,.206),.267,.028,m['iron'],sides=3,bevel=.010)
    # The die turns in two bearing posts. Three printed faces remain visible.
    old=set(bpy.data.objects)
    slab('Redraft | die enamel',(0,0,0),(.282,.282,.282),m['lilac'],.023,.018)
    for a,b in ((-.074,-.074),(0,0),(.074,.074)):
        cyl('Redraft | top pip',(a,b,.142),.022,.007,m['ivory'],sides=24)
    for a,b in ((-.066,-.066),(.066,.066)):
        cyl('Redraft | near pip',(a,-.142,b),.022,.007,m['lamp'],(90,0,0),24)
    for a,b in ((-.064,-.064),(.064,-.064),(-.064,.064),(.064,.064)):
        cyl('Redraft | side pip',(.142,a,b),.021,.007,m['ivory'],(0,90,0),24)
    for side in (-1,1):
        cyl('Redraft | axle',(side*.169,0,0),.026,.061,m['brass'],(0,90,0),24)
        cyl('Redraft | bearing eye',(side*.199,0,0),.043,.028,m['iron'],(0,90,0),32,.003)
        cyl('Redraft | axle end',(side*.216,0,0),.025,.009,m['brass'],(0,90,0),24)
    frame=Matrix.Translation((.003,.009,.416)) @ Euler(tuple(math.radians(a) for a in (9,-17,13))).to_matrix().to_4x4()
    transform_since(old,frame)
    for side in (-1,1):
        end=frame @ V((side*.198,0,0))
        start=V((end.x*1.14,end.y,.216))
        beam('Redraft | bearing post',start,end,.042,.044,m['iron'],.007)
        cyl('Redraft | bearing foot',(start.x,start.y,.214),.043,.034,m['iron'],sides=20)

    for start in (-106,74):
        angles=[math.radians(start+k*5) for k in range(21)]
        pts=[(math.cos(a)*r,math.sin(a)*r) for r,seq in ((.348,angles),(.312,list(reversed(angles)))) for a in seq]
        prism('Redraft | rotation glyph',pts,.010,(0,0,.194),m['paint'],.001)
        a=angles[-1]; tip=a+.22
        prism('Redraft | rotation arrow',[(r*math.cos(t),r*math.sin(t)) for r,t in ((.382,a),(.331,tip),(.278,a))],
            .012,(0,0,.194),m['paint'],.001)
    for s in (-1,1):
        slab('Redraft | violet charge window',(s*.407,0,.114),(.028,.116,.028),m['lamp'],.008,.004)

def revive(m):
    # A portable resuscitator. Two paddles, two captive cords and a single luminous pulse.
    slab('Monitor | overmold',(0,.04,.064),(.710,.51,.123),m['boot'],.075,.017)
    slab('Monitor | ivory enamel',(0,.04,.156),(.695,.513,.134),m['ivory'],.077,.018)
    slab('Monitor | deck',(0,.064,.218),(.65,.446,.060),m['ivory'],.071,.012)
    face_parts=set(bpy.data.objects)
    slab('Monitor | sloped hood casting',(-.055,.084,.219),(.447,.292,.078),m['iron'],.043,.010)
    slab('Monitor | glass bezel',(-.055,.084,.257),(.433,.281,.036),m['seam'],.042,.008)
    slab('Monitor | glass face',(-.055,.084,.278),(.395,.247,.012),mat('Monitor | smoked display','163b3e',.27,.35,.08),.035,.004)
    path=[(-.227,.079),(-.162,.079),(-.130,.092),(-.111,.08),(-.087,.077),(-.061,.012),(-.031,.163),
          (.005,.060),(.029,.081),(.068,.081),(.090,.097),(.113,.084)]
    stripe('Monitor | cardiac trace',[(x,y,.287) for x,y in path],.0078,m['mint'])
    # Set the readout back into an inclined instrument hood with a visible ECG in the shop crop.
    transform_since(face_parts,Matrix.Translation((0,-.054,.249)) @ Matrix.Rotation(math.radians(15),4,'X') @ Matrix.Translation((0,.054,-.249)))
    for k in range(7):
        slab('Monitor | recessed front vents',(-.125+k*.038,-.217,.139),(.018,.008,.040),m['iron'],.003,.002)
    for x in (-.248,.248):
        cyl('Monitor | nose fixing',(x,-.218,.172),.014,.009,m['iron'],(90,0,0),20)
    for i in range(3):
        slab('Monitor | charge bars',(.228,.028+i*.052,.252),(.090,.025,.014),m['mint'] if i<2 else m['teal'],.006,.003)
    for s in (-1,1):
        old=set(bpy.data.objects)
        slab('Paddle | electrode',(0,0,.030),(.235,.455,.047),m['steel'],.045,.009)
        slab('Paddle | impact rim',(0,0,.066),(.245,.466,.057),m['boot'],.049,.011)
        slab('Paddle | ceramic',(0,0,.106),(.237,.450,.059),m['pale'],.046,.012)
        for y in (-.136,.139):
            slab('Paddle | handle saddle',(0,y,.153),(.106,.095,.086),m['teal'],.025,.009)
        slab('Paddle | handle',(0,0,.206),(.100,.368,.065),m['teal'],.045,.016)
        for i in range(6):
            slab('Paddle | rubber finger ridge',(0,-.083+i*.033,.210),(.103,.012,.059),m['boot'],.005,.004)
        slab('Paddle | amber index',(0,.115,.240),(.058,.046,.013),m['amber'],.017,.005)
        transform_since(old,Matrix.Translation((s*.48,.023,0)) @ Matrix.Rotation(math.radians(-s*9),4,'Z'))
        cable('Monitor | paddle cord',[(s*.237,-.203,.132),(s*.259,-.272,.084),(s*.334,-.32,.031),
               (s*.454,-.287,.025),(s*.503,-.202,.074)],.016,m['boot'])
        cyl('Monitor | cable ferrule',(s*.235,-.214,.132),.026,.051,m['iron'],(90,0,0))
    med_cross(.207,.182,.251,.046,m['teal'])

def upgrade(m):
    # Elevated instrument bench, articulated inspection arm and etched augment wafer.
    for x in (-.42,.42):
        slab('Station | sole',(x,0,.049),(.190,.592,.089),m['boot'],.045,.012)
        slab('Station | support',(x,.008,.194),(.123,.432,.267),m['iron'],.043,.010)
        slab('Station | recessed support',(x,-.214,.19),(.072,.009,.146),m['seam'],.014,.004)
    slab('Station | service deck',(0,0,.330),(1.102,.689,.100),m['steel'],.078,.014)
    slab('Station | insulated edge',(0,0,.389),(1.11,.692,.047),m['iron'],.076,.007)
    slab('Station | work tile',(-.095,-.041,.414),(.766,.51,.023),m['blue'],.045,.005)
    slab('Station | patterned chip socket',(-.11,-.045,.444),(.34,.281,.040),m['seam'],.031,.006,(0,0,-6))
    wafer=set(bpy.data.objects)
    slab('Station | augment wafer',(-.11,-.045,.473),(.235,.189,.026),m['lilac'],.028,.005,(0,0,-6))
    for j in range(4):
        for s in (-1,1):
            slab('Station | plated contacts',(-.20+j*.059,-.045+s*.112,.468),(.024,.045,.009),m['brass'],.001,.001)
    for i in range(2):
        y=-.086+i*.055
        stripe('Station | etched up chevron',[(-.176,y,.491),(-.11,y+.034,.491),(-.044,y,.491)],.008,m['lamp'])
    transform_since(wafer,Matrix.Translation((0,.05,.127)))
    for s in (-1,1):
        for i in range(4):
            slab('Station | socket contacts',(-.20+.061*i,-.045+s*.090,.466),(.029,.044,.008),m['brass'],.003,.002)
    a=(.373,.168,.485); b=(.369,.164,.811); c=(-.022,.100,.952); d=(-.116,.016,.687)
    cyl('Arm | swivel boot',(a[0],a[1],.435),.109,.091,m['seam'],sides=32)
    cyl('Arm | swivel flange',(a[0],a[1],.479),.094,.041,m['brass'],sides=32)
    for j,(p,q) in enumerate(((a,b),(b,c),(c,d))):
        beam('Arm | enclosed link',p,q,.088 if j<2 else .066,.112 if j<2 else .073,m['lilac'] if j<2 else m['iron'],.011)
        pv,qv=V(p),V(q)
        beam('Arm | light-catching spine',pv.lerp(qv,.17)+V((0,-.054,.0)),pv.lerp(qv,.82)+V((0,-.054,.0)),.033,.026,m['pale'],.006)
    for x,y,z in (a,b,c):
        cyl('Arm | pivot',(x,y,z),.076,.160,m['iron'],(90,0,0),32,.006)
        cyl('Arm | ceramic hub',(x,y-.085,z),.049,.019,m['pale'],(90,0,0),32,.004)
        cyl('Arm | captive socket',(x,y-.097,z),.017,.008,m['seam'],(90,0,0),6,.001)
    for s in (-1,1):
        points=[(d[0]+s*.026,d[1],d[2]),(d[0]+s*.124,d[1],.669),(d[0]+s*.128,d[1],.611),(d[0]+s*.108,d[1],.600)]
        for p,q in zip(points,points[1:]):
            beam('Arm | pick head',p,q,.032,.046,m['steel'],.004)
        slab('Arm | insulated jaw',(d[0]+s*.117,d[1],.609),(.032,.050,.036),m['boot'],.004,.003)
    cyl('Arm | inspection lens',(d[0],d[1],.667),.023,.030,m['lamp'])
    cable('Arm | cable loom',[(.414,.206,.479),(.469,.199,.708),(.428,.196,.845),(.254,.153,.90),(.019,.138,.989),(-.063,.132,.949)],.013,m['boot'])
    panel_mark(.380,-.163,.415,m['paint'])
    edge_flecks('Station | scuffed edge',(-.391,-.344,.398),(.394,-.344,.398),(0,-1,0),.0023,32,(m['steel'],m['blue']),65)
    for x in (-.45,.45):
        for y in (-.242,.242):bolt(x,y,.415,.017,m['iron'],m['seam'])

BUILDERS={'ammo':ammo,'armor':armor,'grenade':grenade,'heal':heal,'reroll':reroll,'revive':revive,'upgrade':upgrade}

def build_service(name):
    bench('service')
    m=palette()
    before=set(bpy.data.objects)
    orientation=BUILDERS[name](m)
    if orientation is not None:
        transform_since(before,orientation)
    for ob in set(bpy.data.objects)-before:
        ob['catalogue subject']=True
