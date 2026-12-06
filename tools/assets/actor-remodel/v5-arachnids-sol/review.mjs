/** Native studio shot list or WebP → PNG export. No changes to the runtime fixture. */
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {chromium} from 'playwright';

const [command,location,pass='portrait']=process.argv.slice(2);
if (command==='plan') {
 const front=[1.6,.88,2.1], rear=[-1.6,1,-1.9], profile=[-2.8,.60,1.3];
 const enemy=(family,pose,extra={})=>({kind:'enemy',family,pose,aim:.9,frame:.64,settleFrames:90,...extra});
 const pod=ms=>({kind:'pod',hatchRemainingMs:ms});
 const stage=[
  ['stalker-hunt',enemy('stalker','idle'),front,profile],
  ['stalker-elite-scythe',enemy('stalker','attack',{elite:true,frame:.52}),profile,front],
  ['carrier-haul',enemy('carrier','walk'),front,rear],
  ['carrier-elite-sac',enemy('carrier','idle',{elite:true}),rear,profile],
  ['matron-birth',enemy('carrier','attack',{champion:'matron'}),rear,profile],
  ['matron-brace',enemy('carrier','windup',{champion:'matron',frame:.92}),front,rear.map((v,i)=>i===0?-v:v)],
  ['pod-closed',pod(2400),front,[.68,.46,1.5]],
  ['pod-open',pod(1),[1.2,1.15,1.8],[-1.2,1.64,1.8]],
 ];
 const round2=[
  ['stalker-profile',enemy('stalker','idle'),profile],
  ['stalker-elite-horns',enemy('stalker','idle',{elite:true}),[1.82,.74,2.48]],
  ['stalker-elite-forks',enemy('stalker','idle',{elite:true}),[-.30,1.24,2.94]],
  ['stalker-elite-strike',enemy('stalker','attack',{elite:true,frame:.52}),[-2.53,.61,1.3]],
  ['carrier-sac',enemy('carrier','idle'),[-1.85,.85,-2.2]],
  ['carrier-elite-trim',enemy('carrier','idle',{elite:true}),[-2.52,.83,1.47]],
 ];
 const plan={};
 for (const [label,subject,standard,alternate] of pass==='round2'?round2:stage) {
  for (const [light,room] of [
   ['studio',{}],
   ['room',{room:'infested-workshop',origin:[585/32,445/32],roomLighting:true}],
  ]) {
   for (const [size,width,height] of [['detail',1440,810],['small',480,270]]) {
    let direction=pass==='angles'?alternate:standard;
    if (pass==='angles'&&label==='stalker-elite-scythe') direction=[-2.53,.61,1.3];
    if (pass==='angles'&&label==='matron-brace'&&light==='room') direction=[2.55,1.02,1.80];
    const cameraDirection=light==='room'?[direction[0],direction[1]+1.25,direction[2]]:direction;
    plan[[label,light,size].join('-')]={
     ...room,width,height,span:3.35,view:light==='room'?'gameplay':'product',
     card:true,frameSubject:true,subjectHeight:light==='room'?.60:.81,
     cameraDirection,webpQuality:.98,subjects:[subject],
     ...((pass==='angles'&&label==='stalker-elite-scythe')||label==='stalker-elite-strike'?{
      frameSubject:false,focus:[2.13,.63,2.61],span:light==='room'?3.0:2.37,
     }:{}),
    };
   }
  }
 }
 const path=resolve(location);
 await mkdir(dirname(path),{recursive:true});
 await writeFile(path,JSON.stringify(plan,null,2)+'\n');
} else if (command==='png') {
 const dir=resolve(location), files=(await readdir(dir)).filter(f=>f.endsWith('.webp')).sort();
 const browser=await chromium.launch({channel:'chromium',headless:true,args:['--no-sandbox']});
 try {
  const page=await browser.newPage();
  for (const file of files) {
   const webp=(await readFile(resolve(dir,file))).toString('base64');
   const png=await page.evaluate(async data=>{
    const img=new Image();
    img.src='data:image/webp;base64,'+data;
    await img.decode();
    const canvas=Object.assign(document.createElement('canvas'),{width:img.width,height:img.height});
    canvas.getContext('2d').drawImage(img,0,0);
    return canvas.toDataURL('image/png').split(',')[1];
   },webp);
   await writeFile(resolve(dir,file.replace(/\.webp$/,'.png')),Buffer.from(png,'base64'));
  }
 } finally {
  await browser.close();
 }
} else {
 throw Error('Usage: review.mjs plan <plan.json> [portrait|angles|round2] or review.mjs png <image-directory>');
}
