"""Optical depth for the Carrier's opaque PBR skin, baked in its own sac chart."""
from math import pi, tau

import bpy
import numpy as np
import pbr_baker as B


def emphasize_sac_uv(lows, factor=1.85):
    """Give the exposed sac more texels without spending a second material/draw."""
    view_layer=bpy.context.view_layer
    bpy.ops.object.select_all(action='DESELECT')
    for low in lows:
        mesh=low.data
        uv=mesh.uv_layers['Atlas']
        # The chamber is the first recorded part in both ranks. Its UVs were
        # separated at the caps and dorsal wrap by the foundation unwrapper.
        parts=mesh.attributes['v5_part']
        loops=[i for p in mesh.polygons if parts.data[p.index].value==0 for i in p.loop_indices]
        center=np.mean([uv.data[i].uv[:] for i in loops],axis=0)
        for i in loops:
            u,v=uv.data[i].uv
            uv.data[i].uv=(center[0]+(u-center[0])*factor,center[1]+(v-center[1])*factor)
        low.select_set(True)
    view_layer.objects.active=lows[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0045,margin_method='FRACTION',shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


class ExistingGraph(B._Graph):
    """Extend rather than rebuild the foundation's shell and ivory shader."""
    def __init__(self, mat):
        self.tree=mat.node_tree
        self.n,self.link=self.tree.nodes,self.tree.links.new

    def vector(self, operation,a,b):
        n=self.node('ShaderNodeVectorMath',operation=operation)
        self._in(n.inputs[0],a)
        self._in(n.inputs[1],b)
        return n.outputs[0]

    def flip(self,value):
        return self.math('SUBTRACT',1.,value)

    def smooth(self,value,lo,hi):
        n=self.node('ShaderNodeMapRange',clamp=True,interpolation_type='SMOOTHERSTEP')
        self._in(n.inputs['Value'],value)
        n.inputs['From Min'].default_value=lo
        n.inputs['From Max'].default_value=hi
        return n.outputs['Result']

    def channels(self,socket):
        n=self.node('ShaderNodeSeparateXYZ')
        self.link(socket,n.inputs[0])
        return n.outputs

    def combine(self,*channels):
        n=self.node('ShaderNodeCombineXYZ')
        for dst,source in zip(n.inputs,channels):
            self._in(dst,source)
        return n.outputs[0]


def glaze(mat,mode):
    """Keep chroma in the lobe cores, darken veins, and shade every rib seat."""
    g=ExistingGraph(mat)
    math=g.math
    scalar=lambda a,b,v:g.mix(a,b,v,color=False)
    m2=next(n for n in g.n if getattr(n,'attribute_name','')=='Zone2')
    membrane=g.channels(m2.outputs['Color'])['X']
    uv=g.node('ShaderNodeUVMap',uv_map='Sac')
    t,v,_=g.channels(uv.outputs[0])
    angle=math('MULTIPLY',v,tau)
    cos_a,sin_a=math('COSINE',angle),math('SINE',angle)
    # A periodic 3D ribbon avoids a seam on the centerline and at the tail.
    coordinates=g.combine(math('MULTIPLY',t,5.6),math('MULTIPLY',cos_a,2.95),math('MULTIPLY',sin_a,2.95))
    noise=g.node('ShaderNodeTexNoise',noise_dimensions='3D')
    noise.inputs['Scale'].default_value=1.65
    noise.inputs['Detail'].default_value=2.3
    g.link(coordinates,noise.inputs['Vector'])
    flow=g.vector('ADD',coordinates,g.scale(noise.outputs['Color'],.72))
    cells=g.node('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE',voronoi_dimensions='3D')
    cells.inputs['Scale'].default_value=1.
    g.link(flow,cells.inputs['Vector'])
    capillary=g.flip(g.smooth(cells.outputs['Distance'],.009,.095))
    # These are the same pressures used by the geometry's five cheek lobes
    # and four transverse collars. Their troughs drive pigment, not emission.
    cheek=math('COSINE',math('ADD',math('MULTIPLY',angle,5.),math('MULTIPLY',t,1.55)))
    collar=math('COSINE',math('ADD',math('MULTIPLY',t,8*pi),math('MULTIPLY',cos_a,.62)))
    lobes=math('ADD',math('MULTIPLY',cheek,.62),math('MULTIPLY',collar,.38))
    fill=g.smooth(lobes,-.68,.64)
    peak=g.smooth(lobes,-.015,.82)
    # Project the saddle under each actual rib down onto the membrane.
    across=math('ARCCOSINE',math('MAXIMUM',-1.,math('MINIMUM',1.,cos_a)))
    u=math('MULTIPLY',math('SUBTRACT',across,.33),1/1.76,clamp=True)
    rake=math('ADD',math('MULTIPLY',math('SINE',math('MULTIPLY',u,pi)),.072),math('MULTIPLY',u,.055))
    nearest=1.
    for center in (.33,.46,.59,.72):
        distance=math('ABSOLUTE',math('SUBTRACT',t,math('ADD',center,rake)))
        nearest=math('MINIMUM',nearest,distance)
    wrap=math('MULTIPLY',g.smooth(across,.24,.43),g.flip(g.smooth(across,1.86,2.12)))
    contact=math('MULTIPLY',g.flip(g.smooth(nearest,.006,.040)),wrap)

    emit=next(n for n in g.n if n.bl_idname=='ShaderNodeEmission')
    source=emit.inputs['Color'].links[0].from_socket
    if mode=='albedo':
        cold_to_warm=g.smooth(noise.outputs['Fac'],.31,.71)
        skin_color=g.mix(B.hexrgb('602793'),B.hexrgb('781c52'),cold_to_warm)
        pigment=g.mix(B.hexrgb('35164f'),skin_color,fill)
        # Relative linear gains. Both the compressed lobe valleys and the
        # rib contact are darker than the lit shoulders by well over 45%.
        deepen=math('MULTIPLY',scalar(.48,1.,fill),scalar(1.,.37,capillary))
        deepen=math('MULTIPLY',deepen,scalar(1.,.28,contact))
        deepen=math('MULTIPLY',deepen,scalar(.72,1.02,noise.outputs['Fac']))
        output=g.mix(source,g.scale(pigment,deepen),membrane)
    elif mode=='orm':
        packed=g.channels(source)
        ao=math('MULTIPLY',scalar(.74,1.,fill),scalar(1.,.32,contact))
        rough=scalar(.218,.171,peak)
        output=g.combine(scalar(packed['X'],ao,membrane),scalar(packed['Y'],rough,membrane),
                         scalar(packed['Z'],0.,membrane))
    elif mode=='emissive':
        warm=g.smooth(noise.outputs['Fac'],.47,.79)
        fire=g.mix(B.hexrgb('880b62'),B.hexrgb('d45323'),warm)
        inward=math('MULTIPLY',peak,math('MULTIPLY',scalar(1.,.085,capillary),scalar(1.,.19,contact)))
        in_shell=math('MULTIPLY',membrane,math('MULTIPLY',inward,.47))
        # A weak cool scatter floor keeps shadow-side veins visible. The
        # magenta and amber light is still limited to broad lobe centers.
        scatter=math('MULTIPLY',membrane,math('MULTIPLY',scalar(1.,.40,capillary),scalar(.27,.055,contact)))
        deep=g.scale(g.rgb(B.hexrgb('39165c')),scatter)
        output=g.vector('ADD',source,g.vector('ADD',deep,g.scale(fire,in_shell)))
    else:
        return mat
    g.link(output,emit.inputs['Color'])
    return mat
