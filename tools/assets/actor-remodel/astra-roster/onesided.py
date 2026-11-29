"""Match Three's single-sided opaque actor draw in Cycles. Review scene only."""
import bpy
from bpy.app.handlers import persistent

@persistent
def cull_backfaces(scene):
    for ob in scene.objects:
        if ob.type!='MESH' or not ob.find_armature():
            continue
        for material in ob.data.materials:
            if not material or material.get('singleSidedStudio'):
                continue
            tree=material.node_tree
            output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
            source=output.inputs['Surface'].links[0].from_socket
            mix=tree.nodes.new('ShaderNodeMixShader')
            tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['Backfacing'],mix.inputs[0])
            tree.links.new(source,mix.inputs[1])
            tree.links.new(tree.nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[2])
            tree.links.new(mix.outputs[0],output.inputs['Surface'])
            material['singleSidedStudio']=True

bpy.app.handlers.render_pre.append(cull_backfaces)
