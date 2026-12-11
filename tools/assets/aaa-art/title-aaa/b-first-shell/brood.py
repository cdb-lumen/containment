"""Game creatures for the first-shell key art: plain GLBs, one baked animation frame,
an optional rearing adjustment of the Brute's own rig, render-time skin detail."""
import math
import bpy
from mathutils import Matrix, Vector as V
from studio import archive, mat, rgb

def _turn(arm, bone, degrees, axis, pivot=None):
    b = arm.pose.bones[bone]
    mw = arm.matrix_world
    world = mw @ b.matrix
    p = V(pivot) if pivot is not None else world.translation.copy()
    tx = Matrix.Translation(p) @ Matrix.Rotation(math.radians(degrees), 4, V(axis)) @ Matrix.Translation(-p)
    b.matrix = mw.inverted() @ tx @ world
    bpy.context.view_layer.update()

def rear(arm, r):
    """Lift the fore body about the hind hips, keep the hind legs planted, spread the clubs."""
    pitch = r.get('pitch', 0)
    if pitch:
        _turn(arm, 'chest', -pitch, (0, 1, 0), (-1.3, 0, 2.0))
        _turn(arm, 'tail', pitch * r.get('tailKeep', .85), (0, 1, 0))
    for side, s in (('l', 1), ('r', -1)):
        up, spread, elbow, claw = r.get('club' + side.upper(), r.get('club', (0, 0, 0, 0)))
        _turn(arm, f'shoulder.{side}', -up, (0, 1, 0))
        _turn(arm, f'shoulder.{side}', s * spread, (1, 0, 0))
        _turn(arm, f'forearm.{side}', -elbow, (0, 1, 0))
        _turn(arm, f'claw.{side}', -claw, (0, 1, 0))
        lil = r.get('little', 0)
        if lil: _turn(arm, f'shoulders.{side}', -lil, (0, 1, 0))
    if r.get('neck'): _turn(arm, 'neck', -r['neck'], (0, 1, 0))
    if r.get('neckYaw'): _turn(arm, 'neck', r['neckYaw'], (0, 0, 1))
    if r.get('headYaw'): _turn(arm, 'head', r['headYaw'], (0, 0, 1))
    if r.get('jaw'):
        _turn(arm, 'jaw', r['jaw'], (0, 1, 0))

def creature(desc):
    """Import a plain game creature, pose it, freeze it as a mesh and stand it on the deck."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(archive.ROOT / 'public/assets/models/plain' / f"{desc['file']}.glb"))
    imported = [o for o in bpy.data.objects if o not in before]
    archive.hide_gltf_helpers()
    arm = next(o for o in imported if o.type == 'ARMATURE')
    keep = [o for o in imported if o.type == 'MESH' and o.name.split('.')[0] == desc['mesh']]
    aspect = float(keep[0].get('k11Aspect', 1)) if keep else 1
    archive.pose_nla(arm, desc['pose'], desc['frame'])
    if desc.get('rear'): rear(arm, desc['rear'])
    face = None
    if 'head' in arm.pose.bones:
        hb = arm.pose.bones['head']
        face = arm.matrix_world @ (hb.head + (hb.tail - hb.head) * desc.get('faceAlong', 1.0))
    graph = bpy.context.evaluated_depsgraph_get()
    frozen = []
    for o in keep:
        ev = o.evaluated_get(graph)
        data = bpy.data.meshes.new_from_object(ev, depsgraph=graph, preserve_all_data_layers=True)
        copy = bpy.data.objects.new('Frozen ' + o.name, data)
        bpy.context.collection.objects.link(copy)
        copy.matrix_world = ev.matrix_world.copy()
        for p in data.polygons: p.use_smooth = True
        frozen.append(copy)
    for o in imported:
        o.hide_render = True
        o.hide_viewport = True
    # Aspect, height, yaw, deck contact.
    pts = [c.matrix_world @ v.co for c in frozen for v in c.data.vertices]
    lo = V((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = V((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    scale = desc['height'] / max(.05, (hi.z - lo.z) * aspect)
    centre = V(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    tx = (Matrix.Translation(V(desc['loc'])) @ Matrix.Rotation(math.radians(desc['yaw']), 4, 'Z')
          @ Matrix.Diagonal((scale, scale, scale * aspect, 1)) @ Matrix.Translation(-centre))
    for c in frozen: c.matrix_world = tx @ c.matrix_world
    bpy.context.view_layer.update()
    for c in frozen: skin(c, desc.get('wet', .5))
    if face is not None:
        face = tx @ face
        for c in frozen: c['face'] = list(face)
    return frozen

def skin(copy, wet):
    """Fine render-time relief and a wet sheen; base colours stay the game's."""
    for m in copy.data.materials:
        if not m or not m.use_nodes or m.get('bfs skin'): continue
        m['bfs skin'] = True
        nt = m.node_tree
        p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not p: continue
        normal = p.inputs['Normal']
        old = normal.links[0].from_socket if normal.links else None
        coord = nt.nodes.new('ShaderNodeTexCoord')
        vor = nt.nodes.new('ShaderNodeTexVoronoi')
        vor.feature = 'DISTANCE_TO_EDGE'
        vor.inputs['Scale'].default_value = 140
        nt.links.new(coord.outputs['Object'], vor.inputs['Vector'])
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 38
        noise.inputs['Detail'].default_value = 6
        nt.links.new(coord.outputs['Object'], noise.inputs['Vector'])
        add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'
        nt.links.new(vor.outputs['Distance'], add.inputs[0])
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = .35
        nt.links.new(noise.outputs['Fac'], mul.inputs[0])
        nt.links.new(mul.outputs[0], add.inputs[1])
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .22
        bump.inputs['Distance'].default_value = .0012
        if old: nt.links.new(old, bump.inputs['Normal'])
        nt.links.new(add.outputs[0], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], normal)
        # Wet sheen breaks up with the same noise so it reads as film, not plastic.
        rough = p.inputs['Roughness']
        if not rough.links:
            mr = nt.nodes.new('ShaderNodeMapRange')
            base = rough.default_value
            mr.inputs['To Min'].default_value = max(.12, base - .32 * wet)
            mr.inputs['To Max'].default_value = base
            nt.links.new(noise.outputs['Fac'], mr.inputs['Value'])
            nt.links.new(mr.outputs[0], rough)
        p.inputs['Coat Weight'].default_value = .18 * wet
        p.inputs['Coat Roughness'].default_value = .22
