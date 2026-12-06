"""Brood Matron. The spine, costae and paired opercula share the sac's surface frame."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import numpy as np
import arachnid as A
from arachnid import V, mix
from standalone import build
from vasculature import chamber_map

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
RIBS = (.13, .27, .42, .57, .72, .86)
VENTS = (.25, .39, .54, .69, .835, .94)
PALETTE = {
    'shell': '1e3c3b', 'shell_hi': '365c58', 'edge': 'b98a53',
    'trim': '936139', 'trim_hi': 'e8bd80',
    'flesh': '510f25', 'flesh_hi': '983a58', 'membrane': '39162e',
    'ivory_root': '715338', 'ivory': 'e3cda4',
    'sac_lo': '692d88', 'sac': '8948ad', 'vein': '220826',
    'sac_glow': '340d43', 'vein_glow': '4f2055',
    'glow': 'ec7107', 'glow_hi': 'ffab25',
}


def sac(t, a):
    radius = max(.004, sin(pi*t))**.68 * (1 + .16*t)
    return V((.72*radius*sin(a), .02 + 1.83*t,
              .87 + .27*t + .25*sin(pi*t)**2 + .75*radius*cos(a)))


def wall(t, a):
    along = (sac(t+.001, a) - sac(t-.001, a)).normalized()
    across = (sac(t, a+.001) - sac(t, a-.001)).normalized()
    return sac(t, a), along, across.cross(along).normalized()


def chamber_vessels():
    """Distribute the relief's fine venules between the larger paired dorsal vessels."""
    existing = bpy.data.images.get('Matron dorsal vessels')
    if existing:
        return existing
    original = chamber_map()
    w, h = original.size
    pixels = np.empty((h,w,4), np.float32)
    original.pixels.foreach_get(pixels.ravel())
    t = np.arange(w)[None,:]/w
    angle = np.arange(h)[:,None]/h
    radius = np.abs((angle+.5)%1-.5)
    # Mirror the branches about the midline, with a small phase offset between flanks.
    u = t + .027*np.sin(tau*angle)
    trunk = .115 + .035*np.sin(6*u+.8) + .015*np.sin(15*u)
    def line(distance, width):
        return np.exp(-2.*(distance/width)**2)
    vessels = line(radius-trunk,.0055+.0025*np.sin(pi*t))
    for k in range(10):
        start = .055 + .087*k
        q = np.clip((u-start)/(.145+.026*cos(k)), 0, 1)
        sign = 1 if k%2 else -1
        stem = trunk + sign*(.105*q + .012*np.sin(5*q+k)*q)
        taper = np.sin(pi*q)**.30
        vessels = np.maximum(vessels,line(radius-stem,.002+.005*(1-q))*taper)
        twig = stem - sign*.062*np.maximum(0,(q-.43)/.57)**1.25
        vessels = np.maximum(vessels,line(radius-twig,.0025+.0015*(1-q))*taper*(q>.43))
    fine = A.S.sample_mirror(A.fields('biomembrane-veins')[0], 3.2*radius, 1.65*t)
    vessels = np.maximum(vessels, .49*np.clip((fine-.8)/1.8,0,1))
    pixels[:,:,0] = np.maximum(pixels[:,:,0],vessels)
    image = bpy.data.images.new('Matron dorsal vessels', w, h, alpha=False, float_buffer=True, is_data=True)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image


def sac_weights(t, a):
    # The valve drives both the vent and the adjacent sac wall as the rear opens.
    valve = .52 * max(0.,(t-.38)/.62)**1.8 * abs(sin(a))**2
    mantle = .22*max(0.,1-t/.22)
    side = 1 if sin(a)>0 else -1
    return {'brood_sac': 1-valve-mantle, 'mantle': mantle, f'valve_{side}': valve}


def photophore(m, bone, point, normal, long_axis, length, width, depth, *, valve=False, weights=None):
    """Single continuous section from leathery bed up to the lip and down into the lumen."""
    normal, along, cross = A.frame(normal, long_axis)
    # The base sits below the surface, and the amber floor sits below the topmost lip.
    section = ((.83, -.90, 'membrane'), (1.05, -.30, 'membrane'), (1., .30, 'sinew_lo'),
               (.83, .67, 'lip_lo'), (.72, .72, 'lip'), (.67, .42, 'socket'),
               (.66, .32, 'socket'), (.62, .27, 'eye'), (.40, .33, 'eye'), (.05, .37, 'eye'))
    n = 20
    rows = []
    for r, h, _ in section:
        rows.append([point + normal*(h*depth) + along*(r*length*cos(tau*j/n))
                     + cross*(r*width*sin(tau*j/n)) for j in range(n)])
    m.skin(bone)
    first = len(m.region)
    m.rings(rows, lambda i, j: section[i][2], [weights]*len(rows) if weights else None,
            outward=(1, 0, along))
    if valve:
        for i, mask in enumerate((0., 0., 0., 0., 0., .08, .3, 1., 1., 1.)):
            start = first + i*n
            m.region[start:start+n] = [mask]*n


def vertebra(m, bone, p, tangent, normal, width, length, height):
    """An hourglass centrum, with paired articular flanges and a raised neural arch."""
    tangent, up, cross = A.frame(tangent, normal)
    levels = ((-1., .46, .42), (-.78, .91, .78), (-.49, 1., .99),
              (-.12, .65, .86), (.28, .58, .77), (.62, .91, .88),
              (.79, .84, .71), (.88, .47, .47), (1.05, .45, .39))
    # Facets include a central keel and lateral transverse processes that seat on the costae.
    cross_section = ((0., 1.22), (.39, .87), (.64, .48), (1., .19), (.96, -.10),
                     (.46, -.24), (0., -.28), (-.46, -.24), (-.96, -.10),
                     (-1., .19), (-.64, .48), (-.39, .87))
    rows = [[p+tangent*(length*t) + cross*(width*w*x) + up*(height*h*z) + tangent*(.32*length*abs(x)**2)
             for x,z in cross_section] for t,w,h in levels]
    m.skin(bone, 2)
    m.rings(rows, lambda i,j: 'ivory_root' if i in (0,7,8) or j in (3,9) else
            'ivory' if j in (0,1,11) else 'ivory_mid', outward=(3,0,up))


def vent_sites():
    for side in (-1, 1):
        for i,t in enumerate(VENTS):
            a = side*(1.21 - .27*i/5)
            p, tangent, normal = wall(t, a)
            radial = (sac(t,a+side*.01)-p).normalized()
            direction = (radial + tangent*.30).normalized()
            yield t,a,p,normal,direction,.147 if i<5 else .112,.074 if i<5 else .060


def abdomen(m):
    m.skin('brood_sac', 1)
    sites = list(vent_sites())
    rows, weights = [], []
    n = 96
    # Hollow the wall beneath each operculum. The emitter sits inside the sac contour.
    for i in range(65):
        t = .002+.996*i/64
        row = []
        for j in range(n):
            a = tau*j/n
            p = sac(t,a)
            for station,_,center,normal,direction,length,width in sites:
                if abs(t-station) > .105 or (p-center).length > .23:
                    continue
                delta = p-center
                d2 = (delta.dot(direction)/length)**2 + (delta.dot(normal.cross(direction))/width)**2
                p -= normal*(.047*max(0.,1.-d2/1.6)**2)
            row.append(p)
            weights.append(sac_weights(t,a))
        rows.append(row)
    with m.using(texel=2.):
        first = len(m.weights)
        m.rings(rows, 'sac', outward=(32,0,Z))
        m.weights[first:] = weights

    # Rib heads converge beneath each vertebra. Distal ends taper into the abdominal wall.
    for t in RIBS:
        for side in (-1, 1):
            points, radii, weights = [], [], []
            for j in range(19):
                u = j/18
                rt, a = t + .072*sin(pi*u) - .042*u, side*2.52*u
                p, _, normal = wall(rt, a)
                weights.append(sac_weights(rt, a))
                w = .032 + .027*sin(pi*(.055+.90*u))**.6
                points.append(p + normal*(.020+.006*sin(pi*u)))
                radii.append((w, w*.61))
            m.skin('brood_sac', 2)
            A.loft(m, points, radii, lambda i,j: 'ivory_root' if i == 18 else
                   'ivory_mid' if j in (4,5,6) else 'ivory', weights=weights, n=12, guide=Y)
    stations = (.064, *RIBS, .948)
    ligament = [wall(.027+.953*i/36,0) for i in range(37)]
    m.skin('brood_sac', 2)
    A.loft(m,[p+normal*.030 for p,_,normal in ligament],[(.046,.028)]*len(ligament),
           lambda i,j: 'ivory_root' if j in (0,1,7) else 'membrane',guide=X,n=8)
    for i,t in enumerate(stations):
        p, tangent, normal = wall(t, 0)
        # Meeting faces align along the curve, including its steep rise at either end.
        start = (stations[i-1]+t)/2 if i else .025
        end = (t+stations[i+1])/2 if i+1 < len(stations) else .985
        length = (sac(end,0)-sac(start,0)).length*.57
        width = .068 + .062*sin(pi*t)**.65
        vertebra(m, 'brood_sac', p+normal*.028, tangent, normal, width, length, width*.87)

    for t,a,p,normal,direction,length,width in sites:
        side = 1 if a > 0 else -1
        photophore(m,f'valve_{side}',p-normal*.015,normal,direction,length,width,.064,
                   valve=True,weights=sac_weights(t,a))


def crown_tine(m, side, path, widths, thickness):
    # The forehead is continuous with the bronze blade roots. Narrow bevels run to an ivory tip.
    pts = [V((side*x,y,z)) for x,y,z in path]
    sections, colors = [], []
    for i in range(len(pts)-1):
        # Accretion bands project across the basal facets, then yield to the polished tip.
        samples = ((0.,1.),(.21,1.055),(.32,.965),(.48,1.)) if i < 3 else ((0.,1.),)
        for t,scale in samples:
            point = mix(pts[i],pts[i+1],t)
            axis = mix(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)],
                       pts[min(i+2,len(pts)-1)]-pts[i], t)
            _, u, v = A.frame(axis,Y)
            w = ((1-t)*widths[i]+t*widths[i+1])*scale
            row, swatches = [], []
            for j in range(16):
                a = tau*j/16
                ridge = 1+.08*cos(4*a)
                row.append(point + u*(w*cos(a)*ridge) + v*(w*thickness*sin(a)*ridge))
                facet = j*side%16
                if i == 0 and t <= .21:
                    swatch = 'shell_lo'
                elif i >= len(pts)-2 or i >= len(pts)-3 and facet in (1,2,3):
                    swatch = 'ivory'
                elif facet in (2,3) or scale > 1 and facet in (1,4,5):
                    swatch = 'ivory_mid'
                elif scale < 1 and facet in (0,1,4,5,6,7,8,9):
                    swatch = 'ivory_root'
                else:
                    swatch = 'lip_lo' if facet in (8,9,10) else 'lip'
                swatches.append(swatch)
            sections.append(row)
            colors.append(swatches)
    axis, u, v = A.frame(pts[-1]-pts[-2],Y)
    sections.append([pts[-1]+widths[-1]*(u*cos(tau*j/16)+v*thickness*sin(tau*j/16)) for j in range(16)])
    colors.append(['ivory']*16)
    m.skin('skull', 2)
    with m.using(thin=True):
        m.rings(sections,lambda i,j: colors[i][j])


def head(m):
    m.flesh('skull', (0,-1.15,.88), (.40,.46,.31), 'membrane')
    A.shield(m, 'skull', (0,-1.225,1.015), .46,.46,.27, along=(0,-1,-.28), keel=.41, n=26)
    for s in (-1,1):
        # A flared temple supports three separately silhouetted prongs on either side.
        crown_tine(m, s, ((.255,-1.32,1.12),(.32,-1.28,1.22),(.47,-1.21,1.31),
                          (.61,-1.12,1.45),(.70,-1.00,1.61),(.72,-.89,1.72),(.68,-.82,1.81)),
                   (.175,.181,.166,.127,.080,.039,.004), .66)
        crown_tine(m, s, ((.22,-1.12,1.18),(.265,-1.045,1.27),(.32,-.955,1.37),
                          (.355,-.88,1.48),(.34,-.81,1.59)),
                   (.136,.124,.090,.047,.003), .63)
        crown_tine(m, s, ((.422,-1.215,1.32),(.487,-1.32,1.40),(.527,-1.395,1.505),
                          (.511,-1.41,1.61)), (.099,.080,.043,.003), .65)
        # A scalloped brow ties the tine sockets into a continuous band of head armour.
        m.skin('skull')
        A.loft(m,[(s*x,y,z) for x,y,z in ((.015,-1.50,1.17),(.11,-1.44,1.20),(.24,-1.34,1.22),
                                            (.37,-1.26,1.23),(.42,-1.18,1.23))],
               [(.069,.055),(.082,.070),(.121,.095),(.118,.095),(.071,.064)],
               lambda i,j: 'lip' if j in (0,1,11) else 'shell_lo',guide=Z,n=12)
        # The cheek plate covers the eye roots and the top lip shades the inset lenses.
        A.shield(m, 'skull', (s*.236,-1.456,1.058), .258,.213,.120,
                 along=(s*.66,.74,.075), normal=(s*.2,-.25,1), keel=.39, n=18)
        for x,y,z,r in ((.167,-1.634,1.07,.103),(.296,-1.557,1.104,.081),
                        (.391,-1.464,1.12,.064)):
            normal = V((s*.39,-.66,.72)).normalized()
            photophore(m,'skull',V((s*x,y,z))+normal*.031,normal,(s*.75,.47,.16),r,r*.83,r*.65)
        bone = f'mandible_{s}'
        A.muscle(m,bone,(s*.24,-1.31,.86),(s*.33,-1.52,.82),.12)
        A.scythe(m,bone,(s*.315,-1.455,.825),(s*.16,-2.015,.775),
                  (-s,.06,.24), width=.238,thick=.066,belly=.31,teeth=6,tooth=.103,span=(.22,.81))
    crown_tine(m, 1, ((0,-1.57,1.08),(0,-1.44,1.22),(0,-1.32,1.32),
                      (0,-1.235,1.43),(0,-1.205,1.51)),
               (.108,.123,.093,.041,.004), .62)


def limb(m, upper, lower, a, b, c, side):
    # A single ligament crosses the hip and knee with interpolated joint weights.
    m.skin(upper,1)
    points = [a-X*(side*.19),a,mix(a,b,.38),mix(a,b,.80),b,mix(b,c,.17),mix(b,c,.76)]
    A.loft(m,points,[(w,w*.88) for w in (.12,.15,.123,.104,.12,.077,.034)],
           'sinew_lo',weights=['mantle',{'mantle':.5,upper:.5},upper,upper,
                               {upper:.5,lower:.5},lower,lower],n=12)
    # Long pennate fascicles converge towards the tendon under the distal cuff.
    _, up, across = A.frame(b-a, Z)
    levels = ((.015,.102),(.11,.151),(.27,.170),(.44,.158),(.65,.130),(.80,.110),(.93,.086))
    rows = []
    n = 28
    for t,r in levels:
        p = mix(a,b,t) + up*(.036*sin(pi*t))
        row = []
        for j in range(n):
            angle = tau*j/n + side*.43*t
            k = 1+.115*cos(7*tau*j/n)
            row.append(p + up*(r*.86*k*cos(angle)) + across*(r*k*sin(angle)))
        rows.append(row)
    m.rings(rows, A.fibres(n, lobes=7))
    # Paired pennate bundles spiral out from the coxa and converge at the knee.
    for bundle in (-1,1):
        points, radii = [], []
        for t,r in levels:
            angle = side*(bundle*.62 + .64*(t-.4))
            radial = up*cos(angle) + across*sin(angle)
            points.append(mix(a,b,t) + up*(.036*sin(pi*t)) + radial*(r*.77))
            w = .014 + .033*sin(pi*t)**.86
            radii.append((w*.68,w))
        A.loft(m,points,radii,A.fibres(10, lobes=2),n=10,guide=up)

    A.greave(m,upper,mix(a,b,-.07),mix(a,b,.19),.168,.171,keel=.42,up=(side*.18,0,1))
    A.greave(m,upper,mix(a,b,.76),mix(a,b,.99),.132,.145,keel=.48,up=(side*.24,0,1))
    A.shield(m,upper,b+Z*.038,.17,.155,.095,along=(side*.78,.25,.48),rake=.44,n=16)
    # The stepped scutes overlap down the shin. The bronze ends catch the light over a dark undercut.
    profile = ((-.04,.61,'under'),(.04,.90,'shell_lo'),(.22,1.03,'shell_hi'),(.57,1.,'shell'),
               (.78,.95,'shell'),(.85,.99,'lip_lo'),(.92,1.07,'lip'),(.97,1.04,'lip'),(1.,.79,'under'))
    for t0,t1,r0,r1 in ((.015,.40,.138,.117),(.35,.65,.111,.084),(.60,.82,.078,.062)):
        axis, outer, across = A.frame(c-b, (side,-.22,.22))
        rows = []
        for u, scale, _ in profile:
            p = mix(b,c,t0+(t1-t0)*u)
            r = (r0+(r1-r0)*u)*scale
            row = []
            for j in range(14):
                theta = tau*j/14
                crest = max(0,cos(theta))
                # Each anterior keel leads into a chevron-shaped distal bevel.
                tip = axis*(r0*(.92*crest**3-.28)*max(0.,u)**1.8)
                row.append(p+tip+outer*(r*(cos(theta)+.48*crest**4))
                           + across*(r*.86*sin(theta)))
            rows.append(row)
        m.skin(lower)
        m.rings(rows,lambda i,j: profile[i][2], outward=(3,0,outer))
    m.tusk(lower,[mix(b,c,.77),mix(b,c,.86)+X*(side*.019),mix(b,c,.945),c+Z*.004],.064,n=10)


def sculpt(m, template):
    A.RELIEF.update(sac=('biomembrane-veins',1,1.,.00032,.18),
                    flesh=('sinew-muscle',1,1.15,.0021,.42),
                    shell=('chitin-carapace',1,1.,.0011,.30))
    A.chamber_map = chamber_vessels
    abdomen(m)
    m.flesh('mantle',(0,-.38,.83),(.56,.82,.42),'sinew')
    for y,z,w,h in ((.05,1.05,.60,.24),(-.34,1.08,.65,.27),(-.69,1.06,.53,.26)):
        A.shield(m,'mantle',(0,y,z),.46,w,h,along=(0,-1,0),n=22)
    for y,z,w in ((-.69,1.38,.066),(-.48,1.405,.080),(-.265,1.425,.089),(-.05,1.42,.099)):
        vertebra(m,'mantle',V((0,y,z)),Y,Z,w,.112,.060)
    head(m)
    for upper,lower,a,b,c,side,_ in template['legs']:
        limb(m,upper,lower,a,b,c,side)
    m.points = [V(p)*template['SCALE'] for p in m.points]


if __name__ == '__main__':
    build('matron','astra/matron.py','Lacuna carapace',.80,sculpt,
          {'birth':'attack','brace':'bite'},palette=PALETTE)
