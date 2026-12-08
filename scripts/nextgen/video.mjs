#!/usr/bin/env node
// Realtime gameplay video recorder (diagnostic tool, not a test or gate).
// Jumps to a room through the ?debug=1 fixture, keeps the marine alive, drives a
// simple kite-and-fire bot and records the page with Playwright's recordVideo.
//
//   node scripts/nextgen/video.mjs --dist-dir=dist --label=after \
//     --rooms=freight-hold,coolant-plant,swarm-junction --seconds=55 --rig=arc
//
// Output: artifacts/nextgen/video/<label>/<room>.webm plus <room>.json (alive/kill samples).
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,rename,writeFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';
import {existsSync,unlinkSync,readdirSync} from 'node:fs';

const options=Object.fromEntries(process.argv.slice(2).map(arg=>{const [k,...v]=arg.replace(/^--/,'').split('=');return [k,v.length?v.join('='):'true'];}));
const distRoot=resolve(options['dist-dir']??'dist');
const label=options.label??'video';
const rooms=(options.rooms??'freight-hold,coolant-plant,swarm-junction').split(',').filter(Boolean);
const seconds=Number(options.seconds??55);
const rig=options.rig??'arc';
const seed=Number(options.seed??1729);
const width=Number(options.width??1280),height=Number(options.height??720);
const outDir=resolve(options.out??`artifacts/nextgen/video/${label}`);
await stat(resolve(distRoot,'index.html'));
await mkdir(outDir,{recursive:true});

const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav','.ktx2':'image/ktx2','.webp':'image/webp'};
const server=createServer(async(req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(distRoot,pathname.slice('/containment/'.length)||'index.html');
 if(!pathname.startsWith('/containment/')||!file.startsWith(distRoot+'/'))return res.writeHead(404).end();
 const asset=await readFile(file).catch(()=>null);
 if(!asset)return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'}).end(asset);
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const browser=await chromium.launch({channel:'chromium',headless:options.headed!=='true',args:['--no-sandbox','--enable-gpu','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
const summary=[];
function findFfmpeg(){
 if(options.ffmpeg)return options.ffmpeg;
 const root=resolve(homedir(),'Library/Caches/ms-playwright');
 if(!existsSync(root))return null;
 for(const dir of readdirSync(root).filter(d=>d.startsWith('ffmpeg')).sort().reverse())
  for(const name of ['ffmpeg-mac','ffmpeg-linux','ffmpeg']){const file=resolve(root,dir,name);if(existsSync(file))return file;}
 return null;
}
try{
 const withTimeout=(promise,ms,what)=>Promise.race([promise,new Promise((_,fail)=>setTimeout(()=>fail(Error(`${what} timed out after ${ms} ms`)),ms))]);
 const queue=rooms.map(room=>({room,attempt:1}));
 for(const job of queue){
  const {room}=job;
  console.log(`[video] ${label} ${room} attempt ${job.attempt}`);
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,recordVideo:{dir:outDir,size:{width,height}}});
  const recordStart=Date.now();
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/containment/?debug=1&seed=${seed}`);
  await page.waitForFunction(()=>!!window.__containmentDebug,undefined,{timeout:60000});
  let result,playStart=Date.now();
  try{
  await withTimeout(page.evaluate(async({room,rig,seed})=>{const d=window.__containmentDebug;await d.gotoRoom(room,{rig,seed});d.invulnerable(true);},{room,rig,seed}),120000,'gotoRoom');
  playStart=Date.now();
  result=await withTimeout(page.evaluate(async({seconds,label,room})=>{
   const d=window.__containmentDebug,g=d.game;
   const tag=document.createElement('div');
   tag.style.cssText='position:fixed;left:12px;bottom:12px;z-index:99999;font:600 15px/1.35 Barlow,system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.62);padding:6px 10px;border-radius:4px;pointer-events:none;white-space:pre';
   document.body.appendChild(tag);
   const startKills=g.stats.kills.total,startElapsed=g.elapsed;
   const samples=[];let heading=0,lastAbility=0,clearedAt=null,peak=0;
   const alive=()=>g.enemies.snapshot.enemies.filter(e=>e.health>0);
   const policy=()=>{
    const p=g.player,list=alive();let best=null,nearest=null,nearestDist=Infinity;
    for(const e of list){const r=Math.hypot(e.x-p.x,e.y-p.y);if(r<nearestDist){nearestDist=r;nearest=e;}}
    // Hold a fighting band (~170-300px): back off inside it, close in when the swarm is far so it stays on screen.
    const toward=nearest?Math.atan2(nearest.y-p.y,nearest.x-p.x):0,approach=nearestDist>320?1.4:0;
    for(let i=0;i<16;i++){
     const a=i/16*Math.PI*2,dx=Math.cos(a),dy=Math.sin(a);
     if(!d.canStand(p.x+dx*48,p.y+dy*48,18)||!d.canStand(p.x+dx*110,p.y+dy*110,18))continue;
     let score=Math.cos(a-heading)*.35;
     score+=approach*Math.cos(a-toward);
     for(const e of list){const ex=e.x-(p.x+dx*80),ey=e.y-(p.y+dy*80),r=Math.max(40,Math.hypot(ex,ey));if(r<420)score-=9000/(r*r);}
     if(!best||score>best.score)best={a,score};
    }
    if(best)heading=best.a;
    const near=list.some(e=>Math.hypot(e.x-p.x,e.y-p.y)<260);
    d.setInput({x:best&&list.length?Math.cos(heading):0,y:best&&list.length?Math.sin(heading):0,fire:list.length>0,autoAim:true,angle:null});
    const ammo=g.combat.getRunResources().ammo,current=g.combat.snapshot.weaponId??g.combat.snapshot.weapon;
    const empty=id=>!ammo[id]||ammo[id].magazine+ammo[id].reserve<=0;
    if(current&&empty(current)){const next=['rifle','shotgun','plasma','pistol'].find(id=>id!==current&&!empty(id))??'pistol';g.switchWeapon(next);}
    if(near&&g.elapsed-lastAbility>1.5){lastAbility=g.elapsed;for(const slot of ['power','tactical','overdrive'])g.useAbility?.(slot);}
   };
   d.realtime(true);
   const t0=performance.now();
   await new Promise(done=>{
    const tick=()=>{
     const t=(performance.now()-t0)/1000;
     if(g.status==='playing'){
      try{policy();}catch(error){window.__videoPolicyError=String(error?.stack??error);d.setInput({x:0,y:0,fire:true,autoAim:true,angle:null});}
      const n=alive().length;peak=Math.max(peak,n);
      samples.push({t:+t.toFixed(2),alive:n,kills:g.stats.kills.total-startKills,remaining:g.director?.snapshot?.remaining});
      tag.textContent=`${label.toUpperCase()} · ${room}\nalive ${String(n).padStart(3)}   kills ${g.stats.kills.total-startKills}   t ${t.toFixed(0)}s`;
     }else if(clearedAt===null){clearedAt=t;tag.textContent+=`\nROOM CLEARED at ${t.toFixed(1)}s`;}
     if(t>=seconds||(clearedAt!==null&&t-clearedAt>2.5))return done();
     setTimeout(tick,50);
    };
    tick();
   });
   d.realtime(false);
   const avg=samples.length?samples.reduce((s,x)=>s+x.alive,0)/samples.length:0;
   const kills=g.stats.kills.total-startKills,dur=samples.at(-1)?.t??0;
   return {policyError:window.__videoPolicyError,room,label,durationS:dur,clearedAtS:clearedAt,kills,killsPerMin:dur?kills/dur*60:0,avgAlive:+avg.toFixed(1),peakAlive:peak,zeroAliveShare:samples.length?+(samples.filter(s=>s.alive===0).length/samples.length).toFixed(2):0,simSeconds:+(g.elapsed-startElapsed).toFixed(1),samples};
  },{seconds,label,room}),(seconds+60)*1000,'recording');
  }catch(error){
   console.log(`[video] ${room} failed: ${error.message}`);
   await context.close().catch(()=>{});
   if(job.attempt<2)queue.push({room,attempt:job.attempt+1});
   continue;
  }
  const video=page.video();
  await context.close();
  const raw=resolve(outDir,`${room}.raw.webm`),target=resolve(outDir,`${room}.webm`);
  await rename(await video.path(),raw);
  const ffmpeg=findFfmpeg();
  if(ffmpeg){
   // Trim the page/asset loading pre-roll so the clip starts at the first gameplay frame.
   const offset=Math.max(0,(playStart-recordStart)/1000-.2);
   execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-ss',offset.toFixed(2),'-i',raw,'-c:v','libvpx','-b:v','3M','-crf','8','-deadline','good','-cpu-used','2','-an','-y',target]);
   unlinkSync(raw);
  }else await rename(raw,target);
  result.errors=errors;
  await writeFile(resolve(outDir,`${room}.json`),JSON.stringify(result,null,1));
  const {samples,...brief}=result;summary.push(brief);
  console.log(JSON.stringify(brief));
 }
}finally{
 await writeFile(resolve(outDir,'summary.json'),JSON.stringify(summary,null,1));
 for(const name of readdirSync(outDir))if(/^[0-9a-f]{32}\.webm$/.test(name))unlinkSync(resolve(outDir,name));
 await browser.close();server.close();
}
