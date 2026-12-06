/** Store native-size studio views as compact indexed PNGs. MIT. */
import {copyFile,mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import sharp from 'sharp';

const [capture, work, destination, ...requested] = process.argv.slice(2);
if (!capture || !work || !destination) throw Error('Usage: collect-review.mjs <studio out> <Blender work> <PNG out> [actor ...]');
const manifest=JSON.parse(await readFile(resolve(capture,'manifest.json'),'utf8'));
await mkdir(destination,{recursive:true});
const captures={};
for(const [name,{file,shot}] of Object.entries(manifest)){
  const png=name+'.png';
  const source=resolve(capture,file), target=resolve(destination,png);
  if (shot.transparent) {
    // Preserve the studio cutout's RGBA. Palette quantization can replace
    // nearly transparent outer edges with a visible matte.
    await copyFile(source,target);
  } else {
    await sharp(source).png({compressionLevel:9,palette:true,quality:96,dither:.4}).toFile(target);
  }
  const {width,height}=await sharp(target).metadata();
  captures[name]={file:png,width,height,bytes:(await stat(target)).size,shot};
}
const assets={};
for(const asset of requested.length ? requested : ['dretch','marauder']){
  assets[asset]=JSON.parse(await readFile(resolve(work,asset,'metrics.json'),'utf8'));
}
await writeFile(resolve(destination,'metrics.json'),JSON.stringify({assets,captures},null,2)+'\n');
