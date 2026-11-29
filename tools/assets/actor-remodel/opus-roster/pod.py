"""Native brood pod: a calyx-sealed sac on a planted foot, with one continuous hatch clip. MIT.

blender -b --python-exit-code 1 -P tools/assets/actor-remodel/opus-roster/pod.py
Writes out/brood-pod.glb (+Z forward, Y up, metres, grounded, footprint radius
0.546875 m = the ordinary crawler's native body radius) and out/brood-pod.json.

One skinned mesh (one material, one draw) on a seven-joint rig:
  pod_root   deck anchor, never animated
  pod_foot   root plate and gripping tendrils, never animated
  pod_bowl   lower membrane bowl (scales from its base: the swelling)
  pod_brood  the curled crawler glimpsed inside (rises at the opening)
  pod_petal_0..4  calyx petals hinged on the bowl rim (part, then peel open)
Clip `hatch` (1.5 s, 30 fps, linear) is sampled from native pod time only:
  t = 1 - ratio                                   while ratio > 0.65 (sealed)
  t = 0.35 + 0.65 * (0.65 - ratio) / (0.65 - r_open) while swelling,
      where r_open = 500 / podDurationMs (ratio at the final 500 ms)
  t = 1.0 + (500 - podRemainingMs) / 1000         in the final 500 ms (opening)
Keys: 0 s sealed, 0.35 s swelling starts, 1.0 s opening starts, 1.5 s open. The
crawler replaces the pod on the next native transition; the root stays on
the deck throughout.
"""
from copy import deepcopy
import json
import struct
import sys
from math import tau
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit  # noqa: E402
from kit import Body, Host, tube, ellipsoid, plate, claw, eye, unit, mix, smooth  # noqa: E402
from export import finish_images, NOTICE  # noqa: E402

RADIUS = 14 * 1.25 / 32          # 0.546875 m
PETALS = 5
FPS = 30
DURATION = 1.5
UP = np.array((0., 1, 0))
RIM_Y, RIM_R = .13, .23


def petal_frame(i):
    th = tau * i / PETALS
    radial = np.array((np.sin(th), 0, np.cos(th)))
    return th, radial


def build(detail=1.):
    kit.DETAIL[0] = detail
    b = Body('brood-pod')
    X3 = np.array((1., 0, 0))
    Z3 = np.array((0, 0, 1.))
    # ---------------------------------------------------------------- foot
    ellipsoid(b, (0, .05, 0), (UP, X3, Z3), (.05, .30, .30), lambda s, ph, p: mix('deep', 'petrol_lo', .5 + .5 * s), 'shell',
              'pod_foot', nu=20, nv=6)
    for k in range(7):
        th = tau * (k + .5) / 7
        r = np.array((np.sin(th), 0, np.cos(th)))
        side = np.cross(UP, r)
        path = [r * .18 + UP * .07, r * .33 + UP * .065 + side * .02, r * .45 + UP * .035 - side * .015, r * .52 + UP * .012]
        tube(b, path, [.045, .036, .026, .016], ['wine_dk', 'wine', 'deep', 'horn_dk'], 'tendon', 'pod_foot', n=7, samples=6, up=UP)
        claw(b, [r * .505 + UP * .018, r * .535 + UP * .011, r * (RADIUS - .004) + UP * .004], .012, weight='pod_foot', n=5, samples=3,
             up=UP)
    # ---------------------------------------------------------------- bowl and brood
    ellipsoid(b, (0, .22, 0), (UP, X3, Z3), (.17, .26, .26),
              lambda s, ph, p: mix('grape', 'plum', .3 + .4 * np.cos(5 * ph) ** 2 * (1 + s) / 2), 'gloss', 'pod_bowl', nu=20, nv=9)
    # Glowing veins hug the bowl; they read through the seams as the calyx parts.
    for k in range(PETALS):
        th, r = petal_frame(k + .5)
        path = []
        for y in (.09, .16, .24, .31, .37):
            u = (y - .22) / .17
            rad = .26 * np.sqrt(max(0, 1 - u * u)) + .004
            path.append(r * rad + UP * y)
        tube(b, path, [.014, .02, .022, .018, .01], ['grape', 'ember', 'amber', 'ember', 'grape'], 'glow', 'pod_bowl', n=6, samples=7,
             up=UP)
    # The brood: a curled crawler under a glowing caul, wedge head and sickles up.
    bc = np.array((0, .40, 0))
    ellipsoid(b, bc, (UP, X3, Z3), (.20, .19, .21), lambda s, ph, p: mix('wine', 'ember', .45 + .35 * s), 'glow', 'pod_brood',
              nu=14, nv=8)
    head = bc + UP * .13 + Z3 * .05
    hostb = Host(head, (Z3, X3, UP), (.16, .12, .07))
    ellipsoid(b, head, (Z3, X3, UP), (.15, .11, .065), 'deep', 'shell', 'pod_brood', nu=12, nv=6)
    plate(b, hostb, -.85, .95, 1.15, 'pod_brood', crown=.01, thick=.012, n=14, front=.5, ridge=.012, edge='bronze', edge_side=-1,
          edge_mix=.45, shape=3.0)
    for sgn in (-1, 1):
        base = head + Z3 * .12 + X3 * sgn * .045 - UP * .015
        claw(b, [base, base + Z3 * .05 + X3 * sgn * .05, base + Z3 * .11 + X3 * sgn * .03, base + Z3 * .14 - X3 * sgn * .02], .022,
             weight='pod_brood', n=6, samples=6, flat=.7, up=UP)
        p, n_ = hostb.at(.55, sgn * .75)
        eye(b, p + n_ * .01, n_ + Z3 * .5, .016, 'pod_brood', n=6)
    # Operculum: a bronze-rimmed plug sealing the crown, hinged to petal 0 so it flips away like a lid.
    ellipsoid(b, (0, .835, .02), (UP, X3, Z3), (.05, .10, .10), lambda s, ph, p: mix('bronze', 'ivory', .5 + .5 * s), 'horn', 'pod_petal_0',
              nu=12, nv=5)
    # ---------------------------------------------------------------- calyx petals
    host = Host((0, .47, 0), (UP, X3, Z3), (.40, .385, .385))
    half = np.pi / PETALS * 1.03
    for k in range(PETALS):
        th, r = petal_frame(k)
        # Host phi is measured from host Z (=+Z) toward host Y (=+X), the same sense as theta.
        plate(b, host, -.80, .995, half * (1 + .0 * k), f'pod_petal_{k}', crown=.018, thick=.026, lift=.004 + .006 * (k % 2), n=22,
              phi0=th, ridge=.016, edge='bronze', edge_side=0, under='plum', shape=3.6, top='petrol', hi='petrol_hi', drop=1.4)
        # A short ivory hook at each petal tip names the crown from overhead.
        tip, n_ = host.at(.93, th)
        claw(b, [tip + n_ * .03, tip + n_ * .05 + UP * .03, tip + n_ * .04 + UP * .07 - r * .015], .012, weight=f'pod_petal_{k}', n=5,
             samples=3, up=UP)
    kit.DETAIL[0] = 1.
    return b


JOINTS = ['pod_root', 'pod_foot', 'pod_bowl', 'pod_brood'] + [f'pod_petal_{k}' for k in range(PETALS)]


def rest_positions():
    pos = {'pod_root': (0, 0, 0), 'pod_foot': (0, 0, 0), 'pod_bowl': (0, .06, 0), 'pod_brood': (0, .22, 0)}
    for k in range(PETALS):
        th, r = petal_frame(k)
        pos[f'pod_petal_{k}'] = tuple(r * RIM_R + UP * RIM_Y)
    return {k: np.array(v, float) for k, v in pos.items()}


def quat(axis, angle):
    axis = unit(axis)
    return np.r_[axis * np.sin(angle / 2), np.cos(angle / 2)]


def pose(t):
    """Bone local transforms (translation, rotation xyzw, scale) at clip time t."""
    out = {}
    sealed = min(t / .35, 1.)
    u = smooth((t - .35) / .65) if t > .35 else 0.
    beat = np.sin(tau * 3 * min(max((t - .35) / .65, 0), 1)) if .35 < t < 1. else 0.
    v = min(max((t - 1.) / .5, 0), 1)
    open_ease = 1 - (1 - v) ** 3
    breath = .012 * np.sin(tau * 2 * sealed) if t <= .35 else 0.
    swell = breath + .16 * u + .035 * beat * u + .06 * v
    out['pod_bowl'] = (np.zeros(3), np.array((0, 0, 0, 1.)), np.array((1 + swell, 1 + swell * 1.15, 1 + swell)))
    rise = .10 * open_ease
    out['pod_brood'] = (UP * rise, np.array((0, 0, 0, 1.)), np.full(3, .92 + .10 * u + .08 * v))
    for k in range(PETALS):
        th, r = petal_frame(k)
        axis = np.cross(UP, r)               # tilts the petal's top outward along r
        part = np.radians(8) * u + np.radians(2.5) * beat * u
        peel = np.radians(62) * open_ease
        petal_scale = 1 + .10 * u + .03 * v
        out[f'pod_petal_{k}'] = (np.zeros(3), quat(axis, part + peel), np.full(3, petal_scale))
    return out


def write(path, meshes):
    rest = rest_positions()
    doc = {'asset': {'version': '2.0', 'generator': 'Containment Opus roster brood pod (tools/assets/actor-remodel/opus-roster/pod.py)',
                     'copyright': 'Original brood pod geometry, rig, finish and hatch clip: MIT.',
                     'extras': {'opusRoster': 'brood-pod'}},
           'scene': 0, 'scenes': [{'name': 'Scene', 'nodes': []}], 'nodes': [], 'meshes': [], 'skins': [], 'accessors': [],
           'bufferViews': [], 'buffers': [], 'animations': []}
    binary = bytearray()

    def view(raw, target=None):
        while len(binary) % 4:
            binary.append(0)
        v = {'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(raw)}
        if target:
            v['target'] = target
        binary.extend(raw)
        doc['bufferViews'].append(v)
        return len(doc['bufferViews']) - 1

    def accessor(array, kind, component, bounds=False, target=34962):
        array = np.ascontiguousarray(array)
        acc = {'bufferView': view(array.tobytes(), target), 'componentType': component, 'count': int(array.shape[0]), 'type': kind}
        if bounds:
            acc['min'] = array.reshape(len(array), -1).min(0).astype(float).tolist()
            acc['max'] = array.reshape(len(array), -1).max(0).astype(float).tolist()
        doc['accessors'].append(acc)
        return len(doc['accessors']) - 1
    # skeleton: root at the scene, children by rest offset
    node_of = {}
    for name in JOINTS:
        node_of[name] = len(doc['nodes'])
        parent = None if name == 'pod_root' else 'pod_root'
        local = rest[name] - (rest[parent] if parent else 0)
        node = {'name': name}
        if np.abs(local).max() > 0:
            node['translation'] = [float(x) for x in local]
        doc['nodes'].append(node)
    for name in JOINTS[1:]:
        doc['nodes'][node_of['pod_root']].setdefault('children', []).append(node_of[name])
    doc['scenes'][0]['nodes'].append(node_of['pod_root'])
    hatch = len(doc['nodes'])
    doc['nodes'].append({'name': 'socket_hatch', 'translation': [0, .80, 0], 'extras': {'opusSocket': True}})
    doc['nodes'][node_of['pod_bowl']].setdefault('children', []).append(hatch)
    doc['nodes'][hatch]['translation'] = [0, .80 - rest['pod_bowl'][1], 0]
    ibm = []
    for name in JOINTS:
        m = np.eye(4)
        m[:3, 3] = -rest[name]
        ibm.append(m.T.ravel())
    doc['skins'].append({'name': 'brood-pod-rig', 'joints': [node_of[n] for n in JOINTS], 'skeleton': node_of['pod_root'],
                         'inverseBindMatrices': accessor(np.array(ibm, np.float32), 'MAT4', 5126, target=None)})
    mr, em = finish_images()
    doc['images'] = [{'name': 'opus-finish-mr.png', 'mimeType': 'image/png', 'bufferView': view(mr)},
                     {'name': 'opus-finish-glow.png', 'mimeType': 'image/png', 'bufferView': view(em)}]
    doc['samplers'] = [{'magFilter': 9728, 'minFilter': 9728, 'wrapS': 33071, 'wrapT': 33071}]
    doc['textures'] = [{'sampler': 0, 'source': 0}, {'sampler': 0, 'source': 1}]
    doc['materials'] = [{'name': 'opus-brood-pod-ceramic',
                         'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 1, 'roughnessFactor': 1,
                                                  'metallicRoughnessTexture': {'index': 0}},
                         'emissiveTexture': {'index': 1}, 'emissiveFactor': [1, 1, 1],
                         'extras': {'authoredActorFinish': True}}]
    index = {n: i for i, n in enumerate(JOINTS)}
    report = {}
    for mesh_index, (name, body, extras) in enumerate(meshes):
        P = np.array(body.P)
        N = body.normals()
        tri = body.triangles()
        J = np.zeros((len(P), 4), np.uint16)
        Wt = np.zeros((len(P), 4), np.float32)
        for i, spec in enumerate(body.W):
            items = sorted(spec.items(), key=lambda kv: -kv[1])[:4]
            tot = sum(w for _, w in items)
            for c, (bone, w) in enumerate(items):
                J[i, c] = index[bone]
                Wt[i, c] = w / tot
        C = np.c_[np.array(body.C), np.ones(len(P))]
        UV = np.c_[(np.array(body.U) + .5) / 8, np.full(len(P), .5)]
        attrs = {'POSITION': accessor(P.astype(np.float32), 'VEC3', 5126, bounds=True),
                 'NORMAL': accessor(N.astype(np.float32), 'VEC3', 5126),
                 'COLOR_0': accessor(C.astype(np.float32), 'VEC4', 5126),
                 'TEXCOORD_0': accessor(UV.astype(np.float32), 'VEC2', 5126),
                 'JOINTS_0': accessor(J, 'VEC4', 5123), 'WEIGHTS_0': accessor(Wt, 'VEC4', 5126)}
        prim = {'attributes': attrs, 'material': 0, 'mode': 4,
                'indices': accessor(tri.astype(np.uint16).reshape(-1, 1), 'SCALAR', 5123, target=34963)}
        mesh = {'name': name, 'primitives': [prim]}
        if extras.get('perf13LOD'):
            mesh['extras'] = {'perf13LOD': 'low', 'perf13SourceMesh': 0}
        doc['meshes'].append(mesh)
        doc['nodes'].append({'name': name, 'mesh': mesh_index, 'skin': 0, 'extras': extras})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
        report[name] = {'triangles': int(len(tri)), 'vertices': int(len(P)),
                        'footprintRadius': round(float(np.hypot(P[:, 0], P[:, 2]).max()), 4),
                        'minY': round(float(P[:, 1].min()), 4), 'maxY': round(float(P[:, 1].max()), 4)}
    # ---------------------------------------------------------------- hatch clip
    times = np.linspace(0, DURATION, int(DURATION * FPS) + 1).astype(np.float32)
    samples = [pose(float(t)) for t in times]
    anim = {'name': 'hatch', 'samplers': [], 'channels': [],
            'extras': {'sealed': [0, .35], 'swelling': [.35, 1.0], 'opening': [1.0, 1.5],
                       'mapping': 't = 1-ratio (sealed); .35 + .65*(.65-ratio)/(.65-500/podDurationMs) (swelling); '
                                  '1 + (500-podRemainingMs)/1000 (final 500 ms)'}}
    t_acc = accessor(times.reshape(-1, 1), 'SCALAR', 5126, bounds=True, target=None)
    for name in ('pod_bowl', 'pod_brood') + tuple(f'pod_petal_{k}' for k in range(PETALS)):
        base_t = rest[name] - rest['pod_root']
        for channel, slot in (('translation', 0), ('rotation', 1), ('scale', 2)):
            vals = np.array([(s[name][slot] + base_t) if channel == 'translation' else s[name][slot] for s in samples], np.float32)
            if channel == 'translation' and np.abs(vals - base_t).max() < 1e-7:
                continue
            if channel == 'rotation' and np.abs(vals - (0, 0, 0, 1)).max() < 1e-7:
                continue
            if channel == 'scale' and np.abs(vals - 1).max() < 1e-7:
                continue
            out = accessor(vals, 'VEC4' if channel == 'rotation' else 'VEC3', 5126, target=None)
            anim['samplers'].append({'input': t_acc, 'output': out, 'interpolation': 'LINEAR'})
            anim['channels'].append({'sampler': len(anim['samplers']) - 1, 'target': {'node': node_of[name], 'path': channel}})
    doc['animations'].append(anim)
    doc['buffers'] = [{'byteLength': len(binary)}]
    encoded = json.dumps(doc, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    binary = bytes(binary) + b'\0' * (-len(binary) % 4)
    raw = struct.pack('<4sII', b'glTF', 2, 28 + len(encoded) + len(binary))
    raw += struct.pack('<I4s', len(encoded), b'JSON') + encoded + struct.pack('<I4s', len(binary), b'BIN\0') + binary
    Path(path).write_bytes(raw)
    report['bytes'] = len(raw)
    return report


def main():
    out = HERE / 'out'
    out.mkdir(exist_ok=True)
    full = build(1.)
    low = build(.55)
    base_extras = {'opusBroodPod': True, 'nativeRadius': RADIUS, 'hatchClip': 'hatch'}
    report = write(out / 'brood-pod.glb', [
        ('brood-pod', full, base_extras),
        ('brood-pod__lod_low', low, {**base_extras, 'perf13LOD': 'low', 'perf13SourceNode': 'brood-pod', 'perf13SourceMesh': 0,
                                     'perf13Purpose': 'distance'})])
    # open-pose footprint check
    (out / 'brood-pod.json').write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1))


main()
