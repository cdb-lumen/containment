"""Small Cycles set-building vocabulary. All modelling dimensions are scene metres."""
import math
import os
import sys
from pathlib import Path
import bpy
from mathutils import Euler, Matrix, Vector as V

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
OUT = ROOT / os.environ.get('CONTAINMENT_ILLUSTRATION_OUTPUT', 'artifacts/nextgen/aaa-art/lookdev/astra')
sys.path.insert(0, str(ROOT / 'tools/assets/u10-keyart'))
import render_u10_v5 as archive

def rgb(code):
    vals = [int(code[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in vals)

def mat(name, color, metal=0, rough=.48, grain=.12, light=0):
    old = bpy.data.materials.get(name)
    if old: return old
    col = rgb(color)
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*col,1)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*col,1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if light:
        p.inputs['Emission Color'].default_value = (*col,1)
        p.inputs['Emission Strength'].default_value = light
    if grain:
        coord = nt.nodes.new('ShaderNodeTexCoord').outputs['Object']
        def noise(scale, detail):
            t = nt.nodes.new('ShaderNodeTexNoise')
            nt.links.new(coord, t.inputs['Vector'])
            t.inputs['Scale'].default_value = scale
            t.inputs['Detail'].default_value = detail
            return t.outputs['Fac']
        stain = noise(9,4)
        micro = noise(810,1.5)
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        for el,pos,mul in zip(ramp.color_ramp.elements,(.25,.78),(1-grain,1+grain)):
            el.position = pos
            el.color = (*[min(c*mul,1) for c in col],1)
        nt.links.new(stain,ramp.inputs[0])
        nt.links.new(ramp.outputs[0],p.inputs['Base Color'])
        r = nt.nodes.new('ShaderNodeMapRange')
        r.inputs['To Min'].default_value = max(.09,rough-.14)
        r.inputs['To Max'].default_value = min(1,rough+.14)
        nt.links.new(stain,r.inputs['Value'])
        nt.links.new(r.outputs[0],p.inputs['Roughness'])
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .18
        bump.inputs['Distance'].default_value = .00034
        nt.links.new(micro,bump.inputs['Height'])
        nt.links.new(bump.outputs[0],p.inputs['Normal'])
    return m

def mesh(name, verts, faces, material, loc=(0,0,0), bevel=0, rot=(0,0,0)):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    o = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    data.materials.append(material)
    if bevel:
        b = o.modifiers.new('Machined edge','BEVEL')
        b.width = bevel
        b.segments = 3
        b.harden_normals = True
        o.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return o

def prism(name,xy,h,loc,m,bevel=0,rot=(0,0,0)):
    pts = [(x,y,z) for z in (-h/2,h/2) for x,y in xy]
    n = len(xy)
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
    return mesh(name,pts,faces,m,loc,bevel,rot)

def slab(name,loc,size,m,cut=.03,bevel=.004,rot=(0,0,0)):
    x,y,z = [a/2 for a in size]
    c = min(cut,x*.9,y*.9)
    pts = [(-x+c,-y),(x-c,-y),(x,-y+c),(x,y-c),(x-c,y),(-x+c,y),(-x,y-c),(-x,-y+c)] if c>0 else [(-x,-y),(x,-y),(x,y),(-x,y)]
    return prism(name,pts,2*z,loc,m,bevel,rot)

def cyl(name,loc,r,h,m,rot=(0,0,0),sides=32,bevel=.001):
    xy=[(r*math.cos(math.tau*i/sides),r*math.sin(math.tau*i/sides)) for i in range(sides)]
    o=prism(name,xy,h,loc,m,bevel,rot)
    for p in list(o.data.polygons)[2:]:
        p.use_smooth = sides>12
    return o

def cable(name,pts,r,m,bezier=True):
    data = bpy.data.curves.new(name,'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 12
    data.bevel_depth = r
    data.bevel_resolution = 3
    data.use_fill_caps = True
    if bezier:
        s=data.splines.new('BEZIER')
        s.bezier_points.add(len(pts)-1)
        for p,co in zip(s.bezier_points,pts):
            p.co=co
            p.handle_left_type=p.handle_right_type='AUTO'
    else:
        s=data.splines.new('POLY')
        s.points.add(len(pts)-1)
        for p,co in zip(s.points,pts): p.co=(*co,1)
    o=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    data.materials.append(m)
    return o

def stamp(name,words,loc,size,m,rot=(0,0,0),align='LEFT',spacing=1.07):
    d=bpy.data.curves.new(name,'FONT')
    d.body=words
    d.font=bpy.data.fonts.load(str(ROOT/'public/fonts/BarlowCondensed-SemiBold.ttf'),check_existing=True)
    d.space_character=spacing
    d.size=size
    d.align_x=align
    d.resolution_u=4
    o=bpy.data.objects.new(name,d)
    bpy.context.collection.objects.link(o)
    d.materials.append(m)
    o.location=loc
    o.rotation_euler=tuple(math.radians(a) for a in rot)
    return o

def bolt(x,y,z,r,steel,hole):
    cyl('Fastener collar',(x,y,z),r,.0035,steel,sides=20)
    cyl('Socket',(x,y,z+.0019),r*.48,.0011,hole,sides=6,bevel=0)

def area(name,where,at,watts,size,color,aspect=1):
    light=bpy.data.lights.new(name,'AREA')
    o=bpy.data.objects.new(name,light)
    bpy.context.collection.objects.link(o)
    o.location=where
    o.rotation_euler=(V(at)-o.location).to_track_quat('-Z','Y').to_euler()
    light.energy=watts
    light.color=rgb(color)
    light.shape='RECTANGLE'
    light.size=size
    light.size_y=size*aspect
    return o

def camera(s,c):
    data=bpy.data.cameras.new('Illustration lens')
    o=bpy.data.objects.new(data.name,data)
    bpy.context.collection.objects.link(o)
    o.location=c['from']
    o.rotation_euler=(V(c['at'])-o.location).to_track_quat('-Z','Y').to_euler()
    o.rotation_euler.rotate_axis('Z',math.radians(c.get('roll',0)))
    data.lens=c['lens']
    focus=c.get('focus',c['at'])
    data.dof.use_dof=bool(c.get('fstop'))
    data.dof.focus_distance=(V(focus)-o.location).length
    data.dof.aperture_fstop=c.get('fstop',5.6)
    data.dof.aperture_blades=7
    s.camera=o
    return o

def init(spec, w,h,samples):
    s=archive.reset_cycles(w,h,samples,spec.get('exposure',0))
    s.cycles.seed=19
    s.cycles.max_bounces=5
    s.cycles.diffuse_bounces=2
    s.cycles.glossy_bounces=3
    s.cycles.volume_bounces=0
    s.cycles.transparent_max_bounces=5
    s.cycles.sample_clamp_indirect=4
    s.cycles.adaptive_threshold=.035
    s.render.film_transparent=spec.get('alpha',False)
    s.render.image_settings.compression=28
    bg=s.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value=(*rgb('8dabb0'),1)
    bg.inputs[1].default_value=.18
    s.view_settings.look='AgX - Medium High Contrast'
    return s

def arsenal(frame):
    with bpy.data.libraries.load(str(OUT/'work/arsenal.blend')) as (_,dst):
        dst.collections=['KA12 beauty cast']
    col=dst.collections[0]
    bpy.context.scene.collection.children.link(col)
    bpy.context.view_layer.update()
    for o in col.objects:
        o.matrix_world=frame @ o.matrix_world
        o['arsenal casting']=True
    return col

def fit_cast(s,cam,limit,predicate=None,center=(.5,.5),include_curves=False):
    from bpy_extras.object_utils import world_to_camera_view
    bpy.context.view_layer.update()
    corners=[]
    for o in s.objects:
        if o.hide_render or not o.visible_camera or (predicate and not predicate(o)): continue
        if include_curves and o.type=='CURVE':
            corners.extend(o.matrix_world @ V(p) for p in o.bound_box)
        if o.type!='MESH': continue
        vs=o.data.vertices
        corners.extend(o.matrix_world @ vs[i].co for i in range(0,len(vs),max(1,len(vs)//12000)))
    if not corners:
        raise ValueError('Camera fit needs a visible mesh. Check the stage, catalogue asset and collection name.')
    def rect():
        proj=[world_to_camera_view(s,cam,w) for w in corners]
        return [min(p.x for p in proj),max(p.x for p in proj),min(p.y for p in proj),max(p.y for p in proj)]
    x0,x1,y0,y1=rect()
    cam.data.lens*=min(limit[0]/(x1-x0),limit[1]/(y1-y0))
    bpy.context.view_layer.update()
    x0,x1,y0,y1=rect()
    cam.data.shift_x+=(x1+x0)/2-center[0]
    cam.data.shift_y+=((y1+y0)/2-center[1])*s.render.resolution_y/s.render.resolution_x

def place_eye(scene,cam,objects,eye,base,target):
    """Keep the creature on its deck while fitting a specified narrative eye-line."""
    from bpy_extras.object_utils import world_to_camera_view
    base,eye=V(base),V(eye)
    scale=1
    dx=0
    def projected(s,x):
        p=base+s*(eye-base)+V((x,0,0))
        return world_to_camera_view(scene,cam,p)
    for _ in range(4):
        p=projected(scale,dx)
        a=projected(scale+.001,dx)-p
        b=projected(scale,dx+.001)-p
        du,dv=target[0]-p.x,target[1]-p.y
        det=a.x*b.y-b.x*a.y
        scale+=.001*(du*b.y-b.x*dv)/det
        dx+=.001*(a.x*dv-du*a.y)/det
    tx=Matrix.Translation(base+V((dx,0,0))) @ Matrix.Scale(scale,4) @ Matrix.Translation(-base)
    for o in objects: o.matrix_world=tx @ o.matrix_world
    print('Eye-line',tuple(round(v,3) for v in target),'scale',round(scale,3),'translation',round(dx,3),flush=True)

def cast_asset(spec):
    """Place an additional plain GLB or named .blend collection in a catalogue shot."""
    path=ROOT/spec['path']
    before=set(bpy.data.objects)
    if path.suffix=='.blend':
        with bpy.data.libraries.load(str(path)) as (_,dst):
            dst.collections=[spec['collection']]
        bpy.context.scene.collection.children.link(dst.collections[0])
    else:
        bpy.ops.import_scene.gltf(filepath=str(path))
    objects=set(bpy.data.objects)-before
    archive.hide_gltf_helpers()
    bpy.context.view_layer.update()
    tx=Matrix.Translation(spec.get('loc',[0,0,0])) @ Matrix.Rotation(math.radians(spec.get('yaw',0)),4,'Z') @ Matrix.Scale(spec.get('scale',1),4)
    for o in objects:
        if o.parent not in objects:o.matrix_world=tx @ o.matrix_world
        if o.type=='MESH':o['catalogue subject']=True
