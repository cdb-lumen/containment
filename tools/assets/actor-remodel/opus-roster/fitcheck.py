"""Compare runtime fit numbers of a candidate rank with the legacy skin. MIT."""
import re
import sys
import numpy as np
from rig import Rig, read_glb, accessor
from export import stance_report


def arrays(glb, rank):
    doc, binary = read_glb(glb)
    node = next(n for n in doc['nodes'] if 'mesh' in n and re.match(rf'k11-[a-z]+-{rank}$', n.get('name', '')))
    a = doc['meshes'][node['mesh']]['primitives'][0]['attributes']
    return {'P': accessor(doc, binary, a['POSITION']), 'J': accessor(doc, binary, a['JOINTS_0']).astype(int),
            'W': accessor(doc, binary, a['WEIGHTS_0'])}, node.get('extras', {})


if __name__ == '__main__':
    family, radius = sys.argv[1], float(sys.argv[2])
    rig = Rig(family)
    for glb in sys.argv[3:]:
        for rank in ('base', 'elite', 'boss'):
            try:
                a, ex = arrays(glb, rank)
            except StopIteration:
                continue
            asp = float(ex.get('k11Aspect', 1) or 1)
            r = stance_report(rig, a, radius)
            print(glb.split('/')[-1], rank, 'aspect', asp, r)
            # per-clip lowest point (deck penetration) in metres at the fitted scale
            S = lambda c, t: np.stack(rig.skinning(c, t))
            for clip in ('m10-idle', 'm10-run', 'm10-windup', 'm10-strike', 'm10-recovery', 'stand'):
                if clip not in rig.clips:
                    continue
                d = rig.duration(clip)
                lows = []
                for t in np.linspace(0, d, 9):
                    M = np.einsum('nc,ncij->nij', a['W'], S(clip, t)[a['J']])
                    p = np.einsum('nij,nj->ni', M, np.c_[a['P'], np.ones(len(a['P']))])[:, :3]
                    lows.append(p[:, 2].min())
                print(f'   {clip:13s} min z (units) {min(lows):+.3f} .. {max(lows):+.3f}')
