#!/usr/bin/env node
/**
 * Build the shipped card set: in-engine studio renders graded by their painted passes (see blend.cjs).
 *
 *   node tools/assets/aaa-art/blend-all.cjs [--src=artifacts/nextgen/aaa-art] [--grade=1] [--mix=0] [--out=final/blend]
 *
 * Reads   <src>/engine-all/{abilities,routes}/ref/<id>.png   (engine render, 2x)
 *         <src>/final/paint/<batch>/<id>.png                 (painted pass: source of light and colour only)
 * Writes  <src>/<out>/<batch>/<id>.png  master, <id>.webp at the incumbent's pixel size (threat overlays: PNG only,
 *         install.mjs fits them to their frame), thumbs.jpg per batch.
 */
const fs=require('fs'),path=require('path'),sharp=require('sharp');
const {blend}=require('./blend.cjs');
const ROOT=path.resolve(__dirname,'../../..');
const arg=(name,fallback)=>{const hit=process.argv.find(a=>a.startsWith(`--${name}=`));return hit?hit.slice(name.length+3):fallback;};
const src=path.resolve(ROOT,arg('src','artifacts/nextgen/aaa-art'));
const out=path.join(src,arg('out','final/blend'));
const opt={grade:Number(arg('grade',1)),mix:Number(arg('mix',0))};
const BATCHES=['rooms-a','rooms-b','rewards-a','rewards-b','workshop-lessons','threats'];

(async()=>{
  let count=0;
  for(const batch of BATCHES){
    const dir=path.join(src,'final/paint',batch),dst=path.join(out,batch);
    fs.mkdirSync(dst,{recursive:true});
    const thumbs=[];
    for(const file of fs.readdirSync(dir).filter(name=>name.endsWith('.png')).sort()){
      const id=file.replace('.png','');
      const engine=['abilities','routes'].map(book=>path.join(src,'engine-all',book,'ref',file)).find(p=>fs.existsSync(p));
      if(!engine){console.warn(`[blend] no engine render for ${id}; skipped`);continue;}
      // Creature overlays sit on a room dimmed to 46 %: lift them so they read against it.
      const master=await (await blend(engine,path.join(dir,file),{...opt,gain:batch==='threats'?1.3:1})).png({compressionLevel:9}).toBuffer();
      const meta=await sharp(master).metadata(),stats=await sharp(master).stats();
      const opaque=stats.channels[3].min>=250;
      const final=opaque?await sharp(master).removeAlpha().png({compressionLevel:9}).toBuffer():master;
      fs.writeFileSync(path.join(dst,file),final);
      const incumbent=path.join(ROOT,'public/assets/ui/studio',`${id}.webp`);
      if(batch!=='threats'&&fs.existsSync(incumbent)){
        const im=await sharp(incumbent).metadata();
        await sharp(final).resize(im.width,im.height,{fit:'cover',kernel:'lanczos3'}).webp({quality:84,alphaQuality:96,effort:6}).toFile(path.join(dst,`${id}.webp`));
      }
      thumbs.push(await sharp(final).resize(360,Math.round(360*meta.height/meta.width)).flatten({background:'#0b1016'}).toBuffer());
      count++;
    }
    if(thumbs.length){
      const m=await sharp(thumbs[0]).metadata(),cols=4,rows=Math.ceil(thumbs.length/cols),pad=6;
      await sharp({create:{width:cols*(360+pad)+pad,height:rows*(m.height+pad)+pad,channels:3,background:'#0b1016'}})
        .composite(thumbs.map((input,i)=>({input,left:pad+(i%cols)*(360+pad),top:pad+Math.floor(i/cols)*(m.height+pad)})))
        .jpeg({quality:88}).toFile(path.join(dst,'thumbs.jpg'));
    }
    console.log(`[blend] ${batch}: ${thumbs.length}`);
  }
  console.log(`[blend] ${count} cards -> ${path.relative(ROOT,out)} (grade ${opt.grade}, mix ${opt.mix})`);
})();
