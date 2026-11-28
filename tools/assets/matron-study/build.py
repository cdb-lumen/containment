"""Rebuild the Matron sculpt, GLB and two studio views with Blender -b -P."""
import math
import random
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[3] / 'artifacts/matron-study'
out.mkdir(parents=True, exist_ok=True)
rng = random.Random(1729)
pi = math.pi
sin, cos = math.sin, math.cos
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
parts = []

def skin(name, color, light, rough=.38, metallic=.13, glow=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*light, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bs = nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metallic
    bs.inputs['Coat Weight'].default_value = .22
    bs.inputs['Emission Color'].default_value = (*light, 1)
    bs.inputs['Emission Strength'].default_value = glow
    tex = nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 5
    ramp = nodes.new('ShaderNodeValToRGB')
    for stop, pos, shade in zip(ramp.color_ramp.elements, (.23,.79), (color,light)):
        stop.position, stop.color = pos, (*shade,1)
    links.new(tex.outputs['Fac'], ramp.inputs[0])
    links.new(ramp.outputs[0], bs.inputs['Base Color'])
    grain = nodes.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = 39
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .34
    bump.inputs['Distance'].default_value = .04
    links.new(grain.outputs['Fac'],bump.inputs['Height'])
    links.new(bump.outputs[0],bs.inputs['Normal'])
    return mat

shell = skin('Petrol black nacre', (.013,.026,.031), (.09,.18,.17))
lip = skin('Worn bronze shell margins', (.072,.045,.027), (.37,.23,.104))
bone = skin('Striated amber ivory', (.19,.105,.047), (.67,.49,.28))
sinew = skin('Flexor membrane', (.028,.009,.018), (.13,.046,.063), .49)
sac = skin('Vascular amethyst', (.094,.023,.088), (.48,.18,.36), .31,.08)
vein = skin('Brood vessels', (.077,.018,.049), (.23,.062,.117))
eye = skin('Lantern photophores', (.53,.11,.012), (1,.40,.041), .19,.12,1.6)

def finish(obj,name,mat):
    obj.name = name
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    parts.append(obj)
    return obj

def oval(name,center,scale,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=18,location=center)
    obj = bpy.context.object
    obj.scale = scale
    return finish(obj,name,mat)

def surface(name,verts,faces,mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    return finish(obj,name,mat)

def tube(name,points,radii,mat,flatten=1):
    # Bezier centreline sampled with Catmull-Rom tangents. End rings taper to a point.
    pts = list(map(Vector,points))
    samples = []
    for i in range(len(pts)-1):
        a,b,c,d = pts[max(0,i-1)],pts[i],pts[i+1],pts[min(len(pts)-1,i+2)]
        for j in range(6):
            t=j/6
            p = b+(c-a)*(.5*t)+(2*a-5*b+4*c-d)*(.5*t*t)+(3*b-a-3*c+d)*(.5*t**3)
            samples.append((p,max(.002,radii[i]*(1-t)+radii[i+1]*t)))
    samples.append((pts[-1],max(.002,radii[-1])))
    verts,faces=[],[]
    for i,(p,r) in enumerate(samples):
        direction=(samples[min(i+1,len(samples)-1)][0]-samples[max(i-1,0)][0]).normalized()
        if i==0:
            u=direction.cross(Vector((0,1,0)) if abs(direction.y)<.9 else Vector((0,0,1))).normalized()
        else:
            u=(u-direction*u.dot(direction)).normalized()
        v=direction.cross(u)
        for j in range(12):
            angle=2*pi*j/12
            verts.append(p+r*(cos(angle)*u+flatten*sin(angle)*v))
            if i:
                k=(i-1)*12+j
                n=(i-1)*12+(j+1)%12
                faces.append((k,n,n+12,k+12))
    faces.extend([tuple(reversed(range(12))),tuple(range(len(verts)-12,len(verts)))])
    return surface(name,verts,faces,mat)

def shield(name,center,width,length,height,mat,tilt=0):
    # A convex, keeled scute with swept posterior tip and a turned-under edge.
    verts,faces=[],[]
    for i in range(33):
        t=i/32
        w=max(.006,sin(pi*t)**.68)*(1.26-.60*t)
        for j in range(32):
            a=2*pi*j/32
            cross=sin(a)
            flute = .085*cos(13*a+3*t)*max(0,cross)*sin(pi*t)
            z=height*w*(max(0,cross)**1.5-.20*max(0,-cross)+flute)
            verts.append((center[0]+width*w*cos(a),center[1]+length*(t-.5),center[2]+z+tilt*(t-.5)))
            if i:
                k=(i-1)*32+j
                n=(i-1)*32+(j+1)%32
                faces.append((k,k+32,n+32,n))
    return surface(name,verts,faces,mat)

oval('Thoracic mantle',(0,-.38,1.03),(.77,1.02,.59),sinew)
oval('Gravid abdomen',(0,1.22,1.24),(.92,1.45,.86),sac)
for i in range(8):
    y=.18+i*.30
    w=math.sqrt(max(.03,1-((y-1.22)/1.45)**2))
    for s in (-1,1):
        pts=[]
        for j in range(10):
            a=.14+1.62*j/9
            pts.append((s*.94*w*sin(a),y+.17*sin(a)**2,1.24+.88*w*cos(a)))
        tube('Segmental brood rib',pts,[.017,.047,.065,.084,.095,.099,.09,.072,.043,.009],shell,.78)
        for k in range(2):
            a=.68+k*.45
            def vessel(dy,da):
                f=math.sqrt(max(.03,1-((y+dy-1.22)/1.45)**2))
                return (s*.935*f*sin(a+da),y+dy,1.24+.879*f*cos(a+da))
            tube('Subdermal vessel',[vessel(.04,0),vessel(.11,.03),vessel(.19,-.04),vessel(.26,-.09)],[.019,.014,.010,.003],vein)
    shield('Abdominal dorsal scute',(0,y,1.24+.86*w-.032),.33*w,.68,.16,shell,-.09)
for i in range(4):
    y=-1.12+i*.35
    shield('Overlapping mantle plate',(0,y,1.42+.10*sin(i*pi/3)),.52+.085*i,.91,.34,shell,.06)
    for s in (-1,1):
        tube('Lateral mantle spur',[(s*.38,y,1.57),(s*.60,y+.08,1.53),(s*(.79+.036*i),y+.31,1.44)],[.16,.11,.005],lip,.62)

oval('Cranial anchor',(0,-1.46,1.03),(.50,.55,.38),shell)
shield('Ivory facial shield',(0,-1.58,1.27),.46,.91,.21,bone,.16)
for s in (-1,1):
    tube('Cranial horn',[(s*.28,-1.6,1.39),(s*.42,-1.43,1.56),(s*.52,-1.17,1.77),(s*.50,-1.04,1.85)],[.12,.105,.049,.003],bone)
    tube('Serrated mandible',[(s*.31,-1.67,1.10),(s*.41,-1.97,.99),(s*.33,-2.15,.93),(s*.14,-2.25,1.0)],[.135,.12,.07,.002],bone,.75)
    for j in range(3):
        x=s*(.24+.087*j)
        y=-1.91+.114*j
        oval('Orbital rim',(x,y,1.26+.036*j),(.10,.097,.08),shell)
        oval('Amber ocellus',(x,y-.033,1.29+.036*j),(.064,.067,.052),eye)
    for j in range(4):
        f=j/4
        tube('Mandibular cutting tooth',[(s*(.38-.12*f),-2.04-.14*f,.97),(s*(.30-.12*f),-2.06-.14*f,.989),(s*(.27-.12*f),-2.09-.14*f,1.01)],[.038,.023,.002],bone)
    for j in range(3):
        x=.11+j*.075
        tube('Supraorbital keel',[(s*x,-1.95,1.32),(s*(x+.045),-1.79,1.44),(s*(x+.06),-1.59,1.45),(s*(x+.09),-1.41,1.41)],[.012,.031,.04,.009],bone)
    tube('Sensory palp',[(s*.21,-1.84,1.08),(s*.20,-2.20,.91),(s*.32,-2.47,.88),(s*.46,-2.66,1.01)],[.063,.039,.022,.003],shell)
    for i in range(4):
        y=-1.03+i*.54
        sweep=(-.95,-.42,.24,.84)[i]
        root=Vector((s*(.49+.10*sin(i)),y,1.18))
        knee=Vector((s*(1.31+.15*sin(i)),y+sweep*.53,1.54+.17*sin(i)))
        ankle=Vector((s*(1.64+.26*sin(i)),y+sweep,.36))
        toe=Vector((s*(1.68+.32*sin(i)),y+sweep-.22,.045))
        oval('Coxa socket',root,(.245,.24,.25),lip)
        tube('Armoured femur',[root,root.lerp(knee,.48)+Vector((0,0,.09)),knee],[.18,.235,.128],shell,.76)
        oval('Flexed knee',knee,(.14,.15,.15),sinew)
        tube('Knee spur',[knee,knee+Vector((s*.09,.08,.12)),knee+Vector((s*.15,.20,.23))],[.15,.094,.003],lip)
        for k in range(5):
            t=.27+.085*k
            p=root.lerp(knee,t)+Vector((0,0,.19))
            tube('Femoral growth line',[p+Vector((-.035*s,-.12,-.04)),p+Vector((0,-.08,.055)),p+Vector((.05*s,-.02,.066)),p+Vector((.085*s,.04,.048))],[.007,.023,.021,.004],lip)
        tube('Tapered tibia',[knee,knee.lerp(ankle,.28)+Vector((s*.065,0,0)),ankle],[.12,.16,.045],shell,.74)
        tube('Tarsal claw',[ankle,ankle.lerp(toe,.6),toe],[.061,.046,.003],bone)
        for k in range(3):
            p=knee.lerp(ankle,.29+k*.14)+Vector((s*.065,0,0))
            tube('Tibial barb',[p,p+Vector((s*.105,.04,.035)),p+Vector((s*.14,.08,.11))],[.038,.025,.002],lip)
    for i in range(6):
        y=.47+.29*i
        w=math.sqrt(1-((y-1.22)/1.45)**2)
        oval('Spiracle collar',(s*.916*w,y,1.24),(.068,.115,.088),lip)
        oval('Spiracle slit',(s*.95*w,y-.005,1.25),(.049,.072,.045),sinew)

# Ship a portable mesh with named materials; the native file retains procedural finishes.
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.object.join()
actor=bpy.context.object
actor.name='Lantern Brood | Gravid Matron'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# Bake the procedural base colour into vertex colours for the portable GLB.
# Blender noise graphs themselves are retained in the source scene.
from mathutils import noise
attr=actor.data.color_attributes.new(name='Carapace pigment',type='BYTE_COLOR',domain='CORNER')
for face in actor.data.polygons:
    mat=actor.material_slots[face.material_index].material
    stops=mat.node_tree.nodes.get('Color Ramp').color_ramp.elements
    for idx in face.loop_indices:
        p=actor.data.vertices[actor.data.loops[idx].vertex_index].co
        t=max(0,min(1,.48+.68*noise.noise_vector(p*5)[0]))
        attr.data[idx].color=tuple(stops[0].color[k]*(1-t)+stops[1].color[k]*t for k in range(3))+(1,)
for slot in actor.material_slots:
    mat=slot.material
    bs=mat.node_tree.nodes.get('Principled BSDF')
    mat.node_tree.links.remove(bs.inputs['Base Color'].links[0])
    bs.inputs['Base Color'].default_value=(1,1,1,1)
bpy.ops.export_scene.gltf(filepath=str(out/'matron.glb'),use_selection=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
for slot in actor.material_slots:
    mat=slot.material
    mat.node_tree.links.new(mat.node_tree.nodes.get('Color Ramp').outputs[0],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.035))
floor=bpy.context.object
floor.name='Studio floor'
fm=bpy.data.materials.new('Slate studio'); fm.use_nodes=True
fm.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.018,.025,.029,1)
floor.data.materials.append(fm)
def aim(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name,loc,color,power,size):
    light=bpy.data.lights.new(name,'AREA')
    light.energy,light.color,light.shape,light.size=power,color,'DISK',size
    obj=bpy.data.objects.new(name,light); scene.collection.objects.link(obj)
    obj.location=loc; aim(obj,(0,0,1))
area('Warm softbox',(-3,-4,7),(1,.83,.68),720,4)
area('Cool rim',(2,4,5),(.50,.80,1),1050,3.5)
area('Face fill',(4,-3,3),(.78,.87,1),380,3)
scene.world=bpy.data.worlds.new('Studio ambient')
scene.world.color=(.085,.085,.085)
bpy.ops.object.camera_add()
camera=bpy.context.object
scene.camera=camera
camera.data.type='ORTHO'
scene.render.engine='CYCLES'
scene.view_settings.look="AgX - Medium High Contrast"
scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.render.resolution_x=1280
scene.render.resolution_y=960
scene.render.resolution_percentage=100
for name,pos,scale in [('portrait',(4.8,-5.6,3.65),6.15),('game-angle',(2.1,-4.7,8),7.3)]:
    camera.location=pos
    aim(camera,(0,.02,.93))
    camera.data.ortho_scale=scale
    scene.render.filepath=str(out/(name+'.png'))
    if name=='portrait':
        bpy.ops.wm.save_as_mainfile(filepath=str(out/'matron.blend'))
    bpy.ops.render.render(write_still=True)
