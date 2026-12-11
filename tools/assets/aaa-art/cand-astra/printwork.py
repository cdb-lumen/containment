"""Restrained geometric line work around the cast. Composition furniture stays under the light."""
from studio import *

def contours(scene,stage,press=False):
    subjects=bpy.data.collections.new('Illustration | contour subjects')
    scene.collection.children.link(subjects)
    cat={'medical':('Case |','Handle |','Latch |','Ivory enamel','Rescue field'),
         'armoury':('Casting |','Heat-shield','Buttstock','Heavy','Receiver','Sculpted','Pump','Rugged','Solid angled','Shotgun','Ghost-ring','Spare shotshell','Tactical','Pistol grip','Crenellated','Under-barrel'),
         'breach':('cast k10','Frozen k11-brute','Case |','Heavy','Receiver','Heat-shield','Under-barrel','Pump'),
         'portrait':('cast k10','Heavy','Receiver','Heat-shield','Under-barrel','Pump','Load belt |','Belt |','Helmet | comm'),
         'object':(),
         'threat':('Frozen k11','Shoulder |','Club |','Orbital |','Mantle |')}
    for obj in list(scene.objects):
        if obj.type=='MESH' and not obj.hide_render and (obj.name.startswith(cat[stage]) or obj.get('catalogue subject',False)):
            subjects.objects.link(obj)
    scene.render.use_freestyle=True
    line=scene.view_layers[0].freestyle_settings
    line.crease_angle=math.radians(92)
    ls=line.linesets[0]
    ls.select_by_collection=True
    ls.collection=subjects
    ls.select_silhouette=True
    ls.select_border=True
    ls.select_external_contour=True
    ls.select_crease=True
    style=bpy.data.linestyles.new('Graphite contour')
    style.color=rgb('17212a')
    style.alpha=.58 if stage!='breach' else .43
    size=min(scene.render.resolution_y,scene.render.resolution_x)
    style.thickness=max(.48,size*.00145)
    style.thickness_position='INSIDE'
    if press:
        style.color=rgb('101c24')
        style.alpha=.89
        style.thickness=max(.9,size*.0029)
    ls.linestyle=style
