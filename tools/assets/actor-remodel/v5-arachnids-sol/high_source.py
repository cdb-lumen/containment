"""Batch Blender's dependency-graph evaluation for the foundation OpenVDB recipe."""
from math import sqrt
import bpy
import numpy as np
import sculpt as S


def build_high(low, *, target_tris, relief_table, seed):
    co, totals, loops = S._mesh_arrays(low.data)
    parts = np.empty(len(totals), np.int32)
    low.data.attributes['v5_part'].data.foreach_get('value', parts)
    starts = np.concatenate([[0], np.cumsum(totals)[:-1]])
    voxel = sqrt(2 * S.surface_area(low) / target_tris)
    group = bpy.data.collections.new('V5 isolated remesh sources')
    bpy.context.scene.collection.children.link(group)
    pending = []
    coordinates, lengths, indices, labels = [], [], [], []
    offset = 0

    try:
        # Queue the same per-part cages and modifiers as sculpt.build_high,
        # but evaluate in one dependency graph rather than rebuilding the
        # graph after each short-lived part. Parts still remesh independently.
        for part in np.unique(parts):
            polygons = np.flatnonzero(parts == part)
            corners = np.concatenate([loops[starts[p]:starts[p]+totals[p]] for p in polygons])
            used, remapped = np.unique(corners, return_inverse=True)
            points = co[used]
            mesh = S._mesh_from_arrays('v5-part', points, totals[polygons], remapped)
            obj = bpy.data.objects.new('v5-part', mesh)
            group.objects.link(obj)
            pending.append((part, obj, mesh))
            extents = np.sort(np.ptp(points,axis=0))
            size = max(voxel*.3,min(voxel,float(extents[1])/5))
            sub = obj.modifiers.new('smooth','SUBSURF')
            sub.levels = sub.render_levels = 1 if size >= voxel*.6 else 2
            if extents[0] > size*2.5:
                remesh = obj.modifiers.new('voxel','REMESH')
                remesh.mode = 'VOXEL'
                remesh.voxel_size = size
                remesh.adaptivity = 0
                remesh.use_smooth_shade = True
        graph = bpy.context.evaluated_depsgraph_get()
        graph.update()
        for part,obj,_ in pending:
            evaluated = obj.evaluated_get(graph)
            pc,pt,pl = S._mesh_arrays(evaluated.to_mesh())
            evaluated.to_mesh_clear()
            if not len(pt):
                obj.modifiers.remove(obj.modifiers['voxel'])
                graph.update()
                evaluated = obj.evaluated_get(graph)
                pc,pt,pl = S._mesh_arrays(evaluated.to_mesh())
                evaluated.to_mesh_clear()
            coordinates.append(pc)
            lengths.append(pt)
            indices.append(pl+offset)
            labels.append(np.full(len(pt),part,np.int32))
            offset += len(pc)
    finally:
        for _,obj,mesh in pending:
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(mesh)
        bpy.data.collections.remove(group)

    face_lengths = np.concatenate(lengths)
    mesh = S._mesh_from_arrays(low.name+'-high',np.concatenate(coordinates),
                              face_lengths,np.concatenate(indices))
    high = bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(high)
    high.matrix_world = low.matrix_world
    attr = mesh.attributes.new('v5_part','INT','FACE')
    attr.data.foreach_set('value',np.concatenate(labels))
    for poly in mesh.polygons:
        poly.use_smooth = True
    S._transfer_surface_data(low,high)
    S._displace(high,relief_table,seed)
    print(f'V5 high {high.name}: {int(np.sum(face_lengths-2))} tris, voxel {voxel:.4f}',flush=True)
    return high
