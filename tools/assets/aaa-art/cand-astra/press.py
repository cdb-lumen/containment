"""Printed planes over the original Cycles lighting. Only the product book uses this treatment."""
from studio import bpy

def prepare_print(stage):
    # The beauty kit has longer serials on older shots. Retain one issued-unit stencil.
    marks = {'Arsenal | cradle serial', 'Armoury | issue mark'} if stage=='armoury' else {'Lid | issue name','Unit | transfer'}
    for o in bpy.context.scene.objects:
        if o.type=='FONT':
            if o.name.split('.')[0] in marks:
                o.data.body='07'
                if o.name=='Lid | issue name': o.data.size=.081
            else:
                o.hide_render=True
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        tree=m.node_tree
        base=next((n for n in tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if base is None or base.inputs['Emission Strength'].default_value:
            continue
        if stage!='armoury' and m.name in ('Counter | blue black ceramic','Counter | deep reveal','Counter | blue fascia'):
            # Retain sharp shaped reflections on the item. The rear panels only take the diffuse spill.
            deck=m.name=='Counter | blue black ceramic'
            base.inputs['Metallic'].default_value=.22 if deck else .045
            if not deck: base.inputs['Specular IOR Level'].default_value=.13
            for n in tree.nodes:
                if n.type=='MAP_RANGE':
                    n.inputs['To Min'].default_value=.52 if deck else .68
                    n.inputs['To Max'].default_value=.65 if deck else .78
        for n in tree.nodes:
            if n.type=='VALTORGB' and (m.name.startswith(('KA12','Counter','Travel case')) or 'Enamel' in m.name):
                for el in n.color_ramp.elements:
                    col=el.color
                    el.color=tuple(.38*col[i]+.62*m.diffuse_color[i] for i in range(3))+(1,)
        foreground=not m.name.startswith(('Counter','Travel case','Armoury | foil','Armoury | tamper'))
        # Matte ink laid over ceramic or metal. The metal bounce survives on radiused edges.
        toon=tree.nodes.new('ShaderNodeBsdfToon')
        toon.inputs['Color'].default_value=base.inputs['Base Color'].default_value
        color=base.inputs['Base Color']
        if color.is_linked:
            tree.links.new(color.links[0].from_socket,toon.inputs['Color'])
        toon.inputs['Size'].default_value=.79
        toon.inputs['Smooth'].default_value=.058
        mixed=tree.nodes.new('ShaderNodeMixShader')
        mixed.inputs[0].default_value=.46 if foreground else .28
        tree.links.new(base.outputs[0],mixed.inputs[1])
        tree.links.new(toon.outputs[0],mixed.inputs[2])
        tree.links.new(mixed.outputs[0],next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL').inputs['Surface'])
