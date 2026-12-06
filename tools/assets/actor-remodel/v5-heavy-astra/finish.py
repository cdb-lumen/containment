"""Pigment that follows each part's local growing direction. Original MIT."""
import numpy as np


def pigment(high, sculpt, parts, *, slate_cuff, club_parts, dorsal_embers):
    mesh=high.data
    zone=sculpt._point_colors(mesh,'Zone')
    loft=np.empty((len(mesh.loops),2),np.float32)
    mesh.uv_layers['Loft'].data.foreach_get('uv',loft.ravel())
    vi=np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('vertex_index',vi)
    uv=np.empty((len(mesh.vertices),2),np.float32)
    uv[vi]=loft
    u,v=uv.T
    # Meandering parallel fascicles, grouped into longer pennate bundles.
    phase=2*np.pi*(v*1.65+.19*np.sin(u*2.8+v*1.2)+.095*np.cos(u*6-v))
    sinew=.14+.98*((1-np.cos(phase))*.5)**.58+.21*np.sin(phase*2)**2
    sinew*=.79+.24*np.sin(3*u+2.7*v)**2
    # Strata in the bone and narrower dark growth lines at the roots.
    bed=np.sin(5.5*u+3.1*v+.80*np.sin(2*u-v))*.5+.5
    grain=sculpt.sample_mirror(sculpt.relief('chitin-carapace'),u*.84,v*.84)
    # Intersecting lamellar stress lines grow wider towards the roots.
    fracture=np.minimum(np.abs(np.sin(3.1*u+1.6*v+.39*np.sin(7*v))),
                        np.abs(np.sin(2.4*v-1.6*u+.49*np.sin(5*u))))
    ivory=(.68+.37*bed+.16*np.clip(grain,-1.7,1.7))*(1-.40*np.exp(-12*fracture))
    shell=.80+.18*np.sin(5*u+v)**2+.17*np.clip(grain,-1.6,1.6)
    shade=shell*(1-zone[:,1]) + sinew*zone[:,1]
    shade=shade*(1-zone[:,2])+ivory*zone[:,2]
    shade=shade*(1-zone[:,3])+zone[:,3]
    attr=mesh.color_attributes.new(name='SurfacePigment',type='FLOAT_COLOR',domain='POINT')
    data=np.ones((len(shade),4),np.float32)
    data[:,:3]=np.clip(shade,.21,1.35)[:,None]
    if slate_cuff is not None:
        # Adjust the crimson shell pigment in linear light. The zone's trim
        # weight fades the tint onto antique bronze along the two raised rims.
        cuff=parts==slate_cuff
        trim=zone[cuff,0,None]
        data[cuff,:3]*=(1-trim)*np.array([.093,2.52,1.88])+trim*np.array([.74,.81,.78])
    if club_parts:
        # Dark marrow pores and exposed ochre strata run across the calcified sleeve.
        club=np.isin(parts,club_parts)
        u0,v0=u[club],v[club]
        band=np.sin(12*u0+2.6*v0+1.4*np.sin(3.9*v0+1.1*u0))
        crossing=np.cos(7.5*v0+3.1*u0+.7*np.sin(6*u0))
        pores=np.exp(-5*(band**2+crossing**2))
        cortex=(1-.65*pores-.26*np.exp(-11*band**2))[:,None]
        data[club,:3]*=cortex*np.array([1.13,.91,.69])
    data[np.isin(parts,dorsal_embers),3]=.65
    attr.data.foreach_set('color',data.ravel())


def tint_shader(base):
    def material(name,palette,mode):
        mat=base(name,palette,mode)
        if mode not in ('albedo','emissive'):
            return mat
        tree=mat.node_tree
        emit=next(n for n in tree.nodes if n.type=='EMISSION')
        original=emit.inputs['Color'].links[0].from_socket
        value=tree.nodes.new('ShaderNodeAttribute')
        value.attribute_name='SurfacePigment'
        if mode=='emissive':
            tree.links.new(value.outputs['Alpha'],emit.inputs['Strength'])
            return mat
        mult=tree.nodes.new('ShaderNodeMixRGB')
        mult.blend_type='MULTIPLY'
        mult.inputs[0].default_value=1
        tree.links.new(original,mult.inputs[1])
        tree.links.new(value.outputs['Color'],mult.inputs[2])
        tree.links.new(mult.outputs[0],emit.inputs['Color'])
        return mat
    return material


def atlas_owners(lows,size):
    """Rasterise chart ownership before extending each rank into its gutters."""
    owner=np.full((size,size),-1,np.int8)
    for rank,low in enumerate(lows):
        mesh=low.data
        mesh.calc_loop_triangles()
        uv=np.empty((len(mesh.loops),2),np.float32)
        mesh.uv_layers['Atlas'].data.foreach_get('uv',uv.ravel())
        uv*=size
        for face in mesh.loop_triangles:
            tri=uv[list(face.loops)]
            left,bottom=np.maximum(0,np.floor(tri.min(0))).astype(int)
            right,top=np.minimum(size,np.ceil(tri.max(0))).astype(int)
            yy,xx=np.ogrid[bottom:top,left:right]
            sides=[]
            for a,b in zip(tri,np.roll(tri,-1,axis=0)):
                sides.append((b[0]-a[0])*(yy+.5-a[1])-(b[1]-a[1])*(xx+.5-a[0]))
            inside=np.all(np.array(sides)>=0,axis=0)|np.all(np.array(sides)<=0,axis=0)
            owner[bottom:top,left:right][inside]=rank
    for _ in range(8):
        new=owner.copy()
        for dy,dx in [(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(1,1),(1,-1),(-1,1)]:
            neighbour=np.roll(owner,(dy,dx),(0,1))
            fill=(new==-1)&(neighbour>=0)
            new[fill]=neighbour[fill]
        owner=new
    return owner


def bake(lows,highs,palettes,baker,work):
    """Composite rank bakes by chart ownership so the eight-pixel bake dilation
    of a later rank cannot overwrite a neighbour's teeth, eyes or rim."""
    import bpy
    jobs=[]
    for low,high in zip(lows,highs):
        rank=low.name.rsplit('-',1)[1]
        jobs.append(baker.bake_pbr([(low,high,palettes[rank])],work/rank,name=rank,
                                   formats={k:'png' for k in baker.SIZES},samples=24,cage=.065,ray=.33))
    owners={size:atlas_owners(lows,size) for size in set(baker.SIZES.values())}
    paths={}
    for kind,size in baker.SIZES.items():
        out=None
        for rank,paths_in in enumerate(jobs):
            image=bpy.data.images.load(str(paths_in[kind]))
            image.colorspace_settings.name='Non-Color'
            pixels=baker._pixels(image)
            if out is None:
                out=pixels.copy()
            else:
                mask=owners[size]==rank
                out[mask]=pixels[mask]
            bpy.data.images.remove(image)
        path=baker.write_png(work/('heavy-'+kind+'.png'),out,srgb=False)
        paths[kind]=baker.encode_jpeg(path,86 if kind=='basecolor' else 80) if kind in ('basecolor','normal') else path
    return paths
