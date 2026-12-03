"""Bind authored ranks to a retained K11 skeleton contract and write the GLB. MIT.

The contract's nodes, skin, inverse binds and legacy clips are copied byte for
byte (their Unvanquished CC BY-SA attribution is unchanged). Native M10 motion
keeps loading separately by bone name. Added: one material, a finish strip
pair of single-row PNGs, one skinned mesh node per rank (and optional Low LOD), and
named socket nodes parented to the animated bones.
"""
from copy import deepcopy
import json
import struct
import zlib
from pathlib import Path

import numpy as np

from kit import FINISH_TEXELS
from rig import read_glb

NOTICE = ("Retained Unvanquished creature skeleton and legacy animation; original contributors and "
          "CC BY-SA source terms in public/asset-credits.html. Original Opus roster geometry, "
          "vertex finish and sockets (tools/assets/actor-remodel/opus-roster): MIT.")


def png(rgba, width, height):
    raw = b''.join(b'\0' + bytes(rgba[y * width * 4:(y + 1) * width * 4]) for y in range(height))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def finish_images():
    mr, em = [], []
    for rough, metal, glow in FINISH_TEXELS:
        mr += [255, round(rough * 255), round(metal * 255), 255]
        em += [*glow, 255]
    return png(mr, len(FINISH_TEXELS), 1), png(em, len(FINISH_TEXELS), 1)


def bind(body, rig, clip='m10-idle', time=.5):
    """Posed authoring -> contract bind space (positions and normals)."""
    P = np.array(body.P)
    N = body.normals()
    joint = {rig.names[j]: k for k, j in enumerate(rig.joints)}
    S = np.stack(rig.skinning(clip, time))
    J = np.zeros((len(P), 4), np.uint16)
    Wt = np.zeros((len(P), 4), np.float32)
    for i, spec in enumerate(body.W):
        items = sorted(spec.items(), key=lambda kv: -kv[1])[:4]
        if not items:
            raise ValueError(f'{body.name}: vertex {i} has no bone')
        total = sum(w for _, w in items)
        for c, (name, w) in enumerate(items):
            if name not in joint:
                raise KeyError(f'{body.name}: unknown bone {name}')
            J[i, c] = joint[name]
            Wt[i, c] = w / total
    M = np.einsum('nc,ncij->nij', Wt.astype(float), S[J.astype(int)])
    Minv = np.linalg.inv(M)
    hom = np.c_[P, np.ones(len(P))]
    Pb = np.einsum('nij,nj->ni', Minv, hom)[:, :3]
    Nb = np.einsum('nji,nj->ni', M[:, :3, :3], N)  # inverse-transpose of the inverse
    Nb /= np.maximum(1e-12, np.linalg.norm(Nb, axis=1))[:, None]
    tri = body.triangles()
    C = np.array(body.C)
    UV = np.c_[(np.array(body.U) + .5) / len(FINISH_TEXELS), np.full(len(P), .5)]
    R = np.array(body.R, float)
    return dict(P=Pb, N=Nb, C=C, UV=UV, J=J, W=Wt, R=R, tri=tri)


def socket_local(rig, bone, point, clip='m10-idle', time=.5):
    """Bone-local translation of a point authored at the reference pose."""
    world = rig.world(clip, time)[bone]
    return (np.linalg.inv(world) @ np.array([*point, 1.]))[:3]


def write(path, rig, meshes, sockets, family, extras=None):
    """meshes: [(node name, bound arrays, node extras)], sockets: [(name, bone, local xyz)]."""
    doc, src = read_glb(rig.contract_path)
    doc = deepcopy(doc)
    binary = bytearray(src[:doc['buffers'][0]['byteLength']])
    doc['asset']['generator'] = 'Containment Opus roster (tools/assets/actor-remodel/opus-roster)'
    doc['asset']['copyright'] = NOTICE
    doc['asset'].setdefault('extras', {}).update(extras or {})
    for node in doc['nodes']:
        node.pop('mesh', None)
    doc['meshes'] = []

    def view(raw, target=None):
        while len(binary) % 4:
            binary.append(0)
        v = {'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(raw)}
        if target:
            v['target'] = target
        binary.extend(raw)
        doc['bufferViews'].append(v)
        return len(doc['bufferViews']) - 1

    def accessor(array, kind, component, bounds=False, normalized=False, target=34962):
        array = np.ascontiguousarray(array)
        acc = {'bufferView': view(array.tobytes(), target), 'componentType': component,
               'count': int(array.shape[0]), 'type': kind}
        if normalized:
            acc['normalized'] = True
        if bounds:
            acc['min'] = array.min(0).astype(float).tolist()
            acc['max'] = array.max(0).astype(float).tolist()
        doc['accessors'].append(acc)
        return len(doc['accessors']) - 1
    mr, em = finish_images()
    doc['images'] = [{'name': 'opus-finish-mr.png', 'mimeType': 'image/png', 'bufferView': view(mr)},
                     {'name': 'opus-finish-glow.png', 'mimeType': 'image/png', 'bufferView': view(em)}]
    # NEAREST keeps each finish texel exact across the strip.
    doc['samplers'] = [{'magFilter': 9728, 'minFilter': 9728, 'wrapS': 33071, 'wrapT': 33071}]
    doc['textures'] = [{'sampler': 0, 'source': 0}, {'sampler': 0, 'source': 1}]
    doc['materials'] = [{
        'name': f'opus-{family}-ceramic',
        'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 1, 'roughnessFactor': 1,
                                 'metallicRoughnessTexture': {'index': 0}},
        'emissiveTexture': {'index': 1}, 'emissiveFactor': [1, 1, 1],
        'extras': {'k11Original': True, 'authoredActorFinish': True},
    }]
    for name, a, node_extras in meshes:
        attrs = {
            'POSITION': accessor(a['P'].astype(np.float32), 'VEC3', 5126, bounds=True),
            'NORMAL': accessor(a['N'].astype(np.float32), 'VEC3', 5126),
            'COLOR_0': accessor(np.c_[a['C'], np.ones(len(a['C']))].astype(np.float32), 'VEC4', 5126),
            'TEXCOORD_0': accessor(a['UV'].astype(np.float32), 'VEC2', 5126),
            'JOINTS_0': accessor(a['J'].astype(np.uint16), 'VEC4', 5123),
            'WEIGHTS_0': accessor(a['W'].astype(np.float32), 'VEC4', 5126),
        }
        if a['R'].size and a['R'].max() > 0:
            attrs['_K11REGION'] = accessor(a['R'].astype(np.float32), 'VEC2', 5126)
        big = len(a['P']) >= 65535
        idx = a['tri'].astype(np.uint32 if big else np.uint16).reshape(-1, 1)
        prim = {'attributes': attrs, 'material': 0, 'mode': 4,
                'indices': accessor(idx, 'SCALAR', 5125 if big else 5123, target=34963)}
        mesh_extras = {k: v for k, v in node_extras.items() if k.startswith('perf13')}
        mesh = {'name': name, 'primitives': [prim]}
        if mesh_extras:
            mesh['extras'] = {k: v for k, v in mesh_extras.items() if k in ('perf13LOD', 'perf13SourceMesh')}
        doc['meshes'].append(mesh)
        doc['nodes'].append({'name': name, 'mesh': len(doc['meshes']) - 1, 'skin': 0, 'extras': node_extras})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    index = {n.get('name'): i for i, n in enumerate(doc['nodes'])}
    for name, bone, local in sockets:
        doc['nodes'].append({'name': name, 'translation': [float(x) for x in local],
                             'extras': {'opusSocket': True}})
        doc['nodes'][index[bone]].setdefault('children', []).append(len(doc['nodes']) - 1)
    doc['buffers'] = [{'byteLength': len(binary)}]
    encoded = json.dumps(doc, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    binary = bytes(binary) + b'\0' * (-len(binary) % 4)
    raw = struct.pack('<4sII', b'glTF', 2, 28 + len(encoded) + len(binary))
    raw += struct.pack('<I4s', len(encoded), b'JSON') + encoded + struct.pack('<I4s', len(binary), b'BIN\0') + binary
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(raw)
    return len(raw)


def stance_report(rig, bound, family_radius, centre=None):
    """Runtime-equivalent fit numbers: stand-pose centre/ground, idle radial and scale."""
    def pose(clip, t):
        S = np.stack(rig.skinning(clip, t))
        M = np.einsum('nc,ncij->nij', bound['W'].astype(float), S[bound['J'].astype(int)])
        return np.einsum('nij,nj->ni', M, np.c_[bound['P'], np.ones(len(bound['P']))])[:, :3]
    stand = pose('stand', 0.) if 'stand' in rig.clips else pose('m10-idle', 0.)
    lo, hi = stand.min(0), stand.max(0)
    centre = (lo + hi) / 2 if centre is None else np.array([centre[0], centre[1], lo[2]])
    idle = pose('m10-idle', .5)
    radial = np.hypot(idle[:, 0] - centre[0], idle[:, 1] - centre[1]).max()
    scale = family_radius * .94 / radial
    return {'standCentre': centre[:2].round(4).tolist(), 'standGround': round(float(lo[2]), 4),
            'idleRadial': round(float(radial), 4), 'metresPerUnit': round(float(scale), 5),
            'idleHeightMetres': round(float((idle[:, 2].max() - lo[2]) * scale), 3)}
