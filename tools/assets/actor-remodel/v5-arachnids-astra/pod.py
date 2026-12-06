"""Five interlocking egg valves on the ground-fixed Lacuna hatch rig."""
from math import cos, sin, pi, tau
from pathlib import Path
import sys
import json
from hashlib import sha256
sys.path.insert(0,str(Path(__file__).resolve().parent))
import arachnid as A
from arachnid import V
from standalone import build


def sculpt(m, template):
    surface, polar = template['surface'], template['polar']
    phases, scale = template['phases'], template['scale']
    # Preserve the measured adhesion perimeter. Reuse its original root-only lofts
    # in metres; the moving valves below are authored in the rig's pre-fit space.
    native = template['skin']
    m.skin('socket_floor',1)
    first = 0
    while first < len(native.faces):
        start = min(native.faces[first])
        count = len(native.faces[first])
        if native.weights[start] != 'socket_floor':
            break
        end = first+1
        while len(native.faces[end]) == 4:
            end += 1
        last = max(native.faces[end])+1
        rows = [native.points[j:j+count] for j in range(start,last,count)]
        if first==0:
            rows=[[V((p.x*.84,p.y*.84,p.z*.64)) for p in row] for row in rows]
        else:
            rows=[[V((p.x,p.y,p.z*.40)) for p in row] for row in rows]
        m.rings(rows,'membrane' if native.finishes[start] else 'shell',
                outward=(0,0,(0,0,-1)) if first==0 else None)
        first = end+1
    base_end = len(m.points)
    for i,a in enumerate(phases):
        bone = f'valve_{i}'
        r = polar(a,1,0)
        m.skin(bone,1)
        n = 12
        def lining(k,j):
            if j in (0,n,n+1,2*n+1):
                return 'eye' if k>2 else 'sinew_hi'
            return 'sac' if j>n else 'sinew_hi'
        rows=[]
        for j in range(19):
            t=j/18
            outer=[surface(a,t,-1+2*k/n) for k in range(n+1)]
            inner=[surface(a,t,-1+2*k/n,-.020*(.42+.58*sin(pi*t))) for k in reversed(range(n+1))]
            rows.append(outer+inner)
        m.rings(rows,lining,outward=(7,n//2,r))
        # One raised, keeled shell rib per valve. Its recurved apex lies on the leaf.
        m.skin(bone)
        rows=[]
        for j in range(19):
            u=j/18
            t=.035+.930*u
            width=.025+.80*sin(pi*u)**.60
            row=[]
            for k in range(n+1):
                x=-1+2*k/n
                h=.001+sin(pi*u)**.62*(.024*(1-x*x)+.022*(1-abs(x))**3)
                row.append(surface(a,t,x*width,h))
            row.extend(surface(a,t,(-1+2*k/n)*width,.001) for k in reversed(range(n+1)))
            rows.append(row)
        m.rings(rows,lambda j,k:'lip' if k in (0,n) else 'under' if k>n else 'shell_hi' if abs(k-n//2)<2 else 'shell',
                outward=(7,n//2,r))
        for side in (-1,1):
            # Flush mucosal folds on the concave face; no projecting egg teeth.
            ts=(.12,.25,.40,.55,.72,.90)
            pts=[surface(a,t,side*(.21+.48*sin(pi*t)),-.021) for t in ts]
            m.skin(bone,1)
            A.loft(m,pts,[(w,w*.72) for w in (.002,.010,.014,.013,.008,.001)],'sinew_hi',n=8,guide=r)
        # Rooted claw curves back into its original adhesion pad.
        pts=[polar(a+.10,.247,.038),polar(a+.12,.335,.040),polar(a+.10,.414,.030),
             polar(a+.06,.49,.024),polar(a,.548,.008)]
        A.greave(m,'socket_floor',pts[0],pts[2],.032,.025,up=(0,0,1),n=10)
        m.tusk('socket_floor',pts[2:],.027,n=10)
    m.skin('siphon',1)
    sections=[(.035,.080),(.117,.087),(.169,.117),(.174,.170),(.146,.213),(.117,.219),
              (.095,.193),(.073,.151),(.039,.118),(.006,.111)]
    rows=[[polar(a,r*(1+.11*cos(5*a)),z+.009*cos(5*a)) for a in [tau*k/40 for k in range(40)]]
          for r,z in sections]
    m.rings(rows,lambda i,j:'eye' if i==5 else 'sac' if i in (3,4,6) else 'membrane')
    crown = max(p.z for p in native.points)
    for j in range(base_end,len(m.points)):
        x,y,z = m.points[j]
        m.points[j]=V((x*scale,y*scale,min(crown,max(0.,z*scale))))


if __name__ == '__main__':
    build('brood-pod','astra-roster/pod.py','Brood pod',.26,sculpt,{'open':'brood-hatch'},
          palette={'sac':'ad4755','sac_lo':'72223c','vein':'46132c',
                   'sac_glow':'792532','vein_glow':'9c4733'})

    directory = A.ROOT / 'public/assets/brood-growth'
    packed = directory / 'brood-pod.glb'
    doc, _ = A.read_glb(packed)
    rebuild = 'K11_THREADS=3 blender -b -t 3 --python-exit-code 1 -P tools/assets/actor-remodel/v5-arachnids-astra/pod.py'
    path = directory / 'manifest-pod.json'
    manifest = json.loads(path.read_text())
    manifest.update(name='V5 brood pod', source=str(Path(__file__).resolve().relative_to(A.ROOT)), rebuild=rebuild)
    primitive = doc['meshes'][0]['primitives'][0]
    bounds = doc['accessors'][primitive['attributes']['POSITION']]
    manifest['models'][0].update(triangles=doc['accessors'][primitive['indices']]['count']//3,
                                 sealedBounds={k:bounds[k] for k in ('min','max')}, aliases=['open'])
    path.write_text(json.dumps(manifest,indent=2)+'\n')
    shipping = {'source':packed.name, 'alternate':'brood-pod-ktx.glb',
                'encoding':'Meshopt skin and animation with embedded base color, tangent normal, ORM and emissive maps',
                'bytesPerFile':packed.stat().st_size, 'sha256':sha256(packed.read_bytes()).hexdigest(), 'rebuild':rebuild}
    (directory/'shipping-pod.json').write_text(json.dumps(shipping,indent=2)+'\n')
