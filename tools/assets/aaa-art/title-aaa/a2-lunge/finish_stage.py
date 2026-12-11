"""Physical cloth, ceramic and brushed metal, plus a curved, tinted visor reflection."""
import math
from bpy_extras.object_utils import world_to_camera_view
from studio import *

def material_finish(scene):
    for m in bpy.data.materials:
        if not m.node_tree: continue
        nt=m.node_tree
        p=next((n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not p: continue
        role=m.get('k12Role','')
        fabric=role in ('fabric','webbing') or 'woven pouches' in m.name
        paint=role in ('ceramic','amber')
        steel=m.name.startswith('KA12 |') and ('steel' in m.name or 'alloy' in m.name)
        if not (fabric or paint or steel): continue
        coord=nt.nodes.new('ShaderNodeTexCoord').outputs['Object']
        if fabric:
            weft=nt.nodes.new('ShaderNodeTexWave')
            warp=nt.nodes.new('ShaderNodeTexWave')
            for n,axis,freq in ((weft,'Z',125),(warp,'X',170)):
                n.bands_direction=axis
                n.inputs['Scale'].default_value=freq
                n.inputs['Distortion'].default_value=.60
                nt.links.new(coord,n.inputs['Vector'])
            weave=nt.nodes.new('ShaderNodeMath')
            weave.operation='MULTIPLY'
            nt.links.new(weft.outputs['Fac'],weave.inputs[0])
            nt.links.new(warp.outputs['Fac'],weave.inputs[1])
            height=weave.outputs[0]
            p.inputs['Sheen Weight'].default_value=.22
        else:
            stretch=nt.nodes.new('ShaderNodeVectorMath')
            stretch.operation='MULTIPLY'
            stretch.inputs[1].default_value=(.85,3.8,29) if paint else (1,45,2)
            nt.links.new(coord,stretch.inputs[0])
            hair=nt.nodes.new('ShaderNodeTexNoise')
            hair.inputs['Scale'].default_value=91 if paint else 125
            hair.inputs['Detail'].default_value=2.1
            nt.links.new(stretch.outputs[0],hair.inputs['Vector'])
            contrast=nt.nodes.new('ShaderNodeMapRange')
            for key,val in (('From Min',.65),('From Max',.73),('To Min',.2),('To Max',.80)):
                contrast.inputs[key].default_value=val
            nt.links.new(hair.outputs['Fac'],contrast.inputs['Value'])
            height=contrast.outputs[0]
            if paint:
                p.inputs['Coat Weight'].default_value=.15
                p.inputs['Coat Roughness'].default_value=.29
            else:
                tangent=p.inputs.get('Anisotropic IOR Level') or p.inputs.get('Anisotropic')
                if tangent: tangent.default_value=.44
        normal=p.inputs['Normal']
        old=normal.links[0].from_socket if normal.links else None
        bump=nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.21 if fabric else .12
        bump.inputs['Distance'].default_value=.00040 if fabric else .00017
        nt.links.new(height,bump.inputs['Height'])
        if old: nt.links.new(old,bump.inputs['Normal'])
        nt.links.new(bump.outputs['Normal'],normal)
    # A thin mucous film breaks up the oral rims. Ribbed keratin on the lead arm
    # should catch isolated glints where the long crown light grazes its edge.
    brute=next(o for o in scene.objects if o.name.startswith('Frozen k11-brute-base'))
    m=brute.data.materials[0]
    nt=m.node_tree
    p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    coat=nt.nodes.new('ShaderNodeTexNoise')
    coords=nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(coords.outputs['Generated'],coat.inputs['Vector'])
    coat.inputs['Scale'].default_value=38
    coat.inputs['Detail'].default_value=3
    scale=nt.nodes.new('ShaderNodeMapRange')
    for key,value in (('From Min',.34),('From Max',.68),('To Min',.03),('To Max',.36)):
        scale.inputs[key].default_value=value
    nt.links.new(coat.outputs['Fac'],scale.inputs['Value'])
    nt.links.new(scale.outputs[0],p.inputs['Coat Weight'])
    p.inputs['Coat Roughness'].default_value=.22
    lips=bpy.data.materials.get('Brood | tightly drawn lips')
    if lips:
        lp=next(n for n in lips.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        lp.inputs['Coat Weight'].default_value=.58
        lp.inputs['Coat Roughness'].default_value=.12
    for name in ('Brood | inner dental arcade', 'Brood | palatal film', 'Brood | compound amber eye'):
        m=bpy.data.materials[name]
        enamel=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        enamel.inputs['Coat Weight'].default_value=.64
        enamel.inputs['Coat Roughness'].default_value=.10
        if name.endswith('eye'):
            enamel.inputs['Emission Strength'].default_value=5.1
    film=bpy.data.materials['Brood | palatal film']
    saliva=next(n for n in film.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    saliva.inputs['Transmission Weight'].default_value=.48
    saliva.inputs['IOR'].default_value=1.335
    saliva.inputs['Roughness'].default_value=.075
    # The existing strands are ring meshes in world coordinates. Pin a viscous
    # bead to each strand at its narrowest point without changing the jaw line.
    for strand in [o for o in scene.objects if o.name.startswith('Maw | stretched film')]:
        rings=strand.data.vertices
        centers=[sum((strand.matrix_world @ rings[j+k].co for k in range(6)),V())/6
                 for j in range(0,len(rings),6)]
        center=centers[-2].lerp(centers[-1],.32)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=center)
        bead=bpy.context.object
        bead.name='Maw | film bead'
        bead.scale=(.0046,.0046,.0090)
        bead.data.materials.append(film)
        bead['plate']='midground'
        for face in bead.data.polygons: face.use_smooth=True
    # Highlights on the primary teeth follow the game's atlas. Separate ivory from
    # green keratin and purple muscle by the warm RGB channel order of the source.
    color=p.inputs['Base Color'].links[0].from_socket
    channel=nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(color,channel.inputs['Color'])
    ivory=nt.nodes.new('ShaderNodeMath')
    ivory.operation='SUBTRACT'
    nt.links.new(channel.outputs['Green'],ivory.inputs[0])
    nt.links.new(channel.outputs['Blue'],ivory.inputs[1])
    wet=nt.nodes.new('ShaderNodeMapRange')
    wet.inputs['From Min'].default_value=.035
    wet.inputs['From Max'].default_value=.19
    wet.inputs['To Min'].default_value=0
    wet.inputs['To Max'].default_value=.80
    nt.links.new(ivory.outputs[0],wet.inputs['Value'])
    coat_weight=nt.nodes.new('ShaderNodeMath')
    coat_weight.operation='MAXIMUM'
    nt.links.new(scale.outputs[0],coat_weight.inputs[0])
    nt.links.new(wet.outputs[0],coat_weight.inputs[1])
    nt.links.new(coat_weight.outputs[0],p.inputs['Coat Weight'])
    p.inputs['Coat Roughness'].default_value=.14
    # Large illuminators still light the helmet, but their rectangular reflections
    # should never replace the silhouette of the incident in the dark glass.
    for light in bpy.data.lights:
        if light.type=='AREA':
            light.specular_factor=.32

def reflection(scene,cam,at_frame,work):
    # Photograph the real posed brood from the helmet side of the torn bulkhead.
    # Bake that reverse view into the smoked dielectric's curved reflection field.
    w,h=scene.render.resolution_x,scene.render.resolution_y
    samples=scene.cycles.samples
    min_samples=scene.cycles.adaptive_min_samples
    oldcamera=scene.camera
    pickup=camera(scene,{'from':(.92,-.12,1.91),'at':(.055,.54,1.45),'lens':26})
    scene.render.resolution_x,scene.render.resolution_y=720,480
    scene.cycles.samples=20
    scene.cycles.adaptive_min_samples=4
    hidden=[o for o in scene.objects if o.get('plate') in ('hero','foreground','fog') and o.visible_camera]
    for o in hidden:o.visible_camera=False
    scene.render.filepath=str(work/'visor-pickup.png')
    bpy.ops.render.render(write_still=True)
    for o in hidden:o.visible_camera=True
    scene.camera=oldcamera
    scene.render.resolution_x,scene.render.resolution_y=w,h
    scene.cycles.samples=samples
    scene.cycles.adaptive_min_samples=min_samples
    body=next(o for o in scene.objects if o.get('plate')=='hero' and 'body-high' in o.name)
    faces=[p for p in body.data.polygons if body.data.materials[p.material_index].get('k12Role')=='visor']
    verts=[body.matrix_world @ v.co for v in body.data.vertices]
    # Sample the reverse view across the curved lens. Its ellipsoidal projection
    # compresses the return at the edges. The glass retains its real specular lobes.
    from math import asin
    projection={i:world_to_camera_view(scene,cam,verts[i]) for i in {v for f in faces for v in f.vertices}}
    u0,u1=min(p.x for p in projection.values()),max(p.x for p in projection.values())
    v0,v1=min(p.y for p in projection.values()),max(p.y for p in projection.values())
    uv=body.data.uv_layers.new(name='Smoked ellipsoid | reverse camera')
    for f in faces:
        for index in f.loop_indices:
            p=projection[body.data.loops[index].vertex_index]
            u=(p.x-u0)/(u1-u0)
            v=(p.y-v0)/(v1-v0)
            xn=2*u-1
            azimuth=asin(max(-.999,min(.999,xn)))/1.30
            uv.data[index].uv=(.515-.47*azimuth,.55+(v-.50)*1.05+.15*xn*xn)
    for m in set(body.data.materials[p.material_index] for p in faces):
        nt=m.node_tree
        p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
        coord=nt.nodes.new('ShaderNodeUVMap')
        coord.uv_map=uv.name
        img=nt.nodes.new('ShaderNodeTexImage')
        img.image=bpy.data.images.load(str(work/'visor-pickup.png'),check_existing=False)
        img.extension='EXTEND'
        nt.links.new(coord.outputs[0],img.inputs['Vector'])
        tint=nt.nodes.new('ShaderNodeMixRGB')
        tint.blend_type='MULTIPLY'
        tint.inputs[0].default_value=1
        tint.inputs[2].default_value=(.64,.78,.82,1)
        nt.links.new(img.outputs['Color'],tint.inputs[1])
        nt.links.new(tint.outputs[0],p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value=1.1
        p.inputs['Metallic'].default_value=.065
        p.inputs['Base Color'].default_value=(.010,.018,.023,1)
        p.inputs['Specular IOR Level'].default_value=.12
        p.inputs['Roughness'].default_value=.115
        p.inputs['Coat Weight'].default_value=.055
        p.inputs['Coat Roughness'].default_value=.084
    print('Visor projection',u0,u1,v0,v1,flush=True)
