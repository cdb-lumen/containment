import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import plan from './studio-plan.mjs';

const sharp=createRequire(resolve('package.json'))('sharp');

const args=process.argv.slice(2);
const option=name=>args.find(arg=>arg.startsWith(`--${name}=`))?.slice(name.length+3);
const argument=args.find(arg=>!/^--(out|dist)=/.test(arg));
const directory=option('out');
const filter=argument?.startsWith('--only=')?new RegExp(argument.slice(7)):null;
const creatureCards=argument==='--creature-cards';
const description=filter||creatureCards?undefined:argument;
const shots=description?JSON.parse(await readFile(description,'utf8')):plan;
const dist=resolve(option('dist')??'dist'), out=directory?resolve(directory):resolve('public/assets/ui/studio',description?'custom':'.');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const path=resolve(dist,'.'+pathname+(pathname==='/'?'index.html':''));
    if(!path.startsWith(dist+sep)){res.writeHead(404).end();return;}
    const bytes=await readFile(path);
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'}).end(bytes);
  }catch{res.writeHead(404).end();}
});
let browser, page;
try{
  let room;
  await mkdir(out,{recursive:true});
  const manifest=(filter||creatureCards)&&!directory?JSON.parse(await readFile(resolve(out,'manifest.json'),'utf8')):{};
  // Plan shots marked `explicit` (key art: title plates, ending) render only when an --only filter names them.
  const entries=Object.entries(shots).filter(([name,shot])=>creatureCards
    ? !shot.explicit&&shot.subjects?.some(subject=>subject.kind==='enemy'||subject.kind==='pod')
    : filter?filter.test(name):description||!shot.explicit);
  const portraits=entries.filter(([,shot])=>shot.source==='selection24');
  if(entries.length){
    await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done);});
    browser=await chromium.launch({channel:'chromium',headless:true,args:['--no-sandbox',`--use-angle=${process.platform==='darwin'?'metal':'gl'}`,'--enable-gpu','--ignore-gpu-blocklist']});
    page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    page.setDefaultTimeout(180000);
    await page.addInitScript(()=>{
      let seed=1729;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?debug=1&seed=1729`);
    await page.waitForFunction(()=>!!window.__containmentDebug);
  }
  if(portraits.length){
    const poseDir=resolve('artifacts/nextgen/title32-studio');
    await mkdir(poseDir,{recursive:true});
    const weapons={breacher:'shotgun',cryo:'rifle',pyro:'rocket',arc:'plasma'};
    await page.evaluate(()=>window.__containmentDebug.gotoRoom('awakening-bay',{rig:'breacher'}));
    for(const [,shot] of portraits){
      const carry=await page.evaluate(subject=>window.__containmentDebug.studio({
        width:1,height:1,span:1,subjects:[subject],exportCarry:true
      }),{kind:'marine',rig:shot.rig,weapon:weapons[shot.rig]});
      await writeFile(resolve(poseDir,shot.rig+'-carry.json'),carry);
    }
    if(portraits.length===entries.length){
      await browser.close();
      browser=undefined;
    }
    const blender=(script,args)=>execFileSync('blender',['-b','-t','3','--python-exit-code','1','-P','tools/assets/k12-hero/'+script,'--',...args],{stdio:'inherit'});
    blender('marine.py',['--hero','--portrait-kit']);
    blender('selection24.py',['--out',out,'--rig',...portraits.map(([,shot])=>shot.rig)]);
    execFileSync('python3',['tools/assets/u10-keyart/ink_contour.py',
      ...portraits.map(([,shot])=>resolve(out,'portrait-'+shot.rig+'.png'))],{stdio:'inherit'});
  }
  for(const [name,shot] of entries){
    if(!/^[a-z0-9-]+$/.test(name))throw Error(`Invalid shot name ${name}`);
    if(shot.source==='selection24'){
      const file='portrait-'+shot.rig+'.png';
      manifest[name]={file,bytes:(await readFile(resolve(out,file))).length,shot};
      continue;
    }
    const nextRoom=shot.room??'awakening-bay';
    if(room!==nextRoom){
      await page.evaluate(id=>window.__containmentDebug.gotoRoom(id,{rig:'breacher'}),nextRoom);
      room=nextRoom;
    }
    const started=performance.now();
    const data=await page.evaluate(input=>window.__containmentDebug.studio(input),shot);
    const rendered=Buffer.from(data.split(',')[1],'base64');
    // Supersampled cinematic cards are downsized here with a Lanczos filter.
    const raw=(shot.cine?.ss??1)>1?await sharp(rendered).resize(shot.width,shot.height,{kernel:'lanczos3'}).png().toBuffer():rendered;
    const wantWebp=shot.format==='webp'||(!shot.transparent&&shot.format!=='png');
    const bytes=data.startsWith('data:image/png;')&&wantWebp
      ? await sharp(raw).webp({quality:Math.round((shot.webpQuality??.88)*100),alphaQuality:95,effort:5}).toBuffer()
      : raw;
    const file=name+(wantWebp?'.webp':'.png');
    await writeFile(resolve(out,file),bytes);
    manifest[name]={file,bytes:bytes.length,shot};
    console.log(`${file} (${bytes.length} bytes, ${((performance.now()-started)/1000).toFixed(1)} s)`);
  }
  await writeFile(resolve(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
}finally{
  await browser?.close();
  server.close();
}
