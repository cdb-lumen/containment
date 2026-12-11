import type { StationInput } from './stations/events';
import type { CryoChillProducer } from './stations';
import {handlingOf, handlingNumber, type AmplifierId} from './handlingVariants';
import { boonStat, statValue } from './boonStats';
import {segmentDistance} from '../abilities/AbilitySystem';
import type {CombatSystem} from '../combat/CombatSystem';
import {BUILD_LIMITS} from './builds';
import type {MutationId,ProtocolBoonId} from './types';
import type {ProtocolNote} from '../combat/CombatSystem';
import type {BuildCause,BuildWeapon} from './builds';
import type {DamageCardKey} from '../abilities/RunStats';
import {MUTATION_CATALOG} from './mutationCatalog';
import type {MutationTarget} from './MutationRuntime';

const DAMAGE_EFFECT_TAGS: Readonly<Record<string,MutationId>>={cross:'crossfire',ricochet:'ricochet-rounds',wallbounce:'ricochet-rounds',lance:'ice-lance','rod-src':'arc-filament','rod-anchor':'arc-filament','rod-line':'arc-filament',orb:'ball-lightning',frag:'fragmentation',thermal:'thermal-shock',brittle:'brittle-impact',meteor:'meteor-slam',ground:'ground-fault',pillar:'firestorm',mine:'aftershock'};

export type BoonEffect='frost'|'arc'|'burn'|'impact'|'leech'|'shield'|'overload'|'poison'|'charge'|'blast'|'combustion'|'shatter'|'field';
type LogisticsFollowup='frost-pocket'|'flash-vent'|'return-stroke'|'deck-vise';
type Point={x:number;y:number};
type Host={
 stationEvent?:(event:StationInput)=>void;
 combat:CombatSystem;targets:()=>readonly MutationTarget[];player:()=>Point;dashing?:()=>boolean;
 stacks:(id:number)=>number;burning:(id:number)=>boolean;clearChill:(id:number,chain?:string)=>void;clearBurn:(id:number)=>void;
 chill:(target:MutationTarget,stacks:number,duration:number,cause?:BuildCause,producer?:CryoChillProducer)=>boolean|void;
 ignite:(target:MutationTarget,cause:BuildCause,id:string,react?:boolean,firestorm?:boolean,resonantSpread?:boolean,tick?:number,duration?:number)=>void;
 damage:(target:MutationTarget,amount:number,cause:BuildCause,id:string,source?:'status'|'boon',beforeDamage?:()=>void,card?:DamageCardKey,outcome?:string|false)=>boolean;
 push:(target:MutationTarget,dx:number,dy:number,cause:BuildCause,id:string)=>boolean|void;
 explosion?:(x:number,y:number,radius:number)=>void;
 visible:(a:Point,b:Point)=>boolean;
 effect:(kind:BoonEffect,x:number,y:number,targetX?:number,targetY?:number,radius?:number,durationMs?:number)=>void;
 worked?:(card:'shock-absorber'|'glacial-wake',x:number,y:number,outcome?:string)=>void;
};
type Orb={x:number;y:number;until:number;nextZap:number;cause:BuildCause;id:string};
type Fuse=Point & {at:number;cause:BuildCause;id:string;dash:number};
type Mine={x:number;y:number;armAt:number;until:number;cause:BuildCause;id:string};
type Charge={point:Point;anchor:Point;inward:Point;at:number;canReplant:boolean};
const CONCUSSION_LAUNCH_SPEED=220; // Shared by Aftershock and Demolition Protocol.
const protocol=(id:ProtocolBoonId|'thermal-shock',key:string)=>statValue(id,key,1);
type CinderPool={firestorm:boolean;x:number;y:number;anchor:Point;until:number;next:number;cause:BuildCause;id:string};

/** Additional elemental interactions share bounded target, shot and cooldown gates. */
/** How long after a shatter the same attack may still finish the enemy as a frozen kill: the spread of one blast's pellets. */
const THAW_GRACE_MS=250;
export class ElementalRuntime{
 private time=0;private cooldowns=new Map<string,number>();private once=new Set<string>();
 private roots=new Map<number,number>();private shocks=new Map<number,number>();private staggers=new Map<number,number>();
 private crossfirePrimer?:Point & {id:number;weapon:BuildWeapon;swap:number;until:number};
 private fuses:Fuse[]=[];private fuseDash=0;private fuseSpent=false;
 private lastWeapon=new Map<number,BuildWeapon>();private lastHitDir=new Map<number,Point>();
 private fragmentationDirection=new Map<number,{shot:string;direction:Point}>();
 private orbs:Orb[]=[];private mines:Mine[]=[];private fields:Array<Point&{until:number;paid?:boolean}>=[];private cinderPools:CinderPool[]=[];
 private charges:Charge[]=[];private demolitionChains=new Map<string,boolean>();private burnTicks=0;
 get protocolTriggers(){return this.h.combat.protocolTriggers;}
 private carriedCharge?: {cause: BuildCause; id: string; enemy: number};
 private rod:{id:number;until:number}|null=null;private rodBolts=0;
 constructor(private h:Host){}
 private form(id:AmplifierId){return handlingOf(this.h.combat.build,id);}
 private n(id:AmplifierId,key:string){return handlingNumber(this.h.combat.build,id,key)!;}
 private scaled(id:AmplifierId,key:string){return this.n(id,key)*this.h.combat.potency(id);}
 private v(id:MutationId,key:string){return boonStat(this.h.combat.build,id,key);}
 private fieldRadius=85;private fieldSlow=.60;private fieldBuild:CombatSystem['build']|undefined;
 prepareMovement(){const build=this.h.combat.build;if(this.fieldBuild===build)return;this.fieldBuild=build;this.fieldRadius=this.v('glacial-wake','radius');this.fieldSlow=1-this.v('glacial-wake','slow')/100;if(this.form('glacial-wake')){this.fieldRadius=this.n('glacial-wake','radius');this.fieldSlow=1-Math.min(.79,this.n('glacial-wake','slow')*this.h.combat.potency('glacial-wake'));}}
 private has(id:MutationId){return this.h.combat.hasMutation(id);}
 private ready(key:string,ms:number){if((this.cooldowns.get(key)??0)>this.time)return false;this.cooldowns.set(key,this.time+ms);return true;}
 private resonantInFlight=new Set<string>();
 private resonantProc(boon:ProtocolBoonId,point:Point,cause:BuildCause,apply:()=>boolean|ProtocolNote,key=String(boon),angle?:number){
  if(!this.has(boon)||cause.depth>BUILD_LIMITS.maxDepth||(this.cooldowns.get(key)??0)>this.time||this.resonantInFlight.has(key))return;
  this.resonantInFlight.add(key);
  try{
   const result=apply();
   if(result){this.ready(key,protocol(boon,'cooldown'));this.h.combat.recordProtocolTrigger(boon,point,result===true?undefined:result,angle);}
  }finally{this.resonantInFlight.delete(key);}
 }
 private resonantArea(boon:'flashover'|'live-fuse'|'short-circuit',point:Point,anchor:Point,cause:BuildCause,id:string,exclude?:number,eligible?:(target:MutationTarget)=>boolean){
  this.resonantProc(boon,point,cause,()=>{
   let affected=false;
   for(const victim of this.nearby(point,protocol(boon,'radius'),protocol(boon,'targets'),exclude,anchor,eligible)){
    const hit=`${id}:${boon}:${victim.id}`,shock=boon==='short-circuit';
    if(!this.strike(victim,protocol(boon,shock?'direct':'area'),cause,hit,'boon',
     shock?undefined:()=>this.h.ignite(victim,cause,hit,false,false,boon==='live-fuse')))continue;
    affected=true;
    if(shock){this.h.effect('arc',point.x,point.y,victim.x,victim.y);this.shock(victim,protocol(boon,'shock'),cause,hit,'crosslink');}
   }
   return affected;
  });
 }
 /** Icebreaker reads the enemy as the dash met it, after Shattershot has had the same ice: the two stack instead of one cancelling the other. */
 icebreak(t:MutationTarget,entry:Readonly<{chilled:boolean;frozen:boolean}>,cause:BuildCause,id:string){
  const ice='icebreaker';
  if(t.arrivalProtected||!this.has(ice)||!entry.frozen&&!entry.chilled)return;
  // The two steps keep separate clocks, so a second dash charge can shatter what the first one froze.
  if(entry.frozen)this.resonantProc(ice,t,cause,()=>this.strike(t,protocol(ice,'direct'),cause,`${id}:${ice}`,'boon',()=>{
   this.shatter(t);this.h.clearChill(t.id,cause.chainId);this.h.effect('shatter',t.x,t.y);
  })&&'shattered',`${ice}:${t.id}`);
  else this.resonantProc(ice,t,cause,()=>{
   if(!this.h.targets().some(live=>live.id===t.id&&live.health>0))return false;
   this.freeze(t,protocol(ice,'freeze'));this.h.effect('frost',t.x,t.y);
   return t.immovable||t.resistant?'resisted':'frozen';
  },`${ice}:freeze:${t.id}`);
 }
 dashedThrough(t:MutationTarget,direction:Point,recovering:boolean,cause:BuildCause,id:string,launch:(speed:number)=>boolean){
  if(t.arrivalProtected)return;
  const fire='backdraft', body='body-check', cable='jumper-cable';
  if(this.has(fire)&&this.h.burning(t.id))this.resonantProc(fire,t,cause,()=>{
   if(!this.strike(t,protocol(fire,'direct'),cause,`${id}:${fire}`))return false;
   const radius=protocol(fire,'radius');
   this.h.effect('combustion',t.x,t.y,undefined,undefined,radius);
   for(const v of this.nearby(t,radius,protocol(fire,'targets'),t.id)){
    const hit=`${id}:${fire}:${v.id}`;
    this.strike(v,protocol(fire,'area'),cause,hit,'boon',()=>this.h.ignite(v,cause,hit));
    // The blast shoves the pack off the marine, who has just dashed into the middle of it.
    const dx=v.x-t.x,dy=v.y-t.y,d=Math.hypot(dx,dy)||1,shove=protocol(fire,'push');
    this.h.push(v,dx/d*shove,dy/d*shove,cause,`${hit}:push`);
   }
   return true;
  },`${fire}:${t.id}`);
  if(this.has(body)&&recovering&&(direction.x||direction.y))this.resonantProc(body,t,cause,()=>{
   let launched=false;
   if(!this.strike(t,protocol(body,'direct'),cause,`${id}:${body}`,'boon',()=>{launched=launch(protocol(body,'launch'));}))return false;
   // An ordinary enemy that is already flying faster keeps its launch: only one too heavy to launch is staggered.
   this.h.effect('impact',t.x,t.y);return launched||!(t.immovable||t.resistant||t.guardian)||'resisted';
  },`${body}:${t.id}`);
  if(this.has(cable)&&!this.carriedCharge&&this.shocked(t.id)&&(this.cooldowns.get(`${cable}:${t.id}`)??0)<=this.time)
   this.carriedCharge={cause,id,enemy:t.id};
 }
 dashEnded(point:Point,start:Point,contact:ReadonlySet<number>){
  if(this.form('aftershock')==='b'&&Math.hypot(point.x-start.x,point.y-start.y)>=this.n('aftershock','travel'))this.plantHandlingMine(point);
  if(this.form('glacial-wake')==='b'&&Math.hypot(point.x-start.x,point.y-start.y)>=this.n('glacial-wake','travel'))this.addFrostField(point);
  const seeds=this.returnSeeds;
  this.returnSeeds=[];
  const stroke='return-stroke';
  // The nearest shocked enemy at departure that the dash left behind: untouched and now far enough away.
  const seed=Math.hypot(point.x-start.x,point.y-start.y)>=protocol(stroke,'travel')?seeds.find(seed=>!contact.has(seed.id)&&
   Math.hypot(point.x-seed.x,point.y-seed.y)-Math.hypot(start.x-seed.x,start.y-seed.y)>=protocol(stroke,'withdrawal')):undefined;
  if(seed){
   // The bolt runs back from the landing through where the shocked enemy stood when the dash began,
   // and on for its full length into whatever followed that enemy.
   const scale=protocol(stroke,'length')/Math.hypot(seed.x-point.x,seed.y-point.y);
   this.returnStrike({x:point.x,y:point.y},{x:point.x+(seed.x-point.x)*scale,y:point.y+(seed.y-point.y)*scale});
  }
  const boon='frost-pocket';
  const candidates=this.has(boon)&&Math.hypot(point.x-start.x,point.y-start.y)>=protocol(boon,'travel')
   ?this.nearby(point,protocol(boon,'radius'),protocol(boon,'targets'),undefined,point,t=>
    !contact.has(t.id)&&this.h.stacks(t.id)>0&&!this.frozen(t.id)&&this.followupEligible(boon,t)).map(t=>t.id):[];
  this.dischargeCable(point);
  if(!candidates.length)return;
  const chainId=this.h.combat.nextMutationEventId(boon),cause={chainId,depth:0};
  this.resonantProc(boon,point,cause,()=>{
   let paid=false;
   for(const id of candidates){
    const t=this.h.targets().find(t=>t.id===id);
    if(!t||this.frozen(id)||!this.payFollowup(boon,t,cause,'direct'))continue;
    paid=true;
    const survivor=this.h.targets().find(t=>t.id===id&&t.health>0);
    if(survivor)this.freeze(survivor,protocol(boon,'freeze'));
    this.h.effect('frost',t.x,t.y);
   }
   return paid;
  });
 }
 private followupEligible(boon:LogisticsFollowup,t:MutationTarget){
  return t.health>0&&!t.arrivalProtected&&(this.cooldowns.get(`${boon}:${t.id}`)??0)<=this.time;
 }
 private payFollowup(boon:LogisticsFollowup,t:MutationTarget,cause:BuildCause,stat:string){
  if(!this.followupEligible(boon,t)||!this.strike(t,protocol(boon,stat),cause,`${cause.chainId}:${boon}:${t.id}`))return false;
  this.ready(`${boon}:${t.id}`,protocol(boon,'lock'));
  return true;
 }
 private returnSeeds:(Point&{id:number})[]=[];
 private returnStrike(from:Point,to:Point){
  const boon='return-stroke',dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
  if(!len)return;
  const along=(t:Point)=>((t.x-from.x)*dx+(t.y-from.y)*dy)/len;
  const candidates=this.h.targets().filter(t=>this.followupEligible(boon,t)&&along(t)>=0&&along(t)<=len&&
   Math.abs((t.x-from.x)*dy-(t.y-from.y)*dx)/len<=protocol(boon,'width')/2&&this.h.visible(from,t))
   .sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y)||a.id-b.id).slice(0,protocol(boon,'targets')).map(t=>t.id);
  this.settlePlacementLink(boon,from,angle,candidates);
 }
 deckVise(point:Point,ids?:ReadonlySet<number>){
  const boon='deck-vise';
  if(!this.has(boon)||(this.cooldowns.get(boon)??0)>this.time)return;
  // Twelve nearest, so a crowd on one side does not hide the enemy on the other.
  const targets=this.nearby(point,protocol(boon,'radius'),protocol(boon,'shortlist'),undefined,point,
   t=>(!ids||ids.has(t.id))&&this.followupEligible(boon,t)&&(t.x!==point.x||t.y!==point.y));
  let pair:{ids:number[];angle:number;distance:number}|undefined;
  for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++){
   const [a,b]=[targets[i],targets[j]].sort((a,b)=>a.id-b.id);
   const ax=a.x-point.x,ay=a.y-point.y,bx=b.x-point.x,by=b.y-point.y;
   const ad=Math.hypot(ax,ay),bd=Math.hypot(bx,by),distance=ad+bd;
   // Opposite sides: at least 90 degrees apart around the placement.
   if(ax*bx+ay*by>0)continue;
   if(!pair||distance<pair.distance||distance===pair.distance&&(a.id<pair.ids[0]||a.id===pair.ids[0]&&b.id<pair.ids[1]))
    pair={ids:[a.id,b.id],angle:Math.atan2(b.y-a.y,b.x-a.x),distance};
  }
  return pair;
 }
 prepareDeckVise(point:Point){
  const pair=this.deckVise(point);
  return pair?()=>{this.settlePlacementLink('deck-vise',point,pair.angle,pair.ids);}:undefined;
 }
 private settlePlacementLink(boon:'return-stroke'|'deck-vise',point:Point,angle:number,ids:number[]){
  if(!ids.length)return false;
  const chainId=this.h.combat.nextMutationEventId(boon),cause={chainId,depth:0};
  let paid=false;
  this.resonantProc(boon,point,cause,()=>{
   for(const id of ids){
    const t=this.h.targets().find(t=>t.id===id);
    if(!t||!this.payFollowup(boon,t,cause,'direct'))continue;
    paid=true;
    const survivor=this.h.targets().find(t=>t.id===id&&t.health>0);
    if(survivor){
     if(boon==='return-stroke')this.shock(survivor,protocol(boon,'shock'),cause,chainId,'crosslink');
     else this.stagger(survivor,protocol(boon,survivor.resistant||survivor.immovable?'heavy':'stagger'));
    }
    this.h.effect(boon==='return-stroke'?'arc':'impact',t.x,t.y);
   }
   return paid;
  },boon,angle);
  return paid;
 }
 manualReload(point:Point,angle:number,rounds:number,capacity:number){
  const boon='flash-vent';
  if(!this.has(boon)||rounds<=0||rounds>Math.floor(capacity/2)||!Number.isFinite(angle))return;
  const x=Math.cos(angle),y=Math.sin(angle);
  const strip=(p:Point,length:number,width:number,cap:number,eligible:(t:MutationTarget)=>boolean)=>{
   const along=(t:Point)=>(t.x-p.x)*x+(t.y-p.y)*y, aside=(t:Point)=>Math.abs((t.x-p.x)*y-(t.y-p.y)*x);
   return this.h.targets().filter(t=>this.followupEligible(boon,t)&&along(t)>0&&along(t)<=length&&aside(t)<=width/2&&
    this.h.visible(p,t)&&eligible(t)).sort((a,b)=>along(a)-along(b)||aside(a)-aside(b)||a.id-b.id).slice(0,cap);
  };
  const seed=strip(point,protocol(boon,'length'),protocol(boon,'width'),1,t=>this.h.burning(t.id))[0];
  if(!seed)return;
  const tail=strip(seed,protocol(boon,'tailLength'),protocol(boon,'tailWidth'),protocol(boon,'targets'),t=>t.id!==seed.id&&this.h.visible(point,t)).map(t=>t.id);
  const chainId=this.h.combat.nextMutationEventId(boon),cause={chainId,depth:0};
  this.resonantProc(boon,seed,cause,()=>{
   if(!this.payFollowup(boon,seed,cause,'direct'))return false;
   this.h.effect('combustion',seed.x,seed.y);
   for(const id of tail){
    const t=this.h.targets().find(t=>t.id===id);
    if(!t||!this.payFollowup(boon,t,cause,'area'))continue;
    this.h.effect('combustion',t.x,t.y);
    const survivor=this.h.targets().find(t=>t.id===id&&t.health>0);
    if(survivor)this.h.ignite(survivor,{chainId,depth:1},`${chainId}:ignite:${id}`,true,false,false,protocol(boon,'tick'),protocol(boon,'burn'));
   }
   return true;
  },boon,angle);
 }
 private dischargeCable(point:Point){
  const charge=this.carriedCharge;this.carriedCharge=undefined;
  if(!charge)return;
  const boon='jumper-cable',{cause,id,enemy}=charge;
  this.resonantProc(boon,point,cause,()=>{
   let affected=false;
   for(const v of this.nearby(point,protocol(boon,'radius'),protocol(boon,'targets'))){
    const hit=`${id}:${boon}:${v.id}`;
    if(!this.strike(v,protocol(boon,'direct'),cause,hit))continue;
    this.h.effect('arc',point.x,point.y,v.x,v.y);
    this.shock(v,protocol(boon,'shock'),cause,hit,'crosslink');affected=true;
   }
   return affected;
  },`${boon}:${enemy}`);
 }
 chilled(t:MutationTarget,cause:BuildCause,id:string){
  const boon='cold-circuit';
  if(t.arrivalProtected||!this.shocked(t.id))return;
  this.resonantProc(boon,t,cause,()=>this.strike(t,protocol(boon,'direct'),cause,`${id}:${boon}`,'boon',()=>{
   this.freeze(t,protocol(boon,'freeze'));this.h.effect('frost',t.x,t.y);
  }),`${boon}:${t.id}`);
 }
 ignited(t:MutationTarget,cause:BuildCause,id:string){
  if(t.arrivalProtected||!this.shocked(t.id))return;
  this.resonantArea('live-fuse',t,t,cause,id,t.id,v=>this.shocked(v.id)&&!this.h.burning(v.id));
 }
 launched(t:MutationTarget,direction:Point,cause:BuildCause,id:string){
  if(!this.has('avalanche')&&!this.has('comet-trail'))return;
  const length=Math.hypot(direction.x,direction.y),ux=direction.x/length,uy=direction.y/length;
  const at=(d:number)=>({x:t.x+ux*d,y:t.y+uy*d});
  const wave='avalanche',trail='comet-trail';
  if(this.h.stacks(t.id)>0)this.resonantProc(wave,t,cause,()=>{
   const reach=protocol(wave,'length'),end=at(reach),half=protocol(wave,'width')/2;
   // The wave is the stated box: its length ahead of the launched enemy and half its width to each side.
   const along=(v:MutationTarget)=>(v.x-t.x)*ux+(v.y-t.y)*uy,aside=(v:MutationTarget)=>Math.abs((v.x-t.x)*uy-(v.y-t.y)*ux);
   const victims=this.h.targets().filter(v=>v.health>0&&!v.arrivalProtected&&v.id!==t.id&&
    along(v)>0&&along(v)<=reach+v.radius&&aside(v)<=half+v.radius&&this.h.visible(t,v))
    .sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y)||a.id-b.id).slice(0,protocol(wave,'targets'));
   let affected=false;
   for(const victim of victims)if(this.strike(victim,protocol(wave,'direct'),cause,`${id}:${wave}:${victim.id}`)){
    affected=true;this.h.chill(victim,Math.min(3,this.h.stacks(victim.id)+protocol(wave,'chill')),this.v('cryogenic','duration'),cause);
   }
   if(affected)this.h.effect('frost',t.x,t.y,end.x,end.y);
   return affected;
  });
  if(this.h.burning(t.id))this.resonantProc(trail,t,cause,()=>{
   let placed=false;
   for(let i=1;i<=protocol(trail,'pools');i++){
    const p=at(i*protocol(trail,'spacing'));
    if(!this.h.visible(t,p))continue;
    this.cinder(p,cause,`${id}:${trail}:${i}`,protocol(trail,'count'),t);placed=true;
   }
   return placed;
  });
 }
 private first(key:string){if(this.once.has(key)||this.once.size>=4096)return false;this.once.add(key);return true;}
 private nearby(point:Point,radius:number,cap:number,exclude?:number,anchor=point,eligible?:(t:MutationTarget)=>boolean){return this.h.targets().filter(t=>t.health>0&&!t.arrivalProtected&&t.id!==exclude&&Math.hypot(t.x-point.x,t.y-point.y)<=radius&&this.h.visible(anchor,t)&&(!eligible||eligible(t))).sort((a,b)=>(a.x-point.x)**2+(a.y-point.y)**2-((b.x-point.x)**2+(b.y-point.y)**2)||a.id-b.id).slice(0,cap);}
 private strike(t:MutationTarget,n:number,cause:BuildCause,id:string,source:'status'|'boon'='boon',beforeDamage?:()=>void,outcome?:string|false){
  if(cause.depth>BUILD_LIMITS.maxDepth)return false;
  // Read the innermost effect tag, not the ancestor that started the chain.
  const boon=source==='boon'?id.split(':').reverse().map(tag=>tag.replace(/-\d+$/, '')).map(tag=>Object.hasOwn(DAMAGE_EFFECT_TAGS,tag)?DAMAGE_EFFECT_TAGS[tag]:tag).find(tag=>Object.hasOwn(MUTATION_CATALOG,tag)) as MutationId|undefined:undefined;
  return this.h.damage(t,n,cause,id,source,beforeDamage,source==='status'?'status:cinder':boon?`boon:${boon}`:undefined,outcome);
 }
 private tick(t:MutationTarget,n:number,cause:BuildCause){const id=this.h.combat.nextMutationEventId('status');this.strike(t,n,{chainId:id,depth:cause.depth},id,'status');}
 private blast(p:Point,n:number,r:number,cap:number,cause:BuildCause,id:string,kind:BoonEffect='blast',exclude?:number,pushPower=0,requirePaidPush=false,outcome?:string){
  if(cause.depth>3)return;this.h.effect(kind,p.x,p.y,undefined,undefined,r);
  for(const t of this.nearby(p,r,cap,exclude)){
   const paid=this.strike(t,n,cause,`${id}:${t.id}`,'boon',undefined,outcome);
   if(pushPower>0&&(!requirePaidPush||paid)){const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy)||1;this.h.push(t,dx/d*pushPower,dy/d*pushPower,cause,`${id}:push:${t.id}`);}
  }
 }
 private addFrostField(p:Point){this.prepareMovement();
  if(this.form('glacial-wake')){
   const duration=this.n('glacial-wake','duration')*this.h.combat.potency('glacial-wake');
   if(this.fields.length>=this.n('glacial-wake','cap'))this.fields.shift();
   this.fields.push({...p,until:this.time+duration});
   this.h.effect('field',p.x,p.y,undefined,undefined,this.fieldRadius,duration);
   return;
  }
  if(this.fields.length>=this.v('glacial-wake','count'))this.fields.shift();this.fields.push({x:p.x,y:p.y,until:this.time+this.v('glacial-wake','duration')});this.h.effect('field',p.x,p.y,undefined,undefined,this.v('glacial-wake','radius'),this.v('glacial-wake','duration'));}
 private detonateOrb(orb:Orb){const card='ball-lightning';if(this.form(card)){this.blast(orb,this.scaled(card,'burst'),this.n(card,'radius'),this.n(card,'targets'),orb.cause,`${orb.id}:detonate`,'arc',undefined,this.n(card,'push'),true,'Orb burst');return;}this.blast(orb,this.v('ball-lightning','area'),this.v('ball-lightning','radius'),this.v('ball-lightning','targets'),orb.cause,`${orb.id}:detonate`,'arc',undefined,160);}
 /** A hit that consumes a freeze (Shattershot, Icebreaker, Thermal Shock) lands before the kill is reported: remember which attack spent it so that attack's kill still counts as a frozen one. */
 private thawed=new Map<number,{until:number;chain?:string}>();
 clearFreeze(id:number,chain?:string){if(this.frozen(id))this.thawed.set(id,{until:this.time+THAW_GRACE_MS,chain});this.roots.delete(id);}
 /**
  * A shatter spends the freeze just before its own damage lands: a kill by that attack (the shattering hit, or a later
  * pellet of the same blast) is still a frozen kill. Another attack that happens to land in the same instant earned nothing.
  * Each enemy keeps its own marker for as long as the pellets of one blast can still be arriving; a kill spends it.
  */
 justThawed(id:number,chain:string|undefined){const thaw=this.thawed.get(id);return chain!==undefined&&!!thaw&&thaw.chain===chain&&this.time<=thaw.until;}
 freeze(t:MutationTarget,duration:number,producer?:string){
  if(t.immovable||t.resistant)this.stagger(t);
  else {
   const previous=this.roots.get(t.id)??0;
   this.roots.set(t.id,Math.max(previous,this.time+duration));
   if(producer&&this.time+duration>previous)this.h.stationEvent?.({kind:'status',actor:t.id,status:'freeze',producer,amount:duration});
  }
 }
 gridShockWitness(id:number,horizonMs=0){return Math.min(this.gridShocks.get(id)??0,this.shocks.get(id)??0)>this.time+horizonMs;}
 private gridShocks=new Map<number,number>();
 shock(t:MutationTarget,duration:number,cause:BuildCause,id:string,mode:'primary'|'jump'|'crosslink'='primary', grid=false,producer?:string){
  if(t.arrivalProtected||cause.depth>BUILD_LIMITS.maxDepth||!this.h.targets().some(live=>live.id===t.id&&live.health>0))return;
  this.shocks.set(t.id,Math.max(this.shocks.get(t.id)??0,this.time+(t.immovable||t.resistant?350:duration)));
  if(grid){
   const amount=t.immovable||t.resistant?350:duration;
   this.gridShocks.set(t.id,this.time+amount);
   this.h.stationEvent?.({kind:'status',actor:t.id,status:'shock',producer:producer??'power-grid',amount});
  }
  if(mode==='crosslink')return;
  for(const boon of ['superconductor','plasma-arc'] as const){
   if(!this.has(boon)||(boon==='superconductor'?this.h.stacks(t.id)<=0:!this.h.burning(t.id)))continue;
   const victims=this.nearby(t,protocol(boon,'radius'),protocol(boon,'targets'),boon==='superconductor'?t.id:undefined);
   if(!victims.length||!this.ready(`${boon}:${t.id}`,protocol(boon,'cooldown')))continue;
   let triggered=false;
   for(const victim of victims){
    const hit=`${id}:${boon}:${victim.id}`;
    if(!this.strike(victim,protocol(boon,boon==='superconductor'?'direct':'area'),cause,hit,'boon',boon==='plasma-arc'?()=>this.h.ignite(victim,cause,hit,false):undefined))continue;
    triggered=true;if(victim.id===t.id)this.h.effect('combustion',t.x,t.y,undefined,undefined,protocol(boon,'radius'));
    else this.h.effect('arc',t.x,t.y,victim.x,victim.y);
    if(boon==='superconductor')this.h.chill(victim,Math.min(3,this.h.stacks(victim.id)+protocol(boon,'chill')),this.v('cryogenic','duration'),cause);
   }
   if(triggered)this.h.combat.recordProtocolTrigger(boon,t);
  }
  const boon='storm-network';
  if(mode!=='primary'||!this.has(boon))return;
  let origin=t,triggered=false;
  for(let hop=0;hop<protocol(boon,'jumps');hop++){
   const [next]=this.nearby(origin,protocol(boon,'radius'),1,origin.id,origin,v=>!this.shocked(v.id)&&(this.cooldowns.get(`storm:${v.id}`)??0)<=this.time);
   if(!next)break;
   const hit=`${id}:storm:${hop}:${next.id}`;
   if(!this.strike(next,protocol(boon,'direct'),cause,hit))break;
   this.ready(`storm:${next.id}`,protocol(boon,'cooldown'));triggered=true;
   this.h.effect('arc',origin.x,origin.y,next.x,next.y);
   this.shock(next,duration,cause,hit,'jump');origin=next;
  }
  if(triggered)this.h.combat.recordProtocolTrigger(boon,t);
 }
 shatter(t:MutationTarget){
  const boon='zero-kelvin';
  if(!this.has(boon))return;
  const radius=protocol(boon,'radius'),victims=this.nearby(t,radius,Infinity,t.id);
  // A wave that reaches nobody must not spend the cooldown or count as a trigger.
  if(!victims.length||!this.ready(boon,protocol(boon,'cooldown')))return;
  this.h.combat.recordProtocolTrigger(boon,t);this.h.effect('shatter',t.x,t.y,undefined,undefined,radius);
  for(const victim of victims)this.freeze(victim,protocol(boon,'freeze'));
 }
 /** Read only: a pool already on the ground can beat a round to an unlit receiver. */
 pendingCinderIgnition(target:MutationTarget,horizonMs:number,position:(ms:number)=>Point):boolean {
  if(horizonMs<=0)return false;
  const radius=this.v('incendiary','poolRadius')+target.radius;
  return this.cinderPools.some(pool=>{
   const due=Math.max(0,pool.next-this.time);
   if(due>horizonMs+1e-7||pool.next>=pool.until||pool.until<=this.time)return false;
   const at=position(due);
   return Math.hypot(at.x-pool.x,at.y-pool.y)<=radius&&this.h.visible(pool.anchor,at);
  });
 }
 private cinder(p:Point,cause:BuildCause,id:string,cap=this.v('incendiary','poolCount'),anchor=p,firestorm=false){
  if(this.has('comet-trail')){
   cap=Math.min(cap,protocol('comet-trail','count'));
   while(this.cinderPools.length>=cap&&this.cinderPools.length)this.cinderPools.shift();
  }else if(this.cinderPools.length>=cap)this.cinderPools.shift();
  this.cinderPools.push({firestorm,x:p.x,y:p.y,anchor:{x:anchor.x,y:anchor.y},until:this.time+this.v('incendiary','poolDuration'),next:this.time+this.v('incendiary','poolInterval'),cause,id});
  this.h.effect('burn',p.x,p.y,undefined,undefined,this.v('incendiary','poolRadius'),this.v('incendiary','poolDuration'));
 }
 burnTick(t:MutationTarget,cause:BuildCause,id:string){
  const boon='firestorm';
  if(!this.has(boon)||++this.burnTicks%protocol(boon,'ticks')!==0)return;
  this.h.combat.recordProtocolTrigger(boon,t);
  this.blast(t,protocol(boon,'area'),protocol(boon,'radius'),BUILD_LIMITS.maxAreaTargets,cause,`${id}:pillar`,'combustion');
  this.cinder(t,cause,`${id}:pillar-pool`,protocol(boon,'count'),t,true);
 }
 slam(kind:'wall'|'body',t:MutationTarget,point:Point,inward:Point,cause:BuildCause,id:string){
  if(cause.depth>BUILD_LIMITS.maxDepth)return;
  const brittle='brittle-impact',meteor='meteor-slam',ground='ground-fault',demo='demolition-protocol';
  const chilled=this.h.stacks(t.id)>0,burning=this.h.burning(t.id);
  if(chilled&&this.has(brittle)){
   const radius=protocol(brittle,'radius');
   this.h.clearChill(t.id,cause.chainId);this.shatter(t);
   this.h.combat.recordProtocolTrigger(brittle,point);this.h.effect('shatter',point.x,point.y,undefined,undefined,radius);
   for(const victim of this.nearby(point,radius,BUILD_LIMITS.maxAreaTargets,undefined,t)){
    if(this.strike(victim,protocol(brittle,'area'),cause,`${id}:brittle:${victim.id}`)&&this.h.targets().some(live=>live.id===victim.id&&live.health>0))this.freeze(victim,protocol(brittle,'freeze'));
   }
  }
  if(burning&&this.has(meteor)){
   const radius=protocol(meteor,'radius');
   this.h.combat.recordProtocolTrigger(meteor,point);this.h.explosion?.(point.x,point.y,radius);
   for(const victim of this.nearby(point,radius,BUILD_LIMITS.maxAreaTargets,undefined,t))this.strike(victim,protocol(meteor,'area'),cause,`${id}:meteor:${victim.id}`);
   this.cinder(point,cause,`${id}:meteor-pool`,protocol(meteor,'count'),t);
  }
  if(kind==='wall'&&this.has(ground)){
   const victims=this.nearby(point,protocol(ground,'radius'),protocol(ground,'targets'),undefined,t);
   if(victims.length&&this.ready(ground,protocol(ground,'cooldown'))){
    let triggered=false;
    for(const victim of victims){
     const hit=`${id}:ground:${victim.id}`;
     if(!this.strike(victim,protocol(ground,'direct'),cause,hit))continue;
     triggered=true;this.h.effect('arc',point.x,point.y,victim.x,victim.y);this.shock(victim,protocol(ground,'shock'),cause,hit,'crosslink');
    }
    if(triggered)this.h.combat.recordProtocolTrigger(ground,point);
   }
  }
  if(kind==='body')this.resonantArea('short-circuit',point,t,cause,id);
  const parent=this.demolitionChains.get(cause.chainId);
  if(kind==='wall'&&this.has(demo)&&parent!==false&&this.charges.length<protocol(demo,'count')){
   if(parent)this.demolitionChains.set(cause.chainId,false);
   this.h.combat.recordProtocolTrigger(demo,point);
   const delay=protocol(demo,'delay');
   this.charges.push({point:{...point},anchor:{x:t.x,y:t.y},inward,at:this.time+delay,canReplant:parent===undefined});
   this.h.effect('charge',point.x,point.y,undefined,undefined,protocol(demo,'radius'),delay);
  }
 }
 stagger(t:MutationTarget,duration=350){this.staggers.set(t.id,Math.max(this.staggers.get(t.id)??0,this.time+duration));}
 /** The resisted-control time a stagger actually adds beyond what the target already had. */
 extendStagger(t:MutationTarget,duration:number){const before=Math.max(this.time,this.staggers.get(t.id)??0);this.stagger(t,duration);return Math.max(0,(this.staggers.get(t.id)??0)-before);}
 reachedChill(t:MutationTarget,before:number){
  if(before>=3||this.h.stacks(t.id)<3||!this.has('cryogenic')||!this.ready(`zero:${t.id}`,this.v('cryogenic','cooldown')))return;
  this.freeze(t,this.v('cryogenic','freeze'),'cryogenic');this.h.effect('frost',t.x,t.y);
 }
 checkThermalShock(t:MutationTarget,cause:BuildCause,id:string):boolean{
  if(cause.depth>BUILD_LIMITS.maxDepth||!this.has('thermal-shock')||this.h.stacks(t.id)<=0||!this.h.burning(t.id)||!this.ready(`thermal:${t.id}`,protocol('thermal-shock','cooldown')))return false;
  this.h.combat.recordProtocolTrigger('thermal-shock',t);this.shatter(t);
  this.h.clearChill(t.id,cause.chainId);this.h.clearBurn(t.id);
  this.blast(t,protocol('thermal-shock','area'),protocol('thermal-shock','radius'),protocol('thermal-shock','targets'),cause,`${id}:thermal`,'shatter',undefined,180);
  return true;
 }
 /** `fell`: the enemy was burning when the dash met it and an earlier effect of the same dash killed it. */
 tryCombustion(t:MutationTarget,shotId:string,cause:BuildCause,fell=false,trigger:'dash'|'shot'='dash',entryBurn=false):boolean{
  const card='combustion',form=this.form(card);
  if(form&&(t.arrivalProtected||(form==='a'?(trigger!=='dash'||!entryBurn):trigger!=='shot')))return false;
  if(!this.has('combustion')||!fell&&!this.h.burning(t.id)||!this.ready('combustion',(form?this.n(card,'cooldown'):this.v('combustion','cooldown')))||!this.first(`combustion:${shotId}`))return false;
  this.h.clearBurn(t.id);
  if(form){this.blast(t,this.scaled(card,'damage'),this.n(card,'radius'),this.n(card,'targets'),cause,`${shotId}:combustion`,'combustion',undefined,this.n(card,'push'),true);return true;}
  this.blast(t,this.v('combustion','area'),this.v('combustion','radius'),this.v('combustion','targets'),cause,`${shotId}:combustion`,'combustion',undefined,150);
  return true;
 }
 frozen(id:number){return (this.roots.get(id)??0)>this.time;}
 shocked(id:number){return (this.shocks.get(id)??0)>this.time;}
 controlResisted(id:number){return (this.staggers.get(id)??0)>this.time||this.shocked(id);}
 poisoned(_id:number){return false;}
 wakeApplied(t:MutationTarget,otherSlow:number){
  if(!this.form('glacial-wake')||t.arrivalProtected||t.immovable||otherSlow<=this.fieldSlow||this.slow(t,true)<=this.fieldSlow)return;
  const patch=this.fields.find(f=>f.until>this.time&&Math.hypot(f.x-t.x,f.y-t.y)<=this.fieldRadius&&this.h.visible(f,t));
  if(patch&&!patch.paid){patch.paid=true;this.h.worked?.('glacial-wake',t.x,t.y,'Slowed');}
 }
 slow(t:MutationTarget,noField=false){if(!t.immovable&&!t.resistant&&(this.frozen(t.id)||this.shocked(t.id)))return 0;const control=(this.staggers.get(t.id)??0)>this.time||this.shocked(t.id)?.65:1;return Math.min(control,!noField&&(!t.arrivalProtected||!this.form('glacial-wake'))&&this.fields.some(f=>f.until>this.time&&Math.hypot(f.x-t.x,f.y-t.y)<=this.fieldRadius&&this.h.visible(f,t))?this.fieldSlow:1);}

 hit(shot:string,weapon:BuildWeapon,t:MutationTarget,direction:Point,before:{chill:number;burn:boolean},projectileContact=true,weaponHit=true,incoming=direction,direct?:{entryBurn:boolean;distance:number},lethalDirection?:Point){
  const cause={chainId:shot,depth:1},id=`${shot}:element:${t.id}`;
  this.lastHitDir.set(t.id,direction);
  if(this.form('fragmentation'))this.fragmentationDirection.set(t.id,{shot,direction:lethalDirection??direction});
  let thermal=false,combusted=false;
  if(before.chill&&this.h.stacks(t.id)>0&&before.burn){
   thermal=this.checkThermalShock(t,cause,id);
  }
  const distToPlayer=Math.hypot(this.h.player().x-t.x,this.h.player().y-t.y);
  const combustion=this.form('combustion');
  if(!thermal&&combustion==='b'&&direct?.entryBurn&&direct.distance>=this.n('combustion','minRange')){
   combusted=this.tryCombustion(t,shot,cause,false,'shot');
  }
  if(!combustion&&!thermal&&before.burn&&(distToPlayer<=this.v('combustion','range')||weapon==='shotgun'||weapon==='rocket')){
   combusted=this.tryCombustion(t,shot,cause,false,'shot');
  }
  const previous=this.lastWeapon.get(t.id);this.lastWeapon.set(t.id,weapon);
  if(!this.form('crossfire')&&this.has('crossfire')&&previous&&previous!==weapon&&this.ready(`cross:${t.id}`,this.v('crossfire','cooldown'))){this.strike(t,this.v('crossfire','direct'),cause,`${id}:cross`);this.stagger(t,this.v('crossfire','duration'));this.h.effect('impact',t.x,t.y);}
  if(projectileContact&&!t.arrivalProtected&&this.form('ricochet-rounds')==='b')this.handlingBounce(shot,t,t.id,incoming);
  if(this.has('ricochet-rounds')&&!this.form('ricochet-rounds')&&this.ready('ricochet',this.v('ricochet-rounds','cooldown'))){const other=this.nearby(t,this.v('ricochet-rounds','radius'),this.v('ricochet-rounds','targets'),t.id)[0];if(other){this.strike(other,this.v('ricochet-rounds','direct'),cause,`${id}:ricochet`);this.h.effect('impact',t.x,t.y,other.x,other.y);}}
  if(!thermal)this.reachedChill(t,before.chill);
  if(weaponHit&&!t.arrivalProtected&&before.chill&&this.form('ice-lance'))this.handlingLance(shot,t,incoming,cause,id);
  if(this.has('ice-lance')&&!this.form('ice-lance')&&before.chill&&this.ready('lance',this.v('ice-lance','cooldown'))&&this.first(`lance:${shot}`)){
   const len=Math.hypot(direction.x,direction.y)||1,ux=direction.x/len,uy=direction.y/len;
   const end={x:t.x+ux*this.v('ice-lance','length'),y:t.y+uy*this.v('ice-lance','length')};
   this.h.effect('frost',t.x,t.y,end.x,end.y);
   const pierced=this.h.targets().filter(other=>other.health>0&&other.id!==t.id&&segmentDistance(other,t,end)<=this.v('ice-lance','width')+other.radius&&this.h.visible(t,other))
    .sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y)||a.id-b.id).slice(0,this.v('ice-lance','targets'));
   for(const other of pierced){this.strike(other,this.v('ice-lance','direct'),cause,`${id}:lance:${other.id}`);this.h.chill(other,1,this.v('ice-lance','duration'),undefined,'ice-lance');}
  }
  if(this.has('arc-filament')){
   if(this.rod&&this.rod.until<=this.time)this.rod=null;
   if(this.rod&&this.rod.id!==t.id){
    const anchor=this.h.targets().find(x=>x.id===this.rod!.id&&x.health>0);
    if(anchor&&this.h.visible(t,anchor)){
     if(this.ready('rod',this.v('arc-filament','cooldown'))){
      this.h.effect('arc',t.x,t.y,anchor.x,anchor.y);
      this.strike(t,this.v('arc-filament','direct'),cause,`${id}:rod-src`);
      this.strike(anchor,this.v('arc-filament','bolt'),cause,`${id}:rod-anchor`);this.shock(anchor,this.v('arc-filament','shock'),cause,`${id}:rod-anchor`,'primary',true);
      const lineTargets=this.h.targets().filter(other=>other.health>0&&other.id!==t.id&&other.id!==anchor.id&&segmentDistance(other,t,anchor)<=this.v('arc-filament','width')+other.radius&&this.h.visible(t,other))
       .sort((a,b)=>Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y)||a.id-b.id).slice(0,this.v('arc-filament','targets'));
      for(const victim of lineTargets){this.strike(victim,this.v('arc-filament','bolt'),cause,`${id}:rod-line:${victim.id}`);this.shock(victim,this.v('arc-filament','shock'),cause,`${id}:rod-line:${victim.id}`,'primary',true);}
      if(this.has('ball-lightning')&&++this.rodBolts%this.v('ball-lightning','bolts')===0){
       if(this.orbs.length>=this.v('ball-lightning','count'))this.orbs.shift();
       const relay=this.form('ball-lightning')==='b';
       const orb:Orb={x:relay?t.x:(t.x+anchor.x)*.5,y:relay?t.y:(t.y+anchor.y)*.5,until:this.time+this.v('ball-lightning','duration'),nextZap:this.time+this.v('ball-lightning','interval'),cause,id:`${id}:orb:${this.rodBolts}`};
       this.orbs.push(orb);this.h.effect('charge',orb.x,orb.y,undefined,undefined,this.v('ball-lightning','zapRadius'),this.v('ball-lightning','duration'));
      }
      this.rod={id:t.id,until:this.time+this.v('arc-filament','duration')};
     }
    }else{
     this.rod={id:t.id,until:this.time+this.v('arc-filament','duration')};
     this.h.effect('charge',t.x,t.y,undefined,undefined,28,800);
    }
   }else{
    if(!this.rod)this.h.effect('charge',t.x,t.y,undefined,undefined,28,800);
    this.rod={id:t.id,until:this.time+this.v('arc-filament','duration')};
   }
  }
  return {skipBurn:thermal||combusted};
 }
 private handlingLance(shot:string,t:MutationTarget,direction:Point,cause:BuildCause,id:string){
  const card='ice-lance',fan=this.form(card)==='a';
  if(this.once.has(`lance:${shot}`)||!this.ready('lance',this.n(card,'cooldown'))||!this.first(`lance:${shot}`))return;
  const len=Math.hypot(direction.x,direction.y)||1,ux=direction.x/len,uy=direction.y/len;
  const reach=this.n(card,fan?'reach':'length');
  const hits=this.nearby(t,fan?reach:Math.hypot(reach,this.n(card,'halfWidth')),this.n(card,'targets'),t.id,t,other=>{
   const dx=other.x-t.x,dy=other.y-t.y,forward=dx*ux+dy*uy;
   return !other.arrivalProtected&&(fan?forward>=Math.hypot(dx,dy)*Math.cos(this.n(card,'halfAngle')*Math.PI/180):
    forward>=0&&forward<=reach&&Math.abs(dx*uy-dy*ux)<=this.n(card,'halfWidth'));
  });
  const power=this.h.combat.potency(card);
  for(const other of hits)if(this.strike(other,this.n(card,'damage')*power,cause,`${id}:lance:${other.id}`)){
   this.h.chill(other,1,this.n(card,'chill')*power,undefined,card);
   this.h.effect('frost',t.x,t.y,other.x,other.y);
  }
 }
 private handlingBounce(shot:string,point:Point,exclude?:number,direction?:Point){
  const card='ricochet-rounds',key=`handling-bounce:${shot}`;
  if(this.once.has(key)||(this.cooldowns.get('ricochet')??0)>this.time)return;
  const victim=this.nearby(point,this.n(card,'range'),1,exclude,point,t=>{
   if(t.arrivalProtected)return false;
   if(!direction)return true;
   const dx=t.x-point.x,dy=t.y-point.y;
   return dx*direction.x+dy*direction.y>=Math.hypot(dx,dy)*Math.hypot(direction.x,direction.y)*Math.cos(this.n(card,'halfAngle')*Math.PI/180);
  })[0];
  if(victim&&this.strike(victim,this.n(card,'damage')*this.h.combat.potency(card),{chainId:shot,depth:1},`${shot}:wallbounce`)){
   this.first(key);this.ready('ricochet',this.n(card,'cooldown'));
   this.h.effect('impact',point.x,point.y,victim.x,victim.y);
   return victim;
  }
 }
 wallBounce(shotId:string,point:Point){
  const form=this.form('ricochet-rounds');
  if(form)return form==='a' ? this.handlingBounce(shotId,point) : undefined;
  if(!this.has('ricochet-rounds')||!this.first(`wallbounce:${shotId}`))return;
  const other=this.nearby(point,this.v('ricochet-rounds','radius'),this.v('ricochet-rounds','targets'))[0];
  if(other){this.strike(other,this.v('ricochet-rounds','direct'),{chainId:shotId,depth:1},`${shotId}:wallbounce`);this.h.effect('impact',point.x,point.y,other.x,other.y);}
 }
 crossfirePrimary(shot:string,t:MutationTarget,weapon:BuildWeapon,swap:number){
  const cause={chainId:shot,depth:1},id=`${shot}:element:${t.id}`;
  const card='crossfire';
  if(!this.first(`cross-primary:${cause.chainId}`))return;
  const previous=this.crossfirePrimer;
  this.crossfirePrimer={id:t.id,x:t.x,y:t.y,weapon,swap,until:this.time+this.n(card,'window')};
  if(!previous||previous.until<this.time||previous.swap>=swap||previous.weapon===weapon)return;
  const valid=this.form(card)==='a'?previous.id===t.id:
   previous.id!==t.id&&Math.hypot(t.x-previous.x,t.y-previous.y)<=this.n(card,'range');
  if(valid&&this.h.targets().some(live=>live.id===t.id&&live.health>0)&&(this.cooldowns.get(card)??0)<=this.time&&
   this.strike(t,this.scaled(card,'damage'),cause,`${id}:cross`)){
   this.ready(card,this.n(card,'cooldown'));
   this.stagger(t,this.scaled(card,'stagger'));this.h.effect('impact',t.x,t.y);
  }
 }
 checkShotSegment(from:Point,to:Point,clipped=false){
  const form=this.form('ball-lightning');
  if(form==='b'||(form==='a')!==clipped)return;
  if(!this.orbs.length)return;
  for(let i=this.orbs.length-1;i>=0;i--)if(form?this.sweptEntry(this.orbs[i],from,to,this.n('ball-lightning','shotRange'))!==null:segmentDistance(this.orbs[i],from,to)<=32){const[orb]=this.orbs.splice(i,1);this.detonateOrb(orb);}
 }
 private sweptEntry(point:Point,from:Point,to:Point,r:number){
  const x=to.x-from.x,y=to.y-from.y,dx=from.x-point.x,dy=from.y-point.y;
  const a=x*x+y*y,c=dx*dx+dy*dy-r*r,b=dx*x+dy*y,disc=b*b-a*c;
  const entry=c<=0?0:a&&disc>=0?(-b-Math.sqrt(disc))/a:-1;
  if(entry<0||entry>1)return null;
  const u=a?Math.max(entry,Math.min(1,-b/a)):0;
  return this.h.visible({x:from.x+x*u,y:from.y+y*u},point)?entry:null;
 }
 dashSegment(from:Point,to:Point){
  if(this.form('ball-lightning')==='b'){
   for(const orb of [...this.orbs]){
    if(this.sweptEntry(orb,from,to,this.n('ball-lightning','dashRange'))===null)continue;
    this.orbs.splice(this.orbs.indexOf(orb),1);this.detonateOrb(orb);
    this.h.stationEvent?.({kind:'dash-relay',at:orb,action:orb.id});
   }
  }
  if(this.form('volatile-remains')!=='b'||this.fuseSpent)return;
  let first:Fuse|undefined,at=Infinity;
  for(const fuse of this.fuses){
   if(fuse.dash===this.fuseDash||fuse.at<=this.time)continue;
   const entry=this.sweptEntry(fuse,from,to,this.n('volatile-remains','trigger'));
   if(entry!==null&&entry<at){first=fuse;at=entry;}
  }
  if(first){this.fuseSpent=true;this.fuses.splice(this.fuses.indexOf(first),1);this.detonateFuse(first);}
 }
 private plantHandlingMine(p:Point){
  const card='aftershock',arm=this.n(card,'arm'),live=this.n(card,'live'),trigger=this.n(card,'trigger');
  if(!this.ready('mine-placement',this.n(card,'placementGap')))return;
  if(this.mines.length>=this.n(card,'cap'))this.mines.shift();
  const id=this.h.combat.nextMutationEventId('mine');
  this.mines.push({...p,armAt:this.time+arm,until:this.time+arm+live,cause:{chainId:id,depth:1},id});
  this.h.effect('field',p.x,p.y,undefined,undefined,trigger,live);
  this.h.effect('charge',p.x,p.y,undefined,undefined,trigger,arm);
 }
 private detonateFuse(fuse:Fuse){
  const card='volatile-remains';
  this.blast(fuse,this.scaled(card,'damage'),this.n(card,'radius'),this.n(card,'targets'),fuse.cause,fuse.id,'blast',undefined,this.n(card,'launch'),true);
 }
 onDash(start:Point){
  if(this.form('volatile-remains')==='b'){this.fuseDash++;this.fuseSpent=false;}
  this.carriedCharge=undefined;
  // Every shocked enemy in range, nearest first: the dash may touch the nearer ones and leave a farther one behind.
  this.returnSeeds=this.has('return-stroke')?this.nearby(start,protocol('return-stroke','seed'),Infinity,undefined,start,t=>this.shocked(t.id))
   .map(t=>({id:t.id,x:t.x,y:t.y})):[];
  if(this.has('glacial-wake')&&this.form('glacial-wake')!=='b')this.addFrostField(start);
  if(this.form('aftershock')==='a')this.plantHandlingMine(start);
  if(this.has('aftershock')&&!this.form('aftershock')){
   if(this.mines.length>=this.v('aftershock','count'))this.mines.shift();
   const id=this.h.combat.nextMutationEventId('mine');
   this.mines.push({x:start.x,y:start.y,armAt:this.time+this.v('aftershock','arm'),until:this.time+this.v('aftershock','arm')+this.v('aftershock','duration'),cause:{chainId:id,depth:1},id});
   this.h.effect('field',start.x,start.y,undefined,undefined,this.v('aftershock','trigger'),this.v('aftershock','duration'));
   this.h.effect('charge',start.x,start.y,undefined,undefined,this.v('aftershock','trigger'),this.v('aftershock','arm'));
  }
 }
 private handlingFragments(t:MutationTarget,ux:number,uy:number,cause:BuildCause,id:string){
  const card='fragmentation',side=this.form(card)==='b',ax=side?-uy:ux,ay=side?ux:uy;
  const minDot=Math.cos(this.n(card,'halfAngle')*Math.PI/180);
  const along=(other:Point)=>(other.x-t.x)*ax+(other.y-t.y)*ay;
  const victims=this.nearby(t,this.n(card,'reach'),this.n(card,'targets'),t.id,t,other=>{
   const dot=along(other);return (side?Math.abs(dot):dot)>=(Math.hypot(other.x-t.x,other.y-t.y)||1)*minDot;
  });
  for(const victim of victims)if(this.strike(victim,this.scaled(card,'damage'),cause,`${id}:frag:${victim.id}`)){
   this.h.effect('impact',t.x,t.y,victim.x,victim.y);
   const shove=this.n(card,'push')*(side&&along(victim)<0?-1:1);
   this.h.push(victim,ax*shove,ay*shove,cause,`${id}:frag-push:${victim.id}`);
  }
 }
 kill(t:MutationTarget,source:'direct'|'secondary',cause:BuildCause){
  const next={chainId:cause.chainId,depth:cause.depth+1},id=`${cause.chainId}:death:${t.id}`;
  const fuse=this.form('volatile-remains');
  if(fuse&&next.depth<=BUILD_LIMITS.maxDepth){
   const card='volatile-remains',delay=this.n(card,fuse==='a'?'delay':'life');
   if(this.fuses.length>=this.n(card,'charges'))this.fuses.shift();
   this.fuses.push({x:t.x,y:t.y,at:this.time+delay,cause:next,id:`${id}:${card}`,dash:this.fuseDash});
   this.h.effect('charge',t.x,t.y,undefined,undefined,this.n(card,'radius'),delay);
  }
  if(source==='direct'&&this.has('fragmentation')&&this.first(`frag:${cause.chainId}`)){
   const form=this.form('fragmentation'), lethal=this.fragmentationDirection.get(t.id);
   const raw=(form?(lethal?.shot===cause.chainId?lethal.direction:undefined):this.lastHitDir.get(t.id))??{x:t.x-this.h.player().x,y:t.y-this.h.player().y};
   const len=Math.hypot(raw.x,raw.y)||1,ux=raw.x/len,uy=raw.y/len;
   if(form)this.handlingFragments(t,ux,uy,next,id);
   else {
    const cone=this.nearby(t,this.v('fragmentation','radius'),this.v('fragmentation','targets'),t.id).filter(other=>{const dx=other.x-t.x,dy=other.y-t.y,d=Math.hypot(dx,dy)||1;return(dx*ux+dy*uy)/d>=0.35;});
    if(cone.length){this.h.effect('impact',t.x,t.y,undefined,undefined,115);for(const victim of cone){this.strike(victim,this.v('fragmentation','area'),next,`${id}:frag:${victim.id}`);this.h.push(victim,ux*140,uy*140,next,`${id}:frag-push:${victim.id}`);}}
   }
  }
  this.fragmentationDirection.delete(t.id);
  if(this.has('incendiary')&&this.h.burning(t.id)&&next.depth<=3&&this.first(`cinder:${cause.chainId}`)){
   this.cinder(t,next,`${id}:cinder`);
  }
  if(this.has('glacial-wake')&&!this.form('glacial-wake')&&this.h.stacks(t.id)>0&&this.first(`wake:${cause.chainId}`))this.addFrostField(t);
  if(this.frozen(t.id)){this.shatter(t);this.resonantArea('flashover',t,t,next,id,t.id);}
  else if(this.justThawed(t.id,cause.chainId))this.resonantArea('flashover',t,t,next,id,t.id);
  this.thawed.delete(t.id);
  if(this.rod?.id===t.id)this.rod=null;
  this.roots.delete(t.id);this.shocks.delete(t.id);this.gridShocks.delete(t.id);this.staggers.delete(t.id);this.lastWeapon.delete(t.id);this.lastHitDir.delete(t.id);
 }
 reload(_player:Point){}
 hardControlUntil(t:MutationTarget){return t.resistant||t.immovable?0:Math.max(this.roots.get(t.id)??0,this.shocks.get(t.id)??0);}
 controlThrough(t:MutationTarget, threshold:number){
  let until=this.hardControlUntil(t);
  if(this.fieldSlow<=threshold)for(const field of this.fields)
   if(field.until>until&&Math.hypot(field.x-t.x,field.y-t.y)<=this.fieldRadius&&this.h.visible(field,t))until=field.until;
  return until;
 }
 supportPulse(targets:readonly MutationTarget[],at:Point,direction:Point,freeze:number,chill:number,launch:number){
  const chain=this.h.combat.nextMutationEventId('absorber'),cause={chainId:chain,depth:1};
  const counts=[0,0,0], labels=['Froze','Staggered','Chilled'];
  const pushedTargets:MutationTarget[]=[];
  let control=0;
  let first:MutationTarget|undefined;
  for(const t of targets){
   const chilled=this.h.chill(t,Math.min(3,this.h.stacks(t.id)+1),chill);
   if(!this.h.targets().some(live=>live.id===t.id&&live.health>0))continue;
   const resistant=t.immovable||t.resistant;
   const before=resistant?this.staggers.get(t.id)??0:this.hardControlUntil(t);
   this.freeze(t,freeze);
   const extended=Math.max(0,(resistant?this.staggers.get(t.id)??0:this.roots.get(t.id)??0)-Math.max(this.time,before));
   const d=Math.hypot(t.x-at.x,t.y-at.y);
   const pushed=this.h.push(t,(d?(t.x-at.x)/d:direction.x)*launch,(d?(t.y-at.y)/d:direction.y)*launch,cause,`${chain}:push:${t.id}`);
   if(extended){counts[resistant?1:0]++;control+=extended;}
   if(chilled)counts[2]++;
   if(pushed)pushedTargets.push(t);
   if(extended||chilled)first??=t;
  }
  const i=counts.findIndex(n=>n>0);
  if(first)this.h.effect('shatter',first.x,first.y);
  return {payment:first?{at:first,outcome:`${labels[i]} ${counts[i]}`,control}:undefined,chain,pushedTargets};
 }
 hurt(armorBefore:number,armorAfter:number,player:Point){
  const chain=this.h.combat.nextMutationEventId('defense'),cause={chainId:chain,depth:1};
  const absorbed=Math.max(0,armorBefore-armorAfter);
  if(this.has('shock-absorber')&&!handlingOf(this.h.combat.build,'shock-absorber')&&((armorBefore>0&&armorAfter===0)||absorbed>=this.v('shock-absorber','threshold'))&&this.ready('absorber',this.v('shock-absorber','cooldown'))){
   let reached=0;
   for(const t of this.nearby(player,this.v('shock-absorber','radius'),this.v('shock-absorber','targets'))){
    reached++;this.h.chill(t,1,this.v('shock-absorber','duration'));this.freeze(t,this.v('shock-absorber','freeze'));
    const dx=t.x-player.x,dy=t.y-player.y,d=Math.hypot(dx,dy)||1;
    this.h.push(t,dx/d*220,dy/d*220,cause,`${chain}:push:${t.id}`);
   }
   this.h.effect('shatter',player.x,player.y,undefined,undefined,this.v('shock-absorber','radius'));
   if(reached)this.h.worked?.('shock-absorber',player.x,player.y);
  }
 }
 update(deltaMs:number){
  this.time+=Math.min(100,deltaMs);
  while(this.fuses.length&&this.fuses[0].at<=this.time){
   const fuse=this.fuses.shift()!;
   if(this.form('volatile-remains')==='a')this.detonateFuse(fuse);
  }
  for(const [id,thaw] of this.thawed)if(this.time>thaw.until)this.thawed.delete(id);
  while(this.charges.length&&this.charges[0].at<=this.time){
   const charge=this.charges.shift()!,boon='demolition-protocol',radius=protocol(boon,'radius');
   const id=this.h.combat.nextMutationEventId(boon),cause={chainId:id,depth:0};
   this.demolitionChains.set(id,charge.canReplant);
   this.h.explosion?.(charge.point.x,charge.point.y,radius);
   for(const victim of this.nearby(charge.point,radius,BUILD_LIMITS.maxAreaTargets,undefined,charge.anchor)){
    if(!this.strike(victim,protocol(boon,'area'),cause,`${id}:${victim.id}`))continue;
    const dx=victim.x-charge.point.x,dy=victim.y-charge.point.y,len=Math.hypot(dx,dy)||1;
    const along=dx*charge.inward.x+dy*charge.inward.y;
    const direction=along>0?{x:dx/len,y:dy/len}:charge.inward;
    this.h.push(victim,direction.x*CONCUSSION_LAUNCH_SPEED,direction.y*CONCUSSION_LAUNCH_SPEED,cause,`${id}:push:${victim.id}`);
   }
  }
  const active=this.h.targets();
  if(this.rod&&(this.rod.until<=this.time||!active.some(t=>t.id===this.rod!.id&&t.health>0)))this.rod=null;
  this.cinderPools=this.cinderPools.filter(pool=>pool.until>this.time);
  // A tick's kill can open a pool and evict the oldest: walk the pools present now, newest first, and skip any evicted meanwhile.
  for(const pool of [...this.cinderPools].reverse()){
   if(pool.next<=this.time&&this.cinderPools.includes(pool)){
    pool.next+=this.v('incendiary','poolInterval');
    this.h.effect('burn',pool.x,pool.y); const damage=this.v('incendiary','poolTick'),radius=this.v('incendiary','poolRadius');
    for(const t of active)if(t.health>0&&Math.hypot(t.x-pool.x,t.y-pool.y)<=radius+t.radius&&this.h.visible(pool.anchor,t)){this.h.ignite(t,pool.cause,`${pool.id}:${t.id}`,true,pool.firestorm);this.tick(t,damage,pool.cause);}
   }
  }
  for(let i=this.mines.length-1;i>=0;i--){
   const mine=this.mines[i];
   if(mine.until<=this.time){this.mines.splice(i,1);continue;}
   const card='aftershock',form=this.form(card);
   const trigger=form?this.n(card,'trigger'):this.v(card,'trigger');
   if(this.time>=mine.armAt&&(form?this.h.targets():active).some(t=>t.health>0&&(!form||!t.arrivalProtected)&&Math.hypot(t.x-mine.x,t.y-mine.y)<=trigger+t.radius&&this.h.visible(mine,t))){
    this.mines.splice(i,1);
    if(form)this.blast(mine,this.scaled(card,'damage'),this.n(card,'radius'),this.n(card,'targets'),mine.cause,mine.id,'blast',undefined,this.n(card,'launch'),true);
    else this.blast(mine,this.v('aftershock','area'),this.v('aftershock','radius'),this.v('aftershock','targets'),mine.cause,mine.id,'blast',undefined,CONCUSSION_LAUNCH_SPEED);
   }
  }
  const player=this.h.player(),dashing=this.h.dashing?.()??false;
  for(let i=this.orbs.length-1;i>=0;i--){
   const orb=this.orbs[i];
   const relay=this.form('ball-lightning');
   if(orb.until<=this.time||(!relay&&dashing&&Math.hypot(player.x-orb.x,player.y-orb.y)<=85)){
    this.orbs.splice(i,1);if(!relay)this.detonateOrb(orb);continue;
   }
   if(orb.nextZap<=this.time){
    orb.nextZap+=this.v('ball-lightning','interval');
    const victim=this.nearby(orb,this.v('ball-lightning','zapRadius'),1)[0];
    if(victim){this.strike(victim,this.v('ball-lightning','direct'),orb.cause,`${orb.id}:zap`,'boon',undefined,relay?false:undefined);this.shock(victim,this.v('ball-lightning','shock'),orb.cause,`${orb.id}:zap`,'primary',true);this.h.effect('arc',orb.x,orb.y,victim.x,victim.y);}
   }
  }
  this.fields=this.fields.filter(f=>f.until>this.time);
  for(const controls of [this.roots,this.shocks,this.staggers])for(const[id,until]of controls)if(until<=this.time||!active.some(t=>t.id===id&&t.health>0))controls.delete(id);
 }
 reset(){this.crossfirePrimer=undefined;this.fuses=[];this.fuseDash=0;this.fuseSpent=false;this.returnSeeds=[];this.carriedCharge=undefined;this.thawed.clear();this.charges=[];this.demolitionChains.clear();this.burnTicks=0;this.time=0;this.cooldowns.clear();this.once.clear();this.roots.clear();this.shocks.clear();this.gridShocks.clear();this.staggers.clear();this.lastWeapon.clear();this.lastHitDir.clear();this.fragmentationDirection.clear();this.orbs=[];this.mines=[];this.fields=[];this.cinderPools=[];this.rod=null;this.rodBolts=0;}
 get liveOrbs(){return this.orbs.filter(orb=>orb.until>this.time).map(({x,y})=>({x,y}));}
 get liveDashFuses(){return this.fuses.filter(fuse=>fuse.at>this.time).map(({x,y})=>({x,y}));}
 get liveRod(){return this.rod&&this.rod.until>this.time?this.rod.id:undefined;}
 get counts(){return{charges:this.fuses.length+this.mines.length+this.orbs.length+this.charges.length,fields:this.fields.length,poison:0};}
}
