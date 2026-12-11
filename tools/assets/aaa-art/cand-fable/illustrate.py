"""Illustration kit entry point: one JSON shot description -> one finished interface image.

    blender -b -t 3 --python-exit-code 1 -P tools/assets/aaa-art/cand-fable/illustrate.py -- \
        --shot tools/assets/aaa-art/cand-fable/shots/portrait-breacher.json [--preview] [--post-only]

``--preview`` renders at most 960 px wide with 32 samples; ``--post-only`` re-runs
the finish on the cached EXR. See NOTES.md for the description format.
"""
import argparse
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from kit import core  # noqa: E402
from kit import post  # noqa: E402


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--shot', type=Path, required=True, nargs='+')
    p.add_argument('--out', type=Path, default=core.ROOT / 'artifacts/nextgen/aaa-art/lookdev/fable')
    p.add_argument('--preview', action='store_true')
    p.add_argument('--post-only', action='store_true')
    p.add_argument('--suffix', default='')
    p.add_argument('--set', action='append', default=[], help='override: dotted.key=json, e.g. camera.azimuth=40')
    return p.parse_args(argv)


def override(shot, pairs):
    for pair in pairs:
        key, value = pair.split('=', 1)
        node = shot
        parts = key.split('.')
        for part in parts[:-1]:
            node = node[int(part)] if isinstance(node, list) else node.setdefault(part, {})
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            pass
        if isinstance(node, list):
            node[int(parts[-1])] = value
        else:
            node[parts[-1]] = value
    return shot


def build(shot, width, height, samples):
    import bpy
    from mathutils import Vector as V
    from kit import assets, camera, lights, materials, props, sets

    spec_set = shot.get('set', {'kind': 'none'})
    scene = core.reset(width, height, samples, transparent=shot.get('transparent', False),
                       volume=bool(spec_set.get('haze')) or spec_set.get('kind') == 'breach')
    if 'world' in shot:
        core.set_world(scene, shot['world'][0], shot['world'][1])
    elif shot.get('transparent'):
        core.set_world(scene, '#0b1820', .6)

    subjects = {}
    for i, s in enumerate(shot.get('subjects', [])):
        s = dict(s)
        kind = s.pop('kind')
        sid = s.pop('id', f'{kind}{i}')
        finish = s.pop('finish', {})
        if kind == 'hero':
            subj = assets.hero(**s)
            props.hero_finish(subj, **finish)
        elif kind == 'creature':
            subj = assets.creature(**{('kind' if k == 'creature' else k): v for k, v in s.items()})
            for m in subj.materials():
                materials.creature_finish(m, **finish)
        elif kind == 'weapon':
            subj = assets.weapon(**{('kind' if k == 'weapon' else k): v for k, v in s.items()})
            props.weapon_finish(subj, **finish)
        elif kind == 'prop':
            subj = props.build(s.pop('prop'), **s)
        else:
            raise ValueError(kind)
        subjects[sid] = subj

    cam_spec = dict(shot['camera'])
    mode = cam_spec.pop('mode', 'orbit')
    dof = cam_spec.pop('dof', None)
    frame_ids = cam_spec.pop('frame', None)
    frame_ids = [frame_ids] if isinstance(frame_ids, str) else (frame_ids or list(subjects))
    points = [p for sid in frame_ids for p in subjects[sid].points(3)]
    lo, hi = core.bounds(points)
    if mode == 'orbit':
        cam = camera.orbit(scene, points, **cam_spec)
    else:
        cam = camera.free(scene, **cam_spec)
    centre = (lo + hi) / 2
    radius = max((p - centre).length for p in points)

    ctx = {'scene': scene, 'cam': cam, 'subjects': subjects, 'centre': centre, 'radius': radius,
           'lo': lo, 'hi': hi, 'shot': shot}
    sets.build(spec_set, ctx)

    focus = None
    if dof:
        target = dof.get('focus', frame_ids[0])
        if isinstance(target, str):
            pts = subjects[target].points(5)
            c = sum(pts, V()) / len(pts)
            # focus on the part of the subject nearest the camera's line of sight centre
            target = c
        focus = camera.depth_of_field(cam, target, dof.get('fstop', 4.0))
    ctx['focus'] = focus

    L = dict(shot.get('lights', {}))
    if L.get('rig'):
        around = L.get('around')
        if around:
            pts = subjects[around].points(3)
            lo2, hi2 = core.bounds(pts)
            c2 = (lo2 + hi2) / 2
            r2 = max((p - c2).length for p in pts)
        else:
            c2, r2 = centre, radius
        c2 = c2 + V(L.get('offset', (0, 0, 0)))

        def col(v, default):
            v = L.get(v, default)
            return lights.RIG.get(v) or lights.BROOD.get(v) or v
        lights.rig(L['rig'], c2, r2 * L.get('radius', 1.0), cam, accent=col('accent', lights.SHIP_RIM),
                   rim=col('rim', lights.SHIP_RIM), key=col('key', lights.WARM_WHITE),
                   gain=L.get('gain', 1.0), scale=L.get('scale'))
    for i, e in enumerate(L.get('extra', [])):
        e = dict(e)
        kind = e.pop('kind', 'area')
        if kind == 'area':
            lights.area(f'extra {i}', e['loc'], e['target'], e['power'], e.get('size', 1.0), e['colour'], e.get('spread'))
        else:
            lights.spot(f'extra {i}', e['loc'], e['target'], e['power'], e['colour'], e.get('angle', 60), e.get('radius', .1))
    # distinct material ids: the ink draws panel lines where two materials meet
    for i, m in enumerate(bpy.data.materials):
        m.pass_index = i + 1
    return scene, ctx


def run(shot_path, args):
    shot = override(json.loads(shot_path.read_text()), args.set)
    name = shot['name']
    width, height = shot['size']
    ss = shot.get('supersample', 2)
    samples = shot.get('samples', 96)
    if args.preview:
        k = min(1.0, 960 / width)
        width, height = int(width * k) // 2 * 2, int(height * k) // 2 * 2
        ss, samples = 1, min(32, samples)
    tag = ('-preview' if args.preview else '') + args.suffix
    exr = args.out / 'exr' / f'{name}{tag}.exr'
    util = args.out / 'exr' / f'{name}{tag}.util.exr'
    out = args.out / ('wip' if (args.preview or args.suffix) else '.') / f'{name}{tag}.png'
    post_opts = dict(shot.get('post', {}))
    preset = post_opts.pop('preset', 'scene')
    t0 = time.time()
    if not args.post_only:
        import bpy
        scene, ctx = build(shot, width * ss, height * ss, samples)
        if ctx.get('focus') and post_opts.get('dof_ink') is True:
            post_opts['dof_ink'] = (ctx['focus'], .5)
        (args.out / 'exr').mkdir(parents=True, exist_ok=True)
        (exr.with_suffix('.json')).write_text(json.dumps({'focus': ctx.get('focus')}))
        if shot.get('save_blend'):
            bpy.ops.wm.save_as_mainfile(filepath=str(args.out / 'exr' / f'{name}{tag}.blend'))
        core.render_exr(scene, exr)
        core.render_utility(scene, util)
    t1 = time.time()
    if post_opts.get('dof_ink') is True:
        meta = json.loads(exr.with_suffix('.json').read_text())
        post_opts['dof_ink'] = (meta['focus'], .5) if meta.get('focus') else None
    post.finish(exr, out, (width, height), post_opts, preset, transparent=shot.get('transparent', False), util=util)
    print(f'[illustrate] {name}: render {t1 - t0:.1f}s post {time.time() - t1:.1f}s -> {out}', flush=True)


if __name__ == '__main__':
    args = parse()
    for shot_path in args.shot:
        run(shot_path, args)
