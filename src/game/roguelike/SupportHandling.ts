import { sweptCircle } from '../combat/enemyContact';
import { WEAPONS } from '../combat/catalog';
import { deriveBuildStats } from './builds';
import type { CombatSystem } from '../combat/CombatSystem';
import type { WeaponId } from '../combat/types';
import type { MutationTarget } from './MutationRuntime';
import { handlingOf, projectHandlingStats, SUPPORT_FORM_IDS, type SupportFormId } from './handlingVariants';

type Point = Readonly<{x:number;y:number}>;
type Target = MutationTarget;
type CounterPhase = 'recovery'|'windup'|'charge';
export type SupportShot = {
 time:number; muzzle:Point; direction:Point; weapon:WeaponId; epoch:number;
 phase?:Map<number,{kind:CounterPhase;serial:number}>; carrier?:true; primary?:true;
};
export type Carry = {armed?:true; spent?:true};
type Host = {
 player:()=>Point; targets:()=>readonly Target[]; eligible:(t:Target)=>boolean;
 shotRadius:(t:Target)=>number; traverse:(a:Point,b:Point,r:number)=>boolean;
 visible:(a:Point,b:Point)=>boolean; deck:(a:Point)=>boolean;
 phase:(id:number)=>CounterPhase|undefined;
 available:(card:'breach-harvest'|'phase-drain',cap:number)=>number;
 restore:(card:'breach-harvest'|'phase-drain',amount:number,cap:number,health?:boolean)=>number;
 slow:(t:Target,ms:number)=>number; clearSlow:()=>void;
 pulse:(targets:readonly Target[], at:Point, direction:Point, freeze:number,chill:number,launch:number)=>void;
 speed:(distance:number,ms:number)=>void;
 paid:(card:SupportFormId,at:Point,outcome:string,restore?:number)=>void;
 cue:(kind:'shield'|'charge'|'overload',at:Point,ms?:number)=>void;
};
const harvest='breach-harvest', drain='phase-drain', counter='adrenaline-surge', shock='shock-absorber', pierce='piercing-rounds';
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const offset=(a:Point,b:Point,u:Point)=>Math.abs((a.x-b.x)*u.y-(a.y-b.y)*u.x);
export const supportAmount=(amount:number)=>amount<.1?'<0.1':String(Math.round(amount*10)/10);
const eligibleGun=(weapon:WeaponId)=>weapon==='pistol'||weapon==='rifle'||weapon==='plasma';

/** Room-local combat rules for fitted Logistics cards. A build without a form uses only the native Original callbacks. */
export class SupportHandling {
 private time=0;
 private epoch=0;
 private build?:CombatSystem['build'];
 private forms='';
 private tuning=new Map<SupportFormId,Record<string,number>>();
 private enabled=false;
 private attacks=new Map<number,number>();
 private serial=0;
 private entry?:{from:Point;to:Point;until:number};
 private site?:{at:Point;until:number};
 private crossed:number[]=[];
 private mark?:{id:number;landed:number;until:number};
 private misses=new Map<number,number>();
 private walking:{dx:number;dy:number;end:number;ms:number}[]=[];
 private stepMs=0;
 private counterReady=0;
 private surgeUntil=0;
 private surgePaid=false;
 private shockReady=0;
 private bank?:{weapon:WeaponId;swap:number;until?:number};
 private drillReady=0;
 private primer?:{id:number;shot:SupportShot;until:number};

 constructor(private getCombat:()=>CombatSystem,private h:Host){}
 private get combat(){return this.getCombat();}
 private form(id:SupportFormId){return this.combat.hasMutation(id)?handlingOf(this.combat.build,id):undefined;}
 private n(id:SupportFormId,key:string){
  const build=this.combat.build;
  if(build!==this.build)this.update(0);
  return this.tuning.get(id)?.[key]??0;
 }

 reset(){
  this.time=0;this.clearTransient();
 }
 private clearTransient(){
  this.epoch++;this.entry=this.site=this.mark=this.bank=this.primer=undefined;
  this.crossed=[];this.walking=[];this.misses.clear();this.attacks.clear();this.counterReady=this.surgeUntil=this.shockReady=this.drillReady=0;this.surgePaid=false;
  this.h.clearSlow();
 }
 update(ms:number){
  const build=this.combat.build;
  if(build!==this.build){
   this.build=build;
   const forms=SUPPORT_FORM_IDS.map(id=>this.form(id)??'-').join('');
   if(forms!==this.forms&&this.enabled)this.clearTransient();
   this.forms=forms;this.enabled=forms.includes('a')||forms.includes('b');
   this.tuning.clear();
   for(const id of SUPPORT_FORM_IDS){
    const form=this.form(id);
    if(form)this.tuning.set(id,Object.fromEntries(projectHandlingStats(id,form,this.combat.potency(id)).map(({key,value})=>[key,value])));
   }
  }
  if(!this.enabled)return;
  this.time+=ms;this.stepMs=ms;
  if(this.site&&this.time>this.site.until)this.site=undefined;
  if(this.mark&&this.time>this.mark.until)this.mark=undefined;
  this.checkBank();
  const cutoff=this.time-this.n(counter,'sample');
  while(this.walking[0]&&this.walking[0].end<=cutoff)this.walking.shift();
  for(const [id,time] of this.misses)if(this.time-time>this.n(counter,'window'))this.misses.delete(id);
 }
 get breachEntry(){
  const entry=this.entry;
  return entry&&{from:{...entry.from},to:{...entry.to},remainingMs:Math.max(0,entry.until-this.time)};
 }
 get salvage(){return this.site?{...this.site,at:{...this.site.at},remainingMs:Math.max(0,this.site.until-this.time)}:undefined;}
 get riposteMarks(){
  if(this.form(counter)!=='a'||this.time<this.counterReady)return [];
  const window=this.tuning.get(counter)?.window??0;
  const player=this.h.player(), range=this.tuning.get(counter)?.range??0;
  return this.h.targets().flatMap(t=>{
   const miss=this.misses.get(t.id),remainingMs=miss===undefined?0:window-(this.time-miss);
   return remainingMs>0&&this.h.eligible(t)&&distance(player,t)<=range&&this.h.visible(player,t)
    ?[{id:t.id,remainingMs}]:[];
  });
 }
 /** Read-only hint for an ordinary aimed round, independent of projectile settlement. */
 carryAlignment(armor:(id:number)=>number, preferably?:number){
  const combat=this.combat, {weaponId}=combat.snapshot;
  if(this.form(pierce)!=='a'||!eligibleGun(weaponId)||!combat.canDischarge)return;
  const gun=WEAPONS[weaponId], player=this.h.player();
  const damage=gun.damage*combat.modifiers.damageMultiplier*deriveBuildStats(combat.build,weaponId).projectileDamageMultiplier;
  const targets=this.h.targets().filter(t=>t.health>0);
  const reach=gun.projectileSpeed*2, fileReach=this.tuning.get(pierce)?.fileReach??0;
  for(const front of targets.slice().sort((a,b)=>Number(b.id===preferably)-Number(a.id===preferably)||distance(player,a)-distance(player,b)||a.id-b.id)){
   const d=distance(player,front);
   if(!d||d>=reach||!this.h.eligible(front)||armor(front.id)>0||front.health>damage*(weaponId==='plasma'?.8:1)||!this.h.visible(player,front))continue;
   const shot=combat.shotPaths(Math.atan2(front.y-player.y,front.x-player.x))[0];
   if(!shot)continue;
   const u={x:Math.cos(shot.angle),y:Math.sin(shot.angle)};
   const end={x:player.x+reach*u.x,y:player.y+reach*u.y};
   const lane=targets.flatMap(t=>{
    const entry=sweptCircle(player,end,t,this.h.shotRadius(t)+gun.projectileRadius);
    if(entry===null)return [];
    const impact={x:player.x+entry*reach*u.x,y:player.y+entry*reach*u.y};
    return this.h.visible(impact,t)&&this.h.traverse(player,impact,gun.projectileRadius)?[{t,entry}]:[];
   }).sort((a,b)=>a.entry-b.entry||a.t.id-b.t.id);
   if(lane[0]?.t!==front)continue;
   const rear=lane.slice(1).find(({t})=>this.h.eligible(t));
   if(rear&&distance(front,rear.t)<=fileReach)return {front:front.id,rear:rear.t.id};
  }
 }
 get returnMark(){return this.mark?{...this.mark,remainingMs:Math.max(0,this.mark.until-this.time)}:undefined;}
 clearWalk(){this.walking=[];}
 dashStart(){this.entry=this.mark=undefined;this.crossed=[];this.clearWalk();}
 dashCross(t:Target){
  if(!this.form(drain)||!this.h.eligible(t)||this.crossed.includes(t.id))return;
  this.crossed.push(t.id);
 }
 dashCrossed(t:Target){
  if(this.form(drain)==='a'&&this.crossed.length===2&&this.crossed[1]===t.id)this.payDrain(t,this.crossed);
 }
 dashEnd(to:Point,from:Point){
  if(this.form(harvest)==='a'&&distance(from,to)>=this.n(harvest,'travel'))this.entry={from:{...from},to:{...to},until:this.time+this.n(harvest,'window')};
  if(this.form(drain)==='b'){
   const live=this.h.targets();
   const id=this.crossed.slice().reverse().find(id=>live.some(t=>t.id===id&&this.h.eligible(t)));
   if(id!==undefined){
    this.mark={id,landed:this.time,until:this.time+this.n(drain,'window')};
   }
  }
 }
 movement(from:Point,to:Point,kind:'dash'|'walk'|'idle',baseline?:Point){
  if(!this.enabled)return;
  if(kind==='walk'&&this.form(counter)==='b'&&this.stepMs>0){
   this.walking.push({dx:to.x-from.x,dy:to.y-from.y,end:this.time,ms:this.stepMs});
  }
  if(kind==='walk'&&baseline&&this.surgeUntil>this.time){
   const gain=distance(from,to)-distance(from,baseline);
   if(gain>1e-6){
    this.h.speed(gain,this.stepMs);
    if(!this.surgePaid){this.surgePaid=true;this.h.paid(counter,to,'Speed burst');}
   }
  }
  const site=this.site,span=distance(from,to);
  if(!site||!span||kind==='idle')return;
  const u=Math.max(0,Math.min(1,((site.at.x-from.x)*(to.x-from.x)+(site.at.y-from.y)*(to.y-from.y))/(span*span)));
  const near={x:from.x+u*(to.x-from.x),y:from.y+u*(to.y-from.y)};
  if(distance(near,site.at)<=this.n(harvest,'radius')&&this.h.visible(near,site.at)&&this.payHarvest(to))this.site=undefined;
 }
 private payHarvest(at:Point){
  const suit=this.combat.snapshot, armor=suit.armor<suit.maxArmor;
  if(!armor&&!this.combat.hasMissingHealth)return false;
  const gain=this.h.restore(harvest,this.n(harvest,armor?'armor':'health'),this.n(harvest,'cap'),!armor);
  if(!gain)return false;
  this.h.cue('shield',at);this.h.paid(harvest,at,`${armor?'Armor':'Health'} +${supportAmount(gain)}`,gain);return true;
 }
 private payDrain(at:Point,ids:readonly number[]){
  const gain=this.h.restore(drain,this.n(drain,'armor'),this.n(drain,'cap'));
  let slowed=0;
  for(const t of this.h.targets())if(ids.includes(t.id)&&this.h.eligible(t)&&this.h.slow(t,this.n(drain,'duration'))>0)slowed++;
  if(gain)this.h.cue('shield',at);
  if(gain||slowed)this.h.paid(drain,at,gain?`Drained ${supportAmount(gain)}`:`Slowed ${slowed}`,gain);
 }
 beginAttack(id:number){
  if(this.form(counter)){this.attacks.set(id,++this.serial);this.misses.delete(id);}
 }
 pruneAttacks(){
  if(!this.attacks.size)return;
  const alive=new Set(this.h.targets().map(t=>t.id));
  for(const id of this.attacks.keys())if(!alive.has(id)){this.attacks.delete(id);this.misses.delete(id);}
 }
 meleeMiss(id:number){if(this.form(counter)==='a')this.misses.set(id,this.time);}
 surge(){return this.surgeUntil>this.time?1+this.n(counter,'bonus'):1;}
 interruptReload(){if(this.bank?.until===undefined)this.bank=undefined;}
 reloaded(){
  const bank=this.bank;
  if(bank&&bank.until===undefined&&bank.swap===this.combat.weaponSwapRevision&&bank.weapon===this.combat.snapshot.weaponId){
   bank.until=this.time+this.n(shock,'window');this.h.cue('charge',this.h.player(),this.n(shock,'window'));
  }
 }
 private checkBank(){
  const bank=this.bank;
  if(!bank)return;
  if(bank.swap!==this.combat.weaponSwapRevision||(bank.until!==undefined?this.time>bank.until:!this.combat.snapshot.reloading))this.bank=undefined;
 }
 manualReload(at:Point,angle:number,rounds:number,capacity:number,weapon:WeaponId){
  const form=this.form(shock);
  if(!form||rounds<=0||rounds>=capacity||this.time<this.shockReady)return;
  this.shockReady=this.time+this.n(shock,'cooldown');
  if(form==='b'){
   this.bank={weapon,swap:this.combat.weaponSwapRevision};
   if(!this.combat.snapshot.reloading)this.reloaded();
  }else this.pulse(at,{x:Math.cos(angle),y:Math.sin(angle)},true);
 }
 private pulse(at:Point,direction:Point,cone:boolean){
  const radius=this.n(shock,cone?'length':'radius'), cosine=cone?Math.cos(this.n(shock,'halfAngle')*Math.PI/180):0;
  const targets=this.h.targets().filter(t=>{
   const d=distance(at,t);
   return d<=radius&&this.h.eligible(t)&&this.h.visible(at,t)&&(!cone||(t.x-at.x)*direction.x+(t.y-at.y)*direction.y>=d*cosine);
  }).sort((a,b)=>distance(at,a)-distance(at,b)||a.id-b.id).slice(0,this.n(shock,'targets'));
  this.h.pulse(targets,at,direction,this.n(shock,'freeze'),this.n(shock,'chill'),this.n(shock,'launch'));
 }
 shot(weapon:WeaponId,muzzle:Point,angle:number):SupportShot|undefined{
  if(!this.enabled)return;
  const shot:SupportShot={time:this.time,muzzle:{...muzzle},direction:{x:Math.cos(angle),y:Math.sin(angle)},weapon,epoch:this.epoch};
  this.checkBank();
  if(this.bank?.until!==undefined&&weapon===this.bank.weapon){shot.carrier=true;this.bank=undefined;}
  const form=this.form(counter);
  if(form&&this.time>=this.counterReady){
   shot.phase=new Map();
   for(const t of this.h.targets()){
    if(!this.h.eligible(t)||distance(t,muzzle)>this.n(counter,'range'))continue;
    const phase=this.h.phase(t.id);
    if(form==='a'){
     const miss=this.misses.get(t.id);
     if(miss===undefined||this.time-miss>this.n(counter,'window'))continue;
     // A short recovery still gives the player a readable answer window.
     // A new warning invalidates the miss before a second swing can use it.
     shot.phase.set(t.id,{kind:'recovery',serial:this.attacks.get(t.id)??0});
    }else{
     const d=distance(t,muzzle);
     if(!phase||phase==='recovery'||!d)continue;
     const cutoff=this.time-this.n(counter,'sample');
     let dx=0,dy=0;
     for(const sample of this.walking){
      const fraction=Math.min(1,Math.max(0,(sample.end-cutoff)/sample.ms));
      dx+=sample.dx*fraction;dy+=sample.dy*fraction;
     }
     if(Math.abs(dx*(t.y-muzzle.y)-dy*(t.x-muzzle.x))/d<this.n(counter,'strafe'))continue;
     shot.phase.set(t.id,{kind:phase,serial:this.attacks.get(t.id)??0});
    }
   }
  }
  return shot;
 }
 carryValid(shot:SupportShot|undefined){return shot?.epoch===this.epoch&&this.form(pierce)==='a';}
 attackable(t:Target){return this.h.eligible(t);}
 boost(shot:SupportShot|undefined,t:Target,base:number,carry:Carry|undefined,extra:boolean){
  if(!shot||shot.epoch!==this.epoch||!eligibleGun(shot.weapon)||!this.h.eligible(t))return undefined;
  if(this.form(pierce)==='a'&&carry&&(carry.armed||extra))return {amount:carry.armed?base*(1+this.n(pierce,'bonus')):base,label:'Carried 1',extra};
  const p=this.primer;
  if(this.form(pierce)==='b'&&!shot.primary&&p?.id===t.id&&shot!==p.shot&&shot.time>=p.shot.time&&this.time<=p.until&&shot.time<=p.until&&offset(shot.muzzle,p.shot.muzzle,p.shot.direction)>=this.n(pierce,'sidestep')){
   return {amount:base+this.n(pierce,'damage'),label:'Drilled',extra:false};
  }
 }
 contact(shot:SupportShot|undefined,t:Target,at:Point,died:boolean,phase:CounterPhase|undefined,drilled:number){
  if(!shot||shot.epoch!==this.epoch||!this.h.eligible(t))return;
  const player=this.h.player(),entry=this.entry;
  if(died&&this.form(harvest)==='a'&&entry&&this.time<=entry.until&&distance(player,t)<=this.n(harvest,'reach')&&distance(entry.from,t)-distance(entry.to,t)>=this.n(harvest,'closer')){
   if(this.payHarvest(t))this.entry=undefined;
  }
  if(died&&this.form(harvest)==='b'&&!this.site&&distance(shot.muzzle,at)>=this.n(harvest,'range')&&this.h.deck(t)){
   const suit=this.combat.snapshot;
   if(this.h.available(harvest,this.n(harvest,'cap'))>0&&(suit.armor<suit.maxArmor||this.combat.hasMissingHealth)){
    this.site={at:{x:t.x,y:t.y},until:this.time+this.n(harvest,'life')};this.h.cue('shield',this.site.at,this.n(harvest,'life'));
   }
  }
  const fired=shot.phase?.get(t.id), form=this.form(counter);
  // A reply to the native miss can land after recovery ends, but never
  // answers a subsequent swing. Quickstep still needs a live windup on impact.
  if(form&&fired&&(form==='a'||phase===fired.kind)&&(this.attacks.get(t.id)??0)===fired.serial&&this.time>=this.counterReady&&distance(player,t)<=this.n(counter,'range')&&(form==='b'||this.time-(this.misses.get(t.id)??-Infinity)<=this.n(counter,'window'))){
   this.misses.delete(t.id);this.counterReady=this.time+this.n(counter,'cooldown');this.surgeUntil=this.time+this.n(counter,'duration');
   const gain=this.combat.restoreArmor(this.n(counter,'armor'));
   this.surgePaid=gain>0;this.h.cue('overload',player);
   if(gain)this.h.paid(counter,player,`Armor +${supportAmount(gain)}`,gain);
  }
  if(shot.primary)return;
  shot.primary=true;
  const mark=this.mark;
  if(mark?.id===t.id&&shot.time>=mark.landed&&this.time<=mark.until){this.mark=undefined;this.payDrain(t,[t.id]);}
  if(shot.carrier)this.pulse(at,shot.direction,false);
  if(this.form(pierce)==='b'&&eligibleGun(shot.weapon)){
   if(drilled>0){this.primer=undefined;this.drillReady=this.time+this.n(pierce,'cooldown');}
   else if(this.time>=this.drillReady&&(this.primer?.id!==t.id||this.time>this.primer.until))this.primer={id:t.id,shot,until:this.time+this.n(pierce,'window')};
  }
 }
}
