"""Build one Opus roster family onto its retained K11 contract. MIT.

blender -b --python-exit-code 1 -P tools/assets/actor-remodel/opus-roster/build.py -- crawler
(Blender's bundled Python is used for numpy; no scene objects are required.)
Writes <family>.glb (production candidate: contract skeleton + legacy clips +
ranks + Low) and <family>-review.glb (same plus the native M10 clips merged,
for Blender pose sheets), and prints the fit and budget report.
"""
from copy import deepcopy
import importlib
import json
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import numpy as np  # noqa: E402

import kit  # noqa: E402
from export import bind, socket_local, write, stance_report  # noqa: E402
from rig import Rig, read_glb, MOTION, FAMILY as ASSETS  # noqa: E402

LOW_DETAIL = .55


def merge_motion(path, out, rig):
    """Copy the native M10 clips into a review copy, retargeted by node name."""
    doc, binary = read_glb(path)
    binary = bytearray(binary)
    mdoc, mbin = read_glb(MOTION / f'{ASSETS[rig.family][1]}.glb')
    names = {n.get('name'): i for i, n in enumerate(doc['nodes'])}
    mnames = [n.get('name') for n in mdoc['nodes']]
    for anim in mdoc['animations']:
        samplers = []
        for s in anim['samplers']:
            entry = {}
            for key in ('input', 'output'):
                acc = deepcopy(mdoc['accessors'][s[key]])
                view = mdoc['bufferViews'][acc['bufferView']]
                raw = mbin[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]
                while len(binary) % 4:
                    binary.append(0)
                doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(raw)})
                binary.extend(raw)
                acc['bufferView'] = len(doc['bufferViews']) - 1
                doc['accessors'].append(acc)
                entry[key] = len(doc['accessors']) - 1
            entry['interpolation'] = s.get('interpolation', 'LINEAR')
            samplers.append(entry)
        channels = []
        for ch in anim['channels']:
            target = mnames[ch['target']['node']]
            if target in names:
                channels.append({'sampler': ch['sampler'], 'target': {'node': names[target], 'path': ch['target']['path']}})
        doc['animations'].append({'name': anim['name'], 'samplers': samplers, 'channels': channels})
    doc['buffers'] = [{'byteLength': len(binary)}]
    encoded = json.dumps(doc, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    binary = bytes(binary) + b'\0' * (-len(binary) % 4)
    raw = struct.pack('<4sII', b'glTF', 2, 28 + len(encoded) + len(binary))
    raw += struct.pack('<I4s', len(encoded), b'JSON') + encoded + struct.pack('<I4s', len(binary), b'BIN\0') + binary
    Path(out).write_bytes(raw)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    family = argv[0]
    out_dir = Path(argv[1]) if len(argv) > 1 else HERE / 'out'
    mod = importlib.import_module(family)
    rig = Rig(mod.FAMILY)
    meshes, report, sockets = [], {'family': mod.FAMILY, 'asset': mod.ASSET, 'ranks': {}}, {}
    base_extras = {'k11Original': True, 'k11Aspect': 1.0, 'k11Family': mod.FAMILY}
    for rank in mod.RANKS:
        for lod, detail in (('full', 1.), ('low', LOW_DETAIL)):
            if lod == 'low' and rank not in getattr(mod, 'LOW_RANKS', ('base', 'elite')):
                continue
            kit.DETAIL[0] = detail
            body, socks = mod.build(rig, rank)
            ref = getattr(mod, 'REF', ('m10-idle', .5))
            arrays = bind(body, rig, *ref)
            name = f'k11-{mod.FAMILY}-{rank}'
            extras = dict(base_extras)
            scale = getattr(mod, 'RANK_SCALE', {}).get(rank)
            if scale:
                extras['k11RankScale'] = scale
            if lod == 'low':
                extras.update({'perf13LOD': 'low', 'perf13SourceNode': name,
                               'perf13SourceMesh': [m[0] for m in meshes].index(name), 'perf13Purpose': 'distance'})
                name += '__lod_low'
            meshes.append((name, arrays, extras))
            entry = report['ranks'].setdefault(rank, {})
            entry[lod + 'Triangles'] = int(len(arrays['tri']))
            entry[lod + 'Vertices'] = int(len(arrays['P']))
            if lod == 'full':
                for sname, bone, point in socks:
                    local = socket_local(rig, bone, point, *ref)
                    if rank == 'base' or sname not in sockets:
                        sockets[sname] = (bone, local)
                    elif any(key in sockets and sockets[key][0] == bone and np.allclose(sockets[key][1], local, atol=1e-3)
                             for key in (sname, f'{sname}_elite')):
                        continue
                    else:
                        # A rank-specific tip (the runtime reads the _elite suffix).
                        sockets[f'{sname}_{rank}'] = (bone, local)
                family_radius = mod.RADIUS * (getattr(mod, 'RANK_RADIUS', {}).get(rank, 1))
                base_centre = report['ranks'].get('base', {}).get('fit', {}).get('standCentre')
                entry['fit'] = stance_report(rig, arrays, family_radius, None if rank == 'base' else base_centre)
    kit.DETAIL[0] = 1.
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f'{mod.FAMILY}.glb'
    size = write(path, rig, meshes, [(k, v[0], v[1]) for k, v in sockets.items()], mod.FAMILY,
                 extras={'opusRoster': mod.FAMILY})
    merge_motion(path, out_dir / f'{mod.FAMILY}-review.glb', rig)
    report['bytes'] = size
    report['sockets'] = {k: {'bone': v[0], 'local': [round(float(x), 4) for x in v[1]]} for k, v in sockets.items()}
    (out_dir / f'{mod.FAMILY}.json').write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1))


main()
