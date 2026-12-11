"""Fit each game's display mesh and its projected silhouette into the travel case."""
from studio import *
from arsenal import restore_castings

def cast_edges(parts):
    edges=[]
    for o in parts:
        if o.type!='MESH': continue
        coords=[o.matrix_world @ v.co for v in o.data.vertices]
        edges.extend((coords[e.vertices[0]],coords[e.vertices[1]]) for e in o.data.edges)
    return edges

def section(edges,x):
    return [a.lerp(b,(x-a.x)/(b.x-a.x)) for a,b in edges
            if min(a.x,b.x)<=x<=max(a.x,b.x) and abs(b.x-a.x)>1.e-7]

def outer_profile(vertices):
    # Intersect the actual display faces with a row of parallel lines across the foam.
    # A single outer rim leaves dark foam intact inside the small negative spaces.
    lo=min(min(a.x,b.x) for a,b in vertices)
    hi=max(max(a.x,b.x) for a,b in vertices)
    top=[]; bottom=[]
    for i in range(81):
        x=lo+.00001+(hi-lo-.00002)*i/80
        ys=[a.y+(b.y-a.y)*((x-a.x)/(b.x-a.x)) for a,b in vertices
            if min(a.x,b.x)<=x<=max(a.x,b.x) and abs(b.x-a.x)>1.e-7]
        if ys:
            top.append((x,max(ys)+.018))
            bottom.append((x,min(ys)-.018))
    x0,_=top[0]; x1,_=top[-1]
    return [(x0-.013,bottom[0][1]+.01),*bottom,(x1+.013,bottom[-1][1]+.01),
            (x1+.013,top[-1][1]-.01),*reversed(top),(x0-.013,top[0][1]-.01)]

def saddle_section(edges,x):
    # The lower convex envelope of the display mesh transfers the load into the well bed.
    heights={}
    for p in section(edges,x):
        y=round(p.y,5)
        heights[y]=min(heights.get(y,p.z),p.z)
    hull=[]
    for point in sorted(heights.items()):
        while len(hull)>1:
            a,b=hull[-2:]
            cross=(b[0]-a[0])*(point[1]-a[1])-(b[1]-a[1])*(point[0]-a[0])
            if cross>0: break
            hull.pop()
        hull.append(point)
    if len(hull)<2: raise ValueError('Case saddle missed its casting')
    bottom=.106
    surface=[]
    for i in range(19):
        t=.008+.984*i/18
        y=hull[0][0]+t*(hull[-1][0]-hull[0][0])
        a,b=next((a,b) for a,b in zip(hull,hull[1:]) if a[0]<=y<=b[0])
        z=a[1]+(b[1]-a[1])*(y-a[0])/(b[0]-a[0])
        surface.append((y,max(bottom+.005,z+.002)))
    return [(surface[0][0],bottom),(surface[-1][0],bottom),*reversed(surface)]

def rocket_saddles(edges):
    foam=mat('Travel case | shaped shoulder pad','425157',.045,.90,.38)
    welt=mat('Travel case | pad edge','303b3f',.03,.86,.27)
    for name,x in (('Aft',-.65),('Forward',.593)):
        verts=[]; width=.104
        for dx in (-width/2,width/2):
            verts.extend((x+dx,y,z) for y,z in saddle_section(edges,x+dx))
        n=len(verts)//2
        faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
        faces.extend((j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n))
        ob=mesh(name+' | formed transport cushion',verts,faces,foam,bevel=.004)
        ob.data.materials.append(welt)
        ob.data.polygons[0].material_index=ob.data.polygons[1].material_index=1

def lay_cast(product,port_side):
    if product=='shotgun':
        cast=list(arsenal(Matrix.Identity(4)).objects)
    else:
        cast=restore_castings(product)
        before=set(bpy.data.objects)
        casting_transfers(product)
        cast+=list(set(bpy.data.objects)-before)
    bpy.context.view_layer.update()
    roll={'pistol':84,'rifle':80,'shotgun':75,'plasma':77,'rocket':57}[product]
    yaw=0 if port_side else math.pi
    frame=Matrix.Rotation(yaw,4,'Z') @ Matrix.Rotation(math.radians(-roll if port_side else roll),4,'X') @ Matrix.Rotation(math.pi/2,4,'Z')
    pts=[frame @ o.matrix_world @ v.co for o in cast if o.type=='MESH' for v in o.data.vertices]
    low=V([min(p[k] for p in pts) for k in range(3)])
    high=V([max(p[k] for p in pts) for k in range(3)])
    size=high-low
    scale=min(1.71/size.x,.65/size.y)
    loc=V((0,.042,.110))-scale*V(((high.x+low.x)/2,(high.y+low.y)/2,low.z))
    tx=Matrix.Translation(loc) @ Matrix.Scale(scale,4) @ frame
    rubber=mat('Casting | molded grip insert','354043',.035,.85,.27)
    for o in cast:
        o.matrix_world=tx @ o.matrix_world
        o['arsenal casting']=True
        if o.type=='MESH':
            o['catalogue subject']=True
            if 'grip' in o.name.lower() and any(k in o.name.lower() for k in ('panel','rib','cheek','wrap','pad')):
                o.data.materials[0]=rubber
    bpy.context.view_layer.update()
    edges=cast_edges(cast)
    if product=='rocket': rocket_saddles(edges)
    return outer_profile(edges)

def case_tag(product,port_side):
    # A woven lift tab, its anchor and a pictographic inspection token in the spare bay.
    cloth=mat('Packing | ochre webbing','96703f',.02,.91,.35)
    dark=mat('Packing | woven hem','5f4d36',.02,.90,.2)
    steel=mat('Packing | gunmetal clamp','74807b',.65,.43)
    shell=mat('Packing | enamel tag','334a51',.25,.62)
    ivory=mat('Packing | stencil','cbbd91',.16,.56)
    before=set(bpy.data.objects)
    xs=[.40,.46,.54,.64,.76,.82]
    zs=[.17,.18,.204,.223,.201,.172]
    verts=[(x,y,z) for x,z in zip(xs,zs) for y in (-.38,-.31)]
    mesh('Lifting tape',verts,[(i,i+2,i+3,i+1) for i in range(0,len(verts)-2,2)],cloth)
    for y in (-.375,-.315):
        cable('Stitched selvage',[(x,y,z+.0015) for x,z in zip(xs,zs)],.0018,dark,False)
    for x in (.40,.82):
        slab('Lift strap | anchor',(x,-.345,.170),(.034,.091,.012),steel,.008,.003)
    slab('Inspection | enamel token',(.64,-.342,.221),(.127,.091,.012),shell,.013,.003,(0,0,-8))
    arrow=[(-.036,-.007),(.006,-.007),(.006,-.020),(.039,0),(.006,.020),(.006,.007),(-.036,.007)]
    prism('Packing | lift arrow',arrow,.001,(.639,-.342,.228),ivory,0,(0,0,-8))
    placement={
        'pistol':((-.066,-.196,.162),.64),
        'rifle':((.53,-.301,.162),.74),
        'plasma':((.56,-.316,.162),.81),
    }
    center,reduction=placement.get(product,((.61,-.345,.162),1))
    tx=Matrix.Translation(center) @ Matrix.Scale(reduction,4) @ Matrix.Translation((-.61,.345,-.162))
    if port_side:
        tx=Matrix.Translation((0,2*center[1],0)) @ Matrix.Rotation(math.pi,4,'Z') @ tx
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before: o.matrix_world=tx @ o.matrix_world

def casting_transfers(product):
    from wear import edge_flecks
    # Artwork on the visible casing faces follows the native panel locations.
    faces={'pistol':(.0457,.116,.039,.037),'rifle':(.062,-.026,.061,.041),
           'plasma':(.079,.111,.067,.041),'rocket':(.131,-.258,.186,.060)}
    depth,mark_at,mark_height,mark_size=faces[product]
    ink=mat('Armoury | pale transfer','dacdad',.11,.61,.12)
    ochre=mat('Armoury | amber transfer','bd924f',.10,.64,.20)
    primer=mat('Armoury | rubbed coating','627173',.38,.54,.24)
    bare=mat('Armoury | raw alloy','a9ada3',.57,.41,.22)
    for side in (-1,1):
        forward=({'pistol':.074,'rifle':-.152}.get(product,mark_at) if side<0 else mark_at)
        height,size=(.004,.025) if product=='pistol' and side<0 else (mark_height,mark_size)
        rotation=(90,0,90*side)
        stamp('Armoury | issue mark','07',(side*(depth+.0008),-forward,height-size*.3),size,ink,rotation,'CENTER')
        for i in range(3):
            y=-forward-.035-.012*i
            slab('Armoury | inspection bar',(side*(depth+.0006),y,height),(.001,.004,size*.69),ochre,0,0,(10,0,0))
        if product=='rifle':
            slab('Optic | inset identity panel',(side*.0457,.047,.225),(.0018,.085,.025),primer,.003,.001)
            for k in (-1,1):
                cyl('Optic | panel rivet',(side*.047,.047+k*.030,.226),.0035,.002,bare,(0,90,0),12)
        length=.083 if product=='pistol' else .142
        edge_flecks('Casting | rub at corner',(side*(depth+.0007),-forward-length,height+.021),
                    (side*(depth+.0007),-forward+.025,height+.021),(side,0,0),.0014,18,(primer,bare),34+side)
