import {L8_CAPTURE_API,L8_CAPTURE_ROOMS} from './l8-capture-data.mjs';
import {cine} from './studio/presets.mjs';
const rigKit = {
  breacher:['kinetic','ram','seismic-slam','bulwark','railbreaker','shotgun'],
  cryo:['cryo','frost-trail','cryo-nova','glacier','whiteout','rifle'],
  pyro:['pyro','afterburn','flashfire','napalm-charge','meltdown','rocket'],
  arc:['arc','static-step','overload','tesla-pylon','overclock','plasma'],
};
const slots=['dash','tactical','power','overdrive'];
const plan={};
const add=(name,subjects,settings={})=>{plan[name]={width:640,height:360,span:3,subjects,...settings};};
const marine=(rig,pose,extra={})=>({kind:'marine',rig,weapon:rigKit[rig][5],pose,...extra});
const light=(color,mark)=>({kind:'light',color,intensity:8,distance:2.1,...mark});
const pickup=id=>({kind:'pickup',id});
const prop=name=>({kind:'prop',kit:'industrial',name});
for(const rig of Object.keys(rigKit)){
  plan['portrait-'+rig]={source:'selection24',rig,width:640,height:640};
}
const rewards={
  'reserve-thruster':['breacher',0],'slide-loader':['breacher',0],'tactical-salvage':['cryo',1],
  'drive-dynamo':['arc',3],afterquake:['breacher',1],'reinforced-bulwark':['breacher',2],
  'spreading-nova':['cryo',1],'twin-glacier':['cryo',2],'scorched-fan':['pyro',1],
  'napalm-triplet':['pyro',2],'forked-overload':['arc',1],'twin-pylon':['arc',2],
  'siege-plow':['breacher',2],'fault-line':['breacher',1],'shard-harvest':['cryo',1],
  'ice-road':['cryo',2],'ember-relay':['pyro',1],'meltdown-core':['pyro',3],
  'pilgrim-pylon':['arc',2],'live-wire':['arc',1],
  kinetic:['breacher',1],cryo:['cryo',1],pyro:['pyro',1],arc:['arc',1],
  acid:['cryo',1],universal:['breacher',0],recovery:['cryo',1],
  demolition:['breacher',1],executioner:['cryo',1],wildfire:['pyro',1],cycling:['arc',1],
};
for(const [name,[rig,slot]] of Object.entries(rewards)){
  const [element,...kit]=rigKit[rig], ability=kit[slot];
  const construct=(id,x,y,kind)=>({id,x,y,kind,ability,element,angle:.12,length:95,thickness:24,radius:42,
    remainingMs:4000,durationMs:5000,health:80,maxHealth:100});
  const kind={bulwark:'barrier',glacier:'ice-wall','tesla-pylon':'pylon'}[ability];
  const deployables=kind&&name!=='ice-road'?[construct(1,name==='pilgrim-pylon'?-91:12,-8,kind)]:[];
  if(name==='twin-glacier'||name==='twin-pylon')deployables.push(construct(2,46,26,kind));
  const duration={remainingMs:3800,durationMs:5000,attached:false};
  const strip=(ability,x,y,x2,y2,width)=>({id:1,ability,element,shape:'strip',x,y,x2,y2,width,radius:0,...duration});
  const pool=(id,x,y,radius)=>({id,ability,element,shape:'circle',x,y,radius,x2:x,y2:y,width:0,...duration});
  const zones=name==='ice-road'?[strip('frost-trail',-80,-12,95,12,70)]
    :name==='fault-line'?[strip(ability,-30,0,95,14,29)]
    :name==='napalm-triplet'?[pool(1,32,-24,28),pool(2,50,4,28),pool(3,27,30,28)]
    :name==='scorched-fan'?[pool(1,34,6,34)]
    :name==='ember-relay'?[pool(1,16,0,34)]
    :name==='meltdown-core'?[pool(1,25,0,55)]:[];
  const links=name==='live-wire'?[{id:1,ability:'overload',element:'arc',x:-40,y:0,targetX:52,targetY:12,width:28}]:[];
  const slamPose=ability==='seismic-slam';
  const cryoNova=ability==='cryo-nova';
  const flash=ability==='flashfire';
  const enemyX=cryoNova?1.45:1.15;
  add('reward-'+name,[
    {...marine(rig,ability,{...(slamPose?{frame:name==='afterquake'?.80:.22}:{}),...(flash?{frame:.45}:{})}),x:cryoNova?-1.55:-1.25,aim:.12},
    {kind:'enemy',family:name==='executioner'?'brute':'crawler',pose:rig==='cryo'?'frozen':'hit',burning:rig==='pyro',x:enemyX,z:-.55},
    {kind:'enemy',family:name==='forked-overload'?'stalker':'crawler',pose:cryoNova?'frozen':'hit',burning:rig==='pyro',x:enemyX+.50,z:.50},
  ],{
    span:(kind==='barrier'||kind==='ice-wall')?4.75:cryoNova?5.05:name==='forked-overload'?4.45:4.20,
    focus:cryoNova?[.05,.82,0]:[-.18,.72,0],
    ...(slamPose||flash?{effectFrames:slamPose?(name==='afterquake'?16:6):4}:{}),
    deployables,zones,links,
    effect:{ability,rig,element,slot:slots[slot],
      phase:name==='shard-harvest'?'burst':ability==='overload'?'link':slot===0?'dash-end':'impact',
      angle:.12,targetX:52,targetY:6,length:115,width:52,...(flash?{arcRadians:1.25}:{}),
      radius:name==='shard-harvest'?125:cryoNova?74:70,durationMs:700,maxTargets:name==='forked-overload'?5:3},
  });
}
Object.assign(plan['reward-acid'],{
  span:4.3,focus:[.05,.65,0],effect:undefined,effectFrames:4,rimColor:0x96e835,
  subjects:[
    marine('cryo','fire',{x:-1.35,aim:.06}),
    {kind:'acid-pool',radius:.95,x:1.05,z:.05},
    {kind:'ordnance',weapon:'acid',from:[-.45,1.02,-.06],x:.98,y:.38,z:.04,shadow:0},
    {kind:'enemy',family:'crawler',pose:'hit',poisoned:true,x:.95,z:-.42},
    {kind:'enemy',family:'spitter',pose:'hit',poisoned:true,x:1.58,z:.46},
    {kind:'light',color:0x8ee838,intensity:7,distance:3.2,x:1.0,y:1.05,z:.15},
  ],
  boonEffects:[{type:'boon',boon:'poison',x:34,y:2,radius:68}],
});
Object.assign(plan['reward-recovery'],{
  span:4.1,focus:[-.05,.68,0],effect:undefined,effectFrames:4,rimColor:0x78f0bc,
  subjects:[
    marine('cryo','idle',{x:-1.18,aim:.18}),
    {kind:'supply',id:'medkit',x:.58,z:-.22,scale:.88,aim:.42},
    {kind:'pickup',id:'health',x:1.35,z:.34,scale:1.15},
    {kind:'ring',color:0x5ce8a8,radius:.88,x:-1.18,z:0},
    {kind:'ring',color:0x8af4c8,radius:.56,x:.92,z:.06},
    {kind:'light',color:0x66f0b4,intensity:6.5,distance:3.4,x:.4,y:1.1,z:.2},
  ],
  boonEffects:[
    {type:'boon',boon:'leech',x:-38,y:0,radius:46},
    {type:'boon',boon:'shield',x:28,y:4,radius:42},
  ],
});
Object.assign(plan['reward-demolition'],{
  span:4.45,focus:[-.08,.75,0],effectFrames:7,
  subjects:[
    marine('breacher','seismic-slam',{frame:.24,x:-1.35,aim:.10}),
    {...prop('Prop_Crate_Large'),x:.45,z:-.55,scale:.42,aim:.35},
    {kind:'enemy',family:'crawler',pose:'hit',x:1.25,z:-.40},
    {kind:'enemy',family:'crawler',pose:'hit',x:1.68,z:.48},
  ],
  boonEffects:[{type:'boon',boon:'impact',x:32,y:2,radius:72}],
});
Object.assign(plan['reward-slide-loader'],{
  span:4.1,focus:[-.12,.72,0],effect:undefined,effectFrames:5,
  subjects:[
    marine('breacher','fire',{reload:.28,x:-1.15,aim:.12}),
    {kind:'pickup',id:'ammo',x:-.15,z:.45,scale:.95},
    {kind:'enemy',family:'stalker',pose:'hit',x:1.15,z:-.20},
    {kind:'enemy',family:'crawler',pose:'hit',x:1.62,z:.48},
  ],
  boonEffects:[{type:'boon',boon:'overload',x:-36,y:0},{type:'boon',boon:'impact',x:36,y:-4,targetX:52,targetY:14}],
});
Object.assign(plan['reward-universal'],{
  span:4.35,focus:[-.10,.74,0],effect:undefined,effectFrames:5,rimColor:0xb6d9e8,
  subjects:[
    marine('breacher','idle',{x:-1.20,aim:.18}),
    {kind:'ring',color:0x9fe8ff,radius:.82,x:-1.20,z:0},
    {kind:'enemy',family:'crawler',pose:'hit',x:1.05,z:-.46},
    {kind:'enemy',family:'stalker',pose:'hit',x:1.55,z:.42},
    {kind:'light',color:0x9fe8ff,intensity:5.5,distance:3.2,x:.1,y:1.2,z:.2},
  ],
  boonEffects:[
    {type:'boon',boon:'field',x:-38,y:0,radius:58,durationMs:2000},
    {type:'boon',boon:'blast',x:36,y:-8,radius:54},
  ],
});
Object.assign(plan['reward-tactical-salvage'],{
  span:4.75,focus:[.05,.76,0],effect:undefined,effectFrames:5,rimColor:0x95e3ff,
  subjects:[
    marine('cryo','fire',{x:-1.38,aim:.14}),
    {kind:'pickup',id:'ammo',x:.25,z:.55,scale:1.15},
    {kind:'pickup',id:'credits',x:.75,z:.62,scale:1.05},
    {kind:'enemy',family:'crawler',pose:'frozen',x:1.05,z:-.42},
    {kind:'enemy',family:'crawler',pose:'hit',x:1.65,z:.15},
  ],
  boonEffects:[{type:'boon',boon:'shatter',x:34,y:-12,radius:48},{type:'boon',boon:'charge',x:-44,y:0,durationMs:600}],
});
Object.assign(plan['reward-executioner'],{
  span:4.85,focus:[.05,.82,0],effectFrames:8,
  subjects:[
    marine('cryo','fire',{x:-1.45,aim:.08}),
    {kind:'enemy',family:'brute',pose:'frozen',x:.95,z:.04},
    {kind:'enemy',family:'crawler',pose:'hit',x:1.75,z:-.55},
  ],
  boonEffects:[{type:'boon',boon:'shatter',x:30,y:2,radius:62}],
});
Object.assign(plan['reward-afterquake'],{
  subjects:[...plan['reward-afterquake'].subjects,light(0xffaa52,{x:1.1,y:.45,z:.1,intensity:7,distance:2.8})],
  boonEffects:[{type:'boon',boon:'impact',x:38,y:4,radius:72}],
});
Object.assign(plan['reward-scorched-fan'],{
  subjects:[...plan['reward-scorched-fan'].subjects,light(0xff8428,{x:1.05,y:.55,z:.18,intensity:9,distance:2.6})],
  boonEffects:[{type:'boon',boon:'combustion',x:36,y:6,radius:38}],
});
Object.assign(plan['reward-wildfire'],{
  span:4.35,focus:[0,.72,0],effectFrames:4,rimColor:0xff9a44,
  subjects:[
    marine('pyro','afterburn',{x:-1.32,aim:.12}),
    {kind:'enemy',family:'crawler',pose:'hit',burning:true,x:.95,z:-.42},
    {kind:'enemy',family:'crawler',pose:'hit',burning:true,x:1.48,z:.36},
    {kind:'light',color:0xff7e26,intensity:7,distance:3.2,x:.9,y:1.1,z:.2},
  ],
  boonEffects:[{type:'boon',boon:'combustion',x:32,y:-6,radius:58}],
});
Object.assign(plan['reward-ember-relay'],{
  span:4.45,focus:[-.05,.72,0],effectFrames:5,rimColor:0xff9b40,
  boonEffects:[{type:'boon',boon:'burn',x:16,y:0,radius:48}],
});
Object.assign(plan['reward-cycling'],{
  span:4.25,focus:[-.12,.72,0],cameraDirection:[3.2,2.5,6.2],effectFrames:6,
  extraEffects:[{x:1.15,z:-.55,event:{ability:'static-step',rig:'arc',element:'arc',slot:'dash',phase:'dash-end',angle:.18,targetX:22,targetY:-12}}],
});
Object.assign(plan['reward-forked-overload'],{
  subjects:[
    marine('arc','overload',{x:-1.45,aim:.10}),
    {kind:'enemy',family:'crawler',pose:'hit',shocked:true,x:.72,z:-.55},
    {kind:'enemy',family:'stalker',pose:'hit',shocked:true,x:1.55,z:.05},
    {kind:'enemy',family:'crawler',pose:'hit',shocked:true,x:.88,z:.68},
  ],
  links:[
    {id:1,ability:'overload',element:'arc',x:-36,y:0,targetX:24,targetY:-18,width:24},
    {id:2,ability:'overload',element:'arc',x:24,y:-18,targetX:50,targetY:2,width:20},
    {id:3,ability:'overload',element:'arc',x:24,y:-18,targetX:28,targetY:22,width:20},
  ],
});
const shards=plan['reward-shard-harvest'];
const shardTargets=[[1.6,-1.65],[2.2,-.2],[1.8,1.3]];
Object.assign(shards,{
  effect:undefined,effectFrames:4,
  subjects:[{...marine('cryo','cryo-nova'),x:-2.15,aim:.2},
    {kind:'enemy',family:'crawler',pose:'frozen',x:0,z:0},
    ...shardTargets.map(([x,z])=>({kind:'enemy',family:'crawler',pose:'hit',x,z}))],
  boonEffects:[{type:'boon',boon:'shatter',x:0,y:0,radius:46},
    ...shardTargets.map(([x,z])=>({type:'boon',boon:'frost',x:0,y:0,targetX:x*32,targetY:z*32}))],
});
const supply=id=>({kind:'supply',id,aim:.46});
const serviceModels={heal:'health',medkit:'medkit',armor:'armor',ammo:'ammo',grenade:'grenade',
  reroll:'reroll',upgrade:'upgrade',revive:'resuscitator'};
for(const [service,id] of Object.entries(serviceModels)){
  add('service-'+service,[supply(id)],{width:560,height:224,card:true,frameSubject:true,webpQuality:.84});
}
for(const id of ['pistol','rifle','shotgun','plasma','rocket']){
  add('weapon-'+id,[{kind:'weapon',id,shadow:id==='pistol'?.26:.52}],{
    frameSubject:true,subjectHeight:id==='pistol'?.62:.72,
  });
}
for(const id of ['crawler','stalker','spitter','brute','carrier','warden','matron']){
  const family=id==='warden'?'brute':id==='matron'?'carrier':id;
  const champion=id==='warden'||id==='matron'?id:undefined;
  if(id==='spitter'){
    add('lesson-spitter',[
      {kind:'enemy',family,pose:'attack',aim:0,x:-2.1,z:.15},
      {...prop('Prop_Crate_Large'),x:0,z:.15,scale:.44},
      {...marine('breacher','ram'),x:1.85,z:.15,aim:Math.PI},
    ],{view:'gameplay',span:3.65,lesson:'blocked-shot'});
    continue;
  }
  const stalker=id==='stalker';
  add('lesson-'+id,[{kind:'enemy',family,champion,pose:'attack',frame:stalker?.20:.45,aim:0,x:-1.45,z:champion?-.15:-.6},
    {...marine('breacher','ram'),x:1.25,z:1.35,aim:Math.PI/2,ghost:true}],{
    view:'gameplay',span:champion?6.65:id==='brute'?5.15:stalker?5.0:4.6,lesson:true,
    ...(stalker?{focus:[.85,.6,.15]}:{}),
  });
}
const roomStages={
  'awakening-bay':{at:[600,395],span:4.5,focus:[0,.55,-.25],subject:{z:.45}},
  'passenger-vault':{at:[560,425],span:4.5,focus:[0,.60,-.15]},
  'residential-gallery':{at:[520,365],span:4.6,focus:[0,.55,-.20],subject:{z:.45}},
  'communal-atrium':{at:[592,418],span:5.3,focus:[0,.85,-.55],subject:{x:1.15,z:.95}},
  'crew-checkpoint':{at:[580,440],span:4.3,focus:[0,.62,-.10],subject:{x:-.60,z:.15},cameraDirection:[.18,.78,.86]},
  armory:{at:[595,455],span:5.6,focus:[.25,.85,-.20],subject:{x:1.35,z:1.65},cameraDirection:[.20,.78,.88]},
  'freight-hold':{at:[545,560],span:4.5,focus:[0,.55,-.30]},
  'breached-loading-bay':{at:[555,575],span:5.2,focus:[0,.78,-.55]},
  'relay-racks':{at:[700,560],span:4.6,focus:[0,.65,-.15],subject:{x:1.65,z:.15}},
  'transmission-chamber':{at:[795,450],span:5.2,focus:[0,.90,-.45],subject:{x:-1.05,z:.45}},
  'diagnostic-gallery':{at:[365,365],span:4.8,focus:[0,.68,-.30],subject:{x:.75,z:.55},cameraDirection:[.24,.62,.95]},
  'safety-interlock-station':{at:[640,475],span:4.7,focus:[0,.60,-.20],subject:{z:.25}},
  'coolant-plant':{at:[485,425],span:4.9,focus:[0,.65,-.30],subject:{x:.15,z:.30}},
  'service-shaft-landing':{at:[255,440],span:4.4,focus:[1.85,.50,0],cameraDirection:[.15,.76,.88]},
  'infested-workshop':{at:[585,445],span:4.8,focus:[0,.68,-.60]},
  'swarm-junction':{at:[455,445],span:5.0,focus:[-.35,.68,-.45]},
  'shielding-gate':{at:[525,445],span:4.9,focus:[0,.72,-.30],subject:{x:.75,z:.30}},
  'containment-annulus':{at:[760,765],span:5.1,focus:[0,.72,-.45],subject:{z:.25}},
  'manual-control-chamber':{at:[640,465],span:4.8,focus:[0,.68,-.30],subject:{x:1.05,z:.90},cameraDirection:[.22,.62,.95]},
  'overload-floor':{at:[660,710],span:4.7,focus:[0,.75,-.45],subject:{x:-.30,z:.18},cameraDirection:[.16,.76,.88]},
};
const opener=(family,champion)=>({kind:'enemy',family,champion,aim:2.3});
add('route-legacy-queen',[opener('queen')],{frameSubject:true,transparent:true,format:'webp'});
for(const name of ['crawler','stalker','spitter','brute','carrier','warden','matron']){
  const family=name==='warden'?'brute':name==='matron'?'carrier':name;
  add('route-threat-'+name,[opener(family,name===family?undefined:name)],{frameSubject:true,transparent:true,format:'webp'});
}
// RUN20's fixed opening beats replace the ordinary seeded room opener on these cards.
const strike=(family,x,z,aim,frame)=>({kind:'enemy',family,x,z,aim,pose:'attack',frame});
const rush=[
  strike('crawler',-2.1,-.3,.52,.38),
  strike('crawler',0,-1.35,1.22,.54),
  strike('crawler',2.05,.16,2.28,.69),
];
const orderThreats={
  'freight-hold':rush,
  'infested-workshop':rush,
  'breached-loading-bay':[
    strike('spitter',-2.45,-.72,.53,.45),strike('spitter',2.45,-.72,2.61,.53),
    {kind:'ordnance',weapon:'acid',from:[-1.73,.37,-.3],x:1.18,y:.22,z:1.41,shadow:0},
    {kind:'ordnance',weapon:'acid',from:[1.73,.37,-.3],x:-1.18,y:.22,z:1.41,shadow:0},
  ],
  'swarm-junction':[strike('brute',1.12,.18,2.03,.32),strike('spitter',-1.85,-.45,.92,.58)],
};
const nodes=L8_CAPTURE_API.generateRun(1729,3).nodes;
for(const {id,arena} of L8_CAPTURE_ROOMS){
  const node=nodes.find(node=>node.templateId===id);
  const {enemyId,guardian}=L8_CAPTURE_API.createEncounterPlan({seed:1729,node,breachIds:['studio']}).schedule[0];
  const stage=roomStages[id];
  const [mx,my]=stage?.at??[arena.x,arena.y];
  add('route-'+id,orderThreats[id]??[{...opener(enemyId,guardian),...stage?.subject}],{
    room:id,origin:[mx/32,my/32],span:stage?.span??4.8,focus:stage?.focus??[0,.6,0],roomLighting:true,
    ...(stage?.cameraDirection?{cameraDirection:stage.cameraDirection}:{}),
  });
}
const lane={view:'gameplay',span:4.7};
const roomLane=(room,x,z)=>({...lane,room,origin:[x/32,z/32]});
// Both first-junction paths descend to the Coolant Plant.
const coolantDeck={room:"coolant-plant",origin:[430/32,480/32],frameSubject:true,subjectHeight:.66};
add('route-plate-breaker',[
  {kind:'enemy',family:'brute',champion:'warden',pose:'attack',frame:.4,shadow:1.85,aim:2.25,x:.35,z:-.08},
  {kind:'ordnance',weapon:'plasma',from:[-4.2,1.55,1.85],x:-.22,y:1.50,z:.58},
  light(0x74baff,{x:-.28,y:1.72,z:.78,intensity:8,distance:2.8}),
],{...coolantDeck,subjectHeight:.86,span:4.1,focus:[0,1.20,0],cameraDirection:[0,.83,1]});
add('route-brood',[
  {kind:'enemy',family:'carrier',champion:'matron',pose:'attack',shadow:1.45,aim:2.35,x:-.5,z:-.18},
  {kind:'pod',x:1.2,z:.85,scale:.95,shadow:.46},
  {kind:'pod',swollen:true,x:2.05,z:.52,scale:1.12,shadow:.55},
  {kind:'ordnance',weapon:'rocket',from:[4.25,1.85,1.15],x:1.45,y:1.05,z:.55},
  light(0xff9a5d,{x:1.45,y:1.02,z:.58,intensity:3.5,distance:2.2}),
],{...coolantDeck,frameSubject:false,span:4.25,focus:[.55,1.25,.15],cameraDirection:[0,1.05,1]});
add('route-cache',[supply('cache-open')],{frameSubject:true});
add('route-locker',[{...supply('health'),x:-.85},{...supply('grenade'),x:.78,z:.14}],{span:2.25,focus:[0,.38,0]});
add('route-armor',[{...supply('armor'),x:-.85},{...supply('grenade'),x:.78,z:.14}],{span:2.25,focus:[0,.32,0]});
add('route-medicine',[supply('health')],{frameSubject:true});
add('route-warden-cache',[
  {kind:'enemy',family:'brute',champion:'warden',aim:2.12,x:-.7,z:.18,shadow:1.5},
  {...supply('cache-closed'),x:1.53,z:.21,shadow:.72},
],{...roomLane('swarm-junction',600,520),span:4.65,focus:[.12,.92,-.2]});
add('route-protected-passage',[opener('brute')],{frameSubject:true,transparent:true,format:'webp'});
add('route-capacitor',[supply('overdrive')],{frameSubject:true});
add('route-meltdown-capacitor',[supply('overdrive'),light(0xff7435,{y:.7,z:.4})],{frameSubject:true});
for(const name of ['siege-plow','fault-line','shard-harvest','ice-road','ember-relay','meltdown-core','pilgrim-pylon','live-wire']){
  const reward=plan['reward-'+name];
  const reach=name==='ice-road'||name==='live-wire';
  plan['route-workshop-'+name]={
    ...reward,
    transparent:true,
    format:'webp',
    span:name==='siege-plow'?4.85:name==='meltdown-core'?4.95:4.25,
    focus:name==='siege-plow'?[-.12,1.02,-.12]:name==='meltdown-core'?[-.12,.78,.08]:reach?[-.12,.92,-.10]:[-.12,.94,-.06],
    subjects:reward.subjects.map(subject=>subject.kind==='marine'?{...subject,scale:1.6}:subject),
  };
}
add('route-upgrade',[supply('upgrade')],{frameSubject:true});
for(const [name,shot] of Object.entries(plan)){
  if(!name.startsWith('route-'))continue;
  Object.assign(shot,{width:1120,height:476,card:true,view:'gameplay',webpQuality:.79});
}
// ---- Cinematic look-development (opt-in per shot; see scripts/nextgen/studio/presets.mjs).
plan['reward-pyro'].cine=cine('reward',{rig:'pyro',camera:{fov:30,eye:[-2.3,3.2,3.9],target:[.2,.62,0]}});
// Reverse angle: the marine faces the lens inside the ice crown; frozen crawlers hold the foreground.
Object.assign(plan['reward-spreading-nova'],{effectFrames:9,
  subjects:[plan['reward-spreading-nova'].subjects[0],
    {kind:'enemy',family:'crawler',pose:'frozen',x:1.3,z:1.15,aim:-2.4},
    {kind:'enemy',family:'crawler',pose:'frozen',x:1.75,z:-.35,aim:-2.9}],
  cine:cine('reward',{rig:'cryo',camera:{fov:30,eye:[2.9,2.5,4.9],target:[-.45,.74,0]}})});
Object.assign(plan['route-workshop-ice-road'],{transparent:false,
  subjects:plan['route-workshop-ice-road'].subjects.map(subject=>subject.kind==='marine'?{...subject,scale:1}:subject),
  cine:cine('workshop',{rig:'cryo',camera:{eye:[-3.7,2.0,4.0],target:[1.0,.7,0]}})});
Object.assign(plan['lesson-brute'],{
  subjects:plan['lesson-brute'].subjects.map(subject=>subject.kind==='marine'?{...subject,ghost:false}:subject),
  cine:cine('lesson',{rig:'brute',camera:{fov:32,eye:[.6,5.6,5.4],target:[-.1,.3,.2]},set:{backdrop:{door:0x5fb8d0}}}),
});
Object.assign(plan['route-armory'],{
  subjects:plan['route-armory'].subjects.map(subject=>({...subject,x:2.1,z:4.6,aim:2.5})),
  cine:cine('room',{rig:'breacher',camera:{fov:42,eye:[-2.4,2.4,9.2],target:[.2,1.0,0]},
    lights:{key:{intensity:1.2,from:[0,6.5,2],to:[0,.5,0],angle:26},
      accents:[{color:0xc46cff,intensity:7,at:[2.4,1.3,4.5],distance:3.2},{color:0xffb24a,intensity:9,at:[0,3.0,.6],distance:4.5}]},
    set:{veils:[{at:[0,0,-6],width:40,height:6,color:0x10222b,opacity:.75}],
      shafts:[{at:[-.2,7.5,.2],width:3.2,height:7.5,color:0xbfe9ff,opacity:.35,tilt:-8}]},
    grade:{contrast:1.32,brightness:.8,saturation:1.15,bottomFade:[.32,.7],topFade:[.22,.55],vignette:.7,
      glows:[{x:.3,y:.22,r:.55,color:'rgba(140,215,240,.55)',alpha:.55,squash:1.3},
        {x:.3,y:.62,r:.5,color:'rgba(242,182,50,.5)',alpha:.45,squash:.35},
        {x:.74,y:.62,r:.28,color:'rgba(196,108,255,.6)',alpha:.4}]}}),
});
// ---- Cinematic shot books (one owner per file; later entries win over the look-development block above).
import applyAbilityBook from './studio/books/abilities.mjs';
import applyRouteBook from './studio/books/routes.mjs';
import applyKeyBook from './studio/books/key.mjs';
import applyProductBook from './studio/books/products.mjs';
applyAbilityBook(plan,cine);
applyRouteBook(plan,cine);
applyKeyBook(plan,cine);
applyProductBook(plan,cine);
export default plan;
