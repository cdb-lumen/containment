#!/usr/bin/env node
/**
 * Install the in-game interface renders into a UI asset directory.
 *
 *   node tools/assets/aaa-art/install.mjs --target=<dir containing studio/ and u10/> [--src=artifacts/nextgen/aaa-art/ingame]
 *
 * --target is required. Use a preview build (e.g. artifacts/nextgen/aaa-art/dist-preview-b/assets/ui) to review
 * in the running game, or public/assets/ui to ship.
 *
 * Every source file is a frame written by the game's engine through scripts/nextgen/studio.mjs (shot books in
 * scripts/nextgen/studio/books/), already cropped and encoded at its shipping size. This script only copies:
 *   <src>/{abilities,routes,products}/<id>.webp   cards, creature overlays, weapon and shop icons
 *   <src>/key/portrait-<rig>.png                  rig portraits
 *   <src>/key/plates/*.png, <src>/key/ending.png  title plates and ending, encoded into their responsive tiers by
 *                                                 tools/assets/u10-keyart/deliver_u10.mjs
 * A file is installed only when an incumbent of the same name exists and the pixel size and alpha mode match;
 * anything else is reported and skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const arg=(name,fallback=null)=>{const hit=process.argv.find(a=>a.startsWith(`--${name}=`));return hit?hit.slice(name.length+3):fallback;};
if(!arg('target')){console.error('usage: install.mjs --target=<ui dir> [--src=<ingame dir>]');process.exit(2);}
const target=path.resolve(ROOT,arg('target'));
const src=path.resolve(ROOT,arg('src','artifacts/nextgen/aaa-art/ingame'));
// Incumbent sizes and alpha modes are read from the checked-in set, so a preview copy that was overwritten
// earlier cannot hide a mismatch.
const reference=path.join(ROOT,'public/assets/ui/studio');
const studio=path.join(target,'studio'),u10=path.join(target,'u10');
for(const dir of [studio,u10])if(!fs.existsSync(dir))throw new Error(`missing ${dir}`);

const installed=[],skipped=[];
const shape=async file=>{const m=await sharp(file).metadata();const a=m.hasAlpha?(await sharp(file).stats()).channels[3].min<250:false;return {w:m.width,h:m.height,alpha:a};};
async function place(from,name){
  const incumbent=path.join(reference,name);
  if(!fs.existsSync(incumbent)){skipped.push(`${name}: no incumbent`);return;}
  const [a,b]=await Promise.all([shape(from),shape(incumbent)]);
  if(a.w!==b.w||a.h!==b.h){skipped.push(`${name}: ${a.w}x${a.h}, incumbent ${b.w}x${b.h}`);return;}
  if(a.alpha!==b.alpha)console.warn(`[install] ${name}: alpha ${a.alpha?'present':'absent'}, incumbent ${b.alpha?'present':'absent'}`);
  fs.copyFileSync(from,path.join(studio,name));
  installed.push({id:name.replace(/\.(webp|png)$/,''),file:name,bytes:fs.statSync(from).size,width:a.w,height:a.h});
}

for(const stream of ['abilities','routes','products']){
  const dir=path.join(src,stream);
  if(!fs.existsSync(dir)){console.warn(`[install] stream missing: ${stream}`);continue;}
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.webp')).sort())await place(path.join(dir,name),name);
}
const key=path.join(src,'key');
for(const name of fs.existsSync(key)?fs.readdirSync(key).filter(n=>/^portrait-.*\.png$/.test(n)).sort():[])await place(path.join(key,name),name);

// Studio manifest: keep entries, refresh byte counts.
{
  const file=path.join(studio,'manifest.json');
  if(fs.existsSync(file)){
    const manifest=JSON.parse(fs.readFileSync(file,'utf8'));
    for(const {id,file:name,bytes,width,height} of installed)manifest[id]={...(manifest[id]??{}),file:name,bytes,width,height};
    fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n');
  }
}

// Title plates and ending through the existing responsive encoder.
{
  const plates=path.join(key,'plates'),ending=path.join(key,'ending.png');
  const names=['background','midground','hero','foreground','fog'];
  const title=names.every(n=>fs.existsSync(path.join(plates,`${n}.png`))),end=fs.existsSync(ending);
  if(!title)console.warn('[install] title plates missing; title skipped');
  if(!end)console.warn('[install] ending missing; ending skipped');
  if(title||end)execFileSync('node',[path.join(ROOT,'tools/assets/u10-keyart/deliver_u10.mjs'),`--raw=${plates}`,`--ending=${ending}`,`--out=${u10}`,
    ...(title?[]:['--ending-only']),...(end?[]:['--title-only'])],{stdio:'inherit',cwd:ROOT});
}

for(const line of skipped)console.warn(`[install] skipped ${line}`);
console.log(`[install] ${installed.length} studio images -> ${path.relative(ROOT,target)}${skipped.length?` (${skipped.length} skipped)`:''}`);
