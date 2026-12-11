"""Common inspection bay dressing. Keep the central shop crop clear of secondary props."""
from studio import *

def service_bay():
    alloy=mat('Counter | blue fascia','31444c',.46,.52,.22)
    rubber=mat('Counter | padded rail','1b2b35',.045,.81,.24)
    seam=mat('Counter | deep reveal','0e1c23',.10,.66,.17)
    metal=mat('Counter | exposed lip','647880',.66,.47,.21)
    gold=mat('Counter | service yellow','936d39',.29,.57,.17)
    glint=mat('Counter | pilot light','85b9b6',.08,.38,0,.70)
    # Back of the physical counter. Jointed panels catch a line of raking light at the top of the frame.
    slab('Backsplash | upper bulkhead',(0,1.16,1.8),(9,.13,3.8),seam,.04,.012)
    for j in range(-2,3):
        x=j*.87
        slab('Backsplash | shadow gap',(x,1.08,.254),(.87,.111,.52),seam,.045,.009)
        slab('Backsplash | enameled panel',(x,1.016,.266),(.843,.043,.480),alloy,.041,.009)
        slab('Backsplash | recessed base',(x,.986,.103),(.69,.023,.088),rubber,.022,.005)
        for k in range(5):
            slab('Backsplash | vents',(x+.140+k*.035,.971,.108),(.014,.007,.054),seam,.004,.002)
        for u in (-.38,.38):
            cyl('Backsplash | rivet',(x+u,.987,.360),.013,.009,metal,(90,0,0),16)
    slab('Backsplash | foot rail',(0,.902,.045),(4.33,.092,.075),rubber,.023,.012)
    slab('Backsplash | brushed edge',(0,.858,.057),(4.31,.012,.014),metal,.004,.002)
    for x in (-1.20,.94):
        for i in range(3):
            slab('Backsplash | inspection lamp',(x+.03*i,.986,.216),(.019,.007,.012),glint,.004,.001)
    # Two cropped pieces of bench hardware give the near edge a physical thickness.
    slab('Counter | forward extrusion',(0,-.846,.011),(4.5,.090,.037),alloy,.022,.005)
    slab('Counter | forward reveal',(0,-.89,.023),(4.5,.010,.011),metal,.001,.001)
    for x in (-1.30,1.48):
        before=set(bpy.data.objects)
        slab('Counter | padded corner guard',(0,0,.044),(.44,.19,.076),rubber,.050,.013)
        for i in range(3):
            slab('Counter | corner paint',(-.13+.073*i,0,.083),(.034,.144,.003),gold,.004,.001,(0,0,-18))
        bpy.context.view_layer.update()
        tx=Matrix.Translation((x,-.846,.017))
        for o in set(bpy.data.objects)-before: o.matrix_world=tx @ o.matrix_world
