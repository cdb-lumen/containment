"""Exact glTF skeleton evaluation for the retained K11 creature contracts. MIT.

Pure numpy; no Blender importer bone re-orientation is involved. Space
"source" is the frame under the contract's first node ("IQE Z-up to glTF
Y-up"): X forward, Y lateral, Z up, in skeleton units. Skin inverse binds
map that frame to each joint, so a contract mesh is authored there.
"""
import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[4]
CONTRACTS = ROOT / 'tools/assets/k11-creatures/contracts'
MOTION = ROOT / 'public/assets/models/motion'
FAMILY = {
    'crawler': ('dretch', 'crawler-motion'), 'stalker': ('basilisk', 'stalker-motion'),
    'spitter': ('marauder', 'spitter-motion'), 'carrier': ('dragoon', 'carrier-motion'),
    'brute': ('tyrant', 'brute-motion'),
}
COMPONENTS = {5126: ('f', 4), 5123: ('H', 2), 5125: ('I', 4), 5121: ('B', 1), 5122: ('h', 2), 5120: ('b', 1)}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    raw = Path(path).read_bytes()
    doc, binary, offset = None, b'', 12
    while offset + 8 <= len(raw):
        length, kind = struct.unpack_from('<I4s', raw, offset)
        chunk = raw[offset + 8:offset + 8 + length]
        if kind == b'JSON':
            doc = json.loads(chunk)
        elif kind == b'BIN\0':
            binary = chunk
        offset += 8 + length
    return doc, binary


def accessor(doc, binary, index):
    acc = doc['accessors'][index]
    view = doc['bufferViews'][acc['bufferView']]
    code, size = COMPONENTS[acc['componentType']]
    width = WIDTH[acc['type']]
    stride = view.get('byteStride', size * width)
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    dtype = np.dtype('<' + code)
    count = acc['count']
    if count == 0:
        return np.zeros((0, width))
    raw = np.frombuffer(binary, np.uint8, (count - 1) * stride + size * width, start)
    rows = np.lib.stride_tricks.as_strided(raw, (count, size * width), (stride, 1))
    out = np.ascontiguousarray(rows).view(dtype).reshape(count, width).astype(np.float64)
    if acc.get('normalized'):
        out /= float(np.iinfo(dtype).max)
    return out


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def trs(t, r, s):
    m = np.eye(4)
    m[:3, :3] = quat_matrix(r) * np.asarray(s)
    m[:3, 3] = t
    return m


def slerp(a, b, u):
    a, b = np.asarray(a), np.asarray(b)
    d = float(np.dot(a, b))
    if d < 0:
        b, d = -b, -d
    if d > .9995:
        q = a + u * (b - a)
        return q / np.linalg.norm(q)
    th = np.arccos(d)
    return (np.sin((1 - u) * th) * a + np.sin(u * th) * b) / np.sin(th)


class Rig:
    """Contract skeleton plus its native M10 clips (sampled by bone name)."""

    def __init__(self, family):
        self.family = family
        asset, motion = FAMILY[family]
        self.contract_path = CONTRACTS / f'{asset}.glb'
        self.doc, self.bin = read_glb(self.contract_path)
        nodes = self.doc['nodes']
        self.names = [n.get('name', '') for n in nodes]
        self.index = {n: i for i, n in enumerate(self.names)}
        self.parent = {}
        for i, n in enumerate(nodes):
            for c in n.get('children', []):
                self.parent[c] = i
        self.rest = [(np.array(n.get('translation', [0, 0, 0]), float),
                      np.array(n.get('rotation', [0, 0, 0, 1]), float),
                      np.array(n.get('scale', [1, 1, 1]), float)) for n in nodes]
        skin = self.doc['skins'][0]
        self.joints = skin['joints']
        ibm = accessor(self.doc, self.bin, skin['inverseBindMatrices'])
        self.ibm = [m.reshape(4, 4).T for m in ibm]
        self.joint_names = [self.names[j] for j in self.joints]
        self.clips = {}
        mdoc, mbin = read_glb(MOTION / f'{motion}.glb')
        mnames = [n.get('name', '') for n in mdoc['nodes']]
        for anim in mdoc['animations']:
            tracks = {}
            for ch in anim['channels']:
                s = anim['samplers'][ch['sampler']]
                name = mnames[ch['target']['node']]
                times = accessor(mdoc, mbin, s['input'])[:, 0]
                values = accessor(mdoc, mbin, s['output'])
                tracks[(name, ch['target']['path'])] = (times, values, s.get('interpolation', 'LINEAR'))
            self.clips[anim['name']] = tracks
        # legacy clips embedded in the contract itself
        for anim in self.doc.get('animations', []):
            tracks = {}
            for ch in anim['channels']:
                s = anim['samplers'][ch['sampler']]
                name = self.names[ch['target']['node']]
                tracks[(name, ch['target']['path'])] = (accessor(self.doc, self.bin, s['input'])[:, 0],
                                                         accessor(self.doc, self.bin, s['output']),
                                                         s.get('interpolation', 'LINEAR'))
            self.clips.setdefault(anim['name'], tracks)

    def duration(self, clip):
        return max(t[0][-1] for t in self.clips[clip].values())

    def local(self, i, clip=None, time=0.):
        t, r, s = self.rest[i]
        if clip:
            name = self.names[i]
            for path in ('translation', 'rotation', 'scale'):
                track = self.clips[clip].get((name, path))
                if track is None:
                    continue
                times, values, mode = track
                if time <= times[0]:
                    v = values[0]
                elif time >= times[-1]:
                    v = values[-1]
                else:
                    k = int(np.searchsorted(times, time) - 1)
                    u = (time - times[k]) / (times[k + 1] - times[k])
                    if mode == 'STEP':
                        v = values[k]
                    elif path == 'rotation':
                        v = slerp(values[k], values[k + 1], u)
                    else:
                        v = values[k] + u * (values[k + 1] - values[k])
                if path == 'translation':
                    t = v
                elif path == 'rotation':
                    r = v / np.linalg.norm(v)
                else:
                    s = v
        return trs(t, r, s)

    def world(self, clip=None, time=0.):
        """Node matrices in source space (below node 0)."""
        out = {}

        def solve(i):
            if i in out:
                return out[i]
            p = self.parent.get(i)
            if p is None:
                m = np.eye(4)  # node 0 itself: identity in its own frame
            elif p == 0:
                m = self.local(i, clip, time)
            else:
                m = solve(p) @ self.local(i, clip, time)
            out[i] = m
            return m
        for i in range(len(self.names)):
            solve(i)
        return {self.names[i]: m for i, m in out.items()}

    def skinning(self, clip=None, time=0.):
        """Per-joint skinning matrices (source space -> posed source space)."""
        w = self.world(clip, time)
        return [w[self.names[j]] @ self.ibm[k] for k, j in enumerate(self.joints)]

    def point(self, name, clip=None, time=0., offset=(0, 0, 0)):
        m = self.world(clip, time)[name]
        return (m @ np.array([*offset, 1.]))[:3]


def unskin(points, weights, matrices):
    """Map posed vertices back to bind space: v = (sum w M)^-1 p."""
    out = np.empty_like(points)
    for i, (p, ws) in enumerate(zip(points, weights)):
        m = np.zeros((4, 4))
        for k, w in ws:
            m += w * matrices[k]
        out[i] = (np.linalg.inv(m) @ np.array([*p, 1.]))[:3]
    return out
