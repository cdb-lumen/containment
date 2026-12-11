import {CAPSTONE_SCENARIOS} from './capstone-scenarios.mjs';
import {COND15_SCENARIOS} from './cond15-scenarios.mjs';
import {PLAY16_SCENARIOS} from './play16-scenarios.mjs';
import {ONB14_SCENARIOS} from "./onb14-scenarios.mjs";
import {ART14_SCENARIOS} from './art14-scenarios.mjs';
import {E9_TOUR_SCENARIO} from './e9-room-tour.mjs';
import {U9_SCENARIOS} from './u9-scenarios.mjs';
import {L8_CAPTURE_ARENAS} from './l8-capture-data.mjs';
import {U7_SCENARIOS} from './u7-scenarios.mjs';
import {U6_SCENARIOS} from './u6-scenarios.mjs';
import {G4_FORM_SCENARIOS} from './g4-forms.mjs';
import {G4_SCENARIOS} from './g4-scenarios.mjs';
import {I4_SCENARIOS} from './i4-scenarios.mjs';
import {V2_SCENARIOS} from './v2-scenarios.mjs';
import {V3_SCENARIOS} from './v3-scenarios.mjs';
import {INTEGRATION_SETTINGS_SCENARIO} from './integration-settings.mjs';
import {ABILITY_SCENARIOS,KIT13_ABILITY_SCENARIOS,DESKTOP_ABILITY_SCENARIO} from './ability-scenarios.mjs';
export const DEFAULT_ROOMS=['awakening-bay','communal-atrium','armory','breached-loading-bay','relay-racks','safety-interlock-station','service-shaft-landing','infested-workshop','containment-annulus','overload-floor'];

// Declarative entries are expanded by capture.mjs. setup runs in the real page;
// use only browser globals and the debug hook inside these small functions.
// The same legal heavy fixture with a settled diagnostics window, for render-cost comparisons.
// Inline the existing staging function into this page-evaluated setup instead of adding globals.
function benchmarkSetup(tier,algorithm='gtao',status=false,nativeRoom=false){
 return new Function('room',`return (async()=>{
  const d=window.__containmentDebug;
  const prepare=d.renderer.prepare;if(${nativeRoom})d.renderer.prepare=async node=>{d.renderer.loadRoom(node);for(let i=0;i<900&&d.renderer.roomLoading;i++)await new Promise(requestAnimationFrame);if(d.renderer.roomLoading)throw Error('Native room assets did not settle');d.refresh();};
  try{await d.gotoRoom(room);}finally{d.renderer.prepare=prepare;}d.renderer.setQuality(${JSON.stringify(tier)});d.renderer.setAmbientOcclusionAlgorithm?.(${JSON.stringify(algorithm)});
  if(${status})d.grantBoons(['cryogenic','permafrost','absolute-zero','incendiary','caustic-rounds','arc-filament','conductive-shell','cryo-conductor']);
  const gl=d.renderer.renderer.getContext(),create=gl.createProgram;const oldPrograms=new Set(d.renderer.renderer.info.programs);let compiled=0;gl.createProgram=function(){compiled++;return create.call(gl);};
  try{(${stageCombat.toString()})({status:${status}});}finally{gl.createProgram=create;}
  d.shaderCompilations=compiled;if(d.renderer.materialWarmup&&compiled)throw Error('Combat created '+compiled+' unprepared GPU programs '+JSON.stringify(d.renderer.renderer.info.programs.filter(p=>!oldPrograms.has(p)).map(p=>{const s=gl.getShaderSource(p.fragmentShader);return {name:p.name,points:s.match(/uniform PointLight pointLights\\[ ?([0-9]+)/)?.[1],flags:s.match(/#define USE_[A-Z_]+/g),actor:s.includes('actorRimStrength'),floor:s.includes('roomFloorGrime'),key:p.cacheKey.slice(-100)};})));
  for(let i=0;i<480;i++)await new Promise(requestAnimationFrame);
  const visible=d.game.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y));
  if(visible.length<12)throw Error('Settled heavy benchmark lost visible threats');
  d.refresh();

 })();`);
}

// Select the live Arc pack after the native HUD-aware camera has settled.
function packLiveArcLane(d,candidates){
 const g=d.game, families=['brute','crawler','spitter','stalker','crawler','carrier'];
 const roster=Array.from({length:12},(_,i)=>{
  const family=families[i%families.length],elite=i%5===0;
  return {family,elite,radius:d.enemyBodyRadius(family,elite)};
 });
 const step=25;
 for(const lane of candidates.slice(0,24)){
  const {x,y,angle}=lane,fx=Math.cos(angle),fy=Math.sin(angle);
  // Reserve a continuous retreat lane and the forward pylon aim point.
  if(Array.from({length:12},(_,i)=>-110+i*20).some(t=>!d.canStand(x+fx*t,y+fy*t,28)))continue;
  Object.assign(g.player,{x,y,angle,vx:0,vy:0});
  d.setInput({x:0,y:0,fire:false,angle,autoAim:false});
  d.step(600);
  // Room timers can spawn native contacts while probing the camera.
  // Start the staged pack with twelve threats, even after a rejected lane.
  if(g.enemies.activeCount){g.enemies.reset();d.refresh();}

  const points=[];
  for(let dy=-300;dy<=300;dy+=step)for(let dx=-300;dx<=300;dx+=step){
   const distance=Math.hypot(dx,dy),forward=dx*fx+dy*fy;
   if(distance<85||distance>300)continue;
   const p={x:x+dx,y:y+dy};
   // Keep room for camera drift and enemy movement near the viewport edges.
   const visible=d.renderer.visible(p.x,p.y);
   const inset=visible&&[[-24,0],[24,0],[0,-24],[0,24]].every(([ox,oy])=>d.renderer.visible(p.x+ox,p.y+oy));
   // Leave the retreat's rifle line and pylon approach clear of the nearest bodies.
   const lateral=Math.abs(dx*fy-dy*fx);
   const firingLane=forward>0&&lateral<45;
   const rank=Math.abs(distance-160)+Math.max(0,-forward)+(firingLane?100:0);
   if(d.clearShot(p.x,p.y))points.push({...p,visible,inset,rank});
  }
  points.sort((a,b)=>Number(b.visible)-Number(a.visible)||Number(b.inset)-Number(a.inset)||a.rank-b.rank);
  const pack=[];
  for(const enemy of roster){
   const point=points.find(p=>d.canStand(p.x,p.y,enemy.radius)&&pack.every(other=>
    Math.hypot(other.x-p.x,other.y-p.y)>=Math.max(45,other.radius+enemy.radius+4)));
   if(!point)break;
   pack.push({...point,...enemy});
  }
  if(pack.length===roster.length&&pack.filter(p=>p.visible).length>=10)return {lane,pack};
 }
 throw Error('No visible, legal twelve-threat Arc lane');
}

export async function stageGraphicsKiting(room, options={}){
  const d=window.__containmentDebug,g=d.game;await d.gotoRoom(room,options.live?{rig:'arc'}:{});if(options.tier){d.renderer.setQuality(options.tier);await d.prepare();}d.invulnerable(true);d.measureLuminance=true;g.enemies.reset();
  const bounds=g.geometry.bounds,candidates=[],centers=[];
  if(options.arena){
   if(!d.canStand(options.arena.x,options.arena.y,144))throw Error('Authored fight arena is not legal in the actual debug geometry: '+JSON.stringify(options.arena));
   centers.push(options.arena);
  }else for(let y=150;y<bounds.height-150;y+=70)for(let x=150;x<bounds.width-150;x+=70)centers.push({x,y});
  for(const {x,y}of centers)for(const angle of (options.arena?Array.from({length:16},(_,i)=>i*Math.PI/8):[0,Math.PI/2,Math.PI,-Math.PI/2])){
   if(!d.canStand(x,y,28)||!d.canStand(x-Math.cos(angle)*100,y-Math.sin(angle)*100,28))continue;
   let score=0;for(const range of [170,230,290,350])for(let i=0;i<7;i++){const a=angle+(i-3)*.24,p={x:x+Math.cos(a)*range,y:y+Math.sin(a)*range};if(d.canStand(p.x,p.y,28)&&d.clearShot(p.x,p.y,{x,y}))score++;}
   candidates.push({x,y,angle,score});
  }
  candidates.sort((a,b)=>b.score-a.score);if(!candidates.length)throw Error('No legal kiting lane');
  if(options.live)d.uiFixture({preferences:{radar:true,combatText:true}});
  const live=options.live?packLiveArcLane(d,candidates):null;
  const lane=live?.lane??candidates[0];
  if(!live){Object.assign(g.player,{x:lane.x,y:lane.y,angle:lane.angle});d.setInput({x:0,y:0,fire:false,angle:lane.angle,autoAim:false});d.step(600);}
  const targetCount=options.count??12, spread=targetCount>12?13:7;
  const enemies=[];
  if(live){
   for(const p of live.pack){
    const id=d.spawn(p.family,p.x,p.y,p.elite);
    if(!id)throw Error('Live Arc threat placement denied');
    enemies.push({...p,id});
   }
  }else for(const range of (targetCount>12?[170,230,290,350,410,470]:[170,230,290,350]))for(let i=0;i<spread&&enemies.length<targetCount;i++){
   const angle=lane.angle+(i-(spread-1)/2)*.24,p={x:lane.x+Math.cos(angle)*range,y:lane.y+Math.sin(angle)*range};
   if(!d.canStand(p.x,p.y,28)||!d.clearShot(p.x,p.y)||enemies.some(e=>Math.hypot(e.x-p.x,e.y-p.y )<55))continue;
   const family=['brute','crawler','spitter','stalker','crawler','carrier'][enemies.length%6],elite=enemies.length%5===0,id=d.spawn(family,p.x,p.y,elite);if(id)enemies.push({...p,id,family,elite});
  }
  // The twenty-contact dressing study also uses the guaranteed clear arena
  // interior when surrounding machinery occludes the ordinary forward fan.
  if(targetCount>12&&enemies.length<targetCount)for(const range of [110,170,230,290])for(let i=0;i<64&&enemies.length<targetCount;i++){
   const angle=lane.angle+i*Math.PI/32,p={x:lane.x+Math.cos(angle)*range,y:lane.y+Math.sin(angle)*range};
   if(!d.canStand(p.x,p.y,28)||!d.clearShot(p.x,p.y)||enemies.some(e=>Math.hypot(e.x-p.x,e.y-p.y)<55))continue;
   const id=d.spawn('crawler',p.x,p.y,false);if(id)enemies.push({...p,id,family:'crawler',elite:false});
  }
  if(enemies.length<10)throw Error('Kiting fixture requires ten spread threats; got '+enemies.length+' at '+JSON.stringify(lane));
  const shotsBefore=g.stats.shotsFired,grenadesBefore=g.bullets.filter(b=>b.kind==='grenade').length;g.switchWeapon('rifle');d.setInput({x:-Math.cos(lane.angle)*.55,y:-Math.sin(lane.angle)*.55,fire:true,angle:lane.angle,autoAim:false});g.grenade();const grenadeThrown=g.bullets.filter(b=>b.kind==='grenade').length>grenadesBefore;d.step(300);
  if(options.arena&&(!grenadeThrown||g.stats.shotsFired<=shotsBefore))throw Error('Authored G6 fixture lacks native grenade/fire receipts');
  if(options.arena)d.l8FixtureProof={scope:'Native G6 staged movement/fire; not canonical12-visible Cryo or campaign balance evidence',arena:{...options.arena},lane:{...lane},actors:enemies.map(p=>({...p})),minimumSpreadActors:10,grenadeThrown,shotsBefore,shotsAfter:g.stats.shotsFired,cameraOverride:false};
}

// Self-contained page function, sharing G1 lane candidates and using real A1 actions.
function integrationKitingSetup(tier){
 return new Function('room',`return (async()=>{
  const d=window.__containmentDebug,g=d.game;
  const packLiveArcLane=${packLiveArcLane.toString()};
  await (${stageGraphicsKiting.toString()})(room,{tier:${JSON.stringify(tier)},live:true});
  const gl=d.renderer.renderer.getContext(),createProgram=gl.createProgram,oldPrograms=new Set(d.renderer.renderer.info.programs);let compiled=0;gl.createProgram=function(){compiled++;return createProgram.call(gl);};
  try{
  const angle=g.player.angle;g.setAimPoint({x:g.player.x+Math.cos(angle)*120,y:g.player.y+Math.sin(angle)*120});
  if(!g.useAbility('power'))throw Error('Kiting pylon placement denied');d.step(g.abilities.snapshot.slots.power.castRemainingMs+30);
  d.fillOverdrive();if(!g.useAbility('overdrive'))throw Error('Kiting Overclock denied');d.step(30);
  if(!g.abilities.snapshot.deployables.length||!g.abilities.snapshot.overdrive.active)throw Error('Heavy ability fixture is not live');
  d.kitingProof={tier:${JSON.stringify(tier)},startEnemies:g.enemies.activeCount,startPosition:{x:g.player.x,y:g.player.y}};
  // Run normal RAF updates with fixed native-equivalent controls, so diagnostics include real simulation work.
  const sampledFrom=g.elapsed;d.realtime(true);try{for(let i=0;i<900&&g.elapsed-sampledFrom<3;i++){const sign=Math.floor((g.elapsed-sampledFrom)*2)%2?1:-1;d.setInput({x:Math.cos(angle)*.4*sign,y:Math.sin(angle)*.4*sign});await new Promise(requestAnimationFrame);}}finally{d.realtime(false);}
  d.kitingProof.liveSeconds=g.elapsed-sampledFrom;if(d.kitingProof.liveSeconds<3)throw Error('Live benchmark clock did not advance');
  d.kitingProof.endVisible=g.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y)).length;d.kitingProof.endEnemies=g.enemies.activeCount;d.kitingProof.endPosition={x:g.player.x,y:g.player.y};
  d.kitingProof.performance=window.__containmentPerformance;
  if(g.enemies.activeCount<8||d.kitingProof.endVisible<6)throw Error('Heavy ability benchmark lost visible encounter '+JSON.stringify(d.kitingProof));d.refresh();
  }finally{gl.createProgram=createProgram;d.shaderCompilations=compiled;}
  if(compiled)throw Error('Live ability combat compiled '+compiled+' unprepared programs '+JSON.stringify(d.renderer.renderer.info.programs.filter(p=>!oldPrograms.has(p)).map(p=>{const f=gl.getShaderSource(p.fragmentShader);return {name:p.name,points:f.match(/uniform PointLight pointLights\\[ ?([0-9]+)/)?.[1],flags:f.match(/#define USE_[A-Z_]+/g),actor:f.includes('actorRimStrength'),floor:f.includes('roomFloorGrime'),custom:f.includes('ribbonAlpha')||f.includes('varying vec4 ink'),key:p.cacheKey.slice(-150)};})));
 })();`);
}

export const SCENARIOS=[
 ...CAPSTONE_SCENARIOS,
 {id:'shop-final-fitting',diagnosticOnly:true,state:'reward',phase:'reward',
  required:['[data-purchase="final-fitting"][data-augment="fault-line"]:enabled'],
  setup:async()=>{const d=window.__containmentDebug;
   await d.gotoRoom('manual-control-chamber',{phase:'reward',runStructure:true});
   d.setKit({dash:'afterburn',tactical:'seismic-slam',power:'tesla-pylon',overdrive:'whiteout'});
   d.game.combat.setCredits(560);d.refresh();
  }},
 // A settled build: every transformative augment is fitted, so the stop falls back to what a late Cache would hold.
 {id:'shop-final-fitting-settled',diagnosticOnly:true,state:'reward',phase:'reward',
  required:['[data-purchase="final-fitting"]:enabled'],
  setup:async()=>{const d=window.__containmentDebug;
   await d.gotoRoom('manual-control-chamber',{phase:'reward',runStructure:true});
   d.setKit({dash:'afterburn',tactical:'seismic-slam',power:'tesla-pylon',overdrive:'whiteout'});
   for(let id;(id=d.game.legalTransformativeAugments()[0]);)d.grantBoons([id]);
   d.game.combat.setCredits(560);d.refresh();
  }},
 ...[
  ['arc','pilgrim-pylon','power'],['arc','live-wire','tactical'],
  ['cryo','shard-harvest','tactical'],['cryo','ice-road','power'],
  ['breacher','siege-plow','power'],['breacher','fault-line','tactical'],
  ['pyro','ember-relay','power'],['pyro','meltdown-core','overdrive'],
 ].map(([rig,augment,slot])=>({
  id:`play35-${augment}`,diagnosticOnly:true,state:'playing',setupArgument:{rig,augment,slot},
  setup:async ({rig,augment,slot})=>{
   const d=window.__containmentDebug;
   await d.gotoRoom('transmission-chamber',{runStructure:true,rig});
   d.grantBoons([augment]);
   d.invulnerable(true);
   const g=d.game;
   for(let elapsed=0;elapsed<7000&&g.targets().length<2;elapsed+=100)d.step(100);
   const targets=g.targets();
   const target=targets.find(actor=>d.clearShot(actor.x,actor.y))??targets[0];
   if(target){
    const angle=Math.atan2(target.y-g.player.y,target.x-g.player.x);
    const aim=slot==='power'?{x:g.player.x+Math.cos(angle)*104,y:g.player.y+Math.sin(angle)*104}:target;
    g.setAimPoint(aim);
    d.setInput({angle,autoAim:false});
    if(slot==='overdrive')d.fillOverdrive();
    g.useAbility(slot);
    d.step((g.abilities.snapshot.slots[slot].castRemainingMs??0)+180);
    if(rig==='arc'){
     d.setInput({x:-Math.sin(angle),y:Math.cos(angle),angle,autoAim:false});
     d.step(400);
     d.setInput({x:0,y:0});
    }
   }
   d.refresh();
  },
 })),

 ...ONB14_SCENARIOS,
 ...PLAY16_SCENARIOS,
 E9_TOUR_SCENARIO,
 ...U6_SCENARIOS,...G4_SCENARIOS,...G4_FORM_SCENARIOS,
 ...I4_SCENARIOS,...V2_SCENARIOS,...V3_SCENARIOS,
 ...ABILITY_SCENARIOS,...KIT13_ABILITY_SCENARIOS,DESKTOP_ABILITY_SCENARIO,INTEGRATION_SETTINGS_SCENARIO,
 {id:'title',state:'menu',required:['.title-screen','#start'],setup:async()=>{const d=window.__containmentDebug;await d.startRun();d.game.menu();d.refresh();}},
 {id:'title-settings',state:'menu',required:['[data-ui-settings]','#quality'],setup:async()=>{const d=window.__containmentDebug;await d.startRun();d.game.menu();d.refresh();document.querySelector('#settings').click();}},
 {id:'starting-boon',state:'reward',phase:'starting-boon',required:['[data-reward-step="cards"] button.choice-card[data-mutation]'],setup:async()=>window.__containmentDebug.startRun()},
 {id:'augment-draft',state:'reward',phase:'reward',required:['.choice-grid','[data-mutation=spreading-nova], [data-mutation=twin-glacier]'],setup:async()=>{
   const d=window.__containmentDebug;
   for(let seed=1729;seed<1769;seed++){
     await d.startRun(seed);await d.gotoRoom('awakening-bay',{phase:'reward',rig:'cryo'});d.grantBoons(['cryogenic']);
     for(let frame=0;frame<120&&!document.querySelector('.choice-grid');frame++)await new Promise(requestAnimationFrame);
     if(document.querySelector('[data-mutation=spreading-nova], [data-mutation=twin-glacier]'))return;
   }
   throw Error('No seeded live Cryo augment reward draft found');
 }},
 {id:'ui26-ice-road-draft',state:'reward',phase:'reward',required:['button[data-mutation="ice-road"]'],nativeKeys:[['Tab',0]],setup:async()=>{
   const d=window.__containmentDebug;
   await d.stageDraft({source:'cryo',kit:{dash:'frost-trail',tactical:'cryo-nova',power:'glacier',overdrive:'whiteout'},offerKey:'ice-road'});
 }},
 {id:'ui26-ice-road-shop',state:'reward',phase:'reward',nativeFocus:'#purchase-ice-road',setup:async()=>{
   const d=window.__containmentDebug;
   await d.gotoRoom('communal-atrium',{phase:'reward',rig:'cryo'});
   d.grantBoons(['ice-road']);
   d.game.combat.setCredits(600);
   d.refresh();
 }},
 {id:'ability-ready',state:'playing',room:'armory',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.abilityFixture('breacher','ready');}},
 {id:'ability-cryo',state:'playing',room:'awakening-bay',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('awakening-bay');d.abilityFixture('cryo','ready');}},
 {id:'ability-pyro',state:'playing',room:'infested-workshop',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('infested-workshop');d.abilityFixture('pyro','active');}},
 {id:'ability-arc',state:'playing',room:'relay-racks',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('relay-racks');d.abilityFixture('arc','ready');}},
 {id:'ability-cooling',state:'playing',room:'armory',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.abilityFixture('cryo','cooling');}},
 {id:'ability-casting',state:'playing',room:'armory',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.abilityFixture('breacher','casting');}},
 {id:'ability-denied',state:'playing',room:'armory',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.abilityFixture('pyro','denied');}},
 {id:'ability-overdrive',state:'playing',room:'armory',required:['#ability-bar'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.abilityFixture('arc','overdrive');}},
 {id:'combat-kiting-fixture',state:'playing',room:'breached-loading-bay',burst:true,setup:async()=>{
   const d=window.__containmentDebug,g=d.game;await d.gotoRoom('breached-loading-bay');d.invulnerable(true);g.enemies.reset();
   const candidates=[];for(let y=100;y<g.geometry.bounds.height-100;y+=90)for(let x=100;x<g.geometry.bounds.width-100;x+=90)if(d.canStand(x,y,28))candidates.push({x,y});
   const center=candidates.reduce((best,p)=>Math.hypot(p.x-g.geometry.bounds.width*.5,p.y-g.geometry.bounds.height*.5)<Math.hypot(best.x-g.geometry.bounds.width*.5,best.y-g.geometry.bounds.height*.5)?p:best,candidates[0]);
   Object.assign(g.player,center);let count=0;const placed=[];
   for(let i=0;i<18&&count<15;i++){
     const angle=i*2.399963229728653,range=[250,370,530,730][i%4];
     const desired={x:center.x+Math.cos(angle)*range,y:center.y+Math.sin(angle)*range};
     const legal=candidates.filter(p=>{const distance=Math.hypot(p.x-center.x,p.y-center.y);return distance>=220&&distance<=900&&!placed.some(e=>Math.hypot(e.x-p.x,e.y-p.y)<120);}).sort((a,b)=>Math.hypot(a.x-desired.x,a.y-desired.y)-Math.hypot(b.x-desired.x,b.y-desired.y));
     const p=legal[0];if(!p)continue;const id=d.spawn(['crawler','spitter','brute','stalker'][count%4],p.x,p.y,count%5===0);if(id){placed.push({...p,id});count++;}
   }
   g.switchWeapon('rifle');d.setInput({x:.6,y:-.4,fire:true,angle:null,autoAim:true});d.abilityFixture('cryo','cooling',{radar:true,combatText:true});d.step(450);d.cameraZoom(1.75);
   const visible=g.enemies.snapshot.enemies.filter(e=>e.health>0&&d.renderer.visible(e.x,e.y)).sort((a,b)=>Math.hypot(a.x-g.player.x,a.y-g.player.y)-Math.hypot(b.x-g.player.x,b.y-g.player.y));
   for(const [i,p] of visible.slice(0,5).entries())d.uiEvent({type:'hit',x:p.x,y:p.y,id:p.id,damage:24+i*17,critical:i===2,lethal:i===3,source:i%2?'ice':'fire'});
   d.uiEvent({type:'boon',boon:'shatter',x:center.x+100,y:center.y});d.refresh();
 }},
 {id:'combat-kiting',rooms:true,state:'playing',kiting:true,burst:true,required:['#ability-bar','#radar-hud'],setup:async room=>{await window.__containmentDebug.gotoRoom(room,{rig:'cryo'});}},
 {id:'onboarding',state:'playing',room:'awakening-bay',resetPreferences:['containment.onboarding.v1','containment.finished.v1'],required:['#contextual-onboarding[data-action]'],setup:async()=>{
   const d=window.__containmentDebug;await d.startRun(1729);
   for(let frame=0;frame<900&&!document.querySelector('[data-mutation]');frame++)await new Promise(requestAnimationFrame);
   const first=document.querySelector('[data-mutation]');if(!first)throw Error('Onboarding starter missing');
   first.click();document.querySelector('[data-reward-step="signal"] button[data-signal]')?.click();
   await d.prepare();d.game.skipStory();d.step(100);d.refresh();
 }},
 {id:'low-ammo',state:'playing',room:'armory',required:['.weapon-hud[data-ammo=low]'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.invulnerable(true);d.game.switchWeapon('rifle');d.setInput({fire:true,angle:0,autoAim:false});for(let i=0;i<400&&d.game.combat.snapshot.magazine>Math.ceil(d.game.combat.snapshot.magazineCapacity*.2);i++)d.step(1000/60);d.setInput({fire:false});d.abilityFixture('breacher','ready');d.refresh();}},
 {id:'reload-fixture',state:'playing',room:'armory',required:['#reload-label'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory');d.invulnerable(true);d.game.switchWeapon('rifle');d.setInput({fire:true,angle:0,autoAim:false});d.step(500);d.setInput({fire:false});d.game.reload();d.step(d.game.combat.snapshot.reloadDurationMs*.4);d.abilityFixture('arc','ready');d.refresh();}},
 {id:'combat-calm',rooms:true,state:'playing',nativePointerHover:'#pause',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room,room==='reactor-vault'?{version:2}:{});d.invulnerable(true);d.measureLuminance=true;d.refresh();}},
 {id:'incident-facing',rooms:true,state:'playing',diagnosticOnly:true,nativePointerHover:'#pause',setup:async room=>{
  const d=window.__containmentDebug,g=d.game;
  if(room!=='armory')throw Error('The incident-facing fixture is authored for Armory');
  await d.gotoRoom(room);
  d.invulnerable(true);
  // Face the Armory carousel from a clear gap inside the issue counter.
  const target={x:515,y:488};
  const position=[{x:665,y:488},{x:515,y:638},{x:365,y:488}].find(p=>d.canStand(p.x,p.y,28));
  if(!position)throw Error('Armory incident has no clear viewing position');
  const facing=Math.atan2(target.y-position.y,target.x-position.x);
  Object.assign(g.player,position,{vx:0,vy:0,angle:facing});
  d.setInput({x:0,y:0,fire:false,angle:facing,autoAim:false});
  g.enemies.reset();
  d.settlePresentation(90);
  d.refresh();
 }},
 {id:'l8-arena-calm',rooms:true,state:'playing',phase:'combat',nativePointerHover:'#pause',setup:new Function('room',`return (async()=>{
  const d=window.__containmentDebug,g=d.game,arena=${JSON.stringify(L8_CAPTURE_ARENAS)}[room];await d.gotoRoom(room);d.invulnerable(true);d.measureLuminance=true;
  if(!arena||!d.canStand(arena.x,arena.y,144))throw Error('Declared arena calm is not legal in actual debug geometry');
  Object.assign(g.player,{x:arena.x,y:arena.y,vx:0,vy:0,angle:0});d.setInput({x:0,y:0,fire:false,angle:0,autoAim:false});
  g.enemies.reset();const simulationBefore=g.elapsed,gl=d.renderer.renderer.getContext(),createProgram=gl.createProgram;let preparedShaderCompiles=0;
  gl.createProgram=function(){preparedShaderCompiles++;return createProgram.call(gl);};try{d.settlePresentation(120);}finally{gl.createProgram=createProgram;}
  if(preparedShaderCompiles)throw Error('Prepared arena presentation compiled '+preparedShaderCompiles+' new programs');
  if(g.elapsed!==simulationBefore)throw Error('Arena presentation advanced simulation');
  d.l8ArenaCalmProof={arena,presentationTicks:120,nativePresentation:true,preparedShaderCompiles,simulationBefore,simulationAfter:g.elapsed,cameraOverride:false,scope:'Staged arena view; native renderer presentation ticks, simulation frozen; separate from room entry and campaigns'};d.refresh();
 })();`)},
 {id:'e6-far-edge',rooms:true,state:'playing',setup:async room=>{
  const d=window.__containmentDebug,g=d.game;await d.gotoRoom(room);d.invulnerable(true);d.measureLuminance=true;
  const points=[];for(let y=64;y<g.geometry.bounds.height;y+=24)for(let x=64;x<g.geometry.bounds.width-32;x+=24)if(d.canStand(x,y,28))points.push({x,y});
  points.sort((a,b)=>a.y-b.y||Math.abs(a.x-g.geometry.bounds.width*.5)-Math.abs(b.x-g.geometry.bounds.width*.5));
  if(!points.length)throw Error('No legal far-edge density view');Object.assign(g.player,points[0]);d.setInput({x:0,y:0,fire:false,angle:0,autoAim:false});d.step(900);g.enemies.reset();d.refresh();
 }},
 {id:'warn16-brute-heavy',room:'freight-hold',state:'playing',combat:true,combatFamily:'brute',burst:true,diagnosticOnly:true,setup:async room=>{await window.__containmentDebug.gotoRoom(room);}},
 {id:'combat-heavy',rooms:true,state:'playing',combat:true,burst:true,setup:async room=>{await window.__containmentDebug.gotoRoom(room);}},
 {id:'status-vfx',state:'playing',combat:true,status:true,burst:true,room:'communal-atrium',setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('communal-atrium',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','absolute-zero','incendiary','caustic-rounds','arc-filament','conductive-shell','cryo-conductor']);}},
 {id:'boss',auditGraphics:true,state:'playing',burst:true,room:'reactor-vault',setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('reactor-vault',{version:2});d.invulnerable(true);const q=d.game.boss.snapshot;const candidates=[];for(let y=q.y+120;y<=q.y+330;y+=30)for(let x=q.x-200;x<=q.x+200;x+=30)if(d.canStand(x,y))candidates.push({x,y});if(!q.active||!candidates.length)throw Error('Queen encounter unavailable');candidates.sort((a,b)=>Math.hypot(a.x-q.x,a.y-q.y)-Math.hypot(b.x-q.x,b.y-q.y));Object.assign(d.game.player,candidates[0]);d.setInput({fire:true,angle:Math.atan2(q.y-d.game.player.y,q.x-d.game.player.x),autoAim:false});d.game.switchWeapon('plasma');d.step(1600);}},
 {id:'boss-radar',state:'playing',room:'reactor-vault',required:['#radar-hud','.radar-objective'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('reactor-vault',{version:2});d.uiFixture({preferences:{radar:true,combatText:true}});}},
 {id:'reward',state:'reward',phase:'reward',required:['.choice-grid'],setup:async()=>{await window.__containmentDebug.gotoRoom('awakening-bay',{phase:'reward'});}},
 {id:'route',state:'route',required:['[data-detour="direct"]','[data-detour="salvage"]','[data-route]'],setup:async()=>{await window.__containmentDebug.gotoRoom('residential-gallery',{phase:'route'});}},
 ...['residential-gallery','freight-hold','diagnostic-gallery'].map((room,index)=>({
  id:`run15-junction-${index+1}`,room,state:'route',diagnosticOnly:true,
  setup:async room=>{
   const d=window.__containmentDebug;
   await d.gotoRoom(room,{phase:'route',rig:'cryo',runStructure:true});
   if(room==='diagnostic-gallery')d.grantBoons(['ice-road']);
   d.game.combat.setCredits(300);
   d.refresh();
  },
 })),
 ...['communal-atrium','breached-loading-bay','safety-interlock-station'].map((room,index)=>({
  id:`run15-condition-${index+1}`,room,state:'playing',diagnosticOnly:true,
  setup:async room=>{
   const d=window.__containmentDebug;
   await d.gotoRoom(room,{rig:'arc',runStructure:true});
   d.step(3200);
  },
 })),
 ...COND15_SCENARIOS,
 ...[
  ['dark',6,1800],['coolant',5,1400],['vent',10,13100],
  ['conduit',2,3360],['brood',1,10400],['sealed',4,3600],
 ].flatMap(([condition,seed,clock])=>['entry','active'].map(stage=>({
  id:`run15-${condition}-${stage}`,room:'communal-atrium',state:'playing',diagnosticOnly:true,
  setup:new Function('room',`return (async()=>{
   const d=window.__containmentDebug,g=d.game;
   await d.gotoRoom(room,{rig:'breacher',seed:${seed},runStructure:true});
   d.invulnerable(true);
   const gl=d.renderer.renderer.getContext(),create=gl.createProgram;
   let programs=0;
   gl.createProgram=function(){programs++;return create.call(gl);};
   try{
    const state=g.conditionState;
    if('${condition}'==='coolant'&&'${stage}'==='active'){
     const target=state.zones[0],dx=target.x-g.player.x,dy=target.y-g.player.y,range=Math.hypot(dx,dy)||1;
     d.setInput({x:dx/range,y:dy/range,angle:Math.atan2(dy,dx)});
     d.step(500);g.useAbility('dash');d.step(330);
     d.setInput({x:0,y:0});d.step(180);
    }else d.step(${stage==='entry'?100:clock});
   }finally{gl.createProgram=create;}
   const state=g.conditionState;
   d.g5Proof={condition:state.condition.id,clock:state.elapsed,ventLive:state.ventLive,conduitLive:state.conduitLive,eggs:[...state.eggs],closedBreaches:state.closedBreaches,programsAfterReady:programs,fixture:'Stationary invulnerable marine except scripted coolant dash'};
   d.refresh();
  })();`),
 }))),
 {id:'run15-condition-route',state:'route',diagnosticOnly:true,nativeKeys:[['Tab',0],['ArrowRight',0]],setup:async()=>{
  await window.__containmentDebug.gotoRoom('residential-gallery',{phase:'route',seed:5,runStructure:true});
 }},
 {id:'run15-results',state:'complete',diagnosticOnly:true,setup:async()=>{
  const d=window.__containmentDebug, g=d.game;
  await d.gotoRoom('overload-floor',{rig:'arc',runStructure:true});
  const run=g.expedition.run;
  g.expedition={...g.expedition,run:{...run,phase:'complete',guardianRoute:'brood',junctions:{3:'salvage',7:'salvage',11:'salvage'},completedNodeIds:[...run.completedNodeIds,run.currentNodeId]}};
  g.status='complete';
  d.uiFixture({stats:{...g.stats,kills:{total:284,byFamily:{crawler:184,brute:40,spitter:30,stalker:20,carrier:10,queen:0}},
   roomTimeMs:Object.fromEntries(g.expedition.run.completedNodeIds.map((id,index)=>[id,18000+index*2350])),
   damageDealt:{weapon:24820,ability:7500,status:3240,boon:440},shotsFired:1820,shotsHit:1260,
   abilityUses:{dash:46,tactical:37,power:21,overdrive:9},overdrivesUsed:9,highestMultiKill:6,creditsEarned:2260}});
  d.refresh();
 }},
 {id:'run21-forecast',state:'route',diagnosticOnly:true,setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('diagnostic-gallery',{rig:'arc',roomOrder:{5:'direct'},phase:'route'});
  d.grantBoons(['pilgrim-pylon']);
  d.game.combat.restoreRunResources({...d.game.combat.getRunResources(),health:42,armor:8,credits:240});
  d.refresh();
  for(let frame=0;frame<120&&!document.querySelector('[data-detour=direct]');frame++){
   await new Promise(resolve=>requestAnimationFrame(resolve));
   d.refresh();
  }
  document.querySelector('[data-detour=direct]')?.focus();
 }},
 {id:'run21-old-checkpoint',state:'playing',room:'freight-hold',diagnosticOnly:true,setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('armory',{runStructure:true,phase:'reward'});
  const game=d.game, {run,build}=game.expedition;
  localStorage.setItem('containment-depth:run:v1',JSON.stringify({
   version:1,savedAt:0,run:{...run,phase:'route'},build,resources:game.combat.getRunResources(),
  }));
  game.menu();
  d.refresh();
  document.querySelector('#continue')?.click();
  await d.prepare();
  d.refresh();
 }},
 {id:'run21-depleted-death',state:'dead',diagnosticOnly:true,setup:async()=>{
  await window.__containmentDebug.stageDeathExchange({room:'safety-interlock-station',kind:'crawler',depleted:true});
 }},
 ...['passed','taken','room-loss'].map(decision=>({
  id:`ui37-${decision}`,state:'dead',diagnosticOnly:true,nativeKeys:[['Tab',0],['Shift+Tab',0]],setupArgument:decision,setup:async decision=>{
   await window.__containmentDebug.stageDeathExchange(decision==='room-loss'
    ? {room:'transmission-chamber',kind:'crawler',acidLoss:true}
    : {room:'safety-interlock-station',kind:'crawler',depleted:true,repair:decision==='taken'?'direct':'salvage'});
  },
 })),
 ...['relay-racks','shielding-gate'].flatMap(room=>['direct','salvage'].map(order=>({
  id:`run21-${room}-${order}`,state:'playing',room,diagnosticOnly:true,setupArgument:{room,order},setup:async({room,order})=>{
   const d=window.__containmentDebug;
   await d.gotoRoom(room,{rig:'arc',roomOrder:room==='relay-racks'?{5:order}:{5:'direct',13:order}});
   d.presentation(true);
   if(room==='shielding-gate'){
    // Frame the scheduled hatch from the scanner floor, then let the live
    // dispatch create its ordinary warning and spawn.
    Object.assign(d.game.player,order==='direct'?{x:760,y:430}:{x:700,y:751});
    d.step(1850);
   }else d.step(2500);
   d.refresh();
  },
 }))),
 {id:'run19-brood-arrival',state:'playing',room:'coolant-plant',diagnosticOnly:true,setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('coolant-plant',{rig:'arc',runStructure:true});
  const g=d.game;
  g.expedition={...g.expedition,run:{...g.expedition.run,guardianRoute:'brood',junctions:{3:'salvage'}}};
  d.presentation(true);
  g.enterRoom();
  d.refresh();
 }},
 {id:'route-legacy-branch',state:'route',map:true,legacyBranch:true,required:['.deck-map','.route-destination','[data-route]','[data-inspect-route]'],setup:async()=>{const d=window.__containmentDebug;for(const room of ['receiving','forklift-loop','freight-crossing','rail-depot']){await d.gotoRoom(room,{version:2,phase:'route'});if(d.game.node.next.length>1)return;}throw Error('Legacy branch route unavailable');}},
 {id:'f2-fallback-corpse',state:'playing',burst:true,setup:async()=>{
  const d=window.__containmentDebug;await d.gotoRoom('awakening-bay');d.invulnerable(true);d.renderer.ragdolls.dispose();
  let id=false;for(let i=0;i<16&&!id;i++){const a=i*Math.PI/8;id=d.spawn('crawler',d.game.player.x+Math.cos(a)*150,d.game.player.y+Math.sin(a)*150);}
  if(!id)throw Error('No legal fallback corpse fixture');d.game.damage(id,100000,{x:120,y:-30});d.step(200);
  if(d.renderer.ragdolls.has(id)||!d.renderer.corpses.some(c=>c.id===id))throw Error('Frozen-pose fallback did not retain corpse');
 }},
 {id:'f2-recovery',state:'paused',required:['.recovery-panel','#recover'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('passenger-vault');const r=d.renderer,gl=r.renderer.getContext(),ext=gl.getExtension('WEBGL_lose_context');await new Promise(resolve=>{r.canvas.addEventListener('webglcontextrestored',resolve,{once:true});r.canvas.addEventListener('webglcontextlost',()=>requestAnimationFrame(()=>ext.restoreContext()),{once:true});ext.loseContext();});for(let i=0;i<900&&r.roomLoading;i++)await new Promise(requestAnimationFrame);if(r.roomLoading)throw Error('Recovery did not prepare');d.refresh();}},
 {id:'f2-pause-focus',state:'paused',required:['#resume'],nativeKeys:[['Tab',0]],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('passenger-vault');d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('#pause-tabpanel');i++)await new Promise(requestAnimationFrame);document.querySelector('#pause-tabpanel').focus();}},
 {id:'pause',state:'paused',required:['.pause-panel','#resume'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('passenger-vault');d.game.pause();d.refresh();}},
 {id:'pause-loadout',state:'paused',required:['.pause-panel .division-loadout'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','spreading-nova','twin-glacier','reserve-thruster']);d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);document.querySelector('[data-pause-tab=loadout]').click();}},
 {id:'loadout-owned',state:'paused',required:['.pause-panel .build-node[data-state="owned"]','.pause-panel .build-recipes details'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','spreading-nova','twin-glacier','reserve-thruster','icebreaker','ice-lance','glacial-wake','zero-kelvin']);d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);document.querySelector('[data-pause-tab=loadout]').click();document.querySelector('.loadout-recipes').open=true;document.querySelector('.recipe-catalog').open=true;}},
 {id:'pause-loadout-augments',state:'paused',required:['.pause-panel .division-loadout li'],setup:async()=>{
   const d=window.__containmentDebug;await d.gotoRoom('armory',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','spreading-nova','twin-glacier','reserve-thruster']);
   d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);document.querySelector('[data-pause-tab=loadout]').click();
   const panel=document.querySelector('#pause-tabpanel');panel.scrollTop=panel.scrollHeight;
 }},
 {id:"pause-weapons",state:"paused",required:[".pause-weapons"],nativeKeys:[["ArrowRight",0],["ArrowRight",0],["Tab",0],["4",0],["ArrowRight",0]],setup:async()=>{
   const d=window.__containmentDebug;
   await d.gotoRoom("passenger-vault");
   d.game.pause();d.refresh();
   for(let frame=0;frame<900&&!document.querySelector("#tab-resume");frame++)await new Promise(requestAnimationFrame);
   document.querySelector("#tab-resume").focus();
 }},

 {id:'pause-settings',state:'paused',required:['[data-ui-settings]','#quality'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('passenger-vault');d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('[data-pause-tab=settings]');i++)await new Promise(requestAnimationFrame);document.querySelector('[data-pause-tab=settings]').click();document.querySelector('.settings-advanced')?.setAttribute('open','');}},
 {id:'graphics-options',state:'paused',required:['[data-setting=\"graphics.bloom\"]'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('passenger-vault');d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('[data-pause-tab=settings]');i++)await new Promise(requestAnimationFrame);document.querySelector('[data-pause-tab=settings]').click();const advanced=document.querySelector('.settings-advanced');if(advanced)advanced.open=true;}},
 {id:'pause-controls',state:'paused',required:['.controls-reference'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('passenger-vault');d.game.pause();d.refresh();for(let i=0;i<900&&!document.querySelector('[data-pause-tab=controls]');i++)await new Promise(requestAnimationFrame);document.querySelector('[data-pause-tab=controls]').click();}},
 {id:'destroy-confirm',state:'route',required:['#destroy-ship'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('manual-control-chamber',{phase:'route'});}},
 {id:'results',state:'dead',required:['.result-details','.result-panel','#start'],setup:async()=>{
   const d=window.__containmentDebug,g=d.game;await d.gotoRoom('awakening-bay',{rig:'arc'});
   g.skipStory();d.invulnerable(true);g.enemies.reset();
   Object.assign(g.player,{x:320,y:440,angle:-Math.PI/2,vx:0,vy:0});
   // Survive the opening Overload so the debrief also exercises confirmed weapon receipts.
   for(const [x,y]of [[320,280],[350,260],[290,230]])if(!d.spawn('brute',x,y))throw Error('Live results target unavailable');
   g.switchWeapon('rifle');g.setAimPoint({x:320,y:220});d.setInput({fire:true,angle:null,autoAim:true});
   if(!g.useAbility('tactical'))throw Error('Live results tactical denied');d.step(250);d.fillOverdrive();
   if(!g.useAbility('overdrive'))throw Error('Live results Overdrive denied');d.step(5000);d.setInput({fire:false});
   d.invulnerable(false);g.hurt(100000);d.refresh();
 }},
 {id:'results-credit',state:'dead',required:['.result-details[open] .damage-credit'],setup:async()=>{
   const d=window.__containmentDebug;
   await d.gotoRoom('breached-loading-bay',{rig:'cryo'});
   d.game.hurt(100000);
   d.uiFixture({stats:{...d.game.stats,damageDealt:{weapon:5800,ability:6900,status:1300,boon:3300},
    damageByCard:{weapon:5800,'ability:cryo-nova':4100,'ability:whiteout':2800,'boon:shattershot':1600,'boon:combustion':1100,'status:burn':950,'boon:crossfire':600,'status:cinder':350},
    suitByCard:{'boon:phase-drain':212,'boon:breach-harvest':96}}});
   for(let i=0;i<900&&!document.querySelector('.result-details');i++)await new Promise(requestAnimationFrame);
   document.querySelector('.result-details').open=true;
   d.refresh();
 }},
 {id:'results-fixture',state:'dead',required:['.result-details'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('breached-loading-bay',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','spreading-nova','twin-glacier','reserve-thruster','drive-dynamo']);d.game.hurt(100000);d.uiFixture({stats:{...d.game.stats,kills:{total:284,byFamily:{crawler:184,brute:40,spitter:30,stalker:20,carrier:10,queen:0}},damageDealt:{weapon:12000,ability:2000,status:582,boon:100},shotsFired:812,shotsHit:620,abilityUses:{dash:18,tactical:12,power:5,overdrive:1},overdrivesUsed:1,highestMultiKill:6,roomTimeMs:{...d.game.stats.roomTimeMs,'fixture':487000}}});}},
 {id:'complete-fixture',state:'complete',required:['.result-panel'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('overload-floor',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','spreading-nova','twin-glacier','reserve-thruster','drive-dynamo']);d.game.status='complete';d.uiFixture({stats:{...d.game.stats,kills:{total:652,byFamily:{crawler:450,brute:80,spitter:50,stalker:40,carrier:31,queen:1}},damageDealt:{weapon:30000,ability:8000,status:2082,boon:1000},roomTimeMs:{...d.game.stats.roomTimeMs,'fixture':1227000}}});}},
 {id:'x3-failure-analysis',state:'dead',required:['.incoming-report','.fatal-source','.incoming-breakdown'],setup:async()=>{const d=window.__containmentDebug,g=d.game;await d.gotoRoom('breached-loading-bay',{rig:'cryo'});g.enemies.reset();g.hurt(55,{x:g.player.x+60,y:g.player.y},{source:'acid-pool'});d.step(300);g.hurt(40,{x:g.player.x-60,y:g.player.y},{source:'enemy-projectile',enemyFamily:'spitter'});d.step(300);for(let i=0;i<6&&g.status==='playing';i++){g.hurt(42,{x:g.player.x,y:g.player.y+60},{source:'enemy-contact',enemyFamily:'brute'});if(g.status==='playing')d.step(300);}d.refresh();}},
 {id:'x3-hud-compact',state:'playing',room:'awakening-bay',required:['#action-bar','#status-hud'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('awakening-bay',{rig:'cryo'});d.invulnerable(true);d.step(4500);d.refresh();}},
 {id:'x3-denial-reticle',state:'playing',room:'armory',required:['#ability-denial'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory',{rig:'cryo'});d.uiEvent({type:'ability',x:d.game.player.x,y:d.game.player.y,ability:{phase:'denied',ability:'glacier',slot:'power',rig:'cryo',element:'cryo',denial:'blocked',targetX:d.game.player.x,targetY:d.game.player.y}});d.refresh();}},
 {id:'x3-status-priority',state:'playing',room:'armory',required:['.combat-float[data-kind=status]:not([hidden])'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('armory',{rig:'cryo'});const p=d.game.player;for(const elements of [['ice'],['fire'],['freeze'],['poison']])d.uiEvent({type:'hit',x:p.x+200,y:p.y,targetId:123,damage:12,elements});d.refresh();}},
 {id:'critical-health',state:'playing',room:'awakening-bay',required:['#hud.low-health'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('awakening-bay');d.invulnerable(false);d.game.hurt(130);d.abilityFixture('breacher','cooling');d.refresh();}},
 {id:'dead',state:'dead',required:['.result-panel','#start'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('breached-loading-bay');d.invulnerable(false);d.game.hurt(100000);d.refresh();}},
 {id:'feel-impact-fixture',state:'playing',room:'awakening-bay',burst:true,stepMs:25,feelImpact:true,setup:async()=>{
   const d=window.__containmentDebug;await d.gotoRoom('awakening-bay',{rig:'cryo'});d.invulnerable(true);
   d.setInput({x:1,y:0,fire:false,angle:0,autoAim:false});d.presentation(true);
   d.presentationEvent({type:'wall-slam',x:d.game.player.x,y:d.game.player.y,targetId:999});d.refresh();
 }},
 ...['room-enter','room-clear','boss-intro','boss-defeated','overdrive-ready','death'].map(kind=>({
   id:`beat-${kind}-fixture`,state:'playing',room:'awakening-bay',burst:true,required:['#presentation-beat'],
   setupArgument:kind,setup:async kind=>{const d=window.__containmentDebug;await d.gotoRoom('awakening-bay',{rig:'cryo'});d.presentation(true);d.presentationEvent({type:'beat',kind});d.refresh();},
 })),
 {id:'play23-crowd',state:'playing',room:'swarm-junction',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('swarm-junction',{rig:'arc',runStructure:true});
  const g=d.game;
  d.invulnerable(true);
  for(let i=0;i<8;i++){
   const angle=i*Math.PI/4,x=g.player.x+Math.cos(angle)*108,y=g.player.y+Math.sin(angle)*108;
   if(d.canStand(x,y,25))g.enemies.spawn(i%2?'crawler':'stalker',x,y);
  }
  d.step(680);d.refresh();
 }},
 {id:'play23-interlock',state:'playing',room:'safety-interlock-station',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('safety-interlock-station',{rig:'arc',runStructure:true});
  const g=d.game,director=g.director;
  const beat=director.plan.beats.findIndex(b=>b.consequence==='pincer');
  director.beatIndex=beat;director.dispatched=director.plan.beats[beat].start;
  d.step(34);d.refresh();
 }},
 {id:'play23-edge',state:'playing',room:'safety-interlock-station',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('safety-interlock-station',{rig:'arc',runStructure:true});
  d.refresh();
  const g=d.game,p=g.player;
  for(let i=0;i<24;i++){
   const angle=i*Math.PI/12,x=p.x+Math.cos(angle)*365,y=p.y+Math.sin(angle)*365;
   if(!d.canStand(x,y,24)||d.renderer.visible(x,y)||!d.botShotClear(x,y))continue;
   g.enemies.spawn('spitter',x,y,false,{openingVolley:{x:p.x,y:p.y}});
   break;
  }
  d.step(220);d.refresh();
 }},
 ...[0,1].map(index=>({id:`play23-bank-${index}`,state:'playing',room:'overload-floor',setupArgument:index,setup:async index=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('overload-floor',{rig:'arc',runStructure:true});
  const g=d.game,director=g.director,beat=director.plan.beats.findIndex(b=>b.grammar==='siege');
  director.beatIndex=beat;director.dispatched=director.plan.beats[beat].start;
  g.siegeBeat=beat;g.siegeRemainingMs=4000;
  const bank=g.relayBanks[index];
  if(bank){Object.assign(g.player,bank);d.step(34);}
  d.refresh();
 }})),
 {id:'play22-plate',state:'playing',room:'passenger-vault',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('passenger-vault',{rig:'arc',runStructure:true});
  d.step(1450);d.refresh();
 }},
 {id:'play22-plate-break',state:'playing',room:'passenger-vault',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('passenger-vault',{rig:'arc',runStructure:true});
  d.step(1450);
  const g=d.game,brute=g.enemies.snapshot.enemies.find(enemy=>enemy.type==='brute');
  if(brute){
   g.switchWeapon('plasma');
   const angle=Math.atan2(brute.y-g.player.y,brute.x-g.player.x);
   d.setInput({fire:true,angle,autoAim:false});
   for(let i=0;i<90&&(g.enemies.getSnapshot(brute.id)?.armor??0)>0;i++)d.step(1000/60);
   d.setInput({fire:false});d.step(70);
  }
  d.refresh();
 }},
 {id:'play22-gate',state:'playing',room:'safety-interlock-station',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('safety-interlock-station',{rig:'arc',runStructure:true});
  const director=d.game.director;
  const index=director.plan.beats.findIndex(beat=>beat.consequence==='pincer');
  if(index>=0){director.beatIndex=index;director.dispatched=director.plan.beats[index].start;}
  d.refresh();
 }},
 {id:'play22-crossing',state:'playing',room:'overload-floor',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('overload-floor',{rig:'arc',runStructure:true});
  const g=d.game, director=g.director;
  const index=director.plan.beats.findIndex(beat=>beat.grammar==='siege');
  if(index>=0){
   director.beatIndex=index;director.dispatched=director.plan.beats[index].start;
   g.siegeBeat=index;g.siegeRemainingMs=4000;
   const bank=g.relayBanks[0];
   if(bank){const p=g.siegePoint,x=p.x*.55+bank.x*.45,y=p.y*.55+bank.y*.45; if(d.canStand(x,y,g.player.radius))Object.assign(g.player,{x,y});}
  }
  d.refresh();
 }},
 {id:'play22-death',state:'dead',setup:async()=>{
  await window.__containmentDebug.stageDeathExchange({kind:'stalker',room:'diagnostic-gallery'});
 }},
 ...[180,0].map(credits=>({id:credits?'play21-supply':'play21-supply-empty',setupArgument:credits,state:'reward',phase:'reward',nativeKeys:credits?[['Tab',0],['Tab',0]]:[['Tab',0]],required:['.route-supply','#purchase-route-ammo'],setup:async credits=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('breached-loading-bay',{phase:'reward',runStructure:true,rig:'arc'});
  const g=d.game;
  g.expedition={...g.expedition,run:{...g.expedition.run,guardianRoute:'plate-breaker',junctions:{3:'direct'}}};
  g.combat.setCredits(credits);d.refresh();
 }})),
 ...[
  {credits:180,pair:true,tabs:3,id:'ui30-supply-pair'},
  {credits:0,pair:true,tabs:2,id:'ui30-supply-pair-empty'},
  {credits:180,pair:false,tabs:3,id:'ui30-supply-stock'},
  {credits:0,pair:false,tabs:2,id:'ui30-supply-stock-empty'},
  {credits:180,pair:true,tabs:5,id:'ui30-supply-pair-stock-focus'},
 ].map(({id,tabs,...setupArgument})=>({
  id,diagnosticOnly:true,state:'reward',phase:'reward',setupArgument,
  nativeKeys:Array.from({length:tabs},()=>['Tab',0]),
  required:['.route-supply','#purchase-route-ammo'],
  setup:async ({credits,pair})=>{
   const d=window.__containmentDebug;
   await d.gotoRoom('breached-loading-bay',{phase:'reward',runStructure:true,rig:'arc'});
   const g=d.game, run=g.expedition.run;
   g.expedition={...g.expedition,run:{...run,guardianRoute:'plate-breaker',junctions:{3:'direct'}}};
   g.combat.setCredits(credits);
   if(!pair)g.purchaseService('rig-return','pilgrim-pylon');
   d.refresh();
  },
 })),
 {id:'play21-self-blast',state:'playing',room:'passenger-vault',setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('passenger-vault',{rig:'breacher'});
  const g=d.game;
  const valid=(x,y)=>d.canStand(x,y,g.player.radius);
  const limit=g.geometry.blockers;
  const positions=limit.flatMap(r=>[
   {x:r.x-22,y:r.y+r.height/2,angle:0},{x:r.x+r.width+22,y:r.y+r.height/2,angle:Math.PI},
   {x:r.x+r.width/2,y:r.y-22,angle:Math.PI/2},{x:r.x+r.width/2,y:r.y+r.height+22,angle:-Math.PI/2},
  ]).filter(p=>valid(p.x,p.y)).sort((a,b)=>Math.hypot(a.x-600,a.y-440)-Math.hypot(b.x-600,b.y-440));
  const pose=positions[0];
  if(pose){Object.assign(g.player,pose);g.grenade();d.step(1135);d.refresh();}
 }},
 {id:'shop',state:'reward',phase:'reward',required:['.service-shop','#claim'],setup:async()=>{await window.__containmentDebug.gotoRoom('communal-atrium',{phase:'reward'});}},
 {id:'g1-benchmark-high',rooms:true,state:'playing',setup:benchmarkSetup('high')},
 {id:'g1-native-room-shaders',rooms:true,state:'playing',setup:benchmarkSetup('high','gtao',false,true)},
 {id:'g1-benchmark-status',rooms:true,state:'playing',setup:benchmarkSetup('high','gtao',true)},
 {id:'g1-benchmark-contact',rooms:true,state:'playing',setup:benchmarkSetup('high','contact')},
 {id:'g1-benchmark-low',rooms:true,state:'playing',setup:benchmarkSetup('low')},
 // G1 additions preserve the original baseline fixtures unchanged.
 {id:'g1-recovery',state:'playing',room:'armory',setup:async()=>{
  const d=window.__containmentDebug,r=d.renderer;await d.gotoRoom('armory');d.invulnerable(true);d.refresh();
  const before={...r.renderer.info.memory},roomCycles=[];
  for(let i=0;i<3;i++){r.setQuality('low');d.refresh();r.setQuality('high');await d.gotoRoom('infested-workshop');await d.gotoRoom('armory');d.refresh();roomCycles.push({...r.renderer.info.memory});}
  if(JSON.stringify(roomCycles[1])!==JSON.stringify(roomCycles[2]))throw Error('GPU resources grew between equivalent room cycles '+JSON.stringify(roomCycles));
  const afterRooms={...r.renderer.info.memory},gl=r.renderer.getContext(),ext=gl.getExtension('WEBGL_lose_context'),drawErrors=[],originalRender=r.renderer.render;
  r.renderer.render=function(scene,camera){const beforeError=gl.getError();if(beforeError&&beforeError!==gl.CONTEXT_LOST_WEBGL)drawErrors.push({when:'before',error:beforeError,stack:new Error().stack});const result=originalRender.call(this,scene,camera),error=gl.getError();if(error&&error!==gl.CONTEXT_LOST_WEBGL)drawErrors.push({name:scene===r.scene?'world':scene===r.hudScene?'hud':scene.children[0]?.material?.name||'other',error,shadow:this.shadowMap.enabled,stack:new Error().stack});return result;};if(!ext)throw Error('Context-loss extension unavailable');
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Context restoration timeout')),30000);r.canvas.addEventListener('webglcontextrestored',()=>{clearTimeout(timeout);resolve();},{once:true});ext.loseContext();setTimeout(()=>ext.restoreContext(),250);});
  for(let i=0;i<900&&r.roomLoading;i++)await new Promise(requestAnimationFrame);
  if(r.roomLoading)throw Error('Graphics preparation did not recover');
  // GPU readiness can precede the application's next RAF/DOM commit. Exercise
  // the actual enabled recovery and pause actions; never skip a missing button.
  const control=async selector=>{for(let i=0;i<900;i++){d.refresh();const button=document.querySelector(selector);if(button&&!button.disabled&&button.getClientRects().length)return button;await new Promise(requestAnimationFrame);}throw Error('Recovery control did not become ready: '+selector);};
  (await control('#graphics-continue')).click();(await control('#resume')).click();d.refresh();await d.gotoRoom('infested-workshop');await d.gotoRoom('armory');d.refresh();
  r.renderer.render=originalRender;if(drawErrors.length)throw Error('Recovery draw errors '+JSON.stringify(drawErrors));
  d.recoveryProof={before,roomCycles,afterRooms,afterRestore:{...r.renderer.info.memory},programs:r.renderer.info.programs.length,contextLost:gl.isContextLost()};
 }},
 {id:'g2-champions',state:'playing',burst:true,room:'armory',setup:new Function(`return (async()=>{const d=window.__containmentDebug;await (${stageGraphicsKiting.toString()})('armory');const enemies=d.game.enemies.snapshot.enemies;const w=enemies.find(e=>e.type==='brute'),m=enemies.find(e=>e.type==='carrier');if(!w||!m)throw Error('Champion families absent');d.game.enemies.promote(w.id,'warden');d.game.enemies.promote(m.id,'matron');d.setInput({x:0,y:0,fire:false});d.step(400);d.championProof=d.game.enemies.snapshot.enemies.filter(e=>e.champion).map(e=>({id:e.id,champion:e.champion,type:e.type}));if(d.championProof.length!==2)throw Error('Champion proof missing');d.refresh();})();`)},
 {id:'g2-pickups',state:'playing',room:'awakening-bay',setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('awakening-bay');for(const [i,kind]of ['credits','health','armor','ammo','grenade'].entries()){const x=d.game.player.x+80+(i%3)*32,y=d.game.player.y-45+Math.floor(i/3)*70;if(!d.canStand(x,y)||!d.game.pickups.spawn(kind,20,x,y).spawned)throw Error('Pickup fixture rejected '+kind);}d.pickupProof=d.game.pickups.snapshot.map(p=>({id:p.id,kind:p.kind}));d.refresh();}},
 {id:'g2-queen-exposed',state:'playing',burst:true,room:'reactor-vault',setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('reactor-vault',{version:2});d.invulnerable(true);const q=d.game.boss.snapshot;let placed=false;for(let y=q.y+160;y<q.y+300&&!placed;y+=30)for(let x=q.x-100;x<q.x+100;x+=30)if(d.canStand(x,y)){Object.assign(d.game.player,{x,y});placed=true;break;}d.setInput({x:0,y:0,fire:false,angle:Math.atan2(q.y-d.game.player.y,q.x-d.game.player.x),autoAim:false});d.step(3200);if(!d.game.boss.snapshot.vulnerable||!d.game.boss.snapshot.nests.length)throw Error('Queen did not enter real exposed nest phase');
 const live=d.game.boss.snapshot;let near=null;
 for(const distance of [136,160,184]){for(const angle of [0,Math.PI,Math.PI/4,Math.PI*3/4,Math.PI/2]){const x=live.x+Math.cos(angle)*distance,y=live.y+Math.sin(angle)*distance;if(d.canStand(x,y,d.game.player.radius)){near={x,y};break;}}if(near)break;}
 if(!near)throw Error('No legal close Queen anatomy viewing mark');Object.assign(d.game.player,near);d.setInput({x:0,y:0,fire:false,angle:Math.atan2(live.y-near.y,live.x-near.x),autoAim:false});
 d.measureLuminance=true;d.refresh();}},
 {id:'g2-legacy-high',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug,seeds={'receiving':5,'cold-aisle':2,'rail-depot':2,'cryo-gallery':1,'pump-ring':1,'power-conduits':2,'waste-processing':3,'turbine-hall':11};await d.gotoRoom(room,{version:2,seed:seeds[room]??0});d.invulnerable(true);d.measureLuminance=true;d.refresh();}},
 {id:'g2-legacy-low',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug,seeds={'receiving':5,'cold-aisle':2,'rail-depot':2,'cryo-gallery':1,'pump-ring':1,'power-conduits':2,'waste-processing':3,'turbine-hall':11};await d.gotoRoom(room,{version:2,seed:seeds[room]??0});d.renderer.setQuality('low');await d.prepare();d.invulnerable(true);d.measureLuminance=true;d.refresh();}},
 {id:'g2-calm-high',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.invulnerable(true);d.measureLuminance=true;d.refresh();}},
 {id:'g2-calm-low',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setQuality('low');await d.prepare();d.invulnerable(true);d.measureLuminance=true;d.refresh();}},
 {id:'g2-kiting-high',rooms:true,state:'playing',burst:true,setup:new Function('room',`return (${stageGraphicsKiting.toString()})(room,{tier:'high'});`)},
 {id:'g2-kiting-low',rooms:true,state:'playing',burst:true,setup:new Function('room',`return (${stageGraphicsKiting.toString()})(room,{tier:'low'});`)},
 {id:'g2-title-low',state:'menu',required:['.title-screen','#start'],setup:async()=>{const d=window.__containmentDebug;await d.startRun();d.renderer.setQuality('low');await d.prepare();d.game.menu();d.refresh();}},
 {id:'g2-boss-low',auditGraphics:true,state:'playing',burst:true,room:'reactor-vault',setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('reactor-vault',{version:2});d.renderer.setQuality('low');await d.prepare();d.invulnerable(true);const q=d.game.boss.snapshot;for(let y=q.y+180;y<=q.y+300;y+=30)for(let x=q.x-160;x<q.x+160;x+=30)if(d.canStand(x,y)){Object.assign(d.game.player,{x,y});break;}d.setInput({fire:true,angle:Math.atan2(q.y-d.game.player.y,q.x-d.game.player.x),autoAim:false});d.game.switchWeapon('plasma');d.measureLuminance=true;d.step(1600);}},
 {id:'g1-exposure-calm',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.invulnerable(true);d.measureLuminance=true;d.refresh();}},
 {id:'g1-low',rooms:true,state:'playing',combat:true,burst:true,setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setQuality('low');await d.prepare();d.refresh();}},
 {id:'g1-perspective',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setCameraProjection('perspective');d.refresh();}},
 {id:'g1-orthographic',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setCameraProjection('orthographic');d.refresh();}},
 {id:'g1-aces',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setToneMapping('aces');d.refresh();}},
 {id:'g1-agx',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setToneMapping('agx');d.refresh();}},
 {id:'g1-contact-ao',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setAmbientOcclusionAlgorithm('contact');d.refresh();}},
 {id:'g1-kiting',rooms:true,state:'playing',burst:true,setup:stageGraphicsKiting},
 {id:'i2-kiting-high',rooms:true,state:'playing',burst:true,liveKiting:true,setup:integrationKitingSetup('high')},
 {id:'i2-kiting-low',rooms:true,state:'playing',burst:true,liveKiting:true,setup:integrationKitingSetup('low')},
 {id:'i2-low-calm',rooms:true,state:'playing',setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.renderer.setQuality('low');await d.prepare();d.invulnerable(true);d.refresh();}},

];

// X2 extends the existing public fixtures for matched tier/phase evidence.
// Every setup is self-contained because capture serializes it into the page.
for(const [id,sourceId]of [['x2-status-low','status-vfx'],['x2-pickups-low','g2-pickups'],['x2-queen-exposed-low','g2-queen-exposed'],['x2-kiting-full-low','combat-kiting']]){
 const source=SCENARIOS.find(s=>s.id===sourceId);
 SCENARIOS.push({...source,id,setup:new Function('room',`return (async()=>{await (${source.setup.toString()})(room);const d=window.__containmentDebug;d.renderer.setQuality('low');await d.prepare();d.refresh();})();`)});
}
for(const tier of ['high','low']){
 const exposed=SCENARIOS.find(s=>s.id==='g2-queen-exposed');
 SCENARIOS.push({...exposed,id:`x2-nest-husk-${tier}`,setup:new Function(`return (async()=>{
  await (${exposed.setup.toString()})();const d=window.__containmentDebug;
  d.renderer.setQuality('${tier}');await d.prepare();
  const nest=d.game.boss.snapshot.nests[0];if(!nest)throw Error('No living nest');
  d.refresh();const hit=d.game.boss.applyDamage({type:'nest',id:nest.id},nest.maxHealth*2);
  if(!hit.applied)throw Error('Real nest destruction rejected');d.step(100);d.refresh();
  if(![...d.renderer.nests.values()].some(n=>n.userData.destroyed))throw Error('Ruptured husk absent');
 })();`)});
}
for(const tier of ['high','low'])for(const [phase,at]of [['opening',2950],['closing',6950]]){
 SCENARIOS.push({id:`x2-queen-${phase}-${tier}`,state:'playing',room:'reactor-vault',burst:true,stepMs:100,auditGraphics:true,setup:new Function(`return (async()=>{
  const d=window.__containmentDebug;await d.gotoRoom('reactor-vault',{version:2});d.invulnerable(true);
  d.renderer.setQuality('${tier}');await d.prepare();const q=d.game.boss.snapshot;
  let placed=false;for(let y=q.y+160;y<q.y+300&&!placed;y+=30)for(let x=q.x-100;x<q.x+100;x+=30)if(d.canStand(x,y)){Object.assign(d.game.player,{x,y});placed=true;break;}
  d.setInput({x:0,y:0,fire:false,angle:Math.atan2(q.y-d.game.player.y,q.x-d.game.player.x),autoAim:false});d.step(${at});d.refresh();
 })();`)});
}
SCENARIOS.push({...SCENARIOS.find(s=>s.id==='title'),id:'x2-title-motion',burst:true,stepMs:1000});
SCENARIOS.push({...SCENARIOS.find(s=>s.id==='g2-calm-high'),id:'x2-calm-motion-high',burst:true});
SCENARIOS.push({...SCENARIOS.find(s=>s.id==='g2-calm-low'),id:'x2-calm-motion-low',burst:true});

// Local combat staging uses legal occupancy and clear shots, real enemy systems,
// real weapons, real mutation triggers, and the unchanged gameplay camera.
export function stageCombat({status=false,family}){
 const d=window.__containmentDebug,g=d.game;d.invulnerable(true);g.enemies.reset();
 const {x:boundX=0,y:boundY=0,width,height}=g.geometry.bounds,candidates=[];
 for(let y=boundY+120;y<boundY+height-100;y+=80)for(let x=boundX+120;x<boundX+width-100;x+=80){
  if(!d.canStand(x,y,28))continue;
  let score=0;for(let i=0;i<32;i++){const a=i*Math.PI/16;for(const r of [150,230,310])if(d.canStand(x+Math.cos(a)*r,y+Math.sin(a)*r,28)&&d.clearShot(x+Math.cos(a)*r,y+Math.sin(a)*r,{x,y}))score++;}
  candidates.push({x,y,score:score-Math.hypot(x-boundX-width/2,y-boundY-height/2)/1000});
 }
 candidates.sort((a,b)=>b.score-a.score);if(!candidates.length)throw Error('No legal combat staging position');
 // Native HUD reservations can make the world-space winner a poor screen-space
 // arena. Try spatially distinct centers, then pack on the settled native camera.
 const centers=[],remaining=[...candidates];
 while(remaining.length&&centers.length<16){
  let best=0;for(let i=1;i<remaining.length;i++){
   const merit=p=>p.score-(centers.length?Math.max(0,160-Math.min(...centers.map(c=>Math.hypot(c.x-p.x,c.y-p.y))))/3:0);
   if(merit(remaining[i])>merit(remaining[best]))best=i;
  }
  centers.push(remaining.splice(best,1)[0]);
 }
 // Breached bay's narrow approach needs20extra units of pre-grenade
 // corridor: ordinary700ms approach previously consumed its60travel margin.
 const packingExclusion=Math.max(110,g.player.radius+28+12),packingTrials=[],reservedHalfWidth=g.node.templateId==='breached-loading-bay'?120:100;let shotLaneAngle=null;
 const settlePresentation=(frames=12)=>{
  const before=g.elapsed,clock=d.renderer.time;
  d.realtime(true);try{for(let frame=0;frame<frames;frame++)d.renderer.render(g,1/60,false);}finally{d.realtime(false);}
  if(g.elapsed!==before)throw Error('Heavy presentation settle advanced simulation');d.refresh();
  return Number.isFinite(clock)&&Number.isFinite(d.renderer.time)?(d.renderer.time-clock)*1000:null;
 };
 const pack=()=>{
  let best=[],bestScore=-Infinity,angleChoice=null;const spacing=54.01,row=spacing*Math.sqrt(3)/2,layouts=[];
  // Alternative hex phases avoid a radial-first greedy packing wasting the
  // narrow native viewport. Every layout keeps the original54-unit separation.
  for(let layout=0;layout<32;layout++){
   const points=[];
   for(let iy=-9;iy<=9;iy++)for(let ix=-10;ix<=10;ix++){
    const u=(ix+(iy&1)*.5+(layout&3)*.25)*spacing,v=(iy+((layout>>2)&3)*.25)*row;
    const x=g.player.x+(layout<16?u:v),y=g.player.y+(layout<16?v:u),distance=Math.hypot(x-g.player.x,y-g.player.y);
    if(distance<packingExclusion||distance>380||!d.renderer.visible(x,y)||!d.canStand(x,y,28)||!d.clearShot(x,y))continue;
    const interior=[[-20,0],[20,0],[0,-20],[0,20],[-45,0],[45,0],[0,-45],[0,45]].filter(([dx,dy])=>d.renderer.visible(x+dx,y+dy)).length;
    points.push({x,y,distance,interior});
   }
   points.sort((a,b)=>b.interior-a.interior||a.distance-b.distance||a.y-b.y||a.x-b.x);
   layouts.push(points);
  }
  // Reserve a real clear travelling-shot lane before the native700ms grenade
  // resolution lets enemies approach. The original post-grenade60-unit check
  // and actual projectile/muzzle assertions remain authoritative below.
  for(let n=0;n<(shotLaneAngle===null?48:1);n++){
   const angle=shotLaneAngle??n*Math.PI/24,fx=Math.cos(angle),fy=Math.sin(angle);
   if(![32,64,96].every(radius=>d.canStand(g.player.x+fx*radius,g.player.y+fy*radius,16))||!d.clearShot(g.player.x+fx*120,g.player.y+fy*120))continue;
   for(const points of layouts){
    const packed=points.filter(p=>{const dx=p.x-g.player.x,dy=p.y-g.player.y;return !(dx*fx+dy*fy>0&&dx*fx+dy*fy<320&&Math.abs(dx*fy-dy*fx)<reservedHalfWidth);}).slice(0,family?20:26);
    const score=packed.length*10000+packed.reduce((sum,p)=>sum+p.interior,0);if(score>bestScore){best=packed;bestScore=score;angleChoice=angle;}
   }
  }
  if(angleChoice!==null){shotLaneAngle=angleChoice;g.player.angle=angleChoice;d.setInput({x:0,y:0,fire:false,angle:angleChoice,autoAim:false});}
  return best;
 };
 let staged=[],chosen=null,mostVisible=0,plasmaLaneProof=null;
 const place=points=>{
  g.enemies.reset();const placed=[];
  for(const p of points){const id=d.spawn(family??(placed.length%5===0?'spitter':'brute'),p.x,p.y,placed.length%4===0);if(id){
   const actor=g.enemies.getSnapshot(id);
   if(!actor)throw Error('Heavy native spawn has no actor snapshot');
   // The packing radius is only an estimate. Reject candidates that fail
   // clearance at their actual native rank radius and keep searching.
   if(!d.canStand(p.x,p.y,actor.radius)||!d.clearShot(p.x,p.y)||Math.hypot(p.x-g.player.x,p.y-g.player.y)<actor.radius+g.player.radius+12){
    g.enemies.remove(id);
    continue;
   }
   placed.push({...p,id,radius:actor.radius});
  }}
  return placed;
 };
 const refine=()=>{
  let points=pack(),placed=place(points),visible=0;
  for(let pass=0;pass<6&&placed.length;pass++){
   const actualPresentationMs=settlePresentation();visible=g.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y)).length;
   packingTrials.push({player:{x:g.player.x,y:g.player.y},pass,staged:placed.length,visible,requestedPresentationMs:200,actualPresentationMs,simulationAdvancedMs:0});
   if(visible>=(family?20:24))break;
   if(pass<5){points=pack();placed=place(points);}
  }
  return {placed,visible};
 };
 for(const center of centers){
  // Retain the preceding trial's actors while the native camera settles; an
  // empty encounter must not be advanced repeatedly just to search its floor.
  shotLaneAngle=null;Object.assign(g.player,{x:center.x,y:center.y,vx:0,vy:0});d.setInput({x:0,y:0,fire:false,angle:g.player.angle,autoAim:false});settlePresentation(36);
  const result=refine();staged=result.placed;const visible=result.visible;
  if(visible>mostVisible){mostVisible=visible;chosen={...center,shotLaneAngle,points:staged.map(p=>({...p}))};}
  if(visible>=(family?20:24))break;
 }
 // Recreate the best trial when the last spatial candidate was worse. Eighteen
 // initial visible bodies leave the unchanged twelve-per-frame combat gate room
 // for native movement, damage and the grenade; no enemies are frozen or buffed.
 if(mostVisible<18)throw Error(`Only ${mostVisible} visible legal enemies could be staged`);
 if(g.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y)).length<mostVisible){
  shotLaneAngle=chosen.shotLaneAngle;Object.assign(g.player,{x:chosen.x,y:chosen.y,vx:0,vy:0,angle:shotLaneAngle});d.setInput({x:0,y:0,fire:false,angle:shotLaneAngle,autoAim:false});settlePresentation(72);staged=place(chosen.points);settlePresentation();
  if(g.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y)).length<18)staged=refine().placed;
 }
 if(g.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y)).length<18)throw Error('Heavy native framing lost eighteen initial visible targets');
 g.switchWeapon(status?'rifle':'plasma');
 if(!status){
  // Let the weapon draw finish while the real grenade resolves.
  // Resolve the real grenade before firing, so the first captured plasma pulse
  // does not depend on a short accidental overlap between two independent clocks.
  g.grenade();d.step(700);
  for(let i=0;i<60&&!d.events.some(e=>e.type==='explosion'&&g.elapsed-e.at<.25);i++)d.step(1000/60);
  if(!d.events.some(e=>e.type==='explosion'&&g.elapsed-e.at<.25))throw Error('Heavy fixture grenade did not explode');
 }
 d.setInput({fire:true,angle:null,autoAim:true});
 if(status){
  // A confirmed rifle hit supplies burn, poison and chill; native Cryo Nova then
  // freezes that already-chilled target. Capture the actual next muzzle pulse.
  const target=staged.find(e=>{const enemy=g.enemies.getSnapshot(e.id);return enemy?.type==='brute'&&!enemy.elite;});
  if(!target)throw Error('No ordinary status target');
  d.setInput({angle:Math.atan2(target.y-g.player.y,target.x-g.player.x),autoAim:false});
  let primed=false;
  for(let i=0;i<120;i++){
   const s=g.boonStatuses(target.id);
   if(s.chilled&&s.burning&&s.poisoned){primed=true;break;}
   d.step(1000/60);
  }
  if(!primed||!g.useAbility('tactical'))throw Error('Live Cryo status staging failed');
  for(let i=0;i<90;i++){
   const states=g.enemies.snapshot.enemies.map(e=>g.boonStatuses(e.id));
   if(['burning','chilled','frozen','poisoned'].every(k=>states.some(s=>s[k]))&&d.renderer.muzzle.intensity>0)break;
   d.step(1000/60);
  }
 }else{
  // Aim a native shot through legal floor with enough travel before a body.
  // Autoaim could select an adjacent shield and consume every round immediately.
  let aim=null,clearance=-1,tested=0,legal=0;
  const evaluateAngle=angle=>{
   tested++;const fx=Math.cos(angle),fy=Math.sin(angle);
   if(![32,64,96].every(radius=>d.canStand(g.player.x+fx*radius,g.player.y+fy*radius,16))||!d.clearShot(g.player.x+fx*120,g.player.y+fy*120))return;
   legal++;let travel=300;
   for(const e of g.enemies.snapshot.enemies){const dx=e.x-g.player.x,dy=e.y-g.player.y,along=dx*fx+dy*fy;if(along>0&&Math.abs(dx*fy-dy*fx)<60)travel=Math.min(travel,along);}
   if(travel>clearance){clearance=travel;aim=angle;}
  };
  for(let i=0;i<48;i++)evaluateAngle(i*Math.PI/24);
  const coarseClearance=clearance;
  // These authored bays have a narrow gap between the unchanged wall/body
  // cones after grenade resolution. Keep every sufficient original48-angle
  // aim, then test144 quarter-offsets only if its60-unit travel gate failed.
  if(['breached-loading-bay','overload-floor'].includes(g.node.templateId)&&(aim===null||clearance<60))for(let i=0;i<192;i++)if(i%4)evaluateAngle(i*Math.PI/96);
  plasmaLaneProof={tested,legal,coarseClearance,clearance,aim,player:{x:g.player.x,y:g.player.y},minimumTravel:60,bodyHalfWidth:60,simulationAdvancedMs:0};
  if(aim===null||clearance<60)throw Error('No legal travelling plasma lane in heavy fixture '+JSON.stringify({room:g.node.templateId,player:{x:g.player.x,y:g.player.y},aim,clearance,reservedAngle:shotLaneAngle}));
  d.setInput({fire:true,angle:aim,autoAim:false});d.step(1000/60);
  if(!(d.renderer.muzzle.intensity>0&&g.bullets.some(b=>b.kind==='player')))throw Error('Heavy fixture lacks first real plasma pulse');
 }
 return {staged:staged.length,player:{x:g.player.x,y:g.player.y},packingExclusion,packingSpacing:54.01,reservedFiringLane:{angle:shotLaneAngle,length:320,halfWidth:reservedHalfWidth},plasmaLaneProof,packingTrials};
}

/** A repeatable moving firefight on the native camera, with real Combat Rig receipts. */
export async function stageKiting(attempt=0){
 const d=window.__containmentDebug,g=d.game;
 if(!attempt)d.i10KitingAttempts=[];
 const laneSearch=d.i10KitingAttempts??=[];
 if(attempt){
  // Start a fresh real attempt through the validated route helper. Advancing
  // an emptied prior encounter just to recharge could legitimately clear it.
  await d.gotoRoom(g.node.templateId,{version:g.expedition.run.version,rig:'cryo'});
 }
 d.invulnerable(true);g.enemies.reset();
 // Pack against the final HUD reservation, including the optional right radar.
 d.measureLuminance=true;
 d.uiFixture({preferences:{radar:true,combatText:true}});d.refresh();
 const bounds=g.geometry.bounds,candidates=[],footprint=[],packingExclusion=Math.max(110,g.player.radius+28+12);
 // Read the current native HUD-aware footprint without moving/zooming the camera.
 // Translating these offsets ranks floor candidates only; final packing below is
 // always queried again against the actually settled camera at the chosen lane.
 for(let dy=-520;dy<=520;dy+=65)for(let dx=-520;dx<=520;dx+=65)if(Math.hypot(dx,dy)>=packingExclusion&&Math.hypot(dx,dy)<=650&&d.renderer.visible(g.player.x+dx,g.player.y+dy))footprint.push({dx,dy});
 for(let y=bounds.y+70;y<bounds.y+bounds.height-70;y+=70)for(let x=bounds.x+70;x<bounds.x+bounds.width-70;x+=70){
  if(!d.canStand(x,y,28))continue;
  const floor=footprint.filter(p=>d.canStand(x+p.dx,y+p.dy,28)&&d.clearShot(x+p.dx,y+p.dy,{x,y})),headings=[];
  for(let i=0;i<16;i++){
   const angle=i*Math.PI/8,fx=Math.cos(angle),fy=Math.sin(angle);let legal=true;
   for(let distance=-150;distance<=80;distance+=10)if(!d.canStand(x+fx*distance,y+fy*distance,20)){legal=false;break;}
   if(legal)headings.push({angle,score:floor.filter(p=>!(p.dx*fx+p.dy*fy>0&&p.dx*fx+p.dy*fy<320&&Math.abs(p.dx*fy-p.dy*fx)<75)).length});
  }
  if(!headings.length)continue;headings.sort((a,b)=>b.score-a.score);
  candidates.push({x,y,headings,score:floor.length-Math.hypot(x-bounds.x-bounds.width/2,y-bounds.y-bounds.height/2)/10000});
 }
 // The manual chamber/relay north rim can straddle both sides of the marine:
 // its initial shot can show twenty bodies, then native auto-aim flips the
 // contact composition and loses the twelve-body reserve. Prefer the legal
 // west-side approach in these authored rooms, keeping the crowd on the same
 // side through the burst. Candidate legality, all32 lane attempts, spacing,
 // native abilities and every saved-frame visibility guard remain unchanged.
 const westApproach=['manual-control-chamber','relay-racks'].includes(g.node.templateId);
 candidates.sort((a,b)=>westApproach?a.x-b.x||b.score-a.score:b.score-a.score);
 const lanes=[],remaining=[...candidates];
 while(remaining.length&&lanes.length<16){
  let best=0;for(let i=1;i<remaining.length;i++){
   const merit=p=>p.score-(westApproach?(p.x-bounds.x)/4:0)-(lanes.length?Math.max(0,160-Math.min(...lanes.map(c=>Math.hypot(c.x-p.x,c.y-p.y))))/5:0);
   if(merit(remaining[i])>merit(remaining[best]))best=i;
  }
  lanes.push(remaining.splice(best,1)[0]);
 }
 const center=lanes[attempt%lanes.length],heading=center?.headings[Math.floor(attempt/lanes.length)%center.headings.length].angle??0;
 const maxAttempts=Math.min(32,lanes.length*2);
 if(!center)throw Error('No legal kiting movement lane');
 // Dash INTO the scored open space, before enemies are staged. Placing the
 // swarm before the dash could leave the marine inside a brute's shot radius.
 const start={x:center.x-Math.cos(heading)*150,y:center.y-Math.sin(heading)*150};
 Object.assign(g.player,{...start,angle:heading,vx:0,vy:0});
 d.setInput({x:0,y:0,fire:false,angle:heading,autoAim:false});d.step(600);
 if(!g.useAbility('dash'))throw Error('Kiting Frost Trail denied '+JSON.stringify({attempt,status:g.status,dash:g.abilities.snapshot.slots.dash}));
 d.step(160);d.step(600);g.enemies.reset();d.refresh();
 // Settle the native follow spring after the dash before evaluating visible packing.
 const origin={x:g.player.x,y:g.player.y};
 // Choose the reserved firing lane against the real rendered footprint. The old
 // first-legal angle could reserve the only visible floor around the reactor core.
 let shotAngle=null,best=[],initialVisible=0;
 // Steady 112px camera retires enemy-count pullback; 720p fixed HUD leaves 988x409 safe area in the 11.375m Atrium.
 const compactAtrium=g.node.templateId==='communal-atrium'&&window.innerHeight<=760;
 const viewMinimum=g.node.templateId==='communal-atrium'?(compactAtrium?12:15):18;
 // Preview the same public placement-ready contract used by the HUD. A denser
 // candidate must still support the burst's later real Glacier, at the shot aim.
 const glacierFits=angle=>{
  const previous=g.player.angle;g.player.angle=angle;let available=false;
  for(const radius of [220,160,300])for(let i=0;i<16&&!available;i++){
   const a=i*Math.PI/8,target={x:origin.x+Math.cos(a)*radius,y:origin.y+Math.sin(a)*radius};
   if(!d.canStand(target.x,target.y,28)||!d.clearShot(target.x,target.y))continue;
   g.setAimPoint(target);available=g.abilities.snapshot.slots.power.ready;
  }
  g.setAimPoint(null);g.player.angle=previous;return available;
 };
 // Match the exact family and elite body used at each pack index.
 const familyAt=index=>index%5===0?'spitter':'brute';
 const eliteAt=index=>index%3===0;
 const radii=Array.from({length:26},(_,index)=>d.enemyBodyRadius(familyAt(index),eliteAt(index)));
 const fitsBody=(p,index)=>d.canStand(p.x,p.y,radii[index]);
 const choosePacking=()=>{
  let choice=[],angleChoice=null,choiceScore=-Infinity;const spacing=65.01,row=spacing*Math.sqrt(3)/2,layouts=[];
  // All points within each hex phase already satisfy the original65-unit
  // separation. Dense native-visible floor is no longer blocked by inner rings.
  // Quarter-cell phases resolve narrow legal strips without reducing spacing
  // or changing the seed/lane budget. The two orientations retain hex packing.
  for(let layout=0;layout<32;layout++){
   const points=[];
   for(let iy=-12;iy<=12;iy++)for(let ix=-12;ix<=12;ix++){
    const u=(ix+(iy&1)*.5+(layout&3)*.25)*spacing,v=(iy+((layout>>2)&3)*.25)*row;
    const x=origin.x+(layout<16?u:v),y=origin.y+(layout<16?v:u),distance=Math.hypot(x-origin.x,y-origin.y);
    if(distance<packingExclusion||distance>650||!d.renderer.visible(x,y)||!d.canStand(x,y,28)||!d.clearShot(x,y))continue;
    const interior=[[-20,0],[20,0],[0,-20],[0,20],[-45,0],[45,0],[0,-45],[0,45]].filter(([dx,dy])=>d.renderer.visible(x+dx,y+dy)).length;
    points.push({x,y,distance,interior});
   }
   points.sort((a,b)=>b.interior-a.interior||a.distance-b.distance||a.y-b.y||a.x-b.x);layouts.push(points);
  }
  // Keep the verified native aim while refining its contacts. Re-optimizing
  // all forty-eight opposing aims on every pass can alternate two different
  // camera footprints without ever converging either legal pack.
  for(let i=0;i<(shotAngle===null?48:1);i++){
   const angle=shotAngle??heading+Math.PI+i*Math.PI/24,fx=Math.cos(angle),fy=Math.sin(angle);
   if(![60,120,180,240].every(radius=>d.canStand(origin.x+fx*radius,origin.y+fy*radius,16))||!d.clearShot(origin.x+fx*260,origin.y+fy*260))continue;
   for(const points of layouts){
    const packed=[];
    for(const p of points){
     const dx=p.x-origin.x,dy=p.y-origin.y,along=dx*fx+dy*fy;
     if(along>0&&along<320&&Math.abs(dx*fy-dy*fx)<75)continue;
     if(fitsBody(p,packed.length))packed.push(p);
     if(packed.length===radii.length)break;
    }
    const score=packed.length*10000+packed.reduce((sum,p)=>sum+p.interior,0);
    if(score>choiceScore&&glacierFits(angle)){choice=packed;angleChoice=angle;choiceScore=score;}
   }
  }
  return {points:choice,angle:angleChoice};
 };
 const place=()=>{
  const packing=choosePacking();best=packing.points;shotAngle=packing.angle;initialVisible=best.length;
  // Preserve fifteen initial visible bodies in the atrium plus eighteen legal
  // world targets. Bearing/radar integration still has real offscreen threats.
  if(best.length>=viewMinimum&&best.length<18&&shotAngle!==null){
   const fx=Math.cos(shotAngle),fy=Math.sin(shotAngle);
   for(let y=bounds.y+28;y<bounds.y+bounds.height-28&&best.length<26;y+=35)for(let x=bounds.x+28;x<bounds.x+bounds.width-28&&best.length<26;x+=35){
    const dx=x-origin.x,dy=y-origin.y,distance=Math.hypot(dx,dy),along=dx*fx+dy*fy,across=Math.abs(dx*fy-dy*fx);
    if(distance<packingExclusion||distance>650||along>0&&along<320&&across<75||d.renderer.visible(x,y)||!d.canStand(x,y,28)||!fitsBody({x,y},best.length)||!d.clearShot(x,y)||best.some(p=>Math.hypot(p.x-x,p.y-y)<65.01))continue;
    best.push({x,y});
   }
  }
  // The unengaged camera deliberately keeps the hero at122px. It can contain
  // fewer than eighteen marks even though the eventual100px combat footprint
  // fits the unchanged reserve. Seed those legal marks first, then converge
  // against actual contacts below; no provisional pack is a saved fixture.
  if(!best.length||shotAngle===null)return [];
  g.enemies.reset();const placed=[];
  for(const p of best){const id=d.spawn(familyAt(placed.length),p.x,p.y,eliteAt(placed.length));if(id){
   const actor=g.enemies.getSnapshot(id);
   if(!actor||!d.canStand(p.x,p.y,actor.radius)||!d.clearShot(p.x,p.y)||Math.hypot(p.x-origin.x,p.y-origin.y)<actor.radius+g.player.radius+12)throw Error('Kiting native spawn clearance failed');
   placed.push({...p,id,radius:actor.radius});
  }}
  // Select contacts with the same aim used by the first real rifle round,
  // rather than the previous dash heading (which can face the opposite way).
  g.player.angle=shotAngle;
  d.setInput({x:0,y:0,fire:false,angle:shotAngle,autoAim:false});
  return placed;
 };
 let placed=place(),placedVisible=0;const packingPasses=[];
 // Contact framing starts only after actors exist. Repack against that native
 // footprint before paying for a fresh room/dash attempt; do not edit the camera.
 for(let pass=0;pass<6&&placed.length>0;pass++){
  // refresh() has zero renderer delta in capture mode. Let the production
  // follow/room springs settle against unchanged legal actors before judging
  // a pack; no simulation update or input tick occurs in this synchronous span.
  const simulationBefore=g.elapsed,rendererBefore=d.renderer.time;
  d.realtime(true);
  try{for(let frame=0;frame<12;frame++)d.renderer.render(g,1/60,false);}finally{d.realtime(false);}
  if(g.elapsed!==simulationBefore)throw Error('Kiting presentation settle advanced simulation');
  d.refresh();d.refresh();placedVisible=g.enemies.snapshot.enemies.filter(e=>d.renderer.visible(e.x,e.y)).length;
  packingPasses.push({pass,staged:placed.length,initialVisible,placedVisible,shotAngle,simulationAdvancedMs:0,requestedPresentationMs:200,actualPresentationMs:Number.isFinite(rendererBefore)&&Number.isFinite(d.renderer.time)?(d.renderer.time-rendererBefore)*1000:null});
  if(placed.length>=18&&initialVisible>=viewMinimum&&placedVisible>=viewMinimum)break;
  if(pass<5)placed=place();
 }
 // Fifteen remains the atrium's hard floor, but prefer an eighteen-body native
 // reserve in the first few distinct lanes so movement does not immediately
 // exhaust the unchanged twelve-per-frame requirement.
 const thinAtrium=g.node.templateId==='communal-atrium'&&!compactAtrium&&Math.min(initialVisible,placedVisible)<18&&attempt<4;
 laneSearch.push({attempt,room:g.node.templateId,player:origin,heading,initialVisible,placedVisible,staged:placed.length,packingPasses});if(laneSearch.length>64)laneSearch.shift();
 if((placed.length<18||initialVisible<viewMinimum||placedVisible<viewMinimum||thinAtrium)&&attempt+1<maxAttempts)return stageKiting(attempt+1);
 if(shotAngle===null)throw Error('No clear kiting firing lane');
 if(placed.length<18)throw Error(`Only ${placed.length} legal kiting targets (current visible packing ${initialVisible}, lane ${attempt+1}/${maxAttempts}; all lane counts ${JSON.stringify(laneSearch.map(p=>({attempt:p.attempt,initial:p.initialVisible,settled:p.placedVisible,staged:p.staged})))})`);
 if(initialVisible<viewMinimum)throw Error(`Only ${initialVisible} initial visible kiting targets`);
 if(placedVisible<viewMinimum)throw Error(`Only ${placedVisible} kiting targets fit the HUD-aware camera`);
 g.switchWeapon('rifle');
 if(!g.useAbility('tactical'))throw Error('Kiting Cryo Nova denied');
 // Acquire the first actual travelling round without drifting out of its verified lane.
 d.setInput({x:0,y:0,fire:true,angle:shotAngle,autoAim:false});d.step(1000/60);
 if(!(d.renderer.muzzle.intensity>0&&g.bullets.some(bullet=>bullet.kind==='player')))throw Error(`No travelling rifle round in verified kiting lane: ${JSON.stringify({player:origin,shotAngle,weapon:g.combat.snapshot.weaponId,magazine:g.combat.snapshot.magazine,shots:g.stats.shotsFired,bullets:g.bullets.length,state:g.status})}`);
 d.uiFixture({preferences:{radar:true,combatText:true}});
 return {staged:placed.length,initialVisible,placedVisible,approach:westApproach?'west':'ranked-native-footprint',offscreenStaged:placed.length-initialVisible,packingExclusion,minimumSpawnClearance:Math.min(...placed.map(p=>Math.hypot(p.x-origin.x,p.y-origin.y)-p.radius-g.player.radius)),packingSpacing:65.01,packingPoints:placed.map(({id,x,y,radius})=>({id,x,y,radius})),packingPasses,laneSearch,laneAttempt:attempt,player:origin,dashStart:start,heading,shotAngle,reservedFiringLane:{length:320,halfWidth:75},liveRig:'cryo',script:'Frost Trail into open center; Nova + rifle; Glacier at frame 2; Whiteout at frame 3',invulnerable:true};
}

/** Deterministic motion and public ability actions are keyed to burst frame index. */
export function advanceKiting({frame,stepMs}){
 const d=window.__containmentDebug,g=d.game;
 if(frame===1){
  // Probe legal cursor placements through the public action's own wall validation.
  let accepted=false;
  for(const radius of [220,160,300])for(let i=0;i<16&&!accepted;i++){
   const angle=i*Math.PI/8,target={x:g.player.x+Math.cos(angle)*radius,y:g.player.y+Math.sin(angle)*radius};
   if(!d.canStand(target.x,target.y,28)||!d.clearShot(target.x,target.y))continue;
   g.setAimPoint(target);accepted=g.useAbility('power');
  }
  if(!accepted)throw Error('No legal Glacier placement in kiting fixture');
 }
 if(frame===2){d.fillOverdrive();if(!g.useAbility('overdrive'))throw Error('Kiting Whiteout denied');}
 if(frame){
  // Rank legal motion by the worst translated native footprint in either
  // follow direction. Eighteen centers alone no longer imply a spare outer
  // row under the closer camera; actual movement/auto-aim still run normally.
  const base=(frame%8)*Math.PI/4,contacts=g.enemies.snapshot.enemies.filter(e=>e.health>0);
  const distance=220*stepMs/1000*g.abilities.moveSpeedMultiplier;let direction=null,best=-Infinity;
  for(let i=0;i<16;i++){
   const angle=base+i*Math.PI/8,x=Math.cos(angle),y=Math.sin(angle);
   if(![24,48,72].every(radius=>d.canStand(g.player.x+x*radius,g.player.y+y*radius,20)))continue;
   const retained=Math.min(...[-1,1].map(sign=>contacts.filter(e=>d.renderer.visible(e.x+sign*x*distance,e.y+sign*y*distance)).length));
   const interior=contacts.filter(e=>[[-20,0],[20,0],[0,-20],[0,20]].every(([dx,dy])=>d.renderer.visible(e.x-x*distance+dx,e.y-y*distance+dy))).length;
   const score=retained*100+interior;
   if(score>best){best=score;direction={x,y};}
  }
  if(!direction)throw Error('Kiting fixture lost its movement lane');
  d.setInput({...direction,fire:true,angle:null,autoAim:true});d.step(stepMs);
  if(!d.canStand(g.player.x,g.player.y))throw Error('Kiting marine left navigable floor');
 }
 d.refresh();
}

export function inspectFrame(){
 const d=window.__containmentDebug,g=d.game,r=d.renderer;d.refresh();
 const gl=r.renderer.getContext();
 // Read the just-rendered default framebuffer before the browser clears it.
 const xs=[];for(let y=0;y<18;y++)for(let x=0;x<32;x++){const p=new Uint8Array(4);gl.readPixels(Math.floor((x+.5)*gl.drawingBufferWidth/32),Math.floor((y+.5)*gl.drawingBufferHeight/18),1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);xs.push(`${p[0]>>3},${p[1]>>3},${p[2]>>3}`);}
 const enemies=g.enemies.snapshot.enemies.filter(e=>e.health>0),visible=enemies.filter(e=>r.visible(e.x,e.y));
 if(d.g5Proof){
  const owners=[{model:r.player,family:'marine'},...(g.boss.snapshot.active&&r.queen?[{model:r.queen,family:'queen'}]:[]),...enemies.map(e=>({model:r.actors.get(e.id),family:e.type,elite:e.elite,champion:e.champion}))].filter(o=>o.model);
  d.g5Proof.projected=owners.map(o=>{const p=o.model.root.position.clone();p.y=o.model.height*.5;p.project(r.camera);return {name:o.family,elite:o.elite,champion:o.champion,x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};});
  if(d.g5Proof.silhouette){
   // One-shot evidence readback only, following G3's existing fixture convention.
   const target=r.post.resources.scene,w=target.width,h=target.height,bytes=new Uint8Array(w*h*4);
   r.renderer.readRenderTargetPixels(target,0,0,w,h,bytes,undefined,1);
   const masks=owners.map(o=>({id:o.model.root.userData.containmentGeometryId,name:o.family,elite:o.elite,champion:o.champion,spans:[]})),byId=new Map(masks.map(m=>[m.id,m]));
   for(let y=0;y<h;y++)for(let x=0;x<w;){const id=bytes[(y*w+x)*4+2],mask=byId.get(id);let end=x+1;while(end<w&&bytes[(y*w+end)*4+2]===id)end++;if(mask)mask.spans.push([x,h-1-y,end-x]);x=end;}
   d.g5Proof.masks={width:w,height:h,actors:masks};
  }
 }
 const marineBounds={...r.playerScreenBounds(g.player.radius)},hudOverlaps=[];
 // CAM12: capture the drawn pose and weapon, rather than the standing collider proxy.
 if(r.marineEnvelope?.count){
  const point=r.player.root.position.clone(),rect=r.canvas.getBoundingClientRect();
  marineBounds.left=marineBounds.top=Infinity;marineBounds.right=marineBounds.bottom=-Infinity;
  for(let n=0;n<r.marineEnvelope.count;n++){r.marineEnvelope.point(point,n);point.project(r.camera);const x=rect.left+(point.x+1)*rect.width/2,y=rect.top+(1-point.y)*rect.height/2;marineBounds.left=Math.min(marineBounds.left,x);marineBounds.right=Math.max(marineBounds.right,x);marineBounds.top=Math.min(marineBounds.top,y);marineBounds.bottom=Math.max(marineBounds.bottom,y);}
 }
 for(const selector of ['#status-hud','#action-bar','.vitals','#boss-hud','#radar-hud','#hud-toasts']){
  const element=document.querySelector(selector);if(!element||element.hidden||!element.getClientRects().length)continue;
  const box=element.getBoundingClientRect();if(box.width>0&&box.height>0&&box.left<marineBounds.right&&box.right>marineBounds.left&&box.top<marineBounds.bottom&&box.bottom>marineBounds.top)hudOverlaps.push(selector);
 }
 const playfieldSamples=[],marineLocalSamples=[],visibleFloorSamples=[],visibleHeroFloorSamples=[],visibleFloorSurfaces=[];
 const playfieldProjection=d.measureLuminance?{inverseProjection:r.camera.projectionMatrixInverse.toArray(),world:r.camera.matrixWorld.toArray(),boundary:g.geometry.boundary??[{x:0,y:0},{x:g.geometry.bounds.width,y:0},{x:g.geometry.bounds.width,y:g.geometry.bounds.height},{x:0,y:g.geometry.bounds.height}]}:null;
 if(d.measureLuminance){
  const {width,height}=g.geometry.bounds,canvas=r.canvas,point=r.screenPoint;
  for(let y=height/140;y<height;y+=height/70)for(let x=width/140;x<width;x+=width/70){
   if(!d.canStand(x,y,12))continue;
   point.set(x/32,.04,y/32).project(r.camera);
   const px=(point.x+1)/2,py=(1-point.y)/2;
   const sample=[Math.round(px*canvas.clientWidth),Math.round(py*canvas.clientHeight)],inDeck=px>.15&&px<.85&&py>.2&&py<.8,inHero=px>0&&px<1&&py>0&&py<1&&Math.hypot(x-g.player.x,y-g.player.y)<=96;
   if(inDeck)playfieldSamples.push(sample);if(inHero)marineLocalSamples.push(sample);
   // Keep occluding machine roofs/walls out of the floor statistic. Capture-only ray query.
   if(inDeck||inHero){
    r.raycaster.setFromCamera(point,r.camera);const surface=r.raycaster.intersectObject(r.world,true).find(hit=>hit.object.visible);
    if(surface){
     const materialIndex=surface.face?.materialIndex??0,material=Array.isArray(surface.object.material)?surface.object.material[materialIndex]:surface.object.material;
     const isFloor=surface.point.y<.085;
     // Reuse exactly the existing classification hit; no extra rays or altered
     // sample membership. Keep roofs too so the actual top surface is auditable.
     visibleFloorSurfaces.push({sample,world:{x:surface.point.x,y:surface.point.y,z:surface.point.z},materialIndex,materialName:material?.name??null,meshName:surface.object.name??'',inDeck,inHero,isFloor});
     if(isFloor){if(inDeck)visibleFloorSamples.push(sample);if(inHero)visibleHeroFloorSamples.push(sample);}
    }
   }
  }
 }
 const layout=[...document.querySelectorAll('.panel, .title-screen, .title-drawer, #pause-tabpanel, .rig-panel > .ability-preview, .deck-map')].filter(node=>node.getClientRects().length).map(node=>{
  const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
  const normal=[...node.children].filter(child=>{const s=getComputedStyle(child);return !child.hidden&&s.position!=='absolute'&&s.position!=='fixed';});
  const contentBottom=normal.reduce((bottom,child)=>Math.max(bottom,child.getBoundingClientRect().bottom),rect.top);
  const contentRight=normal.reduce((right,child)=>Math.max(right,child.getBoundingClientRect().right),rect.left);
  return {selector:node.id?`#${node.id}`:'.'+[...node.classList].join('.'),left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:node.clientWidth,height:node.clientHeight,scrollWidth:node.scrollWidth,scrollHeight:node.scrollHeight,overflowX:node.scrollWidth>node.clientWidth+2&&contentRight>rect.right+2,overflowY:node.scrollHeight>node.clientHeight+2&&contentBottom>rect.bottom+2,outsideViewport:rect.left < -2||rect.top < -2||rect.right > innerWidth+2||rect.bottom > innerHeight+2,overflow:style.overflow};
 });
 const map={nodes:document.querySelectorAll('[data-node-id]').length,edges:document.querySelectorAll('[data-edge]').length,current:document.querySelectorAll('[data-map-state=current]').length,choices:document.querySelectorAll('[data-inspect-route]').length,confirmation:document.querySelector('[data-route]')?.getAttribute('data-route')??null,expectedNodes:g.expedition.run.version===3?20:g.expedition.run.version===2?18:9};
 const queenBounds={left:0,right:0,top:0,bottom:0};const queenBody=g.boss.snapshot.active&&r.actorScreenBounds(-1,g.boss.snapshot.x,g.boss.snapshot.y,92,queenBounds)?queenBounds:null;
 const queenProjected=g.boss.snapshot.active?(()=>{const p=r.player.root.position.clone().set(g.boss.snapshot.x/32,(r.queen?.height??2)*.5,g.boss.snapshot.y/32).project(r.camera);return{x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};})():null;
 const g6FramingProof=r.hudInsets?{insets:{...r.hudInsets},viewport:{width:r.viewportWidth,height:r.viewportHeight},framing:r.combatFramingDiagnostics??null,marineBounds,contacts:enemies.map(e=>{
  const point=r.camera.position.clone(),model=r.actors?.get(e.id),height=model?.height??2;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const ix of [-1,1])for(const iz of [-1,1])for(const iy of [0,1]){point.set((e.x+ix*e.radius)/32,iy*height,(e.y+iz*e.radius)/32).project(r.camera);const x=(point.x+1)*.5*r.viewportWidth,y=(1-point.y)*.5*r.viewportHeight;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  const dx=e.x-g.player.x,dy=e.y-g.player.y,distance=Math.hypot(dx,dy),aim=(dx*Math.cos(g.player.angle)+dy*Math.sin(g.player.angle))/Math.max(1,distance);
  return {x:e.x,y:e.y,id:e.id,type:e.type,meleePhase:e.meleePhase,windupMs:e.windupMs,chargeMs:e.chargeMs,pendingAttack:!!e.pendingAttack,distance,aim,visible:r.visible(e.x,e.y),bounds:{left,right,top,bottom},insideUsable:left>=r.hudInsets.left&&right<=r.viewportWidth-r.hudInsets.right&&top>=r.hudInsets.top&&bottom<=r.viewportHeight-r.hudInsets.bottom};
 })}:null;
 const dressing=r.world?.getObjectByName('g2-world-dressing')?.userData;
 const warningProof=dressing?.storyDisplays?{text:dressing.displayText,clearance:dressing.warningClearance,supports:dressing.warningSupports,faded:dressing.warningVisibility?.faded,opacity:dressing.warningVisibility?.material?.opacity,structureOpacity:dressing.warningVisibility?.structure?.opacity,fadedParts:dressing.warningVisibility?.fadedParts,totalParts:dressing.warningVisibility?.totalParts,structureFaded:dressing.warningVisibility?.structureFaded,panels:dressing.storyDisplays.map(panel=>({mount:panel.mount,corners:panel.corners.map(c=>r.camera.position.clone().fromArray(c).project(r.camera).toArray())}))}:null;
 let interimMeshes=0;
 r.scene.getObjectByName('interim-ability-visuals')?.traverseVisible(node=>{
  if(node.isMesh&&(node.count===undefined||node.count>0))interimMeshes++;
 });
 return {renderPrograms:r.renderer.info.programs?.length??0,e9InteriorProof:r.world?.getObjectByName('e9-room-interiors')?.userData.interior??null,warningProof,l8ArenaCalmProof:d.l8ArenaCalmProof??null,l8PointerProof:d.l8PointerProof??null,l8FixtureProof:d.l8FixtureProof??null,queenBounds:queenBody,roomFraming:r.roomCombatFraming?{...r.roomCombatFraming.diagnostics}:null,e6KitProof:r.world?.getObjectByName('e6-room-kits')?.userData??null,queenProjected,e7LandmarkProof:d.e7LandmarkProof??null,i9PriorityPair:d.i9PriorityPair??null,g5Proof:d.g5Proof??null,g6ConstructionProof:dressing?{environment:dressing.constructionLanguage,parts:dressing.constructionParts,triangles:dressing.constructionTriangles,consumptionForms:dressing.consumptionForms??[],skinWinding:dressing.consumptionSkinWinding??[],lightFixtures:dressing.lightFixtures??[],partlyBuriedHumanFixture:dressing.partlyBuriedHumanFixture??null}:null,g6FramingProof,i8FamilyProof:d.i8FamilyProof??null,i8CorpseProof:d.i8CorpseProof??null,geometryCoverageProof:d.geometryCoverageProof??null,voidContourProof:d.voidContourProof??null,inkPreparationProof:d.inkPreparationProof??null,g4FootprintProof:d.g4FootprintProof??null,g4DangerProof:d.g4DangerProof??null,preparation:r.preparationDiagnostics??null,staticBatching:r.world?.userData.staticBatching??null,i4Proof:d.i4Proof?{...d.i4Proof,pending:g.pending.length,active:g.enemies.activeCount}:null,championProof:d.championProof??null,pickupProof:d.pickupProof??null,queenPhase:g.boss.snapshot.phase,interimMeshes,drawErrors:d.drawErrors??[],settingsProof:d.settingsProof??null,marineBounds,hudOverlaps,kitingProof:d.kitingProof??null,shaderCompilations:d.shaderCompilations??null,recoveryProof:d.recoveryProof??null,lighting:r.lighting?.fixtures?.map(l=>({x:l.position.x,y:l.position.y,z:l.position.z,energy:l.intensity,color:l.color.getHex(),visible:l.visible,poolStyle:l.userData.poolStyle,poolAngle:l.userData.poolAngle,poolWidth:l.userData.poolWidth,poolDepth:l.userData.poolDepth,fixtureGain:l.userData.fixtureGain,humanFailed:l.userData.humanFailed})),poolLights:r.lighting?.pool?.lights?.filter(l=>l.visible).length,playfieldSamples,marineLocalSamples,visibleFloorSamples,visibleHeroFloorSamples,visibleFloorSurfaces,playfieldProjection,abilities:g.abilities.snapshot,stats:g.stats,recentEffects:d.events.filter(e=>g.elapsed-e.at<.25),state:g.status,uiState:document.body.dataset.state,phase:g.expedition.run.phase,templateId:g.node.templateId,elapsed:g.elapsed,player:{x:g.player.x,y:g.player.y,visible:r.visible(g.player.x,g.player.y)},enemies:enemies.length,visibleEnemies:visible.length,bullets:g.bullets.length,playerBullets:g.bullets.filter(b=>b.kind==='player').length,muzzle:r.muzzle?.intensity??0,boss:g.boss.snapshot.active,statuses:visible.map(e=>({id:e.id,...g.boonStatuses(e.id)})),performance:window.__containmentPerformance,canvas:{colors:new Set(xs).size,litSamples:xs.filter(c=>c!=='0,0,0').length,contextLost:gl.isContextLost(),error:gl.getError()},hud:!document.querySelector('#hud').hidden,overlay:document.querySelector('#overlay').textContent.trim(),bossHud:!document.querySelector('#boss-hud').hidden,ui:{layout,map,damageReceipts:[...document.querySelectorAll('.combat-float[data-kind=damage]:not([hidden])')].map(n=>({text:n.textContent,source:n.dataset.source,element:n.dataset.element,token:n.dataset.damageToken,color:getComputedStyle(n).color})),rightColumnArea:['#status-hud','#radar-hud'].reduce((area,selector)=>{const n=document.querySelector(selector);if(!n||n.hidden)return area;const box=n.getBoundingClientRect();return area+box.width*box.height;},0),radarOpacity:getComputedStyle(document.querySelector('#radar-hud')).opacity,presentation:document.querySelector('#presentation-beat')?.textContent??'',toasts:[...document.querySelectorAll('.hud-toast:not([hidden])')].map(n=>n.textContent),abilitySlots:[...document.querySelectorAll('[data-ability]')].map(n=>({slot:n.dataset.ability,state:n.dataset.state,title:n.querySelector('.ability-title')?.textContent,value:n.querySelector('.ability-value')?.textContent,icon:!!n.querySelector('svg')})),damageNumbers:[...document.querySelectorAll('.combat-float[data-kind=damage]:not([hidden])')].map(n=>n.textContent),threatMarkers:[...document.querySelectorAll('.threat-marker:not([hidden])')].map(node=>{const box=node.getBoundingClientRect();return{enemyId:Number(node.dataset.enemyId),enemyIds:(node.dataset.enemyIds??node.dataset.enemyId??'').split(',').filter(Boolean).map(Number),kind:node.dataset.kind,attacking:node.dataset.attacking==='true',approaching:node.dataset.approaching==='true',opacity:Number(getComputedStyle(node).opacity),bounds:{left:box.left,top:box.top,right:box.right,bottom:box.bottom}};}),threats:document.querySelectorAll('.threat-marker:not([hidden])').length}};


}

// Explicit expanded views preserve outgoing/build evidence behind the new native disclosure.
for (const [baseId,id] of [['results-fixture','x3-results-statistics'],['complete-fixture','x3-completion-statistics']]) {
 const base=SCENARIOS.find(scenario=>scenario.id===baseId);
 SCENARIOS.push({...base,id,required:['.result-stats','.debrief-build'],setup:new Function(`return (async()=>{await (${base.setup.toString()})();for(let frame=0;frame<900&&!document.querySelector('.result-details');frame++)await new Promise(requestAnimationFrame);const details=document.querySelector('.result-details');if(!details)throw Error('Results disclosure missing');details.open=true;window.__containmentDebug.refresh();})();`)});
}

// I7 integration: actual boss deployables, champion statuses and pickup/zone overlap.
for(const rig of ['breacher','cryo','arc']){
 const exposed=SCENARIOS.find(s=>s.id==='g2-queen-exposed');
 const setup=exposed.setup.toString().replace("{version:2}",`{version:2,rig:'${rig}'}`);
 SCENARIOS.push({...exposed,id:`i7-boss-${rig}`,setup:new Function(`return (async()=>{
  await (${setup})();const d=window.__containmentDebug,g=d.game,p=g.player;
  let accepted=false;placement:for(const range of [100,140,180])for(const turn of [0,.4,-.4,.8,-.8]){
   const angle=p.angle+turn,x=p.x+Math.cos(angle)*range,y=p.y+Math.sin(angle)*range;
   if(!d.canStand(x,y,24))continue;g.setAimPoint({x,y});if(g.useAbility('power')){accepted=true;break placement;}
  }
  if(!accepted)throw Error('I7 boss power placement denied');d.step(g.abilities.snapshot.slots.power.castRemainingMs+30);
  if(!g.abilities.snapshot.deployables.length)throw Error('I7 boss deployable missing');d.refresh();
 })();`)});
}
{
 const champions=SCENARIOS.find(s=>s.id==='g2-champions');
 SCENARIOS.push({...champions,id:'i7-champions-effects',setup:new Function(`return (async()=>{
  await (${champions.setup.toString()})();const d=window.__containmentDebug,g=d.game;
  d.grantBoons(['incendiary','caustic-rounds','arc-filament']);d.setInput({fire:true});
  if(!g.useAbility('tactical'))throw Error('Champion ability effect denied');d.step(g.abilities.snapshot.slots.tactical.castRemainingMs+30);d.refresh();
 })();`)});
 const kit=SCENARIOS.find(s=>s.id==='v2-full-pyro-awakening-bay');
 SCENARIOS.push({...kit,id:'i7-pickups-zones',setup:new Function(`return (async()=>{
  await (${kit.setup.toString()})(${JSON.stringify(kit.setupArgument)});const d=window.__containmentDebug,g=d.game,p=g.player;
  let placed=0;for(const [i,kind]of ['credits','health','armor','ammo','grenade'].entries())for(const side of [1,-1]){
   const x=p.x+65+i*22,y=p.y+side*65;if(d.canStand(x,y)&&g.pickups.spawn(kind,20,x,y).spawned){placed++;break;}
  }
  if(placed!==5)throw Error('I7 pickup overlap placement incomplete');d.refresh();
 })();`)});
}


// U4 intentional inspection and critical-objective proof use real native input.
SCENARIOS.push({id:'u4-critical-objective',state:'playing',room:'containment-annulus',required:['#objective-critical','#radar-hud'],setup:async()=>{
 const d=window.__containmentDebug;await d.gotoRoom('containment-annulus',{rig:'arc'});d.invulnerable(true);d.uiFixture({preferences:{combatText:true,radar:true}});d.step(4500);d.refresh();
}});
SCENARIOS.push({id:'u4-ability-inspect',state:'playing',room:'awakening-bay',nativeFocus:'[data-ability=tactical]',nativeHold:['Alt'],required:['#ability-rules-tactical'],setup:async()=>{
 const d=window.__containmentDebug;await d.gotoRoom('awakening-bay',{rig:'arc'});d.invulnerable(true);d.step(4500);
 // A legal settled inspection mark leaves the deliberate tooltip clear of the marine at720p.
 const g=d.game,b=g.geometry.bounds,points=[];
 for(let y=b.y+40;y<b.y+220;y+=16)for(let x=b.x+60;x<b.x+b.width-60;x+=24)if(d.canStand(x,y,g.player.radius))points.push({x,y,distance:Math.abs(x-g.player.x)});
 points.sort((a,b)=>a.y-b.y||a.distance-b.distance);if(!points.length)throw Error('No legal desktop inspection mark');
 Object.assign(g.player,{x:points[0].x,y:points[0].y,vx:0,vy:0});d.step(900);d.refresh();
}});
const u4Draft=SCENARIOS.find(s=>s.id==='augment-draft');
SCENARIOS.push({...u4Draft,id:'u4-boon-inspect',nativeFocus:'[data-mutation=spreading-nova], [data-mutation=twin-glacier]',nativeHold:['Alt'],required:['.boon-inspect-detail:visible']});
SCENARIOS.push({...SCENARIOS.find(s=>s.id==='complete-fixture'),id:'u4-ending-reduced-motion',reducedMotion:true});
SCENARIOS.push({
  ...SCENARIOS.find(s=>s.id==='complete-fixture'),
  id:'ui26-ending-statistics',
  nativeKeys:[['Tab',0],['Space',0]],
});
const u4Fire=SCENARIOS.find(s=>s.id==='v2-flashfire');
SCENARIOS.push({...u4Fire,id:'u4-burn-ticks',burst:false,required:['.combat-float[data-source=status][data-damage-token=pyro]:not([hidden])'],setup:new Function(`return (async()=>{
 await (${u4Fire.setup.toString()})(${JSON.stringify(u4Fire.setupArgument)});
 window.__containmentDebug.step(600);window.__containmentDebug.refresh();
})();`)});

// Native camera projection proof: place one legal contact beneath the actual radar.
SCENARIOS.push({id:'u4-radar-fade',state:'playing',required:['#radar-hud[data-obscures-threat=true]'],setup:async()=>{
 const d=window.__containmentDebug;
 for(const room of ['awakening-bay','armory','containment-annulus']){
  await d.gotoRoom(room,{rig:'arc'});d.invulnerable(true);d.game.enemies.reset();
  d.uiFixture({preferences:{combatText:true,radar:true}});d.refresh();
  const box=document.getElementById('radar-hud').getBoundingClientRect();
  const point=d.renderer.camera.position.clone();
  for(let y=box.top+16;y<box.bottom-8;y+=12)for(let x=box.left+16;x<box.right-8;x+=12){
   const floor=d.renderer.pointer(x,y+32);if(!floor||!d.canStand(floor.x,floor.y,28))continue;
   point.set(floor.x/32,.8,floor.y/32).project(d.renderer.camera);
   const sx=(point.x+1)*innerWidth/2,sy=(1-point.y)*innerHeight/2;
   if(sx<box.left+8||sx>box.right-8||sy<box.top+8||sy>box.bottom-8)continue;
   if(!d.spawn('brute',floor.x,floor.y))continue;
   d.step(300);d.refresh();
   if(document.getElementById('radar-hud').dataset.obscuresThreat==='true')return;
   d.game.enemies.reset();
  }
 }
 throw Error('No legal native contact beneath radar');
}});
// V4 adds matched friendly-yield overlaps without changing any existing scenario.
import { registerV4Scenarios } from './v4-scenarios.mjs';
registerV4Scenarios(SCENARIOS);
SCENARIOS.push({id:'g3-prop-motion',rooms:true,state:'playing',burst:true,setup:async room=>{const d=window.__containmentDebug;await d.gotoRoom(room);d.invulnerable(true);d.measureLuminance=true;d.game.enemies.reset();d.setInput({x:.35,y:0,fire:false,angle:0,autoAim:false});d.refresh();}});

SCENARIOS.push({id:'g3-ink-switches',room:'awakening-bay',state:'playing',auditGraphics:true,setup:async()=>{
 const d=window.__containmentDebug,r=d.renderer;await d.gotoRoom('awakening-bay');d.invulnerable(true);r.setQuality('low');await d.prepare();
 const gl=r.renderer.getContext(),original=gl.createProgram;d.inkPreparationProof=[];
 for(const inkOutlines of ['off','silhouette','off','full']){
  r.setGraphicsOptions({inkOutlines});const held=r.roomLoading;if(!held)throw Error('Low ink topology transition did not hold readiness');await d.prepare();
  let compiled=0;gl.createProgram=function(){compiled++;return original.call(gl);};try{d.step(100);}finally{gl.createProgram=original;}
  if(compiled)throw Error('Prepared Low ink transition compiled '+compiled+' combat programs');
  d.inkPreparationProof.push({inkOutlines,held,compiled,postResources:!!r.post.resources});
 }
 r.setGraphicsOptions({inkOutlines:'silhouette'});await d.prepare();d.refresh();
}});

// One-shot capture proof; readbacks are test-only, outside the application frame.
SCENARIOS.push({id:'g3-void-contours',room:'awakening-bay',state:'playing',auditGraphics:true,setup:async()=>{
 const d=window.__containmentDebug,r=d.renderer;await d.gotoRoom('awakening-bay');d.invulnerable(true);d.game.enemies.reset();
 r.setGraphicsOptions({inkOutlines:'off',adaptiveResolution:false,bloom:false,ambientOcclusion:false,lensEffects:false,distortion:false,atmosphere:false});await d.prepare();
 const previous=r.scene.onBeforeRender;r.scene.onBeforeRender=function(...args){previous.apply(this,args);this.traverse(o=>{if(!o.isMesh)return;let marine=false;for(let p=o;p;p=p.parent)if(p===r.player.root)marine=true;if(!marine&&o.name!=='motivated-practical-bounce')o.visible=false;});};d.refresh();
 const gl=r.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,before=new Uint8Array(w*h*4),after=new Uint8Array(w*h*4),ids=new Uint8Array(w*h*4),create=gl.createProgram;
 let compiled=0;gl.createProgram=function(){compiled++;return create.call(gl);};
 try{
  d.refresh();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,before);
  r.setGraphicsOptions({inkOutlines:'silhouette'});d.refresh();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,after);
  r.renderer.readRenderTargetPixels(r.post.resources.scene,0,0,w,h,ids,undefined,1);
 }finally{gl.createProgram=create;}
 let actorPixels=0,darkenedActorPixels=0,backgroundPixels=0;for(let i=0;i<ids.length;i+=4){if(ids[i+3]%8>=3&&ids[i+3]%8<=6){actorPixels++;if(before[i]+before[i+1]+before[i+2]-after[i]-after[i+1]-after[i+2]>15)darkenedActorPixels++;}else if(ids[i+2]===0&&ids[i+3]===0)backgroundPixels++;}
 d.voidContourProof={width:w,height:h,actorPixels,darkenedActorPixels,backgroundPixels,compiled};
 if(compiled||actorPixels<100||darkenedActorPixels<30||backgroundPixels<w*h*.5)throw Error('Void contour proof failed '+JSON.stringify(d.voidContourProof));
 if(gl.getError()!==gl.NO_ERROR)throw Error('Void contour proof WebGL readback error');
}});

SCENARIOS.push({id:'g3-geometry-coverage',room:'awakening-bay',state:'playing',auditGraphics:true,setup:async()=>{
 const d=window.__containmentDebug,r=d.renderer;await d.gotoRoom('awakening-bay');r.setGraphicsOptions({adaptiveResolution:false});await d.prepare();d.refresh();
 const target=r.post.resources.scene,data=new Uint8Array(target.width*target.height*4);r.renderer.readRenderTargetPixels(target,0,0,target.width,target.height,data,undefined,1);
 const counts={};for(let i=0;i<data.length;i+=4)counts[data[i+3]%8]=(counts[data[i+3]%8]??0)+1;
 d.geometryCoverageProof={pixels:target.width*target.height,classes:counts};
 if((counts[1]??0)<target.width*target.height*.1||(counts[2]??0)<1000||(counts[3]??0)<100)throw Error('Geometry coverage proof failed '+JSON.stringify(d.geometryCoverageProof));
}});

import {registerI8Scenarios} from './i8-scenarios.mjs';
registerI8Scenarios(SCENARIOS);

// U5 recovery receipts stage resources only; purchases still use native actions.
SCENARIOS.push({...SCENARIOS.find(s=>s.id==='shop'),id:'u5-shop-recovery',setup:async()=>{
 const d=window.__containmentDebug;await d.gotoRoom('communal-atrium',{phase:'reward'});
 const r=d.game.combat.getRunResources();d.game.combat.restoreRunResources({...r,health:62,armor:60,credits:180});d.refresh();
}});
import {registerV5Scenarios} from './v5-scenarios.mjs';
registerV5Scenarios(SCENARIOS);
import {registerG5Scenarios} from './g5-scenarios.mjs';
registerG5Scenarios(SCENARIOS);
import {registerG6Scenarios} from './g6-scenarios.mjs';
registerG6Scenarios(SCENARIOS,stageGraphicsKiting,L8_CAPTURE_ARENAS);
import {registerI9Scenarios} from './i9-scenarios.mjs';
registerI9Scenarios(SCENARIOS);

SCENARIOS.push(...U7_SCENARIOS);
import { registerV6Scenarios } from './v6-scenarios.mjs';
registerV6Scenarios(SCENARIOS);
import {registerC6Scenarios} from './c6-scenarios.mjs';
registerC6Scenarios(SCENARIOS);
import {registerI10Scenarios} from './i10-scenarios.mjs';
registerI10Scenarios(SCENARIOS);
import {registerV7Scenarios} from './v7-scenarios.mjs';
registerV7Scenarios(SCENARIOS);
import {registerV7ExplosionScenarios} from './v7-explosion-scenarios.mjs';
registerV7ExplosionScenarios(SCENARIOS);
import {registerV7PlacementScenarios} from './v7-placement-scenarios.mjs';
registerV7PlacementScenarios(SCENARIOS);

import {registerV7ExplosionMaterialScenarios} from './v7-explosion-scenarios.mjs';
registerV7ExplosionMaterialScenarios(SCENARIOS);
import {registerK7Scenarios} from './k7-scenarios.mjs';
registerK7Scenarios(SCENARIOS);
import {registerE7Scenarios} from './e7-scenarios.mjs';
registerE7Scenarios(SCENARIOS);
import {registerI11Scenarios} from './i11-scenarios.mjs';
registerI11Scenarios(SCENARIOS);

SCENARIOS.push(...U9_SCENARIOS);

// K10 reuses the ordinary room/combat fixtures, changing only the selected native rig.
for (const rig of ['breacher', 'cryo', 'pyro', 'arc']) {
 for (const mood of ['calm', 'heavy']) {
  const base = SCENARIOS.find(scenario => scenario.id === `combat-${mood}`);
  SCENARIOS.push({...base, id: `k10-${mood}-${rig}`, setup: new Function('room', `return (async () => {
   const d = window.__containmentDebug;
   await d.gotoRoom(room, {rig: '${rig}'});
   ${mood === 'calm' ? 'd.invulnerable(true);d.measureLuminance=true;d.refresh();' : ''}
  })();`)});
 }
}
import {registerScale17Scenarios,registerM10Scenarios,registerC10Scenarios} from './m10-scenarios.mjs';
registerM10Scenarios(SCENARIOS);
registerC10Scenarios(SCENARIOS);

import {registerK11Scenarios} from './k11-scenarios.mjs';
registerK11Scenarios(SCENARIOS);

import {registerFeel12WeaponScenarios} from './feel12-weapon-scenarios.mjs';
registerFeel12WeaponScenarios(SCENARIOS);
import {registerT12Scenarios} from './t12-scenarios.mjs';
registerT12Scenarios(SCENARIOS);

// PERF13: identical close-up staging; only presentation LOD differs.
for(const family of ['crawler','stalker','spitter','brute','carrier']){const base=SCENARIOS.find(s=>s.id===`i11b-calm-${family}-base`);for(const mode of ['full','low'])SCENARIOS.push({...base,id:`perf13-near-${family}-${mode}`,setup:new Function('room',`return(async()=>{await (${base.setup.toString()})(room);window.__containmentDebug.studyActorLOD?.('${mode}');window.__containmentDebug.refresh();})();`)});}
for(const tier of ['high','low']){const base=SCENARIOS.find(s=>s.id==='k10-calm-breacher');SCENARIOS.push({...base,id:`perf13-growth-${tier}`,setup:new Function('room',`return(async()=>{await (${base.setup.toString()})(room);const d=window.__containmentDebug;d.renderer.setQuality('${tier}');await d.prepare();d.refresh();})();`)});}

import {COMM13_SCENARIOS} from './comm13-scenarios.mjs';
SCENARIOS.push(...COMM13_SCENARIOS);

const comm13Crowd = SCENARIOS.find(scenario => scenario.id === 'm10-melee-crowd');
SCENARIOS.push({
  ...comm13Crowd,
  id: 'comm13-crowd',
  setup: new Function(`return (${comm13Crowd.setup.toString().replace(
    'd.spawn(families[i],p.x,p.y,false)',
    "g.enemies.spawn(families[i],p.x,p.y,false,{beat:0,role:i===13?'brood':i<3?'screen':undefined,priority:i===13,controlResistant:i===13}).enemy?.id"
  )})();`),
});

import {registerValue14Scenarios} from './value14-scenarios.mjs';
registerValue14Scenarios(SCENARIOS);
registerScale17Scenarios(SCENARIOS);

import {propScenarios} from '../../tools/assets/props14/scenarios.mjs';
SCENARIOS.push(...propScenarios);
SCENARIOS.push(...ART14_SCENARIOS);

const play25Crowd=SCENARIOS.find(scenario=>scenario.id==='value14-crowd-swarm-junction');
SCENARIOS.push({...play25Crowd,id:'play25-ordered-crowd',burst:false,frameCount:1,setup:new Function(`
 return (async()=>{
  await (${play25Crowd.setup.toString()})();
  const d=window.__containmentDebug;
  let best={step:0,count:0};
  for(let step=0;step<600;step++){
   const attackers=d.game.enemies.snapshot.enemies.filter(enemy=>enemy.meleeOrder);
   if(attackers.length>best.count)best={step,count:attackers.length};
   if(best.count>=3)break;
   d.step(1000/60);
  }
  await (${play25Crowd.setup.toString()})();
  for(let step=0;step<best.step;step++)d.step(1000/60);
  d.g5Proof={attackers:d.game.enemies.snapshot.enemies.filter(enemy=>enemy.meleeOrder).map(enemy=>({
   id:enemy.id,order:enemy.meleeOrder,remainingMs:enemy.meleeRemainingMs
  }))};
  d.refresh();
 })();
`)});
SCENARIOS.push({id:'play25-brute-scale',state:'playing',room:'armory',setup:async()=>{
 const d=window.__containmentDebug;
 await d.gotoRoom('armory',{rig:'arc',runStructure:true});
 const g=d.game,p=g.player;
 g.enemies.reset();
 for(const angle of [0,.4,-.4,1,-1,Math.PI]){
  const x=p.x+Math.cos(angle)*115,y=p.y+Math.sin(angle)*115;
  if(!d.canStand(x,y,43)||!d.botShotClear(x,y))continue;
  const brute=g.enemies.spawn('brute',x,y);
  if(brute.spawned){g.enemies.stagger(brute.enemy.id,2500);break;}
 }
 d.refresh();
}});
for(const index of [0,1])SCENARIOS.push({
 id:`play25-route-${index}`,state:'playing',room:'overload-floor',setupArgument:index,setup:async index=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('overload-floor',{rig:'arc',runStructure:true});
  const g=d.game,director=g.director,beat=director.plan.beats.findIndex(b=>b.grammar==='siege');
  director.beatIndex=beat;director.dispatched=director.plan.beats[beat].start;
  g.siegeBeat=beat;g.siegeRemainingMs=4000;
  const route=g.relayApproaches[index],point=route?.at(-2),bank=route?.at(-1);
  if(point&&bank)Object.assign(g.player,index===0?point:{x:(point.x+bank.x)/2,y:(point.y+bank.y)/2});
  d.invulnerable(true);d.step(470);
  d.g5Proof={approaches:g.relayRoutes,bank:g.relayBank};
  d.refresh();
 }
});

SCENARIOS.push(
 ...['exposed','feint'].map(kind => ({
  id:`play26-${kind}`,state:'playing',room:'swarm-junction',setupArgument:kind,
  setup:async kind=>{
   const d=window.__containmentDebug,g=d.game;
   await d.gotoRoom('swarm-junction',{rig:'cryo',runStructure:true});
   g.enemies.reset();
   d.invulnerable(true);
   const crowd=kind==='feint';
   for(let i=0;i<12;i++){
    const angle=i*Math.PI/6,x=g.player.x+Math.cos(angle)*105,y=g.player.y+Math.sin(angle)*105;
    if(d.canStand(x,y,28)&&d.clearShot(x,y,g.player)){
     const id=d.spawn(crowd?['crawler','stalker','brute'][i%3]:'brute',x,y);
     if(id&&!crowd)break;
    }
   }
   for(let i=0;i<300;i++){
    d.step(33);
    if(g.enemies.snapshot.enemies.some(enemy=>d.renderer.visible(enemy.x,enemy.y)&&
     (crowd?enemy.feintProgress!==undefined:enemy.exposedMs>0)))break;
   }
   d.refresh();
  },
 })),
 {id:'play26-final-fork',state:'playing',room:'overload-floor',setup:async()=>{
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('overload-floor',{rig:'arc',runStructure:true});
  const director=g.director,index=director.plan.beats.findIndex(beat=>beat.grammar==='siege');
  director.beatIndex=index;director.dispatched=director.plan.beats[index].start;
  Object.assign(g.player,g.siegePoint);
  d.step(33);
  const cover=g.relayCoverPreview;
  if(cover){
   for(let i=0;i<90;i++){
    const shot=g.bullets.find(bullet=>bullet.preview);
    if(!shot||Math.hypot(shot.x-cover.x,shot.y-cover.y)<18)break;
    d.step(33);
   }
  }
  d.refresh();
 }},
 ...['crossing-volley','covered-bank'].map(kind=>({id:`play27-${kind}`,state:'playing',room:'overload-floor',setupArgument:kind,setup:async kind=>{
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('overload-floor',{rig:'arc',runStructure:true});
  const director=g.director,index=director.plan.beats.findIndex(beat=>beat.grammar==='siege');
  director.beatIndex=index;director.dispatched=director.plan.beats[index].start;
  Object.assign(g.player,g.siegePoint);
  d.step(33);
  g.siegeRemainingMs=4000;
  if(kind==='covered-bank')Object.assign(g.player,g.siege.farBank);
  d.step(230);
  d.refresh();
 }})),
 {id:'play26-death-card',state:'dead',required:['.fatal-source','.last-exchange'],setup:async()=>{
  await window.__containmentDebug.stageDeathExchange({kind:'spitter',room:'relay-racks',bruteLoss:true});
 }},
);

SCENARIOS.push(...['stalker','spitter','crawler','charge','pool'].map(kind=>({
 id:`ui31-fatal-${kind}`,diagnosticOnly:true,state:'dead',setupArgument:kind,
 nativeKeys:[['Tab',0],['Shift+Tab',0]],required:['#retry-rig','.last-exchange'],
 setup:async kind=>{
  await window.__containmentDebug.stageDeathExchange({kind,
   room:kind==='stalker'?'manual-control-chamber':'relay-racks',bruteLoss:kind==='crawler'});
 },
})));

SCENARIOS.push(...['railbreaker','overload'].map(ability=>({
 id:`ui32-${ability}`,diagnosticOnly:true,state:'playing',room:'crew-checkpoint',setupArgument:ability,
 setup:async ability=>{
  const d=window.__containmentDebug,g=d.game;
  const rail=ability==='railbreaker',rig=rail?'breacher':'arc',slot=rail?'overdrive':'tactical';
  await d.gotoRoom('crew-checkpoint',{rig});
  d.invulnerable(true);
  g.skipStory();g.enemies.reset();
  const origin=g.player;
  const formation=Array.from({length:64},(_,i)=>{
   const angle=i*Math.PI/32;
   const positions=[126,216,306].map(distance=>({
    x:origin.x+Math.cos(angle)*distance,y:origin.y+Math.sin(angle)*distance,
   }));
   return {angle,positions};
  }).find(({positions})=>positions.every(p=>d.canStand(p.x,p.y,33)&&d.clearShot(p.x,p.y)&&d.renderer.visible(p.x,p.y)));
  if(!formation)throw Error('No clear three-target line for the ability capture');
  for(const point of formation.positions){
   const id=d.spawn('brute',point.x,point.y);
   if(id)g.enemies.setSlow(id,.05);
  }
  g.player.angle=formation.angle;
  d.setInput({x:0,y:0,fire:false,angle:formation.angle,autoAim:false});
  g.setAimPoint(formation.positions[0]);
  if(rail)d.fillOverdrive();
  if(!g.useAbility(slot))throw Error('Ability unavailable in staged fight');
  d.step(g.abilities.snapshot.slots[slot].castRemainingMs+110);
  d.refresh();
 },
})));

SCENARIOS.push({
 id:'ui32-unrecorded-spitter',diagnosticOnly:true,state:'dead',
 setup:async()=>{
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('awakening-bay',{rig:'cryo'});
  g.combat.restoreRunResources({...g.combat.getRunResources(),health:1,armor:0});
  g.hurt(90,undefined,{source:'enemy-projectile',enemyFamily:'spitter'});
  d.refresh();
 },
});

SCENARIOS.push({
 id:'ui32-dense-pyro',diagnosticOnly:true,state:'playing',room:'crew-checkpoint',
 setup:async()=>{
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('crew-checkpoint',{rig:'pyro'});
  d.invulnerable(true);g.skipStory();g.enemies.reset();
  const origin=g.player;
  const formation=Array.from({length:48},(_,i)=>{
   const angle=i*Math.PI/24;
   const positions=[[105,-.63],[105,-.14],[105,.35],[165,-.63],[165,-.25],[165,.16],[165,.56]]
    .map(([distance,offset])=>({x:origin.x+Math.cos(angle+offset)*distance,y:origin.y+Math.sin(angle+offset)*distance}))
    .filter(p=>d.canStand(p.x,p.y,24)&&d.clearShot(p.x,p.y)&&d.renderer.visible(p.x,p.y));
   return {angle,positions};
  }).sort((a,b)=>b.positions.length-a.positions.length)[0];
  for(const [index,point] of formation.positions.entries()){
   const id=d.spawn(index%2?'crawler':'carrier',point.x,point.y);
   if(id)g.enemies.setSlow(id,.1);
  }
  g.player.angle=formation.angle;
  d.setInput({x:0,y:0,fire:false,angle:formation.angle,autoAim:false});
  if(!g.useAbility('tactical'))throw Error('Flashfire unavailable in staged fight');
  d.step(230);
  d.refresh();
 },
});

for(const room of ['coolant-plant','swarm-junction']){
 for(const phase of ['committing','held','retreat']){
  SCENARIOS.push({
   id:`play43-${room}-${phase}`,state:'playing',room,diagnosticOnly:true,
   setupArgument:{room,phase},
   setup:async({room,phase})=>{
    const d=window.__containmentDebug,g=d.game;
    await d.gotoRoom(room,{rig:'arc',runStructure:true,seed:1729});
    if(room==='swarm-junction'){
     g.expedition={...g.expedition,run:{...g.expedition.run,guardianRoute:'brood',junctions:{3:'salvage'}}};
     g.enterRoom();
     g.skipStory();
     await d.prepare();
    }
    d.invulnerable(true);
    const featured=g.director.plan.schedule.find(request=>request.guardian);
    const beat=featured&&g.director.plan.beats?.[featured.beat];
    if(!beat)throw Error('No featured guardian in this fixture route');
    // Start at the authored guardian beat, keeping its queued reserve in the plan.
    g.director.beatIndex=featured.beat;
    g.director.dispatched=g.director.plan.schedule.indexOf(featured)+1;
    if(room==='swarm-junction'){
     g.player.x=405;g.player.y=470;
     for(const [x,y] of [[610,468],[595,400],[630,415],[560,470]]){
      if(g.spawn('carrier',x,y,false,'matron',{beat:featured.beat,closeIngress:true,priority:true}))break;
     }
    }else{
     g.encounterEvents([featured]);
     d.step(700);
    }
    const reserve=g.guardianReserve;
    if(!reserve)throw Error(`Featured guardian reserve did not commit (${g.enemies.activeCount} active, ${g.director.featuredGuardianReserve(featured.beat).length} queued)`);
    if(phase!=='committing')g.holdGuardianReserve(reserve.guardian);
    if(phase==='retreat')g.damage(reserve.guardian,100000);
    d.step(phase==='retreat'?480:320);
    d.refresh();
   },
  });
 }
}


const cardHook = 'button.choice-card[data-mutation]';
const mixedKit = {dash:'evade',tactical:'seismic-slam',power:'tesla-pylon',overdrive:'whiteout'};
const cacheScenarios = [
  ['cache-division',{source:'cryo',tier:[1,2]},['[data-tier="1"]','[data-tier="2"]']],
  ['cache-experimental',{source:'arc',tier:3},['[data-tier="3"]']],
  ['cache-crosslink',{source:'cryo',depth:5,kit:{dash:'evade',tactical:'cryo-nova',power:'napalm-charge'},boons:['shattershot','combustion'],cardClass:'crosslink'},['[data-class="crosslink"]']],
  ['cache-singular',{source:'cryo',depth:15,kit:{dash:'frost-trail',tactical:'cryo-nova'},boons:['cryogenic','shattershot','ice-lance'],cardClass:'singular'},['[data-class="singular"]']],
  ['cache-logistics',{source:'logistics'},['[data-class="support"]']],
  ['cache-overclock',{source:'overclock',kit:mixedKit},['[data-class="overclock"]']],
  ['cache-bonus',{source:'cryo',kit:{dash:'evade',tactical:'cryo-nova'},requiresBonus:true},[]],
  ['cache-signal-liaison',{source:'arc',requiresSignal:true,signalSource:'cryo',liaison:'cryo'},[]],
  ['cache-signal',{source:'arc',requiresSignal:true},[]],
  ['reward-wager-pair',{source:'arc',requiresMixedWager:true},[]],
  ['cache-hazard-signal',{source:'arc',requiresHazard:true},[]],
  ['cache-hazard-signal-kinds',{source:'arc',requiresHazard:2},[]],
  ['cache-module-signal',{source:'arc',depth:8,kit:mixedKit,signalSource:'overclock'},[]],
  ['cache-hazard',{source:'cryo',hazard:true},[]],
  ['cache-hazard-signal-six',{source:'arc',requiresHazard:2,hazardKinds:['lockout','swift','misfire'],kit:{dash:'evade',tactical:'cryo-nova'}},[]],
  ['cache-hazard-lockout',{source:'cryo',hazard:'lockout',kit:{dash:'evade',tactical:'cryo-nova'},boons:['shattershot']},[]],
  ['cache-hazard-swift',{source:'cryo',hazard:'swift'},[]],
  ['cache-hazard-misfire',{source:'cryo',hazard:'misfire'},[]],
  ['cache-hazard-jam',{source:'cryo',hazard:'jam'},[]],
  ['cache-hazard-brood',{source:'cryo',kit:{dash:'evade',tactical:'cryo-nova',power:'napalm-charge'},boons:['shattershot','combustion'],hazard:'brood',cardClass:'crosslink'},['[data-class="crosslink"]']],
  ['cache-late-augment',{source:'arc',depth:13,kit:{dash:'evade',tactical:'overload',power:'tesla-pylon',overdrive:'meltdown'},boons:['forked-overload','twin-pylon','meltdown-core'],cardClass:'augment'},['[data-class="augment"]']],
  ['cache-late-move',{source:'cryo',depth:13,kit:{dash:'frost-trail',tactical:'cryo-nova',power:'glacier',overdrive:'whiteout'},boons:['spreading-nova','twin-glacier','shard-harvest'],cardClass:'support'},[':is([data-mutation="impact-thruster"],[data-mutation="blitz-reset"],[data-mutation="gravity-anchor"])']],
  ['cache-return-refit',{source:'cryo',depth:12,kit:{dash:'afterburn',tactical:'overload',power:'tesla-pylon',overdrive:'meltdown'},swapped:['frost-trail','cryo-nova','glacier','whiteout']},['[data-class="core"]']],
  // Twin Pylon protects Tesla from being offered as a swap. Gravity Anchor is
  // a legal dependent to stage because it works with any Power Core.
  ['cache-refit-dependents',{source:'cryo',depth:12,kit:{dash:'afterburn',tactical:'overload',power:'tesla-pylon',overdrive:'meltdown'},boons:['gravity-anchor','aftershock'],offerKey:'ability:glacier'},['[data-mutation="ability:glacier"]:has(.division-swap)']],
];
SCENARIOS.push({...SCENARIOS.find(s=>s.id==='starting-boon'),id:'cache-starting'});
SCENARIOS.push({id:'cache-top-damage',state:'reward',phase:'reward',required:['.room-record .room-credit'],setup:async()=>{
  const d=window.__containmentDebug;
  await d.stageDraft({source:'cryo',depth:5,kit:{dash:'evade',tactical:'seismic-slam'},boons:['crossfire','phase-drain']});
  // Weapons and the Tactical lead; the third place goes to the picked card, and the armor card is named after the damage.
  const roomDamageByCard={weapon:420,'ability:seismic-slam':380,'status:burn':110,'boon:crossfire':90};
  d.uiFixture({stats:{...d.game.stats,roomDamageByCard,roomSuitByCard:{'boon:phase-drain':18}}});
}});
for(const [id,fixture,qualifiers] of cacheScenarios){
  SCENARIOS.push({
    id,state:'reward',phase:'reward',setupArgument:{fixture,signal:id==='reward-wager-pair'||id.endsWith('signal')||id==='cache-signal-liaison'||id==='cache-hazard-signal-kinds'||id==='cache-hazard-signal-six',bonus:id==='cache-bonus'},
    required:id==='reward-wager-pair'?['[data-signal][data-hazard][data-reward]']:id==='cache-signal-liaison'?['[data-signal="cryo"] [data-hint="liaison"]']:id==='cache-module-signal'?['button[data-signal="overclock"]']:['cache-hazard-signal-kinds','cache-hazard-signal-six'].includes(id)?['[data-signal][data-hazard]:nth-child(2)']:id==='cache-hazard-signal'?['[data-signal][data-hazard]']:id.startsWith('cache-hazard')?['.hazard-cache',cardHook]:id==='cache-bonus'?['[data-reward-bonus="true"] button.choice-card[data-mutation]']:id==='cache-signal'?['[data-reward-step="signal"] button[data-signal]','button[data-signal-back]']:[
      `[data-reward-step="cards"][data-reward-source="${fixture.source}"] ${cardHook}`,
      ...qualifiers.map(selector=>cardHook+selector),
    ],
    setup:async({fixture,signal,bonus})=>{
      const d=window.__containmentDebug;
      await d.stageDraft(fixture);
      if(bonus){
        const selector='button.choice-card[data-mutation]:has([data-hint="bonus"])';
        for(let i=0;i<900&&!document.querySelector(selector);i++)await new Promise(requestAnimationFrame);
        document.querySelector(selector).click();
        document.querySelector('[data-handling="a"]')?.click();
        for(let i=0;i<900&&!document.querySelector('[data-reward-bonus="true"] button.choice-card[data-mutation]');i++)await new Promise(requestAnimationFrame);
      }
      if(signal){
        const offer=d.game.rewardOffers.find(card=>fixture.requiresMixedWager?d.game.hazardOptions(card.key).some(id=>{const wager=d.game.hazardWager(id,card.key);return wager&&wager.cost!==wager.reward;}):fixture.hazardKinds?d.game.hazardOptions(card.key).filter(id=>fixture.hazardKinds.includes(d.game.hazardKind(id,card.key))).length===2:fixture.signalSource?d.game.signalOptions(card.key).includes(fixture.signalSource):fixture.requiresHazard?d.game.hazardOptions(card.key).length>=(fixture.requiresHazard===2?2:1):d.game.signalOptions(card.key).length===2);
        for(let i=0;i<900&&!document.querySelector('button.choice-card[data-mutation]');i++)await new Promise(requestAnimationFrame);
        [...document.querySelectorAll('button.choice-card[data-mutation]')].find(card=>card.dataset.mutation===offer.key).click();
        document.querySelector('[data-handling="a"]')?.click();
      }
    },
  });
}
SCENARIOS.push({
  id:'hud-hazard',state:'playing',required:['#room-hazard:not([hidden])'],
  setup:async()=>window.__containmentDebug.stageHazardCombat(),
});
SCENARIOS.push({id:'hud-hazard-jam',state:'playing',required:['#room-hazard:not([hidden])'],setup:async()=>window.__containmentDebug.stageHazardCombat('jam')});
SCENARIOS.push({id:'hud-hazard-lockout',state:'playing',required:['#room-hazard:not([hidden])','[data-reason="Locked by hazard"]'],setup:async()=>window.__containmentDebug.stageHazardCombat('lockout')});
SCENARIOS.push({id:'hud-cards-at-work',state:'playing',required:['#work-strip:not([hidden]) > .work-chip:nth-child(3)','#capstone-strip:not([hidden])','#work-strip .work-readout:not(:empty)'],setup:async()=>{
  const d=window.__containmentDebug;
  await d.stageHazardCombat();
  d.grantBoons(['arc-filament','crossfire','aftershock','phase-drain','jumper-cable']);
  // Each card's first payoff of the run reads "New:" and holds three seconds. Let all three have theirs, so the
  // capture shows the ordinary readout a known card gets. The marine is kept alive for the eleven seconds that takes.
  d.invulnerable(true);
  d.creditRoomCard('crossfire',36);d.step(3700);
  d.creditRoomCard('aftershock',22);d.step(3700);
  d.creditRoomCard('phase-drain',5,'restore');d.step(3700);
  d.creditRoomCard('crossfire',36);
  d.creditRoomCard('aftershock',22);
  d.step(550);
}});
SCENARIOS.push({id:'hud-cards-at-work-full',state:'playing',required:['#work-strip:not([hidden]) > .work-chip:nth-child(5)','#work-strip .work-readout:not(:empty)'],setup:async()=>{
  const d=window.__containmentDebug;
  await d.stageHazardCombat();
  d.grantBoons(['arc-filament','crossfire','aftershock','phase-drain','shard-harvest','ball-lightning','breach-harvest']);
  // The first payoff of a card picked this run: "New:", in the card's Division colour, held three seconds while other cards keep paying.
  d.creditRoomCard('breach-harvest',24,'restore');
  d.step(550);
  d.creditRoomCard('crossfire',36);
  d.creditRoomCard('aftershock',22);
  d.creditRoomCard('phase-drain',5,'restore');
  d.creditRoomCard('shard-harvest',20);
  d.creditRoomCard('arc-filament',16);
  d.creditRoomCard('ball-lightning',10);
  d.step(370);
}});
// The first hit of a card picked this run is named where it lands: brackets and "New: Crossfire" at the enemy, and the same
// line on the strip. The fixture credits the room tally, which sends the same first-payoff notice a real hit sends.
SCENARIOS.push({id:'hud-card-first-hit',state:'playing',required:['#capstone-bursts .capstone-burst[data-shape=card]:not([hidden]) span','#work-strip[data-first] .work-readout:not(:empty)'],setup:async()=>{
  const d=window.__containmentDebug;
  await d.stageHazardCombat();
  d.grantBoons(['arc-filament','crossfire','aftershock']);
  d.invulnerable(true);
  const g=d.game,at={x:g.player.x+190,y:g.player.y+80},id=d.spawn('brute',at.x,at.y,false);
  d.step(100);
  const foe=g.enemies.snapshot.enemies.find(e=>e.id===id)??at;
  // Two new cards pay on the same enemy in the same moment: their names take a row each instead of overlapping.
  d.creditRoomCard('crossfire',36,'damage',foe);
  d.creditRoomCard('aftershock',14,'damage',foe);
  d.step(550);
}});
// Once a card has been marked, a later payment names it again, small and briefly, where it hit: one diamond and name per card.
SCENARIOS.push({id:'hud-card-echo',state:'playing',required:['#capstone-bursts .capstone-burst[data-shape=card-echo]:not([hidden]) span'],setup:async()=>{
  const d=window.__containmentDebug;
  await d.stageHazardCombat();
  d.grantBoons(['arc-filament','crossfire','aftershock']);
  d.invulnerable(true);
  const g=d.game,a={x:g.player.x+190,y:g.player.y+80},b={x:g.player.x+380,y:g.player.y-60};
  const ia=d.spawn('brute',a.x,a.y,false),ib=d.spawn('brute',b.x,b.y,false);
  d.step(100);
  const at=(id,fallback)=>g.enemies.snapshot.enemies.find(e=>e.id===id)??fallback;
  d.creditRoomCard('crossfire',36,'damage',at(ia,a));
  d.creditRoomCard('aftershock',14,'damage',at(ib,b));
  d.step(1900);
  d.creditRoomCard('crossfire',30,'damage',at(ia,a),true);
  d.step(600);
  d.creditRoomCard('aftershock',12,'damage',at(ib,b),true);
  d.step(200);
}});
// Each family of ordinary card has its own silhouette, drawn inside the first-payoff brackets and on every repeat. These two scenes
// show twelve current cards as first payoffs at fixed points around the marine (the notice is sent directly, as the game sends it).
SCENARIOS.push({id:'hud-card-shapes-a',state:'playing',required:['#capstone-bursts .capstone-burst[data-shape=card]:not([hidden]) b.glyph'],setup:async()=>{
  const d=window.__containmentDebug,cards=['crossfire','implosion-grenade','arc-filament','aftershock','seismic-impact','fragmentation'];
  await d.stageHazardCombat();
  for(const id of ['breacher','incendiary','arc-filament','crossfire','implosion-grenade','aftershock','seismic-impact','fragmentation'])if(!d.game.expedition.build.mutations.includes(id)){try{d.grantBoons([id]);}catch(error){throw Error(`grant ${id} with ${d.game.expedition.build.mutations.join(',')}: ${error}`);}}
  d.invulnerable(true);
  const g=d.game,offsets=[[60,-150],[230,-150],[400,-150],[60,30],[230,30],[400,30]];
  d.step(100);
  cards.forEach((id,i)=>g.emit({type:'card-paid',card:`boon:${id}`,x:g.player.x+offsets[i][0],y:g.player.y+offsets[i][1]}));
  d.step(300);
}});
SCENARIOS.push({id:'hud-card-shapes-b',state:'playing',required:['#capstone-bursts .capstone-burst[data-shape=card]:not([hidden]) b.glyph'],setup:async()=>{
  const d=window.__containmentDebug,cards=['scavenger','glacial-wake','chain-reaction','piercing-rounds','phase-drain','blitz-reset'];
  await d.stageHazardCombat();
  for(const id of ['breacher','incendiary','scavenger','glacial-wake','chain-reaction','piercing-rounds','phase-drain','blitz-reset'])if(!d.game.expedition.build.mutations.includes(id)){try{d.grantBoons([id]);}catch(error){throw Error(`grant ${id} with ${d.game.expedition.build.mutations.join(',')}: ${error}`);}}
  d.invulnerable(true);
  const g=d.game,offsets=[[60,-150],[230,-150],[400,-150],[60,30],[230,30],[400,30]];
  d.step(100);
  cards.forEach((id,i)=>g.emit({type:'card-paid',card:`boon:${id}`,x:g.player.x+offsets[i][0],y:g.player.y+offsets[i][1]}));
  d.step(300);
}});
for (const [suffix, kit, prerequisites, cards] of [
  ['c', {dash:'ram', tactical:'overload', power:'tesla-pylon'}, ['arc-filament'],
    ['ball-lightning', 'pilgrim-pylon', 'twin-pylon', 'forked-overload', 'bull-rush', 'ricochet-rounds']],
  ['d', {dash:'ram', tactical:'overload', power:'bulwark'}, [],
    ['breacher', 'live-wire', 'siege-plow', 'reinforced-bulwark', 'impact-thruster', 'adrenaline-surge']],
  ['e', {dash:'evade', tactical:'seismic-slam', power:'glacier'}, [],
    ['cryogenic', 'fault-line', 'afterquake', 'ice-road', 'twin-glacier', 'ice-lance']],
  ['f', {dash:'afterburn', tactical:'cryo-nova', power:'napalm-charge'}, [],
    ['incendiary', 'shard-harvest', 'spreading-nova', 'shattershot', 'ember-relay', 'napalm-triplet']],
  ['g', {dash:'afterburn', tactical:'flashfire', overdrive:'meltdown'}, [],
    ['meltdown-core', 'scorched-fan', 'combustion', 'volatile-remains', 'breach-harvest', 'shock-absorber']],
  ['h', {dash:'ram', tactical:'seismic-slam', power:'bulwark'}, [],
    ['reserve-thruster', 'gravity-anchor', 'blitz-reset', 'phase-drain', 'piercing-rounds', 'breach-harvest']],
]) {
  SCENARIOS.push({
    id: 'hud-card-shapes-' + suffix, state: 'playing', setupArgument: {kit, prerequisites, cards},
    required: ['#capstone-bursts .capstone-burst[data-shape=card]:not([hidden]) b.glyph'],
    setup: async ({kit, prerequisites, cards}) => {
      const d = window.__containmentDebug;
      await d.stageHazardCombat();
      d.setKit(kit);
      for (const id of [...prerequisites, ...cards]) {
        if (!d.game.expedition.build.mutations.includes(id)) d.grantBoons([id]);
      }
      d.invulnerable(true);
      const g = d.game, offsets = [[60,-150],[230,-150],[400,-150],[60,30],[230,30],[400,30]];
      d.step(100);
      cards.forEach((id, i) => g.emit({type:'card-paid', card:'boon:' + id, x:g.player.x + offsets[i][0], y:g.player.y + offsets[i][1]}));
      d.step(300);
    },
  });
}
// `loadout-blocked` is a late build from a recorded bot run (focused Cryogenics, seed 3141) in which every fitted Core has a card
// depending on it, so no Cache can swap in the second Ordnance Core that Demolition Protocol lacks: the recipe reads
// "blocked" with the reason, instead of a pick count.
SCENARIOS.push({id:'loadout-blocked',state:'paused',required:['#pause-tabpanel details.capstone-also[data-capstone="demolition-protocol"][open]'],setup:async()=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('awakening-bay');
  d.setKit({dash:'static-step',tactical:'seismic-slam',power:'glacier',overdrive:'whiteout'});
  d.grantBoons(['arc-filament','aftershock','superconductor','ice-road','ball-lightning','fault-line','storm-network','brittle-impact','zero-kelvin','seismic-impact','avalanche','cold-circuit','twin-glacier','afterquake']);
  d.game.pause();d.refresh();
  for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
  document.querySelector('[data-pause-tab=loadout]').click();
  for(let i=0;i<900&&!document.querySelector('#pause-tabpanel details.capstone-also[data-capstone="demolition-protocol"]');i++)await new Promise(requestAnimationFrame);
  const detail=document.querySelector('#pause-tabpanel details.capstone-also[data-capstone="demolition-protocol"]');
  for(let parent=detail;parent;parent=parent.parentElement.closest('details'))parent.open=true;
  for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
}});
// `loadout-second-recipe` is the same pause Loadout with the first pair's second recipe opened (it opens downward);
// `loadout-second-recipe-last` opens the last pair's, which sits in the bottom row. Its upward hint is removed first, so
// the capture shows the screen choosing the direction itself when a detail would run past the panel.
for(const [id,kit] of [['hud-empty-slots',{dash:'evade'}],['hud-mixed-kit',mixedKit],['loadout-mixed',mixedKit],['loadout-second-recipe',mixedKit],['loadout-second-recipe-last',mixedKit]]){
  const paused=id.startsWith('loadout-');
  SCENARIOS.push({
    id,state:paused?'paused':'playing',setupArgument:{kit,loadout:paused,open:id==='loadout-second-recipe'?'first':id==='loadout-second-recipe-last'?'last':''},
    required:paused?['[data-pause-tab="loadout"][aria-selected="true"]','#pause-tabpanel .division-loadout [aria-label="Level 3"]',...(id==='loadout-second-recipe'?['#pause-tabpanel details.capstone-also[open]']:id==='loadout-second-recipe-last'?['#pause-tabpanel details.capstone-also[open][data-open="up"]']:[])]:[
      '#ability-bar [data-ability="dash"]:not([data-state="empty"])',
      ...['tactical','power','overdrive'].map(slot=>`#ability-bar [data-ability="${slot}"]${id==='hud-empty-slots'?'[data-state="empty"]':':not([data-state="empty"])'}`),
    ],
    setup:async({kit,loadout,open})=>{
      const d=window.__containmentDebug;
      await d.gotoRoom('awakening-bay');
      d.setKit(kit,loadout?{'ability:seismic-slam':{tier:2,level:2},'ability:tesla-pylon':{tier:1,level:1},'ability:whiteout':{tier:3,level:3}}:undefined);
      if(loadout){
        d.game.pause();d.refresh();
        for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
        document.querySelector('[data-pause-tab=loadout]').click();
        if(open){
          for(let i=0;i<900&&!document.querySelector('#pause-tabpanel details.capstone-also');i++)await new Promise(requestAnimationFrame);
          const detail=[...document.querySelectorAll('#pause-tabpanel details.capstone-also')].at(open==='last'?-1:0);
          if(open==='last')delete detail.dataset.open;
          for(let parent=detail;parent;parent=parent.parentElement.closest('details'))parent.open=true;
          for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
        }
      }
    },
  });
}

const cryoDiscoveries=['cryo-nova','frost-trail','glacier','whiteout','cryogenic','ice-lance','glacial-wake'];
const sampleFieldRecord={version:1,runs:6,wins:1,bestSector:5,taken:['firestorm','cryo-nova','napalm-charge'],capstones:{firestorm:{runs:2,best:16}},lastRun:'3:98765'};
SCENARIOS.push(
  {id:'difficulty-liaison',state:'menu',required:['[data-liaison="cryo"][aria-pressed="true"]'],setupArgument:[...cryoDiscoveries,'shattershot','overload','tesla-pylon','arc-filament','ball-lightning','aftershock','flashfire','bulwark'],setup:taken=>{
    window.__containmentDebug.seedFieldRecord({version:1,runs:6,wins:1,bestSector:5,taken,capstones:{},lastRun:'3:98765'});
    document.querySelector('#start').click();
    document.querySelector('[data-liaison="cryo"]').click();
  }},
  {id:'cache-starting-liaison',state:'reward',phase:'starting-boon',required:['.choice-card[data-division="cryo"] [data-hint="liaison"]'],setup:async()=>window.__containmentDebug.startRun(undefined,{liaison:'cryo'})},
  {id:'difficulty-new-player',state:'menu',required:['#difficulty-begin'],setup:()=>document.querySelector('#start').click()},
  {id:'title-record',state:'menu',required:['.title-field-record','#start'],setupArgument:sampleFieldRecord,setup:record=>{
    window.__containmentDebug.seedFieldRecord(record);
  }},
  {id:'cache-new-pip',state:'reward',phase:'reward',required:['.choice-card .field-record-pip'],setupArgument:sampleFieldRecord,setup:async record=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'cryo',tier:[1,2]});
    const ids=d.game.rewardOffers.map(offer=>offer.mutation??offer.ability);
    d.seedFieldRecord({...record,taken:ids.slice(1)});
  }},
  {id:'results-record',state:'dead',required:['.field-record','#start'],setupArgument:{record:sampleFieldRecord,cryoDiscoveriesForResults:cryoDiscoveries},setup:async ({record,cryoDiscoveriesForResults})=>{
    const d=window.__containmentDebug,g=d.game;
    await d.stageDraft({source:'cryo',depth:9,kit:{dash:'afterburn',tactical:'cryo-nova',power:'napalm-charge',overdrive:'meltdown'},boons:['shattershot','incendiary','combustion','volatile-remains','firestorm']});
    const {version,seed}=g.expedition.run;
    d.seedFieldRecord({...record,taken:[...new Set([...record.taken,...cryoDiscoveriesForResults,'shattershot'])],pending:{run:`${version}:${seed}`,ids:['shattershot']}});
    g.combat.restoreProtocolTriggers({...g.combat.protocolTriggers,firestorm:37});
    g.status='dead';
    d.refresh();
  }},
);

SCENARIOS.push({
 id:'hud-logistics-links', state:'playing', capstone:true,
 required:['#capstone-bursts [data-shape="ice-teeth"]:not([hidden]) span','#capstone-bursts [data-shape="vent-strokes"]:not([hidden]) span'],
 setup:async()=>{
  const d=window.__containmentDebug,g=d.game,dt=1000/60,angle=-Math.PI/2;
  await d.gotoRoom('awakening-bay',{seed:1729});
  d.setKit({dash:'evade',tactical:'cryo-nova',power:'napalm-charge',overdrive:'meltdown'});
  d.grantBoons(['cryogenic','glacial-wake','volatile-remains','phase-drain','frost-pocket','flash-vent']);
  d.invulnerable(true);
  Object.assign(g.player,{x:320,y:440,angle,vx:0,vy:0});
  d.setInput({x:0,y:0,angle,fire:false});
  d.step(3800);g.enemies.reset();
  for(const [x,y] of [[245,294],[395,294],[320,181],[320,122]])d.spawn('crawler',x,y);
  d.refresh();
  const pack=g.targets();
  for(const t of pack.slice(0,2))g.mutations.applyAbilityStatus(t,'chill',1);
  g.abilities.setIntent(0,-1);
  g.useAbility('dash');
  for(let i=0;i<30&&!g.combat.protocolTriggers['frost-pocket'];i++)d.step(dt);
  const seed=g.targets().find(t=>t.id===pack[2].id);
  g.mutations.applyAbilityStatus(seed,'burn',1500);
  const resources=g.combat.getRunResources(),weapon=g.combat.snapshot.weaponId,ammo=resources.ammo[weapon];
  g.combat.restoreRunResources({...resources,ammo:{...resources.ammo,[weapon]:{...ammo,magazine:Math.floor(g.combat.snapshot.magazineCapacity/2)}}});
  g.reload(Math.atan2(seed.y-g.player.y,seed.x-g.player.x));
  d.step(2*dt);d.refresh();
  d.capstoneProof={frost:g.combat.protocolTriggers['frost-pocket'],vent:g.combat.protocolTriggers['flash-vent'],player:{x:g.player.x,y:g.player.y},marks:[...document.querySelectorAll('#capstone-bursts [data-shape]')].map(e=>[e.dataset.shape,e.hidden])};
 },
});

for(const cue of ['marks','preview'])SCENARIOS.push({
 id:`hud-logistics-links-${cue}`,state:'playing',capstone:cue==='marks',i11NativePointer:cue==='preview',setupArgument:{cue},
 required:cue==='marks'?['#capstone-bursts [data-shape="return-bolt"]:not([hidden]) span','#capstone-bursts [data-shape="vise-jaws"]:not([hidden]) span']:[],
 setup:async({cue})=>{
  const d=window.__containmentDebug,g=d.game,dt=1000/60,angle=-Math.PI/2;
  await d.gotoRoom('awakening-bay',{seed:1729});
  d.setKit({dash:'evade',tactical:'overload',power:'tesla-pylon',overdrive:'overclock'});
  const build={...g.expedition.build,mutations:[...g.expedition.build.mutations,'return-stroke','deck-vise']};
  g.expedition={...g.expedition,build};g.combat.setBuild(build);
  d.invulnerable(true);
  Object.assign(g.player,{x:320,y:440,angle,vx:0,vy:0});
  d.setInput({x:0,y:0,angle,fire:false});
  d.step(3800);g.enemies.reset();
  const pack=[[320,490],[320,355],[240,270],[400,270]].map(([x,y])=>g.enemies.spawn('crawler',x,y,false,{healthScale:30}).enemy);
  d.refresh();
  g.mutations.applyAbilityStatus(g.targets().find(t=>t.id===pack[0].id),'shock',1800);
  g.abilities.setIntent(0,-1,null);
  if(cue!=='preview'){
   g.useAbility('dash');
   // Return Stroke fires on landing: the dash withdraws from the shocked crawler to the south.
   for(let i=0;i<30&&g.abilities.snapshot.dashing;i++)g.abilities.update(dt);
  }
  if(cue==='marks'){
   g.abilities.setIntent(0,0,{x:320,y:260});
   g.useAbility('power');for(let i=0;i<20;i++)g.abilities.update(dt);
   g.presentation.flush();d.step(2*dt);
  }
  await d.prepare();d.refresh();
  if(cue==='preview'){
   const r=d.renderer,v=r.camera.matrixWorldInverse.elements,p=r.camera.projectionMatrix.elements;
   const wx=10,wz=270/32;
   const vx=v[0]*wx+v[8]*wz+v[12],vy=v[1]*wx+v[9]*wz+v[13],vz=v[2]*wx+v[10]*wz+v[14];
   const qx=p[0]*vx+p[4]*vy+p[8]*vz+p[12],qy=p[1]*vx+p[5]*vy+p[9]*vz+p[13],qw=p[3]*vx+p[7]*vy+p[11]*vz+p[15];
   const box=r.canvas.getBoundingClientRect();
   d.i11NativePointer={x:box.left+(qx/qw*.5+.5)*box.width,y:box.top+(1-(qy/qw*.5+.5))*box.height};
  }
  if(cue==='marks')d.capstoneProof={return:g.combat.protocolTriggers['return-stroke'],vise:g.combat.protocolTriggers['deck-vise']};
 },
});


const handlingChoice = {
  id:'handling-choice',state:'reward',phase:'reward',required:['[data-handling="a"]','[data-handling="b"]'],
  setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'cryo',depth:6,kit:{dash:'evade',tactical:'cryo-nova'},offerKey:'ice-lance'});
    for(let i=0;i<900&&!document.querySelector('[data-mutation="ice-lance"]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-mutation="ice-lance"]').click();
  },
};
SCENARIOS.push({...handlingChoice,viewport:{width:1280,height:720}},{...handlingChoice,id:'handling-choice-wide',viewport:{width:1920,height:1080}},
  {...handlingChoice,id:'handling-choice-details',
  nativeKeys:[['ArrowDown',0],['i',0]],required:['[data-handling-detail="b"]:visible']});
const moduleChoice = {
  state:'reward',phase:'reward',required:['button[data-handling="a"]','button[data-handling="b"]'],
  setup:async({kind,current,levelsAmplifier,cards=false})=>{
    const d=window.__containmentDebug, game=d.game;
    const target=levelsAmplifier?'ice-lance':'ability:cryo-nova', key=`overclock:${target}`;
    // Real game state: a refit holds Ice Lance (in `current` form, or with no form
    // as a legacy card); an exchange holds no Amplifier, so the game names one.
    await d.stageDraft({source:'overclock',depth:6,kit:{dash:'evade',tactical:'cryo-nova'},boons:kind==='refit'?['ice-lance']:[],
      ...(kind==='refit'&&current?{handling:{'ice-lance':current}}:{}),offerKey:key});
    const handling=game.moduleHandling(key);
    if(handling?.kind!==kind||handling.current!==current||handling.levelsAmplifier!==levelsAmplifier||kind==='refit'&&handling.amplifier!=='ice-lance')
      throw Error(`Staged Module does not offer the ${kind} face: ${JSON.stringify(handling)}`);
    const card=()=>document.querySelector(`[data-mutation="${key}"]`);
    for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
    if(!cards)card().click();
  },
};
const moduleRefit={...moduleChoice,setupArgument:{kind:'refit',current:'b',levelsAmplifier:false}};
const moduleExchange={...moduleChoice,setupArgument:{kind:'exchange',current:null,levelsAmplifier:false},
  required:[...moduleChoice.required,'button[data-handling="level"]']};
SCENARIOS.push(
  {...moduleRefit,id:'module-refit'},
  {...moduleRefit,id:'module-refit-self',setupArgument:{...moduleRefit.setupArgument,levelsAmplifier:true}},
  {...moduleRefit,id:'module-refit-original',setupArgument:{...moduleRefit.setupArgument,current:null},
    required:[...moduleRefit.required,'button[data-handling="original"]']},
  {...moduleExchange,id:'module-exchange'},
  {...moduleExchange,id:'module-exchange-card',setupArgument:{...moduleExchange.setupArgument,cards:true},
    required:['.division-module-choice:has-text("Level Cryo Nova, or take")']},
  {...moduleExchange,id:'module-exchange-details',nativeKeys:[['ArrowDown',0],['ArrowDown',0],['i',0]],
    required:['[data-handling-detail="b"]:visible']},
  {...moduleRefit,id:'module-refit-720'},
  {...moduleExchange,id:'module-exchange-720'},
);
const handlingHeld = async ({notice})=>{
  const d=window.__containmentDebug;
  await d.gotoRoom('armory',{rig:'cryo'});
  d.step(100);
  d.grantBoons(['cryogenic','ice-lance']);
  const g=d.game;
  if(d.setHandling)d.setHandling('ice-lance','b');
  else {
    const build={...g.expedition.build,handlingVariants:{...g.expedition.build.handlingVariants,'ice-lance':'b'}};
    g.expedition={...g.expedition,build};
    g.combat.setBuild(build);
  }
  if(notice){
    d.creditRoomCard('ice-lance',25,'damage',{x:g.player.x,y:g.player.y},true);
    d.step(300);
  }else{
    g.pause();d.refresh();
    for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-pause-tab=loadout]').click();
  }
};
SCENARIOS.push(
  {id:'handling-loadout',state:'paused',setup:handlingHeld,setupArgument:{notice:false},required:['.division-loadout li:has-text("Ice Lance · Long Needle")']},
  {id:'handling-notice',state:'playing',setup:handlingHeld,setupArgument:{notice:true},required:['#capstone-bursts .capstone-burst:not([hidden]) .label:has-text("Long Needle")']},
);

const supportFit = {
  state:'reward',phase:'reward',required:['[data-handling="a"]','[data-handling="b"]'],
  setup:async({module})=>{
    const d=window.__containmentDebug,g=d.game;
    const key=module?'overclock:phase-drain':'phase-drain';
    await d.stageDraft({source:module?'overclock':'logistics',depth:6,offerKey:key,
      ...(module?{boons:['phase-drain'],handling:{'phase-drain':'a'}}:{})});
    g.expedition={...g.expedition,run:{...g.expedition.run,handlingDraftFromRoll:0,moduleDraftFromRoll:0,supportDraftFromRoll:0}};
    d.refresh();
    const card=()=>document.querySelector(`[data-mutation="${key}"]`);
    for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
    card().click();
  },
};
const supportScenarios = [
  {...supportFit,id:'support-fit',setupArgument:{module:false}},
  {...supportFit,id:'support-fit-details',setupArgument:{module:false},
    nativeKeys:[['ArrowDown',0],['i',0]],required:['[data-handling-detail="b"]:visible']},
  {...supportFit,id:'support-module-refit',setupArgument:{module:true},required:[...supportFit.required,'[data-handling="a"]:has-text("Double Draw")']},
  {id:'support-loadout',state:'paused',required:['.division-loadout li:has-text("Counterstrike · Riposte")'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.gotoRoom('armory',{rig:'cryo'});
    d.step(100);
    d.setKit({dash:'evade'});
    d.grantBoons(['adrenaline-surge:a']);
    d.game.pause();d.refresh();
    for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-pause-tab=loadout]').click();
  }},
];
for(const scenario of supportScenarios)SCENARIOS.push(
  {...scenario,viewport:{width:1920,height:1080}},
  {...scenario,id:scenario.id+'-720',viewport:{width:1280,height:720}},
);

const gunnerySignal = {
  id:'gunnery-signal', state:'reward', required:['button[data-signal="gunnery"]:not([data-hazard])'],
  setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'cryo',kit:{dash:'evade',tactical:'cryo-nova'},signalSource:'gunnery'});
    const offer=d.game.rewardOffers.find(card=>d.game.signalOptions(card.key).includes('gunnery'));
    const card=()=>document.querySelector(`[data-mutation="${offer.key}"]`);
    for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
    card().click();
    // An Amplifier on the staged seed asks for a fitted form first: take its first form so the signal step appears.
    for(let i=0;i<120&&!document.querySelector('[data-handling]');i++)await new Promise(requestAnimationFrame);
    const proceed=document.querySelector('[data-handling="original"], [data-handling="level"], [data-handling="a"]');
    proceed?.click();
  },
};
const gunneryCache = {
  id:'gunnery-cache', state:'reward', required:['[data-mutation="spotter-sight"]'],
  setup:async()=>window.__containmentDebug.stageDraft({source:'gunnery',depth:4,kit:{dash:'evade',tactical:'cryo-nova'}}),
};
const iceStitchPaid={id:'ice-stitch-paid',state:'playing',required:['#capstone-bursts [data-shape="return-bolt"]:not([hidden]) span'],setup:async(earnedDebrief)=>{
    const d=window.__containmentDebug;
    const {angle,mark}=await d.stageIceStitch(),g=d.game;
    d.invulnerable(true);
    g.skipStory();
    g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
    d.setInput({fire:true,angle,autoAim:false});
    for(let i=0;i<45&&!g.spotterMarkId;i++)d.step(1000/60);
    if(g.spotterMarkId!==mark)throw Error('Expected the direct shot to mark the rear brute');
    d.setInput({fire:false});
    g.useAbility('tactical');
    d.step(180);
    d.setInput({fire:true});
    for(let i=0;i<45&&!g.combat.protocolTriggers['ice-stitch'];i++)d.step(1000/60);
    d.setInput({fire:false});
    d.step(140);
    if(!d.events.some(event=>event.stationReceipt&&event.outcome==='Iced 2 behind shot'))throw Error('Ice Stitch did not chill two extra recipients');
    if(earnedDebrief){
      g.status='dead';d.refresh();
    }
  },
};
const newGunneryScenes=['bank-warrant','pilot-light','switchyard','return-round'].map(id=>({
 id:`${id}-paid`,state:'playing',required:['#capstone-bursts [data-shape]:not([hidden]) span'],
 setup:async(link)=>{
  const d=window.__containmentDebug;
  const {angle,mark,bankAngle,origin,extra}=await d.stageGunneryLink(link),g=d.game;
  d.invulnerable(true);g.skipStory();
  // Use pistol for a fresh direct mark except when the return shot needs rifle penetration.
  if(link==='return-round'&&g.combat.snapshot.weaponId==='rifle')g.switchWeapon('pistol');
  g.switchWeapon(link==='return-round'?'rifle':g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});
  for(let i=0;i<36&&!g.spotterMarkId;i++)d.step(1000/60);
  if(g.spotterMarkId!==mark)throw Error('Expected the direct shot to mark the fixture seed');
  d.setInput({fire:false,angle});d.step(1000/60);
  if(link==='switchyard')g.useAbility('tactical');
  if(link!=='bank-warrant')for(const point of extra){
   const spawn=g.enemies.spawn('crawler',point.x,point.y,false,{healthScale:4});
   if(spawn.spawned)g.enemies.stagger(spawn.enemy.id,2500);
  }
  const fireAngle=link==='bank-warrant'?bankAngle:link==='pilot-light'?Math.atan2(extra[0].y-origin.y,extra[0].x-origin.x):angle;
  d.setInput({fire:true,angle:fireAngle,autoAim:false});
  for(let i=0;i<90&&!g.combat.protocolTriggers[link];i++)d.step(1000/60);
  d.setInput({fire:false});d.step(140);
  if(!d.events.some(event=>event.stationReceipt?.link===link))throw Error('No paid receipt for '+link);
 },
 setupArgument:id,
}));
// r29c Gunnery sequences: setup, payment and aftermath as fixed-step frames of one native fight.
// Each setup installs window.__r29cFrame; advanceFrame(frame) plays the next beat.
const gunnerySequence=(id,setup,frameCount=3)=>({id,state:'playing',burst:true,frameCount,setup,advanceFrame:frame=>window.__r29cFrame(frame)});
const r29cGunneryScenes=[
 gunnerySequence('gunnery-mark-follows',async()=>{
  const d=window.__containmentDebug;const {angle,mark}=await d.stageGunneryLink('return-round'),g=d.game;d.invulnerable(true);g.skipStory();
  if(g.combat.snapshot.weaponId==='rifle')g.switchWeapon('pistol');g.switchWeapon('rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<40&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});if(g.spotterMarkId!==mark)throw Error('Expected a live sight mark');d.step(200);
  g.enemies.releaseStagger(mark);
  window.__r29cFrame=frame=>{
   if(frame<3){d.step(550);if(g.spotterMarkId!==mark)throw Error('Mark lost while the brute moved');return;}
   const e=g.enemies.getSnapshot(mark),yaw=Math.atan2(e.y-g.player.y,e.x-g.player.x);
   d.setInput({fire:true,angle:yaw,autoAim:false});
   for(let i=0;i<30&&!d.events.some(event=>event.outcome==='Staggered mark');i++)d.step(1000/60);
   d.setInput({fire:false,angle:yaw});d.step(60);
   if(!d.events.some(event=>event.outcome==='Staggered mark'))throw Error('The second direct hit did not stagger the mark');
  };
 },4),
 gunnerySequence('gunnery-ice-lane',async()=>{
  const d=window.__containmentDebug;const {angle,mark}=await d.stageIceStitch(),g=d.game;d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<45&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});g.useAbility('tactical');d.step(240);
  if(!g.gunneryView?.cues.some(cue=>cue.link==='ice-stitch'))throw Error('No Ice Stitch lane preview on the chilled mark');
  window.__r29cFrame=frame=>{
   if(frame===1){d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<45&&!g.combat.protocolTriggers['ice-stitch'];i++)d.step(1000/60);d.setInput({fire:false,angle});d.step(40);
    if(!g.combat.protocolTriggers['ice-stitch'])throw Error('Ice Stitch did not pay');return;}
   d.step(380);
  };
 }),
 gunnerySequence('gunnery-switchyard-lethal',async()=>{
  const d=window.__containmentDebug;const {angle,mark,extra}=await d.stageGunneryLink('switchyard'),g=d.game;d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});d.step(1000/60);g.useAbility('tactical');
  const weak=extra.map(p=>{const s=g.enemies.spawn('crawler',p.x,p.y,false,{healthScale:.03});if(s.spawned)g.enemies.stagger(s.enemy.id,3000);return s.enemy?.id;});
  d.step(150);
  window.__r29cFrame=frame=>{
   if(frame===1){d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<60&&!g.combat.protocolTriggers.switchyard;i++)d.step(1000/60);d.setInput({fire:false,angle});d.step(20);
    const paid=d.events.find(event=>event.stationReceipt?.link==='switchyard');
    if(!paid||paid.stationReceipt.recipients.length!==2||weak.some(id=>g.enemies.getSnapshot(id)?.health>0))throw Error('Expected a lethal double branch');return;}
   d.step(300);
  };
 }),
 gunnerySequence('gunnery-pilot-light',async()=>{
  const d=window.__containmentDebug;const {angle,mark,extra}=await d.stageGunneryLink('pilot-light'),g=d.game;d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});d.step(1000/60);
  g.mutations.applyAbilityStatus(g.enemies.getSnapshot(mark),'burn',1,4,undefined,true,'pyro');
  const s=g.enemies.spawn('crawler',extra[0].x,extra[0].y,false,{healthScale:4});g.enemies.stagger(s.enemy.id,3000);d.step(150);
  const yaw=Math.atan2(extra[0].y-g.player.y,extra[0].x-g.player.x);
  window.__r29cFrame=frame=>{
   if(frame===1){d.setInput({fire:true,angle:yaw,autoAim:false});for(let i=0;i<60&&!g.combat.protocolTriggers['pilot-light'];i++)d.step(1000/60);d.setInput({fire:false,angle:yaw});d.step(20);
    if(!g.combat.protocolTriggers['pilot-light'])throw Error('Pilot Light did not ignite');return;}
   d.step(380);
  };
 }),
 gunnerySequence('gunnery-switchyard-contact-window',async()=>{
  const d=window.__containmentDebug,g=d.game,{angle,mark,extra}=await d.stageGunneryLink('switchyard');
  d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});
  for(const p of extra){const s=g.enemies.spawn('crawler',p.x,p.y,false,{healthScale:4});if(s.spawned)g.enemies.stagger(s.enemy.id,3000);}
  d.step(200);
  const shock=ms=>g.mutations.applyAbilityStatus(g.enemies.getSnapshot(mark),'shock',ms,undefined,undefined,false,'arc');
  shock(1200);d.step(135);shock(40);d.step(1000/60);
  window.__r29cFrame=frame=>{
   if(frame===1){shock(1200);d.step(1000/60);}
   else if(frame===2){
    d.setInput({fire:true,angle,autoAim:false});d.step(1000/60);d.setInput({fire:false});
    for(let i=0;i<30&&!g.combat.protocolTriggers.switchyard;i++)d.step(1000/60);
   }else d.step(240);
  };
 },4),
 gunnerySequence('gunnery-ice-late-reload',async()=>{
  const d=window.__containmentDebug,g=d.game,{angle,mark,recipients}=await d.stageIceStitch();
  d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<45&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});g.useAbility('tactical');d.step(240);
  g.pending=[];g.guardianGroundUntil=g.elapsed+30;
  for(const id of [mark,...recipients])g.enemies.stagger(id,3500);
  for(let i=0;i<79;i++)d.step(1000/60);
  g.mutations.applyAbilityStatus(g.enemies.getSnapshot(mark),'chill',1,undefined,'cryo-nova',false);
  g.reload();d.step(550);
  window.__r29cFrame=frame=>{
   if(frame===1){while(g.combat.snapshot.reloading&&g.spotterMarkId===mark)d.step(1000/60);}
   else if(frame===2){
    const t=g.enemies.getSnapshot(mark),yaw=Math.atan2(t.y-g.player.y,t.x-g.player.x);
    d.setInput({fire:true,angle:yaw,autoAim:false});d.step(1000/60);d.setInput({fire:false});
    for(let i=0;i<30&&!g.combat.protocolTriggers['ice-stitch'];i++)d.step(1000/60);
   }else d.step(240);
  };
 },4),
 gunnerySequence('gunnery-pilot-health-window',async()=>{
  const d=window.__containmentDebug,g=d.game,{angle,mark,extra}=await d.stageGunneryLink('pilot-light');
  d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});d.step(1000/60);
  g.mutations.applyAbilityStatus(g.enemies.getSnapshot(mark),'burn',1,4,undefined,true,'pyro');
  const spawn=()=>{const s=g.enemies.spawn('crawler',extra[0].x,extra[0].y,false,{healthScale:4});g.enemies.stagger(s.enemy.id,3000);return s.enemy.id;};
  const weak=spawn();d.step(150);
  const t=g.enemies.getSnapshot(weak);g.damage(weak,t.health+t.armor-1);d.step(1000/60);
  window.__r29cFrame=frame=>{
   if(frame===1){g.enemies.remove(weak,'fixture');spawn();d.step(135);}
   else if(frame===2){
    const yaw=Math.atan2(extra[0].y-g.player.y,extra[0].x-g.player.x);
    d.setInput({fire:true,angle:yaw,autoAim:false});d.step(1000/60);d.setInput({fire:false});
    for(let i=0;i<30&&!g.combat.protocolTriggers['pilot-light'];i++)d.step(1000/60);
   }else d.step(240);
  };
 },4),
 gunnerySequence('gunnery-return-clipped',async()=>{
  const d=window.__containmentDebug;const {angle,mark,origin}=await d.stageGunneryLink('return-round'),g=d.game;d.invulnerable(true);g.skipStory();
  if(g.combat.snapshot.weaponId==='rifle')g.switchWeapon('pistol');g.switchWeapon('rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false,angle});d.step(170);
  const rear={x:origin.x+Math.cos(angle)*304,y:origin.y+Math.sin(angle)*304};
  const s=g.enemies.spawn('crawler',rear.x,rear.y,false,{healthScale:4});if(!s.spawned)throw Error('No room for the rear enemy');g.enemies.stagger(s.enemy.id,3500);
  d.step(60);
  window.__r29cFrame=frame=>{
   if(frame===1){d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<60&&!g.combat.protocolTriggers['return-round'];i++)d.step(1000/60);d.setInput({fire:false,angle});d.step(20);
    const paid=d.events.find(event=>event.stationReceipt?.link==='return-round')?.stationReceipt;
    if(!paid||Math.hypot(paid.endpoint.x-paid.origin.x,paid.endpoint.y-paid.origin.y)>200.01)throw Error('Return Round did not pay on a clipped lane');return;}
   d.step(300);
  };
 }),
 gunnerySequence('gunnery-bank-heavy',async()=>{
  const d=window.__containmentDebug;const {angle,mark,bankAngle}=await d.stageGunneryLink('bank-warrant'),g=d.game;d.invulnerable(true);g.skipStory();
  const at=g.enemies.getSnapshot(mark);g.enemies.reset();
  const heavy=g.enemies.spawn('brute',at.x,at.y,false,{healthScale:4,controlResistant:true}).enemy;g.enemies.stagger(heavy.id,1200);
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});for(let i=0;i<36&&g.spotterMarkId!==heavy.id;i++)d.step(1000/60);
  d.setInput({fire:false,angle:bankAngle});d.step(120);
  if(g.spotterMarkId!==heavy.id)throw Error('Expected the heavy brute to be marked');
  window.__r29cFrame=frame=>{
   if(frame===1){d.setInput({fire:true,angle:bankAngle,autoAim:false});for(let i=0;i<90&&!g.combat.protocolTriggers['bank-warrant'];i++)d.step(1000/60);d.setInput({fire:false,angle:bankAngle});d.step(20);
    if(!d.events.some(event=>event.stationReceipt?.link==='bank-warrant'&&event.outcome==='Staggered heavy target'))throw Error('Bank Warrant did not stagger the heavy mark');return;}
   d.step(380);
   if(!g.mutations.statuses(heavy.id).controlResisted)throw Error('The heavy stagger ended early');
  };
 }),
];
const flightDeckSignal={
  id:'r34d-flight-deck-signal',state:'reward',required:['button[data-signal="flight-deck"]:not([data-hazard])'],
  setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'cryo',kit:{dash:'evade',tactical:'cryo-nova'},stationCards:['return-pad'],signalSource:'flight-deck'});
    const offer=d.game.rewardOffers.find(card=>d.game.signalOptions(card.key).includes('flight-deck'));
    const card=()=>document.querySelector(`[data-mutation="${offer.key}"]`);
    for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
    card().click();
    document.querySelector('[data-handling="original"], [data-handling="level"]')?.click();
  }
};
const flightDeckCombat=(cold)=>({
  id:cold?'r34d-cold-crossing':'r34d-return-pad',state:'playing',burst:true,frameCount:4,setupArgument:{cold},
  setup:async ({cold,boundary})=>{
    const d=window.__containmentDebug,g=d.game;
    const {angle,actor}=await d.stageFlightDeck(cold);
    const x=Math.cos(angle),y=Math.sin(angle);
    d.invulnerable(true);g.skipStory();
    if(boundary)d.presentation(true);
    d.setInput({x,y,angle,fire:false});
    d.step(17);
    g.useAbility('dash');
    for(let i=0;i<30&&!g.flightDeckSite;i++)d.step(17);
    if(cold){
      const target=g.enemies.getSnapshot(actor);
      if(target)g.mutations.applyAbilityStatus(target,'chill',2,undefined,'cryo-nova',false);
    }
    d.setInput({x:0,y:0,angle});
    d.flightDeckCaptureFrame=frame=>{
      if(!frame)return;
      d.setInput({x:-x,y:-y,angle});
      if(frame===1){for(let i=0;i<50&&!g.flightDeckSite?.cue?.bright&&(!g.flightDeckSite?.spent);i++){
        if(!cold&&g.flightDeckSite&&Math.hypot(g.player.x-g.flightDeckSite.at.x,g.player.y-g.flightDeckSite.at.y)<51)break;
        d.step(17);
      }}else if(frame===2){for(let i=0;i<24&&!g.flightDeckSite?.spent;i++)d.step(17);}
      else d.step(250);
      d.setInput({x:0,y:0,angle});
    };
    if(boundary){
      d.flightDeckCaptureFrame(1);
      d.flightDeckCaptureFrame(2);
      if(boundary==='reward')g.clearRoom();
      else g.status='complete';
      d.refresh();
    }
  },advanceFrame:frame=>window.__containmentDebug.flightDeckCaptureFrame(frame),
});
const stationScenes=[
  flightDeckSignal,flightDeckCombat(false),flightDeckCombat(true),
  {...flightDeckCombat(true),id:'r34d-flight-deck-sector-clear',state:'reward',burst:false,allowPanelScroll:true,
    setupArgument:{cold:true,boundary:'reward'},required:['.record-first-payment']},
  {...flightDeckCombat(true),id:'r34d-flight-deck-complete',state:'complete',burst:false,allowPanelScroll:true,
    setupArgument:{cold:true,boundary:'complete'},required:['.record-first-payment']},
  {id:'r34d-flight-deck-details',state:'reward',nativeKeys:[['i',0]],required:['[data-mutation="cold-crossing"] .boon-inspect-detail:visible'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'flight-deck',kit:{dash:'evade',tactical:'cryo-nova'},stationCards:['return-pad'],offerKey:'cold-crossing'});
    const card=()=>document.querySelector('[data-mutation="cold-crossing"]');
    for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
    card().focus();
  }},
  {id:'r34d-flight-deck-pause',state:'paused',allowPanelScroll:true,required:['.loadout-recipes'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageFlightDeck(false);
    d.game.pause();d.refresh();
    for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-pause-tab=loadout]').click();
    for(let i=0;i<900&&!document.querySelector('.loadout-recipes');i++)await new Promise(requestAnimationFrame);
    document.querySelector('.loadout-recipes').open=true;
  }},
  {id:'r34d-flight-deck-repeat',state:'dead',required:['[data-station-debrief="cold-crossing"]'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageFlightDeck(true);
    d.game.status='dead';d.refresh();
  }},
  gunnerySignal,gunneryCache,...newGunneryScenes,...r29cGunneryScenes,
  {id:'flight-deck-cache-tool',state:'reward',required:['[data-mutation="return-pad"]'],setup:async()=>{
    await window.__containmentDebug.stageDraft({source:'flight-deck',forceStationLive:true,depth:4,kit:{dash:'evade'},offerKey:'return-pad'});
  }},
  {id:'fieldworks-cache-tool',state:'reward',required:['[data-mutation="survey-post"]'],setup:async()=>{
    await window.__containmentDebug.stageDraft({source:'fieldworks',forceStationLive:true,depth:4,kit:{dash:'evade',power:'tesla-pylon'},offerKey:'survey-post'});
  }},
  {id:'flight-deck-cache-links',state:'reward',required:['[data-mutation="cold-crossing"]'],setup:async()=>{
    await window.__containmentDebug.stageDraft({source:'flight-deck',forceStationLive:true,depth:4,kit:{dash:'evade',tactical:'cryo-nova'},stationCards:['return-pad'],offerKey:'cold-crossing'});
  }},
  {id:'fieldworks-cache-links',state:'reward',required:['[data-mutation="kiln-door"]'],setup:async()=>{
    await window.__containmentDebug.stageDraft({source:'fieldworks',forceStationLive:true,depth:4,kit:{dash:'evade',power:'tesla-pylon'},boons:['incendiary'],stationCards:['survey-post'],offerKey:'kiln-door'});
  }},
  {id:'gunnery-cache-links',state:'reward',required:['[data-mutation="pilot-light"]'],setup:async()=>{
    await window.__containmentDebug.stageDraft({source:'gunnery',depth:6,kit:{dash:'evade',tactical:'flashfire'},boons:['incendiary','piercing-rounds'],stationCards:['spotter-sight'],offerKey:'pilot-light'});
  }},
  {...gunnerySignal,id:'gunnery-signal-720',viewport:{width:1280,height:720}},
  {...gunneryCache,id:'gunnery-cache-720',viewport:{width:1280,height:720}},
  {id:'ice-stitch-offer',state:'reward',required:['[data-mutation="ice-stitch"]'],setup:async()=>{
    await window.__containmentDebug.stageDraft({source:'gunnery',depth:4,kit:{dash:'evade',tactical:'cryo-nova'},stationCards:['spotter-sight']});
  }},
  {id:'ice-stitch-details',state:'reward',nativeKeys:[['i',0]],
    required:['[data-mutation="ice-stitch"] .boon-inspect-detail:visible'],
    setup:async()=>{
      await window.__containmentDebug.stageDraft({source:'gunnery',depth:4,kit:{dash:'evade',tactical:'cryo-nova'},stationCards:['spotter-sight']});
      const card=()=>document.querySelector('[data-mutation="ice-stitch"]');
      for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
      card().focus();
    },
  },
  {id:'ice-stitch-checklist',state:'paused',allowPanelScroll:true,required:['.build-node[data-capstone="ice-stitch"]'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.gotoRoom('armory');
    d.setKit({dash:'evade',tactical:'cryo-nova'});
    d.grantStationCards(['spotter-sight']);
    d.game.pause();d.refresh();
    for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-pause-tab=loadout]').click();
    // The recipe map sits in a collapsed section so the Loadout fits; open it to show the checklist.
    for(let i=0;i<900&&!document.querySelector('details.loadout-recipes');i++)await new Promise(requestAnimationFrame);
    const map=document.querySelector('details.loadout-recipes');if(map)map.open=true;
  }},
  {...iceStitchPaid,setupArgument:false},
  {...iceStitchPaid,id:'ice-stitch-debrief-earned',state:'dead',setupArgument:true,
    required:['[data-station-debrief]:has-text("Fired 1 time")','.result-details > summary:has-text("Ice Stitch")']},
  {id:'ice-stitch-debrief',state:'dead',required:['[data-station-debrief]:has-text("Held but never used")'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.gotoRoom('armory');
    d.setKit({dash:'evade',tactical:'cryo-nova'});
    d.grantStationCards(['spotter-sight','ice-stitch']);
    d.game.status='dead';d.refresh();
  }},
];
for(const scene of stationScenes)SCENARIOS.push({viewport:{width:1920,height:1080},...scene});

for(const [name,form] of [['original',null],['carry','a'],['cross','b']])SCENARIOS.push({
  id:'recipe-return-'+name,state:'reward',viewport:{width:1920,height:1080},setupArgument:form,
  required:['[data-mutation="return-round"]'],setup:async form=>{
    await window.__containmentDebug.stageDraft({source:'gunnery',boons:['piercing-rounds'],stationCards:['spotter-sight'],
      ...(form?{handling:{'piercing-rounds':form}}:{}),offerKey:'return-round'});
  },
});
for(const screen of ['loadout','debrief'])SCENARIOS.push({
  id:'recipe-'+screen,state:screen==='loadout'?'paused':'dead',viewport:{width:1920,height:1080},setupArgument:screen,
  required:[screen==='loadout'?'.recipe-pursuit:has-text("Ordnance Core")':'[data-recipe-next]'],setup:async screen=>{
    const d=window.__containmentDebug;
    await d.gotoRoom('armory');
    d.setKit({dash:'evade',tactical:'cryo-nova'});
    d.grantStationCards(['spotter-sight']);
    d.game.pause();
    d.game.pinRecipe('bank-warrant');
    if(screen==='debrief')d.game.status='dead';
    d.refresh();
    if(screen==='loadout'){
      for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
      document.querySelector('[data-pause-tab=loadout]').click();
    }
  },
});
SCENARIOS.push({
  id:'recipe-signal',state:'reward',viewport:{width:1920,height:1080},required:['[data-signal="gunnery"]:has-text("Return Round")'],
  setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'cryo',kit:{dash:'evade',tactical:'cryo-nova'},boons:['piercing-rounds'],stationCards:['spotter-sight'],signalSource:'gunnery'});
    d.game.pinRecipe('return-round');
    d.refresh();
    const card=d.game.rewardOffers.find(o=>o.key!=='return-round'&&d.game.signalOptions(o.key).includes('gunnery'));
    const button=()=>document.querySelector('[data-mutation="'+card.key+'"]');
    for(let i=0;i<900&&!button();i++)await new Promise(requestAnimationFrame);
    button().click();
    document.querySelector('[data-handling="a"],[data-handling="level"]')?.click();
  },
});
SCENARIOS.push({
  id:'recipe-can-draw',state:'reward',viewport:{width:1920,height:1080},
  required:['[data-signal="logistics"]:has-text("Can draw Return Round")'],
  setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'cryo',kit:{dash:'evade',tactical:'cryo-nova'},
      stationCards:['spotter-sight'],boons:['piercing-rounds'],signalSource:'logistics'});
    d.game.pinRecipe('return-round');
    d.refresh();
    const card=d.game.rewardOffers.find(o=>d.game.signalOptions(o.key).includes('logistics'));
    const button=()=>document.querySelector('[data-mutation="'+card.key+'"]');
    for(let i=0;i<900&&!button();i++)await new Promise(requestAnimationFrame);
    button().click();
    document.querySelector('[data-handling="a"],[data-handling="level"]')?.click();
  },
});

// Fixed-step desktop review: stage the opportunity, then let native weapon
// contacts close it. Translate live actors between frames to expose stale anchors.
async function stageSupportReply(kind){
  const reload=kind==='reload-riposte';
  if(reload)kind='riposte';
  const trust=kind.startsWith('trust-');
  if(trust)kind=kind.slice(6);
  const offline=kind==='offline';
  if(offline)kind='carry';
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('awakening-bay');
  g.skipStory();
  d.invulnerable(true);
  d.grantBoons([kind==='riposte'?'adrenaline-surge:a':'piercing-rounds:a']);
  g.enemies.reset();
  g.bullets=[];g.pools=[];g.pending=[];
  g.guardianGroundUntil=g.elapsed+30;
  g.switchWeapon('rifle');
  const player=g.player;
  for(let i=0;i<32;i++){
    const angle=i*Math.PI/16,u={x:Math.cos(angle),y:Math.sin(angle)};
    const at=n=>({x:player.x+n*u.x,y:player.y+n*u.y});
    const p=at(110),q=at(220);
    if(!d.canStand(p.x,p.y,34)||!d.canStand(q.x,q.y,34)||
       !d.botShotClear(q.x,q.y)||!d.renderer.visible(q.x,q.y))continue;
    const front=d.spawn(kind==='riposte'?'brute':'crawler',p.x,p.y);
    const rear=kind==='carry'?d.spawn('brute',q.x,q.y):undefined;
    if(!front||kind==='carry'&&!rear){g.enemies.reset();continue;}
    if(kind==='riposte'){
      g.combat.applyDamage(25);
      g.enemyEvents(g.enemies.beginArrivalSwing(front,{...player,...at(220)}));
      for(let f=0;f<85&&!g.supportRiposteMarks.some(m=>m.id===front);f++)d.step(1000/60);
    }else{
      g.enemies.stagger(front,1800);
      g.enemies.stagger(rear,1800);
      const e=g.enemies.getSnapshot(front);
      g.damage(front,e.health-7);
      d.step(1000/60);
    }
    d.supportReview={kind,front,rear,u};
    if(reload){
      g.enemies.stagger(front,3500);
      g.switchWeapon('pistol');d.step(200);
      d.setInput({fire:true,angle:Math.PI,autoAim:false});d.step(17);
      d.setInput({fire:false});g.reload();d.step(17);d.refresh();return;
    }
    if(trust){
      const e=g.enemies.getSnapshot(front),yaw=Math.atan2(e.y-player.y,e.x-player.x);
      if(kind==='carry'){
        d.setInput({fire:true,angle:Math.PI,autoAim:false});d.step(17);
        d.setInput({fire:false,angle:yaw});d.step(150);
        g.enemies.moveBy(rear,0,38.5,false);
      }else{
        const b=g.enemies.spawn('brute',(player.x+e.x)/2,(player.y+e.y)/2,false,{healthScale:30}).enemy;
        g.enemies.stagger(b.id,2000);d.supportReview.trustBlock=b.id;
      }
      d.step(30);d.refresh();return;
    }
    if(offline){
      const x=(player.x+p.x)/2-u.y*33,y=(player.y+p.y)/2+u.x*33;
      const brute=g.enemies.spawn('brute',x,y,false,{healthScale:30}).enemy;
      g.enemies.stagger(brute.id,4000);d.step(17);
      d.supportReview.blocker=brute.id;
      if(g.supportCarryAlignment)throw Error('False Carry Through alignment');
      d.refresh();
      return;
    }
    d.refresh();
    if(kind==='riposte'?!g.supportRiposteMarks.some(m=>m.id===front):g.supportCarryAlignment?.front!==front)
      throw Error('Support opportunity was not active');
    return;
  }
  throw Error('No clear Support fixture lane');
}

async function advanceSupportReply(frame){
  const d=window.__containmentDebug,g=d.game,{front,rear,u}=d.supportReview;
  if(frame<=2){
    for(const id of [front,rear].filter(Boolean))g.enemies.moveBy(id,u.x*16,u.y*16,false);
    d.step(80);
  }
  if(frame===3){
    const t=g.enemies.getSnapshot(front);
    d.setInput({fire:true,angle:Math.atan2(t.y-g.player.y,t.x-g.player.x),autoAim:false});
    d.step(240);
    d.setInput({fire:false});
    const card=rear?'boon:piercing-rounds':'boon:adrenaline-surge';
    if(!d.events.some(event=>event.type==='card-paid'&&event.card===card))throw Error('Support reply did not settle');
  }
  if(frame===4)d.step(320);
  d.refresh();
}

for(const kind of ['riposte','carry'])SCENARIOS.push({
  id:'support-'+kind+'-marker',state:'playing',viewport:{width:1920,height:1080},
  setup:stageSupportReply,setupArgument:kind,burst:true,frameCount:kind==='carry'?5:4,advanceFrame:advanceSupportReply,
});

async function stageReturnRebound(mode){
  const d=window.__containmentDebug,g=d.game;
  const {angle,mark,origin}=await d.stageGunneryLink('return-round');
  d.invulnerable(true);g.skipStory();
  const ordinary=mode==='r33m-carry-clear';
  const cross=mode==='cross', third=mode==='third'||mode==='paid-clear'||ordinary;
  d.setHandling('piercing-rounds',cross?'b':'a');
  if(g.combat.snapshot.weaponId==='rifle')g.switchWeapon('pistol');
  g.switchWeapon('rifle');
  const step=(ms,fire=false,yaw=angle)=>{d.setInput({x:0,y:0,fire,angle:yaw,autoAim:false});d.step(ms);};
  for(let i=0;i<36&&g.spotterMarkId!==mark;i++)step(1000/60,true);
  step(170);
  const pos=(forward,side=0)=>({x:origin.x+Math.cos(angle)*forward-Math.sin(angle)*side,
    y:origin.y+Math.sin(angle)*forward+Math.cos(angle)*side});
  const spawn=(point,healthScale)=>{
    const {spawned,enemy}=g.enemies.spawn('crawler',point.x,point.y,false,{healthScale});
    if(!spawned)throw Error('Return receiver could not spawn');
    g.enemies.stagger(enemy.id,3500);
    return enemy.id;
  };
  let yaw=angle,expected=mark;
  if(cross){
    Object.assign(g.player,pos(0,49));
    const at=g.enemies.getSnapshot(mark);
    yaw=Math.atan2(at.y-g.player.y,at.x-g.player.x);
  }else{
    const front=g.enemies.getSnapshot(mark);
    g.damage(mark,front.health+front.armor-1);
    expected=spawn(pos(205,third?16:0),mode==='empty'?.03:4);
    if(third)expected=spawn(pos(88,26),4);
  }
  d.events.length=0;d.refresh();
  d.returnReview={yaw,expected,mode};
  if(ordinary){
    g.expedition={...g.expedition,build:{...g.expedition.build,stationCards:['spotter-sight']}};
    g.combat.setBuild(g.expedition.build);
    for(const enemy of g.enemies.snapshot.enemies){
      if(enemy.id===mark)continue;
      g.damage(enemy.id,enemy.health+enemy.armor-(enemy.id===expected?-1:20));
    }
    d.presentation(true);
    g.clearRequested=true;
    d.events.length=0;
    d.setInput({fire:true,angle:yaw,autoAim:false});
    for(let i=0;i<36&&g.status==='playing';i++)d.step(1000/60);
    d.setInput({fire:false});
  }
  if(mode==='paid-clear'){
    for(const enemy of g.enemies.snapshot.enemies)
      if(enemy.health>0)g.damage(enemy.id,enemy.health+enemy.armor-1);
    g.clearRequested=true;
    d.presentation(true);
    d.events.length=0;
    d.setInput({fire:true,angle:yaw,autoAim:false});
    for(let i=0;i<36&&g.status==='playing';i++)d.step(1000/60);
    d.setInput({fire:false});
  }
}

async function advanceReturnRebound(frame){
  const d=window.__containmentDebug,{yaw,expected,mode}=d.returnReview;
  if(frame===1){
    const trace=()=>d.events.find(e=>e.quietTracer);
    d.setInput({fire:true,angle:yaw,autoAim:false});
    for(let i=0;i<46&&!trace();i++)d.step(1000/60);
    d.setInput({fire:false});
    const receipt=d.events.find(e=>e.stationReceipt?.link==='return-round')?.stationReceipt;
    if(!trace()||(mode==='empty'?!!receipt:!receipt?.recipients.includes(expected)))
      throw Error('Unexpected Return Round recipient for '+mode+' '+JSON.stringify(receipt));
    d.step(40);
  }else d.step(320);
}

for(const mode of ['carry','cross','third','empty'])SCENARIOS.push({
  id:'return-rebound-'+mode,state:'playing',viewport:{width:1920,height:1080},
  setup:stageReturnRebound,setupArgument:mode,burst:true,frameCount:3,advanceFrame:advanceReturnRebound,
});

SCENARIOS.push({
  id:'support-carry-offline',state:'playing',viewport:{width:1920,height:1080},
  setup:stageSupportReply,setupArgument:'offline',
  burst:true,frameCount:3,
  advanceFrame:frame=>{
    const d=window.__containmentDebug,g=d.game,{front,blocker}=d.supportReview;
    if(frame===1){
      const e=g.enemies.getSnapshot(front),p=g.player;
      d.setInput({fire:true,angle:Math.atan2(e.y-p.y,e.x-p.x),autoAim:false});d.step(100);
      d.setInput({fire:false});
      if(!d.events.some(event=>event.type==='hit'&&event.targetId===blocker))
        throw Error('Expected off-line brute to intercept the shot');
    }else d.step(320);
  },
});

for(const [name,form] of [['original',null],['carry','a'],['cross','b']])SCENARIOS.push({
  id:'recipe-return-'+name+'-details',state:'reward',viewport:{width:1920,height:1080},setupArgument:form,
  nativeKeys:[['i',80]],required:['[data-mutation="return-round"][data-inspect="true"] .boon-inspect-detail'],
  setup:async form=>{
    await window.__containmentDebug.stageDraft({source:'gunnery',boons:['piercing-rounds'],stationCards:['spotter-sight'],
      ...(form?{handling:{'piercing-rounds':form}}:{}),offerKey:'return-round'});
    window.__containmentDebug.refresh();
    for(let i=0;i<120&&!document.querySelector('[data-mutation="return-round"]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-mutation="return-round"]').focus();
  },
});

const pinnedRecipeScenes = [
  {id:'pinned-recipe-cache',state:'reward',required:['[data-mutation="return-round"] .pinned-recipe-mark'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'gunnery',boons:['piercing-rounds'],stationCards:['spotter-sight'],
      handling:{'piercing-rounds':'b'},offerKey:'return-round'});
    d.game.pinRecipe('return-round');
    d.refresh();
  }},
  ...['dead','complete'].map(state=>({id:'pinned-recipe-'+state,state,setupArgument:state,
    required:['.recipe-pursuit [data-recipe-next][data-recipe-pin="return-round"]',
      '.recipe-pursuit [data-recipe-next][data-recipe-pin="ice-stitch"]'],setup:async outcome=>{
      const d=window.__containmentDebug,g=d.game;
      await d.stageIceStitch();
      g.pause();
      g.pinRecipe('return-round');
      g.combat.recordProtocolTrigger('ice-stitch',g.player);
      g.status=outcome;
      d.refresh();
    }})),
  {id:'pinned-recipe-loadout',state:'paused',required:['#resume','.recipe-pursuit:has-text("Return Round")'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.gotoRoom('swarm-junction');
    d.setKit({dash:'frost-trail',tactical:'cryo-nova',power:'glacier',overdrive:'whiteout'},
      {'ability:cryo-nova':{tier:1,level:2}});
    d.grantBoons(['cryogenic','permafrost','adrenaline-surge:a','piercing-rounds:b','shock-absorber:b',
      'spreading-nova','twin-glacier','shard-harvest','blitz-reset']);
    d.grantStationCards(['spotter-sight','ice-stitch']);
    d.game.pause();
    d.game.pinRecipe('return-round');
    d.refresh();
    for(let i=0;i<900&&!document.querySelector('[data-pause-tab=loadout]');i++)await new Promise(requestAnimationFrame);
    document.querySelector('[data-pause-tab=loadout]').click();
  }},
];
for(const scene of pinnedRecipeScenes)SCENARIOS.push(
  {...scene,viewport:{width:1920,height:1080}},
  {...scene,id:scene.id+'-720',viewport:{width:1280,height:720}},
  ...(scene.state==='paused'?[{...scene,id:scene.id+'-768',viewport:{width:1366,height:768}}]:[]),
);

SCENARIOS.push({
  id:'pinned-recipe-signal',state:'reward',viewport:{width:1920,height:1080},
  required:['[data-signal="gunnery"] .pinned-recipe-mark'],setup:async()=>{
    const d=window.__containmentDebug,g=d.game;
    await d.stageDraft({source:'cryo',kit:{dash:'evade',tactical:'cryo-nova'},
      stationCards:['spotter-sight'],boons:['piercing-rounds'],signalSource:'gunnery'});
    g.pinRecipe('return-round');
    d.refresh();
    const offer=g.rewardOffers.find(card=>g.signalOptions(card.key).includes('gunnery'));
    const card=()=>document.querySelector(`[data-mutation="${offer.key}"]`);
    for(let i=0;i<900&&!card();i++)await new Promise(requestAnimationFrame);
    card().click();
    document.querySelector('[data-handling="original"], [data-handling="level"]')?.click();
  },
});

SCENARIOS.push({
  id:'r31t-ice-reload',state:'playing',viewport:{width:1920,height:1080},burst:true,frameCount:3,
  setup:async()=>{
    const d=window.__containmentDebug,g=d.game,{angle,mark}=await d.stageIceStitch();
    d.invulnerable(true);g.skipStory();
    g.pending=[];g.guardianGroundUntil=g.elapsed+30;
    g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
    d.setInput({fire:true,angle,autoAim:false});
    for(let i=0;i<45&&g.spotterMarkId!==mark;i++)d.step(1000/60);
    d.setInput({fire:false,angle});g.useAbility('tactical');d.step(240);g.reload();d.step(150);
  },
  advanceFrame:frame=>{
    const d=window.__containmentDebug,g=d.game;
    if(frame===1){
      for(let i=0;i<60&&g.combat.snapshot.reloading;i++)d.step(1000/60);
    }else if(frame===2){
      const target=g.enemies.getSnapshot(g.spotterMarkId);
      const angle=Math.atan2(target.y-g.player.y,target.x-g.player.x);
      d.setInput({fire:true,angle,autoAim:false});d.step(17);
      d.setInput({fire:false});
      for(let i=0;i<24&&!d.events.some(e=>e.stationReceipt?.link==='ice-stitch');i++)d.step(1000/60);
      d.step(34);
    }
  },
});

for(const kind of ['carry','riposte'])SCENARIOS.push({
  id:'r31t-'+kind+'-trust',state:'playing',viewport:{width:1920,height:1080},burst:true,frameCount:3,
  setup:stageSupportReply,setupArgument:'trust-'+kind,
  advanceFrame:frame=>{
    const d=window.__containmentDebug,g=d.game,{kind,front,rear}=d.supportReview;
    const e=g.enemies.getSnapshot(front),p=g.player,yaw=Math.atan2(e.y-p.y,e.x-p.x);
    if(frame===1){
      if(kind==='carry')g.enemies.moveBy(rear,0,-.5,false);
      else g.enemies.moveBy(d.supportReview.trustBlock,0,120,false);
      d.step(34);
    }else{
      d.setInput({fire:true,angle:yaw,autoAim:false});d.step(17);d.setInput({fire:false});d.step(230);
    }
  },
});

SCENARIOS.push({
  id:'r32m-paid-return-clear',state:'reward',viewport:{width:1920,height:1080},
  burst:true,frameCount:3,allowPanelScroll:true,required:['.record-first-payment'],
  setup:stageReturnRebound,setupArgument:'paid-clear',
  advanceFrame:frame=>window.__containmentDebug.step(frame===1?300:1600),
});

SCENARIOS.push({
  id:'r32m-paid-thermal-clear',state:'reward',viewport:{width:1920,height:1080},allowPanelScroll:true,
  required:['.record-first-payment'],
  setup:async()=>{
    const d=window.__containmentDebug,g=d.game;
    await d.stageGunneryLink('return-round');
    g.skipStory();
    d.presentation(true);
    g.combat.setBuild({...g.combat.build,mutations:[...g.combat.build.mutations,'thermal-shock']});
    const [target]=g.targets(), enemy=g.enemies.getSnapshot(target.id);
    g.damage(enemy.id,enemy.health+enemy.armor-1);
    g.clearRequested=true;
    g.mutations.applyAbilityStatus(target,'burn',1500);
    // Deliver the second status in the normal simulation step, before room clear.
    const update=g.updateBullets;
    g.updateBullets=function(...args){
      this.updateBullets=update;
      this.mutations.applyAbilityStatus(target,'chill',1);
      return update.apply(this,args);
    };
    d.step(1000/60);
  },
});

async function stageDistantReturn(){
  const d=window.__containmentDebug,g=d.game;
  const {mark}=await d.stageGunneryLink('return-round');
  d.invulnerable(true);g.skipStory();
  // Original form: the lethal rear contact leaves only the mark alive for the fallback.
  if(g.combat.snapshot.weaponId==="rifle")g.switchWeapon("pistol");g.switchWeapon("rifle");
  Object.assign(g.player,{x:230,y:440});
  d.setInput({fire:true,angle:0,autoAim:false});
  for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(1000/60);
  d.setInput({fire:false});d.step(170);
  g.bullets=[];
  g.enemies.moveBy(mark,366-g.enemies.getSnapshot(mark).x,440-g.enemies.getSnapshot(mark).y,false);
  const rear=g.enemies.spawn('crawler',600,440,false,{healthScale:.03}).enemy;
  g.enemies.stagger(rear.id,3500);
  d.events.length=0;d.refresh();
  d.returnReview={yaw:0,expected:mark,mode:'distant'};
}

SCENARIOS.push({
  id:'r32s-distant-return',state:'playing',viewport:{width:1920,height:1080},
  setup:stageDistantReturn,burst:true,frameCount:3,advanceFrame:advanceReturnRebound,
});

SCENARIOS.push({
  id:'r32s-riposte-reload',state:'playing',viewport:{width:1920,height:1080},burst:true,frameCount:3,
  setup:stageSupportReply,setupArgument:'reload-riposte',
  advanceFrame:frame=>{
    const d=window.__containmentDebug,g=d.game;
    const t=g.enemies.getSnapshot(d.supportReview.front);
    const yaw=Math.atan2(t.y-g.player.y,t.x-g.player.x);
    if(frame===1){
      d.setInput({fire:true,angle:yaw,autoAim:false});d.step(300);
      d.setInput({fire:false});
    }else{
      d.step(g.combat.snapshot.reloadRemainingMs+20);
    }
    d.refresh();
  },
});

// Desktop recipe-decision gallery. The compact images are reductions of these captures.
const recipeDecisionScenes = [
  ...['recipe-return-original','recipe-return-carry','recipe-return-cross','recipe-return-cross-details',
    'pinned-recipe-loadout','gunnery-cache','gunnery-cache-links','ice-stitch-offer']
    .flatMap(id=>SCENARIOS.filter(scene=>scene.id===id)),
  ...[
    ['bank-warrant',{kit:{dash:'evade',tactical:'seismic-slam'},boons:['ricochet-rounds'],handling:{'ricochet-rounds':'a'}}],
    ['switchyard',{kit:{dash:'evade',tactical:'overload'}}],
  ].map(([id,kit])=>({id:'recipe-face-'+id,state:'reward',setupArgument:{...kit,offerKey:id},
    required:[`[data-mutation="${id}"]`],setup:async kit=>{
      await window.__containmentDebug.stageDraft({source:'gunnery',depth:6,stationCards:['spotter-sight'],...kit});
    }})),
  {id:'recipe-repeat-unused',state:'dead',required:['[data-recipe-next]:has-text("Repeat Return Round")','[data-repeat-ask]:has-text("Carry Through")'],setup:async()=>{
    const d=window.__containmentDebug;
    await d.stageDraft({source:'gunnery',boons:['piercing-rounds'],stationCards:['spotter-sight'],
      handling:{'piercing-rounds':'a'},offerKey:'return-round'});
    d.game.pinRecipe('return-round');
    d.grantStationCards(['return-round']);
    d.game.status='dead';
    d.refresh();
  }},
];
for(const scene of recipeDecisionScenes)for(const [width,height] of [[1920,1080],[1280,720]]) {
  SCENARIOS.push({...scene,id:`${scene.id}-decision-${height}`,viewport:{width,height},allowPanelScroll:true});
}


SCENARIOS.push({
  id:'r33m-carry-clear',state:'reward',viewport:{width:1920,height:1080},allowPanelScroll:true,
  required:['.record-first-payment'],setup:stageReturnRebound,setupArgument:'r33m-carry-clear',
});

async function stageClosingThermalShot(boundary){
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom(boundary==='complete'?'overload-floor':'breached-loading-bay',{seed:1729,runStructure:true,rig:'cryo'});
  d.presentation(true);g.skipStory();g.enemies.reset();g.bullets=[];g.pending=[];g.guardianGroundUntil=g.elapsed+30;
  d.setKit({dash:'frost-trail',tactical:'cryo-nova',power:'napalm-charge',overdrive:'meltdown'});
  d.grantBoons(['thermal-shock']);
  const {enemy}=g.enemies.spawn('crawler',g.player.x+50,g.player.y,false,{healthScale:2});
  const body=g.enemies.getSnapshot(enemy.id);
  g.damage(enemy.id,body.health+body.armor-1);
  g.clearRequested=true;
  const target=g.targets().find(t=>t.id===enemy.id);
  g.mutations.applyAbilityStatus(target,'burn',1500);
  const update=g.updateBullets;
  g.updateBullets=function(...args){
    this.updateBullets=update;
    this.mutations.applyAbilityStatus(target,'chill',1);
    return update.apply(this,args);
  };
  d.step(1000/60);
  if(boundary==='continue'){
    d.refresh();
    if(!g.continueRun())throw Error('Missing readable Reward checkpoint');
    d.refresh();
  }
  if(boundary==='supply-focus'){
    for(let i=0;i<120&&!document.querySelector('#skip-clear-record');i++){
      await new Promise(requestAnimationFrame);
      d.refresh();
    }
    document.querySelector('#skip-clear-record').focus();
  }
}

SCENARIOS.push({
  id:'r33m-thermal-debrief',state:'complete',viewport:{width:1920,height:1080},allowPanelScroll:true,
  required:['.record-first-payment'],setup:stageClosingThermalShot,setupArgument:'complete',
},{
  id:'r33m-supply-focus',state:'reward',viewport:{width:1920,height:1080},allowPanelScroll:true,
  required:['[data-purchase]:focus-visible'],setup:stageClosingThermalShot,setupArgument:'supply-focus',
  nativeKeys:[['Enter',0]],
});

SCENARIOS.push({
  id:'r34x-thermal-continue',state:'reward',viewport:{width:1920,height:1080},allowPanelScroll:true,
  required:['.record-first-payment:has-text("Steam blast")'],setup:stageClosingThermalShot,setupArgument:'continue',
});
SCENARIOS.push({
  id:'r34x-closing-q',state:'reward',viewport:{width:1920,height:1080},allowPanelScroll:true,
  required:['.record-first-payment:has-text("Shard Harvest")'],nativeKeys:[['q',120]],
  setup:async()=>{
    const d=window.__containmentDebug,g=d.game;
    await d.gotoRoom('breached-loading-bay',{seed:1729,runStructure:true,rig:'cryo'});
    d.presentation(true);g.skipStory();g.enemies.reset();g.bullets=[];g.pending=[];g.guardianGroundUntil=g.elapsed+30;
    d.setKit({dash:'frost-trail',tactical:'cryo-nova',power:'glacier',overdrive:'whiteout'});
    d.grantBoons(['shard-harvest']);
    const p=g.player,front=g.enemies.spawn('crawler',p.x+65,p.y,false,{healthScale:2}).enemy;
    const rear=g.enemies.spawn('crawler',p.x+80,p.y+15,false,{healthScale:2}).enemy;
    for(const enemy of [front,rear])g.damage(enemy.id,enemy.health+enemy.armor-1);
    g.mutations.applyAbilityStatus(front,'chill',1);
    g.clearRequested=true;d.refresh();
    while(!d.canStepNative||d.renderer.roomLoading)await new Promise(requestAnimationFrame);
    document.querySelector('#world').focus();
  },
});

// Round 33 contact cues, played with the native weapon and station listeners.
for (const [mode, frames] of [['pistol-finisher',4],['pilot-slots',3],['lethal-ice-swap',3]]) {
 SCENARIOS.push({
  id: 'r33c-'+mode, state:'playing', burst:true, frameCount: frames, setupArgument:mode,
  setup:async mode=>{
   const d=window.__containmentDebug,g=d.game,ice=mode==='lethal-ice-swap';
   const {angle,mark:id,extra}=ice?await d.stageIceStitch():await d.stageGunneryLink('pilot-light');
   d.invulnerable(true);g.skipStory();
   g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
   d.setInput({fire:true,angle,autoAim:false});
   for(let i=0;i<45&&g.spotterMarkId!==id;i++)d.step(1000/60);
   if(g.spotterMarkId!==id)throw Error('Missing fixture mark');
   d.setInput({fire:false,angle});
   const mark=g.enemies.getSnapshot(id);
   if(ice){g.useAbility('tactical');d.step(240);}
   else{
    d.step(1000/60);
    g.mutations.applyAbilityStatus(mark,'burn',1,4,undefined,true,'pyro');
    const e=g.enemies.spawn('crawler',extra[0].x,extra[0].y,false,{healthScale:4}).enemy;
    g.enemies.stagger(e.id,3000);d.step(150);
   }
   const target=g.enemies.getSnapshot(ice ? id : 2);
   if(mode==='pistol-finisher')g.damage(target.id,target.health+target.armor-24);
   if(mode==='pilot-slots')for(const [x,y] of [[-45,73],[-31,-76]]){
    const e=g.enemies.spawn('crawler',mark.x+x,mark.y+y,false,{healthScale:4}).enemy;
    g.enemies.stagger(e.id,3000);g.damage(e.id,e.health+e.armor-1);
   }
   if(mode==='lethal-ice-swap'){
    g.damage(target.id,target.health+target.armor-1);g.switchWeapon('rifle');d.step(340);
   }
   const cue=id=>g.gunneryView?.cues.find(c=>c.firingTarget===id);
   if(cue(target.id)?.readiness!==(mode==='pistol-finisher'?'line-up':'fire-now'))throw Error('Unexpected '+mode+' opening '+JSON.stringify({target:target.id, view:g.gunneryView, gun:g.combat.snapshot.weaponId}));
   d.r33c={mode,target:target.id,at:target};
   d.events.length=0;d.refresh();
  },
  advanceFrame:frame=>{
   const d=window.__containmentDebug,g=d.game,q=d.r33c,link=q.mode==='lethal-ice-swap'?'ice-stitch':'pilot-light';
   if(frame===1&&q.mode==='pistol-finisher'){
    const original=g.enemies.getSnapshot(q.target);
    const yaw=Math.atan2(original.y-g.player.y,original.x-g.player.x);
    d.setInput({fire:true,angle:yaw,autoAim:false});d.step(17);d.setInput({fire:false});d.step(300);
    if(g.enemies.getSnapshot(q.target)?.health>0||d.events.some(e=>e.stationReceipt?.link===link))throw Error('Expected unpaid execution');
    const e=g.enemies.spawn('crawler',q.at.x,q.at.y,false,{healthScale:4}).enemy;
    q.target=e.id;g.enemies.stagger(e.id,3000);d.step(100);
    if(!g.gunneryView?.cues.some(c=>c.firingTarget===e.id&&c.readiness==='fire-now'))throw Error('Healthy receiver did not brighten');
   }else if(frame===(q.mode==='pistol-finisher'?2:1)){
    const target=g.enemies.getSnapshot(q.target),yaw=Math.atan2(target.y-g.player.y,target.x-g.player.x);
    d.setInput({fire:true,angle:yaw,autoAim:false});d.step(17);d.setInput({fire:false});
    for(let i=0;i<36&&!d.events.some(e=>e.stationReceipt?.link===link);i++)d.step(1000/60);
    const paid=d.events.find(e=>e.stationReceipt?.link===link);
    if(!paid||(link==='ice-stitch'&&paid.stationReceipt.recipients.length!==2))throw Error('Expected native link payment');
   }else d.step(300);
   d.refresh();
  }
 });
}

const gunneryContactOrderSetup = async ({kind}) => {
  const d=window.__containmentDebug,g=d.game,step=1000/60;
  const yard=kind==='departing',moving=kind==='moving';
  const {mark,angle,extra}=await d.stageGunneryLink(yard?'switchyard':'pilot-light');
  d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});
  for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(step);
  d.setInput({fire:false,angle});
  for(let i=0;i<30&&(!g.combat.canDischarge||g.bullets.length);i++)d.step(step);
  const seed=g.targets().find(t=>t.id===mark);
  if(!seed)throw Error('Missing sight mark');
  let at=extra[0], velocity;
  if(yard){
    for(const sign of [1,-1]){
      const dx=-Math.sin(angle)*sign,dy=Math.cos(angle)*sign;
      const start={x:seed.x+dx*140,y:seed.y+dy*140};
      if(d.canStand(start.x,start.y,16)&&d.canStand(start.x+dx*60,start.y+dy*60,16)){
        at=start;velocity={x:dx*500,y:dy*500};break;
      }
    }
    if(!velocity)throw Error('No clear fleeing flank');
  }
  const spawn=g.enemies.spawn('crawler',at.x,at.y,false,{healthScale:4});
  if(!spawn.spawned)throw Error('Missing forecast receiver');
  const receiver=spawn.enemy.id;
  g.enemies.stagger(receiver,3000);
  if(yard)g.mutations.applyAbilityStatus(seed,'shock',1300,undefined,undefined,false,'arc');
  else g.mutations.applyAbilityStatus(seed,'burn',1,4,undefined,true,'pyro');
  const targetId=yard?mark:receiver;
  const target=()=>g.targets().find(t=>t.id===targetId);
  const staticMs=g.gunneryShot(target(),g.targets()).contactMs;
  if(moving){
    const dx=g.player.x-at.x,dy=g.player.y-at.y,l=Math.hypot(dx,dy);
    velocity={x:dx/l*410,y:dy/l*410};
  }
  if(velocity)g.mutations.launchAbility(g.targets().find(t=>t.id===receiver),velocity.x,velocity.y);
  if(!yard){
    g.abilities.addZone('napalm-charge',at,120,1500,1);
    g.abilities.zones.at(-1).tick=Math.ceil(staticMs/step)*step-(moving?0:.25);
  }
  d.events.length=0;
  d.settlePresentation(9);
  const cue=g.gunneryView?.cues.find(c=>c.firingTarget===targetId);
  if(cue?.readiness!==(moving?'fire-now':'line-up'))throw Error(`Unexpected ${kind} cue ${cue?.readiness}`);
  window.__r29cFrame=frame=>{
    if(frame===1){
      const t=target(),yaw=Math.atan2(t.y-g.player.y,t.x-g.player.x);
      d.setInput({fire:true,angle:yaw,autoAim:false});d.step(step);d.setInput({fire:false});
      for(let i=0;i<45&&g.bullets.some(b=>b.kind==='player');i++)d.step(step);
      const paid=d.events.some(e=>e.stationReceipt?.link===(yard?'switchyard':'pilot-light'));
      if(paid!==moving)throw Error(`Unexpected ${kind} settlement ${paid}`);
      return;
    }
    d.step(180);
  };
};
for(const kind of ['napalm-first','moving','departing'])SCENARIOS.push({
  ...gunnerySequence('r34c-'+kind,gunneryContactOrderSetup),setupArgument:{kind},
  viewport:{width:1920,height:1080},
});

// r35t: the cue is only bright for a shot or footstep that can still pay. Each sequence is setup, the native
// shot or step, then aftermath; a setup that does not read as intended fails the scene.
const r35tMark = async () => {
  const d=window.__containmentDebug,g=d.game,step=1000/60;
  const {mark,angle}=await d.stageGunneryLink('switchyard');
  d.invulnerable(true);g.skipStory();
  g.switchWeapon(g.combat.snapshot.weaponId==='rifle'?'pistol':'rifle');
  d.setInput({fire:true,angle,autoAim:false});
  for(let i=0;i<36&&g.spotterMarkId!==mark;i++)d.step(step);
  d.setInput({fire:false,angle});
  for(let i=0;i<30&&(!g.combat.canDischarge||g.bullets.length);i++)d.step(step);
  const seed=g.targets().find(t=>t.id===mark);
  if(!seed)throw Error('Missing sight mark');
  const along={x:Math.cos(angle),y:Math.sin(angle)};
  const flank=(side,reach)=>{
    const spawn=g.enemies.spawn('crawler',seed.x-along.y*side*reach,seed.y+along.x*side*reach,false,{healthScale:4});
    if(!spawn.spawned)throw Error('Missing flank');
    g.enemies.stagger(spawn.enemy.id,2500);
    return spawn.enemy.id;
  };
  g.enemies.stagger(mark,2500);
  return {d,g,step,mark,angle,seed,along,flank};
};
const r35tShot = (q,yaw) => {
  const {d,g,step}=q;
  d.setInput({fire:true,angle:yaw,autoAim:false});d.step(step);d.setInput({fire:false,angle:yaw});
  for(let i=0;i<45&&g.bullets.some(b=>b.kind==='player');i++)d.step(step);
};
const r35tCues = (g) => (g.gunneryView?.cues??[]).filter(c=>c.link==='switchyard');
// Playwright serialises a scene's setup, so the shared helpers travel inside its source.
const r35tSetup = (body) => new Function('argument',`
  window.__r35tMark=${r35tMark.toString()};
  window.__r35tShot=${r35tShot.toString()};
  window.__r35tCues=${r35tCues.toString()};
  return (${body.toString()})(argument);
`);
const r35tReceding = async ({moving}) => {
  const q=await window.__r35tMark(),{d,g,mark,angle,seed,along,flank}=q;
  flank(1,40);
  const still=g.gunneryShot(seed,g.targets()).contactMs;
  if(moving)g.mutations.launchAbility(g.targets().find(t=>t.id===mark),along.x*360,along.y*360);
  g.mutations.applyAbilityStatus(g.targets().find(t=>t.id===mark),'shock',still+12,undefined,undefined,false,'arc');
  d.events.length=0;d.settlePresentation(9);
  const cue=window.__r35tCues(g)[0];
  if(cue?.readiness!==(moving?'line-up':'fire-now'))throw Error('Unexpected receding cue '+cue?.readiness);
  window.__r29cFrame=frame=>{
    if(frame===1){
      window.__r35tShot(q,angle);
      const paid=d.events.some(e=>e.stationReceipt?.link==='switchyard');
      if(paid===moving)throw Error('Unexpected receding settlement '+paid);
    }else d.step(220);
  };
};
const r35tFlanks = async () => {
  const q=await window.__r35tMark(),{d,g,mark,angle,along,flank}=q;
  const near=flank(1,40),far=flank(-1,140);
  g.mutations.launchAbility(g.targets().find(t=>t.id===far),along.y*500,-along.x*500);
  g.mutations.applyAbilityStatus(g.targets().find(t=>t.id===mark),'shock',1500,undefined,undefined,false,'arc');
  d.events.length=0;d.settlePresentation(9);
  const read=Object.fromEntries(window.__r35tCues(g).map(c=>[c.recipients[0],c.readiness]));
  if(read[near]!=='fire-now'||read[far]!=='line-up')throw Error('Unexpected flank cues '+JSON.stringify(read));
  window.__r29cFrame=frame=>{
    if(frame===1){
      window.__r35tShot(q,angle);
      const paid=d.events.find(e=>e.stationReceipt?.link==='switchyard')?.stationReceipt;
      if(paid?.recipients.join()!==String(near))throw Error('Only the lit flank should pay: '+JSON.stringify(paid?.recipients));
    }else d.step(220);
  };
};
// A warned hatch arrival that lands on the line while the round is in the air.
const r35tHatch = async () => {
  const q=await window.__r35tMark(),{d,g,mark,angle,along,flank}=q;
  flank(1,40);
  g.mutations.applyAbilityStatus(g.targets().find(t=>t.id===mark),'shock',1500,undefined,undefined,false,'arc');
  d.settlePresentation(9);
  if(window.__r35tCues(g)[0]?.readiness!=='fire-now')throw Error('The clear shot should read bright');
  const at={x:g.player.x+along.x*74,y:g.player.y+along.y*74};
  g.pending.push({type:'crawler',x:at.x,y:at.y,elite:false,delay:30,options:{closeIngress:true,healthScale:4}});
  g.emit({type:'enemy-warning',x:at.x,y:at.y,radius:38,durationMs:650});
  d.events.length=0;d.refresh();
  if(window.__r35tCues(g)[0]?.readiness!=='line-up')throw Error('The arrival should dim the shot');
  window.__r29cFrame=frame=>{
    if(frame===1){
      window.__r35tShot(q,angle);
      if(d.events.some(e=>e.stationReceipt?.link==='switchyard'))throw Error('The arrival should have caught the round');
    }else d.step(220);
  };
};
// Cold Crossing's final footstep: a chilled pursuer standing in the lane, or leaving it.
const r35tCold = async ({moving}) => {
  const d=window.__containmentDebug,g=d.game;
  const {angle}=await d.stageFlightDeck(true);
  g.skipStory();d.invulnerable(true);g.enemies.reset();g.bullets=[];g.pending=[];g.guardianGroundUntil=g.elapsed+30;
  const x=Math.cos(angle),y=Math.sin(angle);
  d.setInput({x,y,angle,fire:false});d.step(17);g.useAbility('dash');
  for(let i=0;i<35&&!g.flightDeckSite;i++)d.step(17);
  const site=g.flightDeckSite;
  d.setInput({x:-x,y:-y,angle});
  while(Math.hypot(g.player.x-site.at.x,g.player.y-site.at.y)>55)d.step(17);
  d.setInput({x:0,y:0,angle});
  const actor=g.enemies.spawn('crawler',site.at.x+x*62-y*38,site.at.y+y*62+x*38,false,{healthScale:4}).enemy;
  g.mutations.applyAbilityStatus(actor,'chill',2,undefined,'cryo-nova',false);
  if(moving)g.mutations.launchAbility(actor,-y*400,x*400);
  else g.enemies.stagger(actor.id,1500);
  d.events.length=0;d.settlePresentation(9);
  const cue=g.flightDeckSite?.cue;
  if(!cue||cue.bright===moving)throw Error('Unexpected pad cue '+JSON.stringify(cue));
  window.__r29cFrame=frame=>{
    if(frame===1){
      d.setInput({x:-x,y:-y,angle});
      for(let i=0;i<20&&!g.flightDeckSite?.entries;i++)d.step(17);
      d.setInput({x:0,y:0,angle});d.step(34);
      const froze=d.events.some(e=>e.flightDeckPayment?.card==='cold-crossing');
      if(froze===moving)throw Error('Unexpected Cold Crossing settlement '+froze);
    }else d.step(240);
  };
};
for(const [id,setup,setupArgument] of [
  ['r35t-receding-mark',r35tSetup(r35tReceding),{moving:true}],
  ['r35t-standing-mark',r35tSetup(r35tReceding),{moving:false}],
  ['r35t-two-flanks',r35tSetup(r35tFlanks),{}],
  ['r35t-hatch-arrival',r35tSetup(r35tHatch),{}],
  ['r35t-cold-leaving',r35tCold,{moving:true}],
  ['r35t-cold-standing',r35tCold,{moving:false}],
])SCENARIOS.push({...gunnerySequence(id,setup),setupArgument,viewport:{width:1920,height:1080}});

// r35r: the earned move, named and kept through the ending.
// The final footstep onto the pad, with one light and one resistant pursuer chilled in the lane (or two near the pad).
const r35rPad = async ({cold}) => {
  const d=window.__containmentDebug,g=d.game;
  const {angle}=await d.stageFlightDeck(cold);
  g.skipStory();d.presentation(true);d.invulnerable(true);g.enemies.reset();g.bullets=[];g.pending=[];g.guardianGroundUntil=g.elapsed+30;
  const x=Math.cos(angle),y=Math.sin(angle);
  d.setInput({x,y,angle,fire:false});d.step(17);g.useAbility('dash');
  for(let i=0;i<35&&!g.flightDeckSite;i++)d.step(17);
  const site=g.flightDeckSite;
  d.setInput({x:-x,y:-y,angle});
  while(Math.hypot(g.player.x-site.at.x,g.player.y-site.at.y)>55)d.step(17);
  d.setInput({x:0,y:0,angle});
  for(const [type,along,side,resistant] of cold?[['crawler',45,0,false],['brute',85,0,true]]:[['crawler',30,38,false],['crawler',30,-38,false]]){
    const foe=g.enemies.spawn(type,site.at.x+x*along-y*side,site.at.y+y*along+x*side,false,{healthScale:4,controlResistant:resistant}).enemy;
    if(cold)g.mutations.applyAbilityStatus(foe,'chill',2,undefined,'cryo-nova',false);
  }
  d.events.length=0;d.settlePresentation(9);
  window.__r29cFrame=frame=>{
    if(frame===1){
      d.setInput({x:-x,y:-y,angle});
      for(let i=0;i<24&&!g.flightDeckSite?.entries;i++)d.step(17);
      d.setInput({x:0,y:0,angle});d.step(34);
      const wanted=cold?'Froze 1, staggered 1 in lane':'Staggered 2 on return';
      const paid=d.events.find(e=>e.flightDeckPayment?.card===(cold?'cold-crossing':'return-pad'));
      if(paid?.outcome!==wanted)throw Error('Expected "'+wanted+'", got '+paid?.outcome);
    }else d.step(240);
  };
};
// Vortex Nova pulling one enemy that the nova itself cannot reach: the pull alone is the payment.
const r35rPull = async () => {
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('breached-loading-bay',{seed:1729,runStructure:true,rig:'cryo'});
  d.presentation(true);d.invulnerable(true);g.skipStory();g.enemies.reset();g.pending=[];g.bullets=[];g.guardianGroundUntil=g.elapsed+30;
  d.setKit({dash:'evade',tactical:'cryo-nova'});d.grantBoons(['spreading-nova']);
  const p=g.player;let found;
  for(let i=0;i<16&&!found;i++){
    const a=i*Math.PI/8,x=p.x+250*Math.cos(a),y=p.y+250*Math.sin(a);
    if(!d.canStand(x,y,18))continue;
    const foe=g.enemies.spawn('crawler',x,y,false,{healthScale:4}).enemy;
    if(foe&&!g.abilities.nearby(p,210).some(v=>v.id===foe.id)&&g.abilities.nearby(p,260).some(v=>v.id===foe.id))found=foe.id;
    else if(foe)g.enemies.remove(foe.id,'fixture');
  }
  d.events.length=0;d.settlePresentation(9);
  window.__r29cFrame=frame=>{
    if(frame===1){
      g.useAbility('tactical');d.step(60);
      if(!d.events.some(e=>e.card==='boon:spreading-nova'&&e.outcome==='pulled 1 in'))throw Error('The pull alone should be credited');
    }else d.step(260);
  };
};
const r35rEnding = async ({outcome,kind,at='.debrief-recipe'}) => {
  const d=window.__containmentDebug,g=d.game;
  if(kind==='core'){
    await d.gotoRoom('breached-loading-bay',{seed:1729,runStructure:true,rig:'cryo'});
    d.presentation(true);d.invulnerable(true);g.skipStory();g.enemies.reset();g.pending=[];g.bullets=[];
    d.setKit({dash:'evade',tactical:'cryo-nova'});
    for(const dy of [-40,0,40])g.enemies.spawn('crawler',g.player.x+70,g.player.y+dy,false,{healthScale:4});
    g.useAbility('tactical');d.step(100);g.enemies.reset();
  }else{
    await d.stageFlightDeck(true);d.presentation(true);g.skipStory();
    g.stationHost.deckPaid('cold-crossing',{x:g.player.x,y:g.player.y},'Froze 1, staggered 1 in lane',[1,2],1);
    d.step(17);
  }
  g.status=outcome;d.refresh();
  for(let i=0;i<900&&!document.querySelector('.debrief-recipe');i++){d.step(17);await new Promise(requestAnimationFrame);}
  const target=document.querySelector(at);
  for(let box=target.closest('details');box;box=box.parentElement?.closest('details'))box.open=true;
  target.scrollIntoView({block:'center'});
};
const r35rStart = async ({repeat}) => {
  const d=window.__containmentDebug,g=d.game;
  g.newRun(1729,repeat==='core'?{}:{recipePin:'cold-crossing'});
  if(repeat==='core')g.setRepeatCore('cryo-nova');
  d.refresh();
};
const r35rDormant = async () => {
  const d=window.__containmentDebug,g=d.game;
  await d.stageDraft({source:'cryo',depth:6,kit:{dash:'ram',tactical:'seismic-slam'},stationCards:['return-pad']});
  // The shape an edition-7 save holding Rebound loads into: the card kept, one free reroll granted.
  const {build,run}=g.expedition;
  g.expedition={...g.expedition,build:{...build,stationCards:[...build.stationCards,'rebound']},run:{...run,rerollTokens:1,stationClaims:{...run.stationClaims,rebound:4}}};
  d.refresh();
};
SCENARIOS.push(
  {...gunnerySequence('r35r-cold-mixed',r35rPad),setupArgument:{cold:true},viewport:{width:1920,height:1080}},
  {...gunnerySequence('r35r-pad-first',r35rPad),setupArgument:{cold:false},viewport:{width:1920,height:1080}},
  {...gunnerySequence('r35r-vortex-pull',r35rPull),viewport:{width:1920,height:1080}},
  ...['dead','complete'].flatMap(outcome=>[
    {id:`r35r-pad-ending-${outcome}`,state:outcome,allowPanelScroll:true,viewport:{width:1920,height:1080},setup:r35rEnding,setupArgument:{outcome,kind:'pad'},required:['.debrief-recipe [data-recipe-next]','[data-station-debrief="return-pad"]']},
    {id:`r35r-core-ending-${outcome}`,state:outcome,allowPanelScroll:true,viewport:{width:1920,height:1080},setup:r35rEnding,setupArgument:{outcome,kind:'core'},required:['[data-recipe-pin="core:cryo-nova"]']},
  ]),
  {id:'r35r-start-repeat-core',state:'reward',viewport:{width:1920,height:1080},setup:r35rStart,setupArgument:{repeat:'core'},required:['[data-repeat-question]']},
  {id:'r35r-start-repeat-cold',state:'reward',viewport:{width:1920,height:1080},setup:r35rStart,setupArgument:{repeat:'cold'},required:['[data-repeat-question]']},
  {id:'r35r-dormant-cache',state:'reward',viewport:{width:1920,height:1080},setup:r35rDormant,required:['.dormant-card']},
);
SCENARIOS.push(...['dead','complete'].map(outcome=>(
  {id:`r35r-pad-role-${outcome}`,state:outcome,allowPanelScroll:true,viewport:{width:1920,height:1080},setup:r35rEnding,setupArgument:{outcome,kind:'pad',at:'[data-station-debrief="return-pad"]'},required:['[data-station-debrief="return-pad"]:visible']}
)));

// r35o: the named follow-up. Signal and Cache for a station tool, with the missing-part and late cases.
const r35oFollowUp = async ({source,tool,depth,kit,then}) => {
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Follow-up step did not appear');};
  await d.stageDraft({source,depth,kit,offerKey:tool});
  d.refresh();
  const card=()=>document.querySelector(`[data-mutation="${tool}"]`);
  await until(card);
  if(then==='signal'){card().click();await until(()=>document.querySelector('[data-follow-up]'));return;}
  const next=g.followUp(tool);
  if(!next||!g.chooseOffer(tool,next.source))throw Error('No follow-up to take');
  if(g.status==='route')g.route(g.node.next[0]);
  await until(()=>g.status==='playing');
  await d.prepare();
  d.presentation(true);g.skipStory();
  for(let i=0;i<900&&g.status==='playing';i++){g.enemies.reset();g.pending=[];g.pools=[];g.clearRequested=true;d.step(17);}
  d.presentation(false);d.refresh();
  await until(()=>g.cacheStep&&document.querySelector('.choice-card[data-mutation]'));
};
SCENARIOS.push(...[
  ['deck-link',{source:'flight-deck',tool:'return-pad',depth:9,kit:{dash:'evade',tactical:'cryo-nova'}},'cold-crossing'],
  ['deck-part',{source:'flight-deck',tool:'return-pad',depth:9,kit:{dash:'evade'}},null],
  ['gunnery-link',{source:'gunnery',tool:'spotter-sight',depth:9,kit:{dash:'evade',tactical:'cryo-nova'}},'ice-stitch'],
  ['gunnery-part',{source:'gunnery',tool:'spotter-sight',depth:9,kit:{dash:'evade'}},null],
  ['gunnery-late',{source:'gunnery',tool:'spotter-sight',depth:16,kit:{dash:'evade',tactical:'cryo-nova'}},'ice-stitch'],
].flatMap(([name,argument,link])=>[
  {id:`r35o-${name}-signal`,state:'reward',viewport:{width:1920,height:1080},setup:r35oFollowUp,setupArgument:{...argument,then:'signal'},required:['[data-follow-up]','.division-signals .recipe-pursuit']},
  {id:`r35o-${name}-cache`,state:'reward',viewport:{width:1920,height:1080},setup:r35oFollowUp,setupArgument:{...argument,then:'cache'},required:[link?`.choice-card[data-mutation="${link}"]`:'.choice-card[data-mutation]','.recipe-pursuit']},
]));
// r35o: a pinned recipe names its station when that signal appears by itself.
SCENARIOS.push({id:'r35o-pinned-tool-signal',state:'reward',viewport:{width:1920,height:1080},required:['[data-follow-up="tool"]'],setup:async()=>{
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Pinned follow-up did not appear');};
  await d.stageDraft({source:'cryo',depth:9,kit:{dash:'evade',tactical:'cryo-nova'},signalSource:'gunnery'});
  g.pinRecipe('ice-stitch');d.refresh();
  const offer=g.rewardOffers.find(card=>g.followUp(card.key)?.stage==='tool');
  const card=()=>offer&&document.querySelector(`[data-mutation="${offer.key}"]`);
  await until(card);card().click();
  document.querySelector('[data-handling="original"], [data-handling="level"]')?.click();
  await until(()=>document.querySelector('[data-follow-up="tool"]'));
}});

// r36e: the exact earned experiment, carried to its first real choice.
// Every ending variant keeps a short Repeat button and puts its one question across the panel.
const r36eEnding = async ({outcome,kind}) => {
  const d=window.__containmentDebug,g=d.game;
  await d.gotoRoom('breached-loading-bay',{seed:1729,runStructure:true,rig:'cryo'});
  d.presentation(true);d.invulnerable(true);g.skipStory();g.enemies.reset();g.pending=[];g.bullets=[];
  const paid=(id,code)=>{g.combat.recordProtocolTrigger(id,{x:g.player.x,y:g.player.y});g.lastProtocolOutcomes={...g.lastProtocolOutcomes,[id]:code};};
  const sight=(tactical,link,boons=[])=>{d.setKit({dash:'evade',tactical});if(boons.length)d.grantBoons(boons);d.grantStationCards(['spotter-sight',link]);};
  // Outcome codes are the saved ones in checkpoints.ts.
  if(kind==='ice'){sight('cryo-nova','ice-stitch');paid('ice-stitch',1026);}
  if(kind==='bank'){sight('seismic-slam','bank-warrant',['ricochet-rounds:a']);paid('bank-warrant',2050);}
  if(kind==='pilot'){sight('flashfire','pilot-light',['incendiary']);paid('pilot-light',3075);}
  if(kind==='switchyard'){sight('overload','switchyard');paid('switchyard',4098);}
  if(kind==='return-a'){sight('cryo-nova','return-round',['piercing-rounds:a']);paid('return-round',258);}
  if(kind==='return-b'){sight('cryo-nova','return-round',['piercing-rounds:b']);paid('return-round',513);}
  if(kind==='return-original'){sight('cryo-nova','return-round',['piercing-rounds']);paid('return-round',1);}
  if(kind==='unused')sight('overload','switchyard');
  if(kind==='pinned'){sight('cryo-nova','ice-stitch');g.pause();g.pinRecipe('return-round');g.setRepeatReturnFit('b');g.resume();paid('ice-stitch',1026);}
  if(kind==='cold'){d.setKit({dash:'evade',tactical:'cryo-nova'});d.grantStationCards(['return-pad','cold-crossing']);paid('cold-crossing',5125);}
  if(kind==='pad'){d.setKit({dash:'evade'});d.grantStationCards(['return-pad']);paid('return-pad',6146);}
  if(kind==='core'){
    d.setKit({dash:'evade',tactical:'cryo-nova'});
    for(const dy of [-40,0,40])g.enemies.spawn('crawler',g.player.x+70,g.player.y+dy,false,{healthScale:4});
    g.useAbility('tactical');d.step(100);g.enemies.reset();
  }
  if(kind==='core-unanswered'){d.setKit({dash:'evade',tactical:'overload'});g.setRepeatCore('cryo-nova');}
  d.step(17);g.status=outcome;d.refresh();
  for(let i=0;i<900&&!document.querySelector('.debrief-recipe');i++){d.step(17);await new Promise(requestAnimationFrame);}
  const button=document.querySelector('.debrief-recipe [data-recipe-next][data-repeat]');
  if(!button||!/^Repeat [\w ]{3,24}$/.test(button.textContent))throw Error('Expected a short Repeat button, got '+button?.textContent);
};
const r36eAsks={
  ice:'Last time, iced 2 behind shot',bank:'Wall Bank',pilot:'burned by Thermal',switchyard:'shocked by Power Grid',
  'return-a':'again with Carry Through','return-b':'again with Cross Bore','return-original':'Original is no longer dealt',
  unused:'never fired',pinned:'You never got it',cold:'Your pad froze 1 and staggered 1',pad:'chill them first',
  core:'chill a pack first','core-unanswered':'chill a pack first',
};
SCENARIOS.push(...Object.entries(r36eAsks).flatMap(([kind,ask])=>['dead','complete'].flatMap(outcome=>[[1920,1080],[1280,720]].map(([width,height])=>(
  {id:`r36e-ending-${kind}-${outcome}-${height}`,state:outcome,viewport:{width,height},setup:r36eEnding,setupArgument:{outcome,kind},
    required:[`.debrief-recipe [data-repeat-ask]:has-text("${ask}")`,'.debrief-recipe [data-recipe-next][data-repeat]']})))));

// The next expedition: the Starting Cache, then the first Cache that can answer.
// Each setup runs in the page on its own, so it carries its own wait helper.
const r36eStart = async ({seed,core,recipe}) => {
  const d=window.__containmentDebug,g=d.game;
  g.newRun(seed,recipe?{recipePin:recipe}:{});
  if(core)g.setRepeatCore(core);else g.setRepeatRecipe(recipe);
  d.refresh();
};
// Seed 28: the Starting Cache lacks Cryo Nova and the first earned Cache holds it.
const r36eLaterCore = async () => {
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Expected Repeat screen did not appear');};
  g.newRun(28,{});g.setRepeatCore('cryo-nova');
  if(!g.chooseOffer('ability:overload','cryo'))throw Error('Overload with a Cryogenics signal was refused');
  await d.prepare();
  d.presentation(true);g.skipStory();
  for(let i=0;i<900&&g.status==='playing';i++){g.enemies.reset();g.pending=[];g.pools=[];g.clearRequested=true;d.step(17);}
  d.presentation(false);d.refresh();
  await until(()=>document.querySelector('.choice-card[data-mutation="ability:cryo-nova"][data-repeat-card="goal"]'));
};
const r36eRecipeCache = async ({recipe,fit,draft}) => {
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Expected Repeat screen did not appear');};
  await d.stageDraft(draft);
  g.pinRecipe(recipe);g.setRepeatReturnFit(fit);g.setRepeatRecipe(recipe);d.refresh();
  await until(()=>document.querySelector('.choice-card[data-repeat-card]'));
};
const r36eSignal = async ({recipe,draft,core}) => {
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Expected Repeat screen did not appear');};
  await d.stageDraft(draft);
  if(core)g.setRepeatCore(core);else{g.pinRecipe(recipe);g.setRepeatRecipe(recipe);}
  d.refresh();
  const wanted=core?'cryo':'gunnery';
  const offer=g.rewardOffers.find(card=>card.kind!=='station'&&(!core||card.ability!==core)&&g.signalOptions(card.key).includes(wanted));
  const card=()=>offer&&document.querySelector(`[data-mutation="${offer.key}"]`);
  await until(card);card().click();
  document.querySelector('[data-handling="a"],[data-handling="level"],[data-handling="original"]')?.click();
  await until(()=>document.querySelector('.division-signals .recipe-pursuit[data-repeat-goal]'));
};
// A real run: seed 1 deals Piercing Rounds, with its two forms, in the sector 3 Cache. openFit also takes it.
const r36ePiercing = async ({fit,openFit}) => {
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Expected Repeat screen did not appear');};
  g.newRun(1,{recipePin:'return-round'});g.setRepeatReturnFit(fit);g.setRepeatRecipe('return-round');
  const toCache=()=>{
    for(let i=0;i<80;i++){
      if(g.status==='playing'){g.skipStory();g.clearRoom();continue;}
      if(g.status==='route'){const next=g.node.next[0];g.route(next);if(g.status==='route')g.route(next,'direct');continue;}
      if(g.status==='reward'&&['upgrade','rare-upgrade'].includes(g.node.reward)&&g.rewardOffers.length)return;
      if(g.status!=='reward'||!g.claimResources(null,g.signalOptions()[0]))throw Error('Run stopped at '+g.status);
    }
  };
  for(const [key,signal] of [['ability:overload','arc'],['ability:overclock','arc'],['ability:tesla-pylon','breacher'],['breacher','pyro']]){
    toCache();
    const options=g.signalOptions(key);
    if(![undefined,'a','level'].some(form=>g.chooseOffer(key,options.includes(signal)?signal:options[0],false,form)))throw Error('Refused '+key);
  }
  toCache();d.refresh();
  const card=()=>document.querySelector('.choice-card[data-mutation="piercing-rounds"][data-repeat-card="goal"]');
  await until(card);
  if(!openFit)return;
  card().click();
  await until(()=>document.querySelector('[data-repeat-fit]'));
};
SCENARIOS.push(...[
  ['start-core-offered',r36eStart,{seed:1,core:'cryo-nova'},['.choice-card[data-mutation="ability:cryo-nova"][data-repeat-card="goal"]','[data-repeat-goal] [data-repeat-question]']],
  ['start-core-absent',r36eStart,{seed:28,core:'cryo-nova'},['[data-repeat-goal]:has-text("Not in this Starting Cache")']],
  ['later-core',r36eLaterCore,undefined,['.choice-card[data-repeat-card="goal"] [data-repeat-mark]','[data-repeat-goal]:has-text("Take Cryo Nova from this Cache")']],
  ['start-cold',r36eStart,{seed:1,recipe:'cold-crossing'},['.choice-card[data-mutation="ability:cryo-nova"][data-repeat-card="step"]','[data-repeat-goal] [data-repeat-question]']],
  ['later-cold-pad',r36eRecipeCache,{recipe:'cold-crossing',draft:{source:'flight-deck',depth:9,offerKey:'return-pad',kit:{dash:'evade',tactical:'cryo-nova'}}},['.choice-card[data-mutation="return-pad"][data-repeat-card="step"]']],
  ['later-cold-link',r36eRecipeCache,{recipe:'cold-crossing',draft:{source:'flight-deck',depth:9,offerKey:'cold-crossing',stationCards:['return-pad'],kit:{dash:'evade',tactical:'cryo-nova'}}},['.choice-card[data-mutation="cold-crossing"][data-repeat-card="goal"]']],
  ['original-variant-cache',r36ePiercing,{fit:'a'},['.choice-card[data-mutation="piercing-rounds"] [data-repeat-mark]:has-text("fit Carry Through")']],
  ['original-variant-fit',r36ePiercing,{fit:'a',openFit:true},['[data-handling="a"] [data-repeat-fit]']],
  ['cross-bore-fit',r36ePiercing,{fit:'b',openFit:true},['[data-handling="b"] [data-repeat-fit]']],
  ['later-return-link',r36eRecipeCache,{recipe:'return-round',draft:{source:'gunnery',depth:9,offerKey:'return-round',stationCards:['spotter-sight'],boons:['piercing-rounds'],handling:{'piercing-rounds':'b'},kit:{dash:'evade',tactical:'cryo-nova'}}},['.choice-card[data-mutation="return-round"][data-repeat-card="goal"]']],
  ['signal-recipe',r36eSignal,{recipe:'return-round',draft:{source:'cryo',depth:9,signalSource:'gunnery',stationCards:['spotter-sight'],boons:['piercing-rounds'],handling:{'piercing-rounds':'b'},kit:{dash:'evade',tactical:'cryo-nova'}}},['.division-signals [data-repeat-mark]']],
  ['signal-core',r36eSignal,{core:'cryo-nova',draft:{source:'breacher',signalSource:'cryo',kit:{dash:'evade',tactical:'overload'}}},['.division-signals [data-repeat-mark]','.division-signals [data-repeat-goal]']],
].flatMap(([name,setup,setupArgument,required])=>[[1920,1080],[1280,720]].map(([width,height])=>(
  {id:`r36e-${name}-${height}`,state:'reward',viewport:{width,height},setup,setupArgument,required}))));

// r36s: the named supplier as an informed trade, late tools without a recipe promise, the pin explanation
// and the reroll banner that matches its footer.
const r36sStage = async ({draft,pin,click,then,dormant,wait}) => {
  const d=window.__containmentDebug,g=d.game;
  const until=async test=>{for(let i=0;i<900&&!test();i++)await new Promise(requestAnimationFrame);if(!test())throw Error('Expected r36s screen did not appear');};
  await d.stageDraft(draft);
  if(pin)g.pinRecipe(pin);
  if(dormant){
    const {build,run}=g.expedition;
    g.expedition={...g.expedition,build:{...build,stationCards:[...(build.stationCards??[]),'rebound']},
      run:{...run,rerollTokens:dormant.tokens,draftRoll:dormant.roll,stationClaims:{...run.stationClaims,rebound:4}}};
    g.rerollOwed=!!dormant.owed;
  }
  d.refresh();
  await until(()=>document.querySelector('.choice-card[data-mutation]'));
  if(click){
    // Prefer a card that needs no fit choice, so one key press reaches the signals.
    const wanted=typeof click==='string'&&click!=='signal'?[click]:g.rewardOffers.map(offer=>offer.key);
    const key=wanted.find(key=>{try{const options=g.signalOptions(key);return then==='late'?options.includes('flight-deck'):options.length>0;}catch{return false;}});
    if(!key)throw Error('No card leads to the expected signal: '+JSON.stringify(g.rewardOffers.map(offer=>[offer.key,g.signalOptions(offer.key)])));
    document.querySelector(`[data-mutation="${key}"]`).click();
    document.querySelector('[data-handling="original"],[data-handling="level"],[data-handling="a"]')?.click();
    await until(()=>document.querySelector('.division-signals [data-signal]'));
    if(then==='cache'){
      const next=g.followUp(key);
      if(!next||!g.chooseOffer(key,next.source))throw Error('No follow-up to take');
      if(g.status==='route')g.route(g.node.next[0]);
      await until(()=>g.status==='playing');
      await d.prepare();
      d.presentation(true);g.skipStory();
      for(let i=0;i<900&&g.status==='playing';i++){g.enemies.reset();g.pending=[];g.pools=[];g.clearRequested=true;d.step(17);}
      d.presentation(false);d.refresh();
      await until(()=>g.cacheStep&&document.querySelector('.choice-card[data-mutation]'));
    }
  }
  if(wait)await until(()=>document.querySelector(wait));
};
const r36sFullKit={source:'flight-deck',depth:9,offerKey:'return-pad',boons:['incendiary'],kit:{dash:'static-step',power:'bulwark',tactical:'seismic-slam',overdrive:'railbreaker'}};
const r36sFreeKit={source:'flight-deck',depth:9,offerKey:'return-pad',boons:['incendiary'],kit:{dash:'evade',tactical:'seismic-slam'}};
SCENARIOS.push(...[
  ['trade-signal',{draft:r36sFullKit,click:'return-pad'},['[data-follow-up="part"] [data-follow-up-trade="swap"]']],
  ['trade-cache',{draft:r36sFullKit,click:'return-pad',then:'cache'},['.recipe-pursuit .trade-sides','.choice-card .trade-sides','.division-offer-label:has-text("Trade for Cold Crossing")','#reroll']],
  ['free-signal',{draft:r36sFreeKit,click:'return-pad'},['[data-follow-up="part"] [data-follow-up-trade="free"]']],
  ['free-cache',{draft:r36sFreeKit,click:'return-pad',then:'cache'},['.division-offer-label:has-text("For Cold Crossing")','#reroll']],
  ['late-pad-cache',{draft:{source:'flight-deck',depth:17,offerKey:'return-pad',kit:{dash:'evade',tactical:'cryo-nova'}}},['.choice-card[data-mutation="return-pad"] [data-hint="note"]:has-text("Too few Caches left for a recipe")','#reroll']],
  ['late-pad-signal',{draft:{source:'cryo',depth:16,signalSource:'flight-deck',kit:{dash:'evade',tactical:'cryo-nova'}},click:'signal',then:'late'},['[data-signal="flight-deck"]:has-text("Too few Caches left for a recipe")']],
  ['pin-note',{draft:{source:'breacher',depth:2,kit:{dash:'evade',tactical:'cryo-nova'}},pin:'cold-crossing'},['[data-pin-note]:has-text("appear by chance from sector 3")','#reroll']],
  ['reroll-exhausted',{draft:{source:'cryo',depth:6,kit:{dash:'ram',tactical:'seismic-slam'},stationCards:['return-pad']},dormant:{tokens:1,roll:2}},['.dormant-card:has-text("carries to another Cache")','#reroll[disabled]']],
  ['reroll-owed',{draft:{source:'cryo',depth:6,kit:{dash:'ram',tactical:'seismic-slam'},stationCards:['return-pad']},dormant:{tokens:3,roll:0,owed:true}},['.dormant-card:has-text("one more is added when you use one")','#reroll']],
  ['reroll-ready',{draft:{source:'cryo',depth:6,kit:{dash:'ram',tactical:'seismic-slam'},stationCards:['return-pad']},dormant:{tokens:1,roll:0}},['.dormant-card:has-text("You have a free reroll to use here")','#reroll:not([disabled])']],
// The Caches behind the pin and reroll banners were already taller than a 720p panel, so those are captured at 1080p only.
].flatMap(([name,setupArgument,required])=>[[1920,1080],[1280,720]].filter(([,height])=>height===1080||!/^(pin-note|reroll-)/.test(name)).map(([width,height])=>(
  {id:`r36s-${name}-${height}`,state:'reward',viewport:{width,height},setup:r36sStage,setupArgument,required}))));
