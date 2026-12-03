/** Convert or verify the Blender palette atlas as a single GPU-compressed KTX2 image.
 * Blender 5.3 exports native KTX2 via kit.export_atlas_glb; if a GLB still holds a raw PNG
 * palette, encode it with TOKTX when available. */
import {NodeIO} from '@gltf-transform/core';
import {KHRTextureBasisu} from '@gltf-transform/extensions';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const rooms = process.argv.slice(2);
const directory = fileURLToPath(new URL('../../../public/assets/rooms41/', import.meta.url));
const io = new NodeIO().registerExtensions([KHRTextureBasisu]);
const scratch = await mkdtemp(join(tmpdir(), 'containment-room41-atlas-'));
try {
  for (const room of rooms) {
    const file = join(directory, room + '.glb');
    const document = await io.read(file);
    const textures = document.getRoot().listTextures();
    if (textures.length === 0) continue;
    const [atlas] = textures;
    if (atlas.getMimeType() === 'image/ktx2') continue;
    const input = join(scratch, 'palette.png');
    const output = join(scratch, 'palette.ktx2');
    await writeFile(input, atlas.getImage());
    execFileSync(process.env.TOKTX ?? 'toktx', [
      '--t2', '--encode', 'uastc', '--uastc_quality', '2',
      '--assign_oetf', 'srgb', '--threads', '1', output, input,
    ]);
    atlas.setImage(await readFile(output)).setMimeType('image/ktx2');
    document.createExtension(KHRTextureBasisu).setRequired(true);
    await io.write(file, document);
  }
} finally {
  await rm(scratch, {recursive: true});
}
