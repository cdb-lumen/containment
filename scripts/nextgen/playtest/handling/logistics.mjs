import {cardMemory, formOf, tuning} from './context.mjs';

const harvest='breach-harvest', drain='phase-drain', counter='adrenaline-surge', shock='shock-absorber', pierce='piercing-rounds';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const at=(p,a,r)=>({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r});
const along=(p,t,a)=>(t.x-p.x)*Math.cos(a)+(t.y-p.y)*Math.sin(a);
const across=(p,t,a)=>Math.abs((t.x-p.x)*Math.sin(a)-(t.y-p.y)*Math.cos(a));
const seen=s=>s.enemies.filter(e=>e.visible&&e.clear&&!e.arrivalProtected&&e.vulnerable!==false);
const safe=(s,p)=>!s.hazards.some(h=>dist(p,h)<h.radius+(s.player.radius??16));
const weak=e=>e.health+e.armor;
const missingSuit=s=>s.combat.armor<s.combat.maxArmor||(s.combat.health??Infinity)<(s.combat.maxHealth??100);
const canBait=e=>!e.champion&&['stalker','brute','carrier','crawler'].includes(e.type);
const byWeak=(a,b)=>weak(a)-weak(b)||a.id-b.id;
const guns=['pistol','rifle','plasma'];
// Normal unplated hit values for the observation-only lane ranking. In
// particular plasma's ordinary health hit is .8 of its plate-facing value.
const finishDamage={pistol:17,rifle:16,plasma:16};

export function choose(){return undefined;}

export function dash(s){
 const h=formOf(s,harvest)==='a'&&tuning(s,harvest),d=tuning(s,drain);
 if(!s.abilities.slots?.dash?.ready)return;
 // A new dash clears Return Tap's native mark. Give a clear follow-up its shot first.
 if(s.supportReturnMark?.remainingMs>0&&seen(s).some(e=>e.id===s.supportReturnMark.id))return;
 const enemies=seen(s).sort(byWeak),id=s.abilities.slots.dash.id;
 const reach=id==='afterburn'?240:id==='evade'?130:150;
 if(formOf(s,harvest)==='b'&&missingSuit(s)){
  const radius=tuning(s,harvest).radius;
  for(const site of s.supportSites??[]){
   const distance=dist(s.player,site.at),end=at(s.player,angle(s.player,site.at),reach);
   if(site.remainingMs>0&&distance>radius&&distance<=reach+radius&&safe(s,site.at)&&safe(s,end)&&
     s.clearSight(s.player,site.at)&&s.clearDashLanding(end))return end;
  }
 }
 if((!h&&!d)||!s.combat.magazine)return;
 let best,score=0;
 // A diagonal landing can stay on deck while a dash directly at the
 // target would run into the far wall. Keep the same native landing checks.
 for(const e of enemies)for(const yaw of [0,-.35,.35,-.65,.65]){
  const a=angle(s.player,e)+yaw, p=at(s.player,a,reach);
  if(!s.clearDashLanding(p)||!safe(s,p))continue;
  const crossed=enemies.filter(t=>along(s.player,t,a)>=0&&along(s.player,t,a)<=reach&&across(s.player,t,a)<=22+t.radius&&s.clearSight(p,t));
  const harvestTarget=h&&reach>=h.travel&&dist(p,e)<=h.reach&&dist(s.player,e)-dist(p,e)>=h.closer&&s.clearSight(p,e)&&missingSuit(s);
  const durable=crossed.slice().sort((x,y)=>along(s.player,y,a)-along(s.player,x,a))[0];
  const two=formOf(s,drain)==='a'&&crossed.length>=2;
  const returning=formOf(s,drain)==='b'&&durable&&dist(p,durable)>durable.radius;
  const value=two?crossed.length+2:returning?2:harvestTarget?1:0;
  if(value>score){best={p};score=value;}
 }
 return best?.p;
}
function pack(s){
 const n=tuning(s,shock);
 if(!n)return;
 const enemies=seen(s);
 const neighbors=s.enemies.filter(e=>e.visible&&!e.arrivalProtected&&e.vulnerable!==false);
 const count=e=>formOf(s,shock)==='a'
  ?enemies.filter(t=>dist(s.player,t)<=n.length&&along(s.player,t,angle(s.player,e))>=dist(s.player,t)*Math.cos(n.halfAngle*Math.PI/180)).length
  :neighbors.filter(t=>dist(t,e)<=n.radius&&(t.id===e.id||s.clearSight(e,t))).length;
 const target=enemies.sort((a,b)=>count(b)-count(a)||dist(a,s.player)-dist(b,s.player))[0];
 return target&&count(target)>0?{target,count:count(target)}:undefined;
}
export function keys(s,keys){
 const n=tuning(s,shock),plan=pack(s);
 if(!n||!plan||s.combat.reloading||!s.combat.magazine||s.combat.magazine>=s.combat.magazineCapacity||!safe(s,s.player))return;
 const memory=cardMemory(s,shock),now=s.elapsed*1000;
 if(now<(memory.until??0)||keys[0]==='e')return;
 if(formOf(s,shock)==='a'){
  const ready=seen(s).some(e=>dist(s.player,e)<=n.length&&along(s.player,e,s.player.angle)>=dist(s.player,e)*Math.cos(n.halfAngle*Math.PI/180));
  if(!ready)return;
 }else if(plan.count<2)return;
 memory.until=now+n.cooldown;
 if(formOf(s,shock)==='b')Object.assign(memory,{gun:s.combat.weapon,rounds:s.combat.magazine,armedAt:now});
 keys.unshift('r');
}
export function carryTarget(s,enemies,from=s.player,options={}){
 const n=tuning(s,pierce);
 if(formOf(s,pierce)!=='a'||enemies.length<2)return;
 const lanes=enemies.filter(e=>s.clearSight(from,e)).map(e=>{
  const depth=dist(from,e);
  return {e,depth,a:angle(from,e),width:Math.asin(Math.min(.95,e.radius*.8/Math.max(1,depth)))};
 });
 let best,score=-Infinity;
 for(const front of lanes)for(const back of lanes){
  if((options.id!==undefined&&front.e.id!==options.id)||weak(front.e)<=(options.mustSurvive??0)||weak(front.e)>(options.finishBudget??Infinity)||
    back.depth>(options.range??Infinity)||back.depth<=front.depth||back.depth-front.depth>n.fileReach||!s.clearSight(front.e,back.e))continue;
  const delta=Math.atan2(Math.sin(back.a-front.a),Math.cos(back.a-front.a));
  const lo=Math.max(-front.width,delta-back.width),hi=Math.min(front.width,delta+back.width);
  if(hi<=lo)continue;
  const a=front.a+(lo+hi)*.5;
  if(lanes.some(l=>l!==front&&l.depth<front.depth&&across(from,l.e,a)<l.e.radius&&along(from,l.e,a)>0))continue;
  // Prefer a finish on the nearer body with enough health left on the
  // second to make the continuation useful. Aim through the overlap.
  const finishable=!front.e.armor&&front.e.health<=(options.finishDamage??0);
  const value=Math.min(weak(back.e),160)-2*weak(front.e)+120*(hi-lo)+(finishable?45:0);
  if(value>score){best={...front.e,...at(from,a,front.depth),screen:undefined};score=value;}
 }
 return best;
}
export function aim(s,target){
 const enemies=seen(s),now=s.elapsed*1000;
 const h=tuning(s,harvest),c=tuning(s,counter),entry=s.supportBreachEntry;
 if(formOf(s,harvest)==='a'&&entry?.remainingMs>0&&missingSuit(s)){
  const finish=enemies.filter(e=>dist(s.player,e)<=h.reach&&dist(entry.from,e)-dist(entry.to,e)>=h.closer).sort(byWeak)[0];
  if(finish)return finish;
 }
 if(c){
  const riposte=formOf(s,counter)==='a';
  const phase=e=>!riposte&&(e.meleePhase==='windup'||e.pendingAttack==='charge');
  const reply=enemies.find(e=>phase(e)&&dist(e,s.player)<=c.range);
  if(reply)return reply;
  if(riposte&&target&&s.combat.armor<s.combat.maxArmor&&canBait(target)&&dist(target,s.player)<=c.range){
   const m=cardMemory(s,counter);
   if(m.bait!==target.id||now>(m.baitAgain??0)){
    m.bait=target.id;m.baitUntil=now+c.cooldown;m.baitAgain=now+3*c.cooldown;
   }
   if(now<=m.baitUntil)return enemies.find(e=>e.id!==target.id)??null;
  }
 }
 const vent=pack(s);
 if(vent&&(formOf(s,shock)==='a'||cardMemory(s,shock).gun))return vent.target;
 const carrying=carryTarget(s,enemies,s.player,{finishDamage:finishDamage[s.combat.weapon]});
 if(carrying)return carrying;
 if(formOf(s,pierce)==='a'&&now<=(cardMemory(s,pierce).alignUntil??-1)&&enemies.every(e=>dist(s.player,e)>95))return null;
 if(formOf(s,pierce)==='b'&&guns.includes(s.combat.weapon)){
  const m=cardMemory(s,pierce),n=tuning(s,pierce),held=enemies.find(e=>e.id===m.target);
  if(held&&now<=m.until)return held;
  const pick=enemies.sort((a,b)=>weak(b)-weak(a)||a.id-b.id)[0];
  if(pick)Object.assign(m,{target:pick.id,at:{...s.player},angle:angle(s.player,pick),until:now+n.window});
  if(pick)return pick;
 }
 if(formOf(s,harvest)==='b'&&missingSuit(s)){
  const weakling=enemies.filter(e=>dist(e,s.player)>=h.range+(e.radius??0)&&safe(s,e)).sort(byWeak)[0];
  if(weakling)return weakling;
 }
 return undefined;
}
export function move(s){
 const enemies=seen(s),now=s.elapsed*1000;
 const candidates=s.candidates.filter(c=>c.legal&&safe(s,c));
 const lateral=(origin,a,target)=>candidates.filter(c=>s.clearSight(c,target)).sort((x,y)=>across(origin,y,a)-across(origin,x,a))[0];
 if(formOf(s,counter)==='a'){
  const n=tuning(s,counter),t=enemies.find(e=>e.meleePhase==='windup'&&dist(e,s.player)<=n.range);
  if(t)return lateral(s.player,t.meleeAngle??angle(s.player,t),t);
  const m=cardMemory(s,counter),bait=enemies.find(e=>e.id===m.bait);
  if(bait&&now<=m.baitUntil&&dist(s.player,bait)>Math.min(95,n.range))
   return candidates.filter(c=>s.clearSight(c,bait)).sort((a,b)=>dist(a,bait)-dist(b,bait))[0];
 }
 if(formOf(s,counter)==='b'){
  const n=tuning(s,counter),t=enemies.find(e=>dist(e,s.player)<=n.range&&(e.meleePhase==='windup'||e.pendingAttack==='charge'));
  if(t)return lateral(s.player,angle(s.player,t),t);
 }
 if(formOf(s,harvest)==='b'&&missingSuit(s)){
  const site=(s.supportSites??[]).find(site=>site.remainingMs>0&&safe(s,site.at));
  if(site)return candidates.filter(c=>s.clearSight(c,site.at)).sort((a,b)=>dist(a,site.at)-dist(b,site.at))[0];
 }
 if(formOf(s,pierce)==='a'&&enemies.length>=2&&!carryTarget(s,enemies)){
  const lane=candidates.find(c=>carryTarget(s,enemies,c));
  if(lane){
   const m=cardMemory(s,pierce);
   if(now>(m.alignAgain??-1)){
    m.alignUntil=now+200;m.alignAgain=now+950;
   }
   return lane;
  }
 }
 if(formOf(s,pierce)==='b'){
  const m=cardMemory(s,pierce),n=tuning(s,pierce),t=enemies.find(e=>e.id===m.target);
  if(t&&now<=m.until&&across(m.at,s.player,m.angle)<n.sidestep)return lateral(m.at,m.angle,t);
 }
}
export function weapon(s,desired,target){
 if(formOf(s,shock)==='b'){
  const memory=cardMemory(s,shock),n=tuning(s,shock),now=s.elapsed*1000;
  if(memory.gun&&now<memory.until){
   if(memory.armedAt===now||s.combat.reloading)return memory.gun;
   if(s.combat.magazine>memory.rounds){
    memory.bankedAt??=now;
    memory.loaded??=s.combat.magazine;
   }
   if(memory.bankedAt!==undefined&&now-memory.bankedAt<=n.window&&s.combat.magazine>=memory.loaded)return memory.gun;
  }
  memory.gun=memory.bankedAt=memory.loaded=undefined;
 }
 if(!formOf(s,pierce)||!target||guns.includes(desired))return;
 if(formOf(s,pierce)==='a'&&!carryTarget(s,seen(s),s.player,{id:target.id}))return;
 return ['rifle','plasma','pistol'].find(id=>s.resources?.ammo[id]?.magazine>0&&!s.reloadingWeapons?.includes(id));
}
