"""Print the outer silhouette behind the finer interior Blender and studio lines."""
from pathlib import Path
import subprocess
import sys

try:
    from PIL import Image, ImageChops
except ModuleNotFoundError as error:
    if error.name != 'PIL':
        raise
    Image = None


SHARP_CONTOUR = r'''
const sharp = require('sharp');
const { writeFile } = require('node:fs/promises');

// Match the Pillow neighborhood and zero padding, one axis at a time.
function maxPass(alpha, width, height, radius, horizontal) {
    const output = Buffer.alloc(alpha.length);
    const edge = (horizontal ? width : height) - 1;
    const stride = horizontal ? 1 : width;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const pos = y * width + x;
            const axis = horizontal ? x : y;
            let maximum = 0;
            for (let delta = Math.max(-radius, -axis); delta <= Math.min(radius, edge - axis); delta++) {
                maximum = Math.max(maximum, alpha[pos + delta * stride]);
            }
            output[pos] = maximum;
        }
    }
    return output;
}

async function printContour(path, radius) {
    const { data: actor, info: { width, height } } = await sharp(path)
        .toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = Buffer.alloc(width * height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = actor[i * 4 + 3];
    const dilated = maxPass(maxPass(alpha, width, height, radius, true), width, height, radius, false);
    const ink = Buffer.alloc(actor.length);
    for (let i = 0; i < dilated.length; i++) {
        ink[i * 4] = 0x10;
        ink[i * 4 + 1] = 0x15;
        ink[i * 4 + 2] = 0x1b;
        ink[i * 4 + 3] = dilated[i];
    }
    const raw = { width, height, channels: 4 };
    const composite = await sharp(ink, { raw })
        .composite([{ input: actor, raw, blend: 'over' }]).raw().toBuffer();
    // Sharp resizes before composition in a single pipeline. Resize the completed print instead.
    const png = await sharp(composite, { raw }).resize(640, 640, { fit: 'fill', kernel: 'lanczos3' })
        .png({ compressionLevel: 9 }).toBuffer();
    await writeFile(path, png);
}

(async () => {
    const [radius, ...paths] = process.argv.slice(1);
    for (const path of paths) await printContour(path, Number(radius));
})().catch(error => { console.error(error); process.exitCode = 1; });
'''


def contour_with_sharp(paths, radius):
    repo = Path(__file__).resolve().parents[3]
    subprocess.run(
        ['node', '-e', SHARP_CONTOUR, str(radius), *[str(Path(path).resolve()) for path in paths]],
        cwd=repo, check=True,
    )


def contour(actor, radius):
    ink = Image.new('RGBA',actor.size,'#10151b')
    alpha=actor.getchannel('A')
    for dx,dy in ((1,0),(0,1)):
        reach=0
        while reach<radius:
            step=min(reach*2+1,radius-reach)
            # Crop supplies zero padding at the canvas edge.
            offset=(dx*step,dy*step)
            a,b=offset
            low=alpha.crop((-a,-b,alpha.width-a,alpha.height-b))
            high=alpha.crop((a,b,alpha.width+a,alpha.height+b))
            alpha=ImageChops.lighter(alpha,ImageChops.lighter(low,high))
            reach+=step
    ink.putalpha(alpha)
    ink.alpha_composite(actor)
    return ink


if __name__ == '__main__':
    paths = sys.argv[1:]
    if Image is None:
        if paths:
            contour_with_sharp(paths, 5)
    else:
        for path in paths:
            with Image.open(path) as image:
                print_image = contour(image.convert('RGBA'),5).resize((640,640), Image.Resampling.LANCZOS)
            print_image.save(path,optimize=True)
