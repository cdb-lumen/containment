"""Per-bone posed regions of a reference skin (planning aid). MIT."""
import sys
import numpy as np
from rig import Rig, read_glb, accessor
import re


def regions(glb, family, rank='base', clip='m10-idle', t=.5, aspect=None):
    doc, binary = read_glb(glb)
    node = next(n for n in doc['nodes'] if 'mesh' in n and re.match(rf'k11-[a-z]+-{rank}$', n.get('name', '')))
    prim = doc['meshes'][node['mesh']]['primitives'][0]['attributes']
    pos = accessor(doc, binary, prim['POSITION'])
    jo = accessor(doc, binary, prim['JOINTS_0']).astype(int)
    we = accessor(doc, binary, prim['WEIGHTS_0'])
    rig = Rig(family)
    mats = np.stack(rig.skinning(clip, t))
    hom = np.c_[pos, np.ones(len(pos))]
    out = np.zeros((len(pos), 3))
    for c in range(4):
        out += we[:, c:c + 1] * np.einsum('nij,nj->ni', mats[jo[:, c]], hom)[:, :3]
    dom = jo[np.arange(len(jo)), we.argmax(1)]
    return rig, out, dom


if __name__ == '__main__':
    glb, family = sys.argv[1:3]
    rig, pts, dom = regions(glb, family)
    world = rig.world('m10-idle', .5)
    print('posed bounds', pts.min(0).round(2), pts.max(0).round(2))
    for k, j in enumerate(rig.joints):
        sel = dom == k
        name = rig.names[j]
        if not sel.any():
            continue
        p = pts[sel]
        print(f'{name:20s} n={sel.sum():5d} joint={world[name][:3,3].round(2)} lo={p.min(0).round(2)} hi={p.max(0).round(2)}')
