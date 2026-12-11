"""Convert original PNG renders into responsive browser delivery images.

Uses Pillow when available, or falls back cleanly to Node `sharp` via
`tools/assets/u10-keyart/deliver_u10.mjs` when `PIL` is not installed.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]

try:
    from PIL import Image, ImageFilter, ImageEnhance
except ModuleNotFoundError:
    deliver = Path(__file__).resolve().with_name('deliver_u10.mjs')
    cmd = ['node', str(deliver), *sys.argv[1:]]
    raise SystemExit(subprocess.run(cmd, cwd=ROOT, check=False).returncode)

PORTRAITS = ROOT / 'public/assets/portraits/u10'
for source in ([] if '--ui-only' in sys.argv or '--title-only' in sys.argv else PORTRAITS.glob('*-bust.png')):
    image = Image.open(source)
    for size in [256, 640, 1024]:
        scaled = image.copy()
        scaled.thumbnail((size, int(size * image.height / image.width)), Image.Resampling.LANCZOS)
        scaled.save(PORTRAITS / f'{source.stem}-{size}.webp', quality=86, method=6)

UI = ROOT / 'public/assets/ui/u10'
UI.mkdir(parents=True, exist_ok=True)
raw = ROOT / next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--raw=')), 'artifacts/nextgen/u10-v5/title')
if '--ending-only' not in sys.argv and (raw / 'background.png').exists():
    for name in (['composition', 'foreground'] if '--foreground-only' in sys.argv else ['composition', 'background', 'midground', 'hero', 'foreground', 'fog']):
        source = raw / f'{name}.png'
        if name != 'composition' and not source.exists():
            continue
        if name == 'composition' and (raw / 'foreground.png').exists():
            image = Image.open(raw / 'background.png').convert('RGBA')
            for layer in ['midground', 'hero', 'foreground', 'fog']:
                plate = Image.open(raw / f'{layer}.png').convert('RGBA')
                if layer == 'fog':
                    plate = plate.filter(ImageFilter.GaussianBlur(10))
                    plate.putalpha(plate.getchannel('A').point(lambda alpha: round(alpha * .55)))
                image = Image.alpha_composite(image, plate)
        else:
            if not source.exists():
                continue
            image = Image.open(source).convert('RGBA')
            if name == 'fog':
                image = image.filter(ImageFilter.GaussianBlur(10))
        widths = [1280, 1920, 2560] if name == 'composition' else [640, 1280] if name == 'fog' else [1280, 2560]
        for width in widths:
            scaled = image.resize((width, width * 9 // 16), Image.Resampling.LANCZOS)
            stem = 'title' if name == 'composition' else name
            scaled.save(UI / f'{stem}-{width}.webp', quality=90, method=6)
            if width == 1280:
                if name == 'composition':
                    scaled.convert('RGB').save(UI / f'title-{width}.jpg', quality=90, optimize=True)
                else:
                    if name in ('hero', 'midground', 'foreground'):
                        scaled.save(UI / f'{name}-{width}.png', optimize=True)
                    else:
                        scaled.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(UI / f'{name}-{width}.png', optimize=True)
ending = ROOT / next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--ending=')), 'artifacts/nextgen/u10-v5/ending/ending.png')
if ending.exists() and '--title-only' not in sys.argv:
    image = Image.open(ending).convert('RGB')
    for width in [1280, 1920]:
        scaled = image.resize((width, width * 9 // 16), Image.Resampling.LANCZOS)
        scaled.save(UI / f'ending-{width}.webp', quality=90, method=6)
        if width == 1280:
            scaled.save(UI / 'ending-1280.jpg', quality=90, optimize=True)
