"""The finish: multilayer EXR -> inked, tone-stepped, bloomed, graded PNG (original MIT code).

Runs on Blender's bundled numpy + OpenImageIO only, so the look is identical for
every image and can be re-run on a cached EXR without rendering again:

    blender -b --python-exit-code 1 -P illustrate.py -- --shot shots/<name>.json --post-only

Chain (all at the supersampled size, linear light until the tone curve):
exposure -> depth haze (optional) -> bloom from highlights and the emission pass
-> filmic tone curve -> tone steps on subjects -> ink from depth / normal /
material-id edges -> split-tone grade -> vignette -> spatial grain -> box downsample.
"""
from pathlib import Path

import numpy as np
import OpenImageIO as oiio

DEFAULTS = {
    'exposure': 0.0,            # EV applied to the linear render
    'white': 4.0,               # scene value that maps to display white
    'contrast': 1.12,           # S-curve around mid grey after the tone curve
    'saturation': 1.12,
    'steps': 5,                 # tone bands on subjects (0 = off)
    'step_mix': .42,            # how far subject luminance is pulled to its band
    'step_soft': .22,           # band edge softness (fraction of one band)
    'ink': .9,                  # subject line opacity
    'ink_set': .35,             # set-dressing line opacity
    'ink_width': 1.4,           # line half-width in delivered pixels
    'ink_inner': .75,           # crease / material lines relative to silhouette lines
    'ink_colour': (.030, .045, .070),
    'ink_tint': .35,            # how much of the local colour the ink keeps
    'ink_light_fade': .55,      # thin the ink where the surface is brightly lit
    'crease': (.18, .55),       # normal-edge smoothstep window (1 - cos)
    'depth_edge': (.012, .04),  # relative depth laplacian window
    'outline': 1.0,             # dark contour outside the alpha silhouette (transparent only)
    'bloom': .55,
    'bloom_threshold': 1.1,
    'bloom_emit': .6,           # extra bloom fed by the emission pass
    'bloom_radius': 1.0,
    'halo': 0.0,                # transparent only: keep bloom outside the silhouette in alpha
    'haze': 0.0,                # depth haze density (per metre) for sets without a volume
    'haze_colour': (.012, .035, .05),
    'haze_start': 0.0,
    'shadow_tint': (.86, 1.0, 1.10),   # multiplies the darks (cold ship)
    'light_tint': (1.04, 1.0, .95),    # multiplies the lights
    'black': .0,                # lifted black point (display)
    'vignette': .35,
    'vignette_centre': (.5, .5),
    'grain': .007,
    'dof_ink': None,            # (focus distance, limit) -> fade ink away from focus
    'dark_left': 0.0,           # title: extra darkening of the left UI zone
    'fade_bottom': 0.0,         # portraits: let the lower part fall into shadow (0..1)
    'fade_height': .32,         # ...over this share of the frame height
}

PRESETS = {
    'scene': {},
    'subject': {'vignette': 0.0, 'grain': .004, 'halo': .18},
    'threat': {'vignette': 0.0, 'grain': .004, 'halo': .3, 'contrast': 1.22, 'step_mix': .5, 'ink_width': 1.7, 'saturation': 1.05},
    'product': {'ink': .7, 'steps': 4, 'step_mix': .3, 'vignette': .45},
}


# ------------------------------------------------------------------ io
def read_exr(path):
    inp = oiio.ImageInput.open(str(path))
    if inp is None:
        raise RuntimeError(oiio.geterror())
    chans = {}
    sub = 0
    while inp.seek_subimage(sub, 0):
        spec = inp.spec()
        px = inp.read_image(sub, 0, 0, spec.nchannels, oiio.FLOAT)
        px = np.asarray(px).reshape(spec.height, spec.width, spec.nchannels)
        part = spec.getattribute('name') or ''
        for i, name in enumerate(spec.channelnames):
            full = name if '.' in name or not part else f'{part}.{name}'
            chans[full] = px[:, :, i]
        sub += 1
    inp.close()

    def layer(keys, comps):
        # pass names differ between Blender versions ('IndexOB' vs 'Object Index', 'Emit' vs 'Emission')
        for key in ([keys] if isinstance(keys, str) else keys):
            out = []
            for c in comps:
                hit = [k for k in chans if k.endswith(f'{key}.{c}')]
                if not hit:
                    break
                out.append(chans[hit[0]])
            else:
                return np.stack(out, axis=-1).astype(np.float32)
        return None

    L = {
        'rgb': layer('Combined', 'RGB'),
        'alpha': layer('Combined', 'A'),
        'depth': layer('Depth', 'Z'),
        'normal': layer('Normal', 'XYZ'),
        'ob': layer(('IndexOB', 'Object Index'), 'X'),
        'ma': layer(('IndexMA', 'Material Index'), 'X'),
        'emit': layer(('Emit', 'Emission'), 'RGB'),
    }
    if L['rgb'] is None:
        raise RuntimeError(f'no Combined pass in {path}: {sorted(chans)[:12]}')
    for k in ('alpha', 'depth', 'ob', 'ma'):
        if L[k] is not None:
            L[k] = L[k][:, :, 0]
    return L


def write_png(path, rgb, alpha=None):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    data = rgb if alpha is None else np.concatenate([rgb, alpha[:, :, None]], axis=-1)
    data = (np.clip(data, 0, 1) * 255 + .5).astype(np.uint8)
    h, w, c = data.shape
    spec = oiio.ImageSpec(w, h, c, 'uint8')
    spec.attribute('oiio:ColorSpace', 'sRGB')
    if alpha is not None:
        spec.attribute('oiio:UnassociatedAlpha', 1)
    spec.attribute('png:compressionLevel', 9)
    out = oiio.ImageOutput.create(str(path))
    if not out or not out.open(str(path), spec):
        raise RuntimeError(oiio.geterror())
    out.write_image(data)
    out.close()


# ------------------------------------------------------------------ filters
def box1d(a, r, axis):
    if r < 1:
        return a
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(a, sigma):
    """Three box passes ~ a gaussian of the given sigma."""
    r = int(round(sigma * .95))
    if r < 1:
        return a
    for _ in range(3):
        a = box1d(box1d(a, r, 0), r, 1)
    return a


def dilate(a, r):
    """Disc-ish max filter by shifting a zero-padded copy (r is small; no wrap-around)."""
    if r < 1:
        return a
    h, w = a.shape
    p = np.pad(a, r, mode='constant')
    out = a.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if (dx or dy) and dx * dx + dy * dy <= r * r + r * .5:
                out = np.maximum(out, p[r + dy:r + dy + h, r + dx:r + dx + w])
    return out


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / max(1e-9, e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def down(a, k):
    if k == 1:
        return a
    h, w = a.shape[0] // k * k, a.shape[1] // k * k
    a = a[:h, :w]
    if a.ndim == 2:
        return a.reshape(h // k, k, w // k, k).mean(axis=(1, 3))
    return a.reshape(h // k, k, w // k, k, a.shape[2]).mean(axis=(1, 3))


def up(a, k, shape):
    a = np.repeat(np.repeat(a, k, axis=0), k, axis=1)
    out = np.zeros(shape[:2] + a.shape[2:], np.float32)
    h, w = min(shape[0], a.shape[0]), min(shape[1], a.shape[1])
    out[:h, :w] = a[:h, :w]
    if h < shape[0]:
        out[h:] = out[h - 1:h]
    if w < shape[1]:
        out[:, w:] = out[:, w - 1:w]
    return out


def to_display(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - .055).astype(np.float32)


def luma(rgb):
    return rgb[:, :, 0] * .2126 + rgb[:, :, 1] * .7152 + rgb[:, :, 2] * .0722


def filmic(x, white):
    """Hable-style curve per channel, normalised so ``white`` maps to 1."""
    A, B, C, D, E, F = .22, .30, .10, .20, .01, .30

    def f(v):
        return (v * (A * v + C * B) + D * E) / (v * (A * v + B) + D * F) - E / F
    return np.clip(f(np.maximum(x, 0) * 2.0) / f(white * 2.0), 0, 1)


def hash_noise(h, w, seed=7):
    rng = np.random.default_rng(seed)   # fixed seed: spatial only, never time-seeded
    return rng.standard_normal((h, w)).astype(np.float32)


# ------------------------------------------------------------------ the chain
def edges(L, o, ss):
    """Ink coverage (0..1) at render size, plus the outside-silhouette contour."""
    depth = L['depth']
    h, w = depth.shape
    alpha = L['alpha'] if L['alpha'] is not None else np.ones((h, w), np.float32)
    far = np.percentile(depth[depth < 1e6], 99.5) * 1.5 if (depth < 1e6).any() else 100.0
    ld = np.log(np.clip(depth, .05, far))

    def lap(a):
        p = np.pad(a, 1, mode='edge')
        return (np.abs(p[1:-1, :-2] + p[1:-1, 2:] - 2 * a) + np.abs(p[:-2, 1:-1] + p[2:, 1:-1] - 2 * a))

    def step_diff(a):
        p = np.pad(a, 1, mode='edge')
        return np.maximum(np.abs(p[1:-1, 2:] - a), np.abs(p[2:, 1:-1] - a))
    e_depth = smoothstep(o['depth_edge'][0], o['depth_edge'][1], lap(ld))
    inner = np.zeros((h, w), np.float32)
    if L['normal'] is not None:
        n = L['normal']
        p = np.pad(n, ((1, 1), (1, 1), (0, 0)), mode='edge')
        dx = 1 - np.sum(n * p[1:-1, 2:], axis=-1)
        dy = 1 - np.sum(n * p[2:, 1:-1], axis=-1)
        inner = smoothstep(o['crease'][0], o['crease'][1], np.maximum(dx, dy))
    if L['ma'] is not None:
        inner = np.maximum(inner, (step_diff(L['ma']) > .5).astype(np.float32))
    ob = L['ob'] if L['ob'] is not None else np.ones((h, w), np.float32)
    e_ob = (step_diff(ob) > .5).astype(np.float32)
    subject = (np.abs(ob - 1) < .5).astype(np.float32)
    emitter = (ob > 1.5).astype(np.float32)
    line = np.maximum(np.maximum(e_depth, e_ob), inner * o['ink_inner'])
    r = max(1, int(round(o['ink_width'] * ss * .5)))
    near = dilate(subject, r + 1)
    weight = near * o['ink'] + (1 - near) * o['ink_set']
    line = dilate(line, r) * weight * (1 - dilate(emitter, r))
    line = box1d(box1d(line, 1, 0), 1, 1)
    if o['dof_ink']:
        focus, limit = o['dof_ink']
        line *= 1 - smoothstep(limit * .4, limit, np.abs(1 / np.clip(depth, .05, 1e6) - 1 / focus) * focus)
    # Outside contour: the alpha silhouette grown by the line width.
    solid = np.maximum(subject, (ob > 1.5).astype(np.float32)) if L.get('util') else (alpha > .5).astype(np.float32)
    outline = np.clip(box1d(box1d(dilate(solid, 2 * r), 1, 0), 1, 1), 0, 1)
    return np.clip(line, 0, 1), outline, subject


def finish(exr, out_png, size, opts=None, preset='scene', transparent=False, util=None):
    o = dict(DEFAULTS)
    o.update(PRESETS.get(preset, {}))
    o.update(opts or {})
    L = read_exr(exr)
    if util is not None and Path(util).exists():
        U = read_exr(util)
        for k in ('depth', 'normal', 'ob', 'ma'):
            if U[k] is not None:
                L[k] = U[k]
        L['util'] = True
    rgb = np.nan_to_num(L['rgb'], nan=0, posinf=50, neginf=0)
    h, w = rgb.shape[:2]
    ss = max(1, round(w / size[0]))
    alpha = np.clip(L['alpha'], 0, 1) if (transparent and L['alpha'] is not None) else np.ones((h, w), np.float32)
    rgb = rgb * (2.0 ** o['exposure'])
    depth = L['depth']

    if o['haze'] > 0 and depth is not None:
        d = np.clip(depth, 0, 200) - o['haze_start']
        f = (1 - np.exp(-np.clip(d, 0, None) * o['haze']))[:, :, None]
        rgb = rgb * (1 - f) + np.array(o['haze_colour'], np.float32) * f

    # Bloom: highlights + emission, blurred at three scales on a quarter-size buffer.
    glow = np.zeros_like(rgb)
    if o['bloom'] > 0:
        k = 4 if min(h, w) >= 512 else 2
        src = np.maximum(rgb - o['bloom_threshold'], 0)
        src = src / (1 + luma(src)[:, :, None] * .15)
        if L['emit'] is not None:
            src = src + np.clip(L['emit'], 0, 40) * o['bloom_emit']
        small = down(src * alpha[:, :, None], k)
        unit = max(h, w) / k / 1920 * 1920 / 480 * o['bloom_radius']   # sigma unit ~ 1/480 of the long side
        acc = np.zeros_like(small)
        for sigma, gain in ((1.6, .50), (6, .30), (22, .20)):
            acc += blur(small, sigma * unit * .6) * gain
        glow = up(acc, k, rgb.shape) * o['bloom']
        glow = blur(glow, max(1, k * .6))
        rgb = rgb + glow

    disp = filmic(rgb, o['white'])
    g = to_display(disp)

    line, outline, subject = edges(L, o, ss)

    # Tone steps on subjects: pull luminance toward soft bands, keep hue.
    if o['steps'] and o['step_mix'] > 0:
        Y = luma(g)
        n = o['steps']
        x = Y * n
        base = np.floor(x)
        frac = x - base
        s = o['step_soft']
        q = (base + smoothstep(.5 - s, .5 + s, frac)) / n
        target = Y + (q - Y) * o['step_mix'] * blur(subject, 1.0)
        g = g * (target / np.maximum(Y, 1e-4))[:, :, None]

    # Ink.
    Y = luma(g)
    fade = 1 - smoothstep(.55, .95, Y) * o['ink_light_fade']
    a = (line * fade)[:, :, None]
    ink = np.array(o['ink_colour'], np.float32)
    ink_px = ink * (1 - o['ink_tint']) + g * .30 * o['ink_tint']
    g = g * (1 - a) + ink_px * a

    # Grade: contrast around mid grey, split tone, saturation.
    g = np.clip(g, 0, 1)
    g = .5 + (g - .5) * o['contrast'] if o['contrast'] == 1 else np.clip(
        np.where(g < .5, .5 * np.power(np.clip(g * 2, 0, 1), o['contrast']),
                 1 - .5 * np.power(np.clip((1 - g) * 2, 0, 1), o['contrast'])), 0, 1)
    Y = luma(g)[:, :, None]
    sh = np.array(o['shadow_tint'], np.float32)
    hi = np.array(o['light_tint'], np.float32)
    g = g * (sh + (hi - sh) * smoothstep(.08, .7, Y))
    Y = luma(g)[:, :, None]
    g = Y + (g - Y) * o['saturation']
    if o['black']:
        g = o['black'] + g * (1 - o['black'])

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = xx / w, yy / h
    if o['vignette'] and not transparent:
        cx, cy = o['vignette_centre']
        r2 = ((u - cx) * 1.15) ** 2 + ((v - (1 - cy)) * 1.15 * h / w * 1.6) ** 2
        g = g * (1 - o['vignette'] * smoothstep(.10, .62, r2))[:, :, None]
    if o['fade_bottom']:
        g = g * (1 - o['fade_bottom'] * (1 - smoothstep(0, o['fade_height'], 1 - v)))[:, :, None]
    if o['dark_left']:
        g = g * (1 - o['dark_left'] * (1 - smoothstep(.30, .50, u)))[:, :, None]
    if o['grain']:
        noise = hash_noise(h, w)
        noise = (noise + np.roll(noise, 1, 0) + np.roll(noise, 1, 1)) / 1.73 if ss > 1 else noise
        Y = luma(g)
        g = g + (noise * o['grain'] * ss * (.35 + .65 * np.sin(np.clip(Y, 0, 1) * np.pi)))[:, :, None]

    if transparent:
        cover = alpha
        if L.get('util') and L['ob'] is not None:
            # contact shadows fade with distance from the subject (no catcher horizon, no stray edges)
            solid = (L['ob'] > .5).astype(np.float32)
            near = np.clip(blur(solid, .05 * w) * 3.0, 0, 1)
            cover = cover * np.maximum(dilate(solid, 2), near * near)
        if o['outline']:
            cover = np.maximum(cover, outline * o['outline'])
            dark = (ink * (1 - o['ink_tint']))[None, None, :]
            edge = np.clip((cover - alpha) / np.maximum(cover, 1e-4), 0, 1)[:, :, None]
            g = g * (1 - edge) + dark * edge
        if o['halo'] > 0:
            gl = to_display(filmic(glow, o['white']))
            ga = np.clip(luma(gl) * 2.2 * o['halo'], 0, 1) * (1 - cover)
            tot = np.maximum(cover + ga, 1e-4)
            g = (g * cover[:, :, None] + gl / np.maximum(luma(gl), 1e-4)[:, :, None] * .9 * ga[:, :, None]) / tot[:, :, None]
            cover = np.clip(cover + ga, 0, 1)
        pre = down(np.clip(g, 0, 1) * cover[:, :, None], ss)
        a_out = down(cover, ss)
        rgb_out = pre / np.maximum(a_out, 1e-4)[:, :, None]
        write_png(out_png, rgb_out, a_out)
    else:
        write_png(out_png, down(np.clip(g, 0, 1), ss))
    return out_png
