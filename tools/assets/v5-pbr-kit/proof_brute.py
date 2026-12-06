"""V5 vertical slice: Brute, Elite Brute and Warden on the Tyrant contract. MIT.

    blender -b -t 3 --python-exit-code 1 -P tools/assets/v5-pbr-kit/proof_brute.py -- [--preview] [--resume] [--no-pack]

Anatomy starts from the shipping Lacuna (Astra roster) brute and warden, so
the Tyrant skeleton, inverse binds, legacy clips, contact solver inputs,
``socket_*`` markers, ``k11Aspect`` 1.55, ``k11RankScale`` 2.3 and the
``_K11REGION`` ram mask keep their contract. V5 replaces every shell with a
V-keeled rolled-lip tergite (``sculpt.tergite``) and adds, per
``v5-concepts/ref-heavy-castes.png``:

* base: six overlapping dorsal tergites and five clawed digits per fist;
* elite: crimson/gold palette, swept ribbed horns, a raked spike crest and an
  ossified bone-mace sheath on the right (club) forearm;
* warden: an ivory skull shield cracked by glowing fissures (``_K11REGION.x``)
  and three bronze siege vents on the dorsal mantle.

Each rank gets a ~320k-triangle voxel/relief high source and all three share
one baked PBR material (base 1024, normal 1024, ORM 512, emissive 512).
``--preview`` stops after the low skins and writes vertex-colour previews;
``--resume`` reuses ``work/checkpoint.blend`` (lows, high sources, atlas) and only bakes/exports.
Outputs: ``artifacts/v5-foundation-slice/work`` (raw GLB, maps, metrics); the
packer writes ``public/assets/models/brute.glb`` and ``plain/brute.glb``.
"""
from pathlib import Path
import importlib.util
import json
import sys
import time

import bpy
from mathutils import Vector as V

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ASTRA = ROOT / 'tools/assets/actor-remodel/astra-roster'
K11 = ROOT / 'tools/assets/k11-creatures'
WORK = ROOT / 'artifacts/v5-foundation-slice/work'
sys.path[:0] = [str(ASTRA), str(K11)]


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


S = _load('v5_sculpt', HERE / 'sculpt.py')
B = _load('v5_pbr_baker', HERE / 'pbr_baker.py')

from sculpt import Animal, mix, WINE, THROAT, BRONZE, IVORY  # noqa: E402  (Lacuna anatomy)
import kit  # noqa: E402
from contract import read_glb, write_glb, export_creature  # noqa: E402
import brute as lacuna_brute  # noqa: E402
import warden as lacuna_warden  # noqa: E402
from build import sockets  # noqa: E402  (astra-roster socket writer)

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SHELL = {'under': '1d373e', 'lip': '9f825e', 'groove': '3a3a33', 'shell': '385e62'}
PALETTES = {
    'base': B.BRUTE,
    'elite': {**B.BRUTE, 'shell': '6e1820', 'shell_hi': '952a2c', 'edge': 'c9a35a', 'trim': '9c6f26',
              'trim_hi': 'f2c66e', 'flesh': '471a37', 'flesh_hi': '6d2d52', 'ivory': 'e2d6bc'},
    'boss': {**B.BRUTE, 'shell': '24403b', 'shell_hi': '35605a', 'ivory': 'ded4bd', 'ivory_root': '8a7a62',
             'glow': 'ff5a0c', 'glow_hi': 'ffb43c'},
}


class Heavy(S.recording(Animal)):
    """Lacuna animal whose every carapace is a V-keeled rolled-lip tergite."""

    def carapace(self, bone, center, length, width, height, *, yaw=0, roll=0, pitch=0, rake=.17,
                 cut=.055, elite=False, n=28):
        S.tergite(self, bone, center, length, width, height * .9, yaw=yaw, roll=roll, pitch=pitch,
                  rake=rake, cut=cut, keel=.24, n=max(14, round(n * .85)), palette=SHELL)


def digits(m, s, size):
    """Thumb and outer claws beside the three Lacuna knuckles: five digits per fist."""
    bone = 'shoulder.' + ('r' if s < 0 else 'l')
    palm = V((2.15, s * 3.00, 1.26))
    S.claw(m, bone, palm + V((.02, -s * .50, .02)) * size, (.85, -s * .42, .05), .62 * size, .15 * size,
           curl=.30, segments=2)
    S.claw(m, bone, palm + V((-.02, s * .52, .0)) * size, (.80, s * .50, .02), .58 * size, .14 * size,
           curl=.30, segments=2)


def sculpt_heavy(m):
    """Base and elite brute: the Lacuna knuckle brute with a six-tergite dorsal series."""
    elite = m.rank == 'elite'
    m.resolution = .60
    m.flesh('tail', (-1.38, 0, 2.80), (1.57, 1.19, 1.05), THROAT, 20, 10)
    m.sleeve('tail', 'chest', (-1.62, 0, 2.85), (-.03, 0, 3.55), [.78, .96, 1.10, 1.13, 1.0], n=20)
    m.flesh('chest', (-.05, 0, 3.59), (1.52, 1.54, 1.25), WINE, 22, 10)
    centers = [(.62, 0, 4.30), (.06, 0, 4.52), (-.50, 0, 4.48), (-1.05, 0, 4.16), (-1.58, 0, 3.72), (-2.08, 0, 3.22)]
    heights = [.56, .64, .62, .58, .54, .50]
    bones = ['chest', 'chest', 'chest', 'chest', 'tail', 'tail']
    apexes = S.tergite_series(m, centers, widths=[1.42, 1.60, 1.60, 1.48, 1.32, 1.12], heights=heights,
                              length=.60, bones=bones, palette=SHELL, keel=.36, n=28, sink=0)
    m.sleeve('chest', 'head', (.58, 0, 3.98), (1.73, 0, 4.08), [.62, .70, .61, .55, .52])
    m.flesh('neck', (1.01, 0, 4.12), (.96, .84, .68), THROAT)
    m.flesh('head', (1.89, 0, 4.14), (.88, .78, .59), WINE)
    m.carapace('head', (2.03, 0, 4.43), 1.11, .99, .43, pitch=-.26, n=24)
    m.flesh('jaw', (2.14, 0, 3.72), (.67, .63, .26), THROAT, 14, 7)
    m.tube('head', [(2.09, 0, 4.77), (2.40, 0, 4.76), (2.71, 0, 4.59), (2.98, 0, 4.38)],
           [.13, .20, .17, .047], [.08, .11, .09, .044], ['73775d', BRONZE, 'c7b68e', IVORY], finish=2, n=14)
    for s, side in [(-1, 'r'), (1, 'l')]:
        m.tusk('head', [(2.13, s * .55, 4.72), (2.47, s * .71, 4.91), (2.76, s * .78, 4.97), (3.00, s * .79, 4.87)], .24, n=14)
        m.eyes('head', (2.78, s * .53, 4.48), .17, .138, s, 2)
        m.tusk('jaw', [(2.13, s * .56, 3.71), (2.43, s * .71, 3.64), (2.67, s * .77, 3.75),
                       (2.80, s * .74, 3.93), (2.83, s * .70, 4.09)], .235, n=14)
        a, b = f'leg.back.{side}', f'foot.back.{side}'
        hip, knee, heel = m.start(a), m.start(b), m.end(b)
        heel += V((-.20, 0, .14))
        m.sleeve('tail', a, hip - V((0, s * .45, 0)), mix(hip, knee, .35), [.48, .61, .59, .53])
        m.limb(a, hip, knee, .63, .425, bow=.14, n=14)
        m.hinge(b, knee, .43)
        m.limb(b, knee, heel, .43, .282, n=12)
        lacuna_brute.foot(m, b, heel, s, .87)
        sh = V((.27, s * 1.65, 3.96))
        m.carapace('shoulder.' + side, sh + V((-.09, s * .11, .14)), .99, .91, .66, pitch=-.10, roll=-s * .51, elite=elite)
        size = 1.04 if s < 0 else .9
        tip, bone = lacuna_brute.fist(m, s, size=size, shield=elite)
        digits(m, s, size)
        if s < 0:
            m.marker('club', tip, bone)
            m.marker('attack', tip, bone)
        if elite:
            p = sh + V((-.35, s * .29, .44))
            m.carapace(bone, p, .98, .68, .43, roll=-s * .43, pitch=-.21, rake=.36, elite=True)
            m.tusk(bone, [p + V((-.30, s * .13, .18)), p + V((-.52, s * .38, .54)),
                          p + V((-.81, s * .69, .68)), p + V((-1.06, s * .84, .65))], .285, n=14)
            # Swept ribbed horns rise outward, back and then forward over the brow.
            S.ribbed_horn(m, 'head', [(1.78, s * .60, 4.66), (1.50, s * 1.05, 5.02), (1.38, s * 1.42, 5.44),
                                      (1.58, s * 1.62, 5.88), (1.98, s * 1.58, 6.12)], .27, ribs=10)
    if elite:
        S.spike_crest(m, bones, apexes, [.70, .82, .78, .66, .54, .42], radius=.20)
        bone_mace(m)


def bone_mace(m):
    """Ossified club sheath over the right forearm (the native club arc's active end)."""
    elbow, wrist = V((-.21, -3.28, 2.93)), V((1.68, -3.08, 1.61))
    axis = (wrist - elbow).normalized()
    centre = mix(elbow, wrist, .62) + V((0, -.10, .30))
    m.role = 'ivory'
    m.carapace('shoulder.r', centre, 1.02, .62, .50, pitch=-.60, roll=.20, yaw=.10, rake=.30, n=24)
    m.role = None
    side = axis.cross(V((0, 0, 1))).normalized()
    up = side.cross(axis).normalized()
    from math import cos, sin, tau
    for k in range(9):
        a = tau * k / 9 + .3
        t = .40 + .45 * ((k * 5) % 9) / 9
        radial = (up * cos(a) + side * sin(a))
        if radial.z < -.45:
            continue  # keep the striking face and knuckle contacts clear
        base = mix(elbow, wrist, t) + radial * .42
        length = .42 + .2 * ((k * 7) % 3) / 2
        m.tusk('shoulder.r', [base - radial * .15, base + radial * length * .45 - axis * .05,
                              base + radial * length - axis * .14], .20, n=10)


def sculpt_warden(m):
    """Lacuna warden with an ivory skull shield, magma fissures and siege vents."""
    original = lacuna_warden.buckler

    def ivory_buckler(mm, bone, origin, outline, rise, **kw):
        mm.role = 'ivory'
        mm.planar(origin, (1, 0, 0), (0, 1, 0))
        original(mm, bone, origin, outline, rise, **kw)
        mm._planar = None
        mm.role = None

    lacuna_warden.buckler = ivory_buckler
    try:
        lacuna_warden.sculpt(m)
    finally:
        lacuna_warden.buckler = original
    # Fissures across the shield crown (emissive ram mask, first _K11REGION channel).
    cracks = [[(4.30, .02), (3.98, -.12), (3.72, .09), (3.42, -.06), (3.12, .10), (2.82, -.02), (2.50, .07)],
              [(3.72, .09), (3.56, .44), (3.34, .66), (3.02, .98), (2.78, 1.30)],
              [(3.42, -.06), (3.26, -.44), (2.96, -.72), (2.70, -1.10)]]
    m.mask = 1
    for path in cracks:
        pts = S.drape(m, path, lift=-.012)
        widths = [.055, .07, .065, .06, .05, .045, .03][:len(pts)]
        m.tube('head', pts, widths, [w * .7 for w in widths], ['b0804a', 'ebb16b', 'eaad65', 'cd9756', 'bd8f59', 'b0804a', 'b0804a'][:len(pts)],
               finish=2, n=10)
    m.mask = 0
    for x, y in [(-.95, 0.), (-.45, .62), (-.45, -.62)]:
        base = S.drape(m, [(x, y)], lift=-.08)[0]
        S.vent(m, 'chest', base, (-.28, y * .3, 1), .17, .48)


def build_ranks():
    kit.reset_scene()
    arm = kit.load_contract('tyrant')
    volumes = json.loads((K11 / 'reference' / 'tyrant-volumes.json').read_text())['parts']
    sk = kit.Skeleton(arm, 1, volumes)
    meshes, markers = [], {}
    for rank in ['base', 'elite', 'boss']:
        m = Heavy(sk, rank)
        m.family = 'brute'
        (sculpt_warden if rank == 'boss' else sculpt_heavy)(m)
        obj = m.object(f'k11-brute-{rank}')
        if rank == 'boss':
            obj['k11RankScale'] = 2.3
        if any(m.region):
            region = obj.data.attributes.new('k11_region', 'FLOAT2', 'POINT')
            region.data.foreach_set('vector', [v for val in m.region for v in (val, 0)])
        for key, val in m.sockets.items():
            if rank == 'boss' and key in markers:
                markers[key + '_warden'] = val
            elif key not in markers or rank != 'elite':
                markers[key] = val
            elif (markers[key][0] - val[0]).length > .0001 or markers[key][1] != val[1]:
                markers[key + '_elite'] = val
        meshes.append(obj)
    for o in list(bpy.data.objects):
        if o.type == 'ARMATURE':
            o.hide_render = True
    return meshes, markers


def preview(objects, out):
    """Vertex-colour workbench views of the low skins (front 3/4, side, top)."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'VERTEX'
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 720, 540
    cam = bpy.data.objects.new('v5-cam', bpy.data.cameras.new('v5-cam'))
    scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    scene.camera = cam
    out.mkdir(parents=True, exist_ok=True)
    for o in objects:
        for other in objects:
            other.hide_render = other is not o
        target = V((0.6, 0, 3.0))
        cam.data.ortho_scale = 13.5 if o.name.endswith('boss') else 11.5
        for view, direction in [('front', (7, -6, 4)), ('side', (0, -10, 1.2)), ('top', (.01, 0, 10)), ('rear', (-7, 6, 4))]:
            cam.location = target + V(direction).normalized() * 30
            cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(out / f'{o.name}-{view}.png')
            bpy.ops.render.render(write_still=True)


def strip_for_export(low):
    mesh = low.data
    for name in ('Finish', 'Loft'):
        if name in mesh.uv_layers:
            mesh.uv_layers.remove(mesh.uv_layers[name])
    mesh.uv_layers.active = mesh.uv_layers['Atlas']
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    mesh.attributes.remove(mesh.attributes['v5_part'])
    mesh.materials.clear()


def main():
    started = time.time()
    WORK.mkdir(parents=True, exist_ok=True)
    checkpoint = WORK / 'checkpoint.blend'
    names = [f'k11-brute-{rank}' for rank in ('base', 'elite', 'boss')]
    if '--resume' in ARGS:
        # Reuse the sculpted lows, high sources and atlas from the last run.
        bpy.ops.wm.open_mainfile(filepath=str(checkpoint))
        lows = [bpy.data.objects[n] for n in names]
        highs = [bpy.data.objects[n + '-high'] for n in names]
        markers = {k: (V(p), bone) for k, (p, bone) in json.loads((WORK / 'markers.json').read_text()).items()}
        S.atlas_uv(lows, margin=.004)
    else:
        lows, markers = build_ranks()
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in lows}
    print('V5 low skins', tris, flush=True)
    if '--preview' in ARGS:
        preview(lows, WORK / 'preview')
        return
    if '--resume' not in ARGS:
        target = int(next((a.split('=')[1] for a in ARGS if a.startswith('--target-tris=')), 320000))
        highs = [S.build_high(low, target_tris=target, seed=i) for i, low in enumerate(lows)]
        S.atlas_uv(lows, margin=.004)
        (WORK / 'markers.json').write_text(json.dumps({k: (list(p), bone) for k, (p, bone) in markers.items()}))
        bpy.ops.wm.save_as_mainfile(filepath=str(checkpoint), compress=True)
    paths = B.bake_pbr([(low, high, PALETTES[low.name.rsplit('-', 1)[1]]) for low, high in zip(lows, highs)],
                       WORK / 'maps', name='brute')
    high_tris = {h.name: sum(len(p.vertices) - 2 for p in h.data.polygons) for h in highs}
    for h in highs:
        bpy.data.objects.remove(h)
    for low in lows:
        strip_for_export(low)
    raw = WORK / 'brute-raw.glb'
    export_creature(lows, raw, B.gltf_material('V5 brute chitin, sinew, ivory and bronze'), B.map_order(paths),
                    K11 / 'contracts' / 'tyrant.glb', {'k11Aspect': 1.55, 'k11Family': 'brute', 'authoredActorFinish': True})
    doc, data = read_glb(raw)
    sockets(doc, data, markers)
    doc['asset']['generator'] = 'Containment / V5 PBR kit / Blender'
    doc['asset']['copyright'] = ('Original V5 and Lacuna geometry and finish MIT. Retained Unvanquished skeleton and '
                                 'legacy motion CC BY-SA. See public/asset-credits.html.')
    write_glb(doc, data, raw)
    packed = {} if '--no-pack' in ARGS else B.pack_actor_glb(raw, 'brute', stage=WORK / 'stage')
    metrics = {'low_tris': tris, 'high_tris': high_tris, 'raw_bytes': raw.stat().st_size,
               'maps': {k: p.stat().st_size for k, p in paths.items()}, 'packed': packed,
               'sockets': sorted('socket_' + k for k in markers), 'seconds': round(time.time() - started)}
    (WORK / 'metrics.json').write_text(json.dumps(metrics, indent=2) + '\n')
    print('V5 proof', json.dumps(metrics), flush=True)


if __name__ == '__main__':
    main()
