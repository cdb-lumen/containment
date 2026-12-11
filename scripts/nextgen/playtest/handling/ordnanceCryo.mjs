// Score only visible targets and collision queries for player-reachable positions.
import {cardMemory, formOf, predict, tuning} from './context.mjs';
export function choose() { return undefined; }

const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const angle = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
const at = (p,a,d) => ({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d});
const visible = s => s.enemies.filter(e=>e.visible&&!e.arrivalProtected&&e.vulnerable!==false);
const ranked = (items,score) => {
  let best, highest=0;
  for(const item of items){const value=score(item);if(value>highest){best=item;highest=value;}}
  return best;
};
const axis = (p,t,a) => {
  const x=t.x-p.x,y=t.y-p.y,c=Math.cos(a),q=Math.sin(a);
  return [x*c+y*q,Math.abs(x*q-y*c)];
};
const cone = (p,t,a,reach,half) => distance(p,t)<=reach&&axis(p,t,a)[0]>=distance(p,t)*Math.cos(half*Math.PI/180);
const lane = (p,t,a,length,width) => {
  const [along,across]=axis(p,t,a);
  return along>=0&&along<=length&&across<=width;
};
const safeHazards=(s,p)=>!s.hazards.some(h=>distance(p,h)<h.radius+22);
const safe=(s,p)=>s.clearDashLanding(p)&&safeHazards(s,p);

export function dash(s) {
  const rush=formOf(s,'bull-rush'),wake=formOf(s,'glacial-wake'),body=formOf(s,'shattershot')==='b';
  const rushN=tuning(s,'bull-rush'),wakeN=tuning(s,'glacial-wake');
  const slot=s.abilities.slots?.dash;
  if((!rush&&!wake&&!body)||!slot?.ready||s.combat.health<=35)return;
  const baseReach=slot.id==='afterburn'?240:slot.id==='evade'?130:150;
  const coolant=wake&&s.conditionObservation?.id==='coolant'&&s.conditionObservation.zones.some(zone=>{
    const length=zone.end?distance(zone,zone.end):0;
    const heading=length?angle(zone,zone.end):0;
    const [along]=axis(zone,s.player,heading);
    return distance(s.player,at(zone,heading,Math.min(length,Math.max(0,along))))<=zone.radius;
  });
  const reach=baseReach*(coolant?1.5:1);
  const enemies=visible(s).filter(e=>distance(s.player,e)<430);
  const headings=enemies.slice(0,8).flatMap(e=>{
    const a=angle(s.player,e);
    return [a,a+Math.PI,a+.55,a-.55];
  });
  const ends=headings.map(a=>({a,p:at(s.player,a,reach)})).filter(({p})=>safe(s,p)&&enemies.every(e=>distance(e,p)>42));
  // Check visible threats at their current and near-future positions, not just
  // the damage targets that are eligible to contribute to the ice-field score.
  const threats=wake?s.enemies.filter(e=>e.visible&&e.health>0):[];
  // The human-policy view hides an unrecognized windup's shape, not the
  // familiar reach of the visible creature's ordinary attack.
  const ranges={crawler:78,stalker:142,brute:92,spitter:46,carrier:70};
  const meleeReach=e=>{
    const scale=e.champion==='warden'?2.3:e.champion==='matron'?1.4:1;
    const normal=(ranges[e.type]??e.radius??26)*scale;
    return Math.max(42,normal,e.meleeShape?.range??0)+(s.player.radius??16);
  };
  const clearOfMelee=(point,ms)=>threats.every(e=>{
    const end=predict(e,ms), length=distance(e,end), heading=angle(e,end);
    const [along]=axis(e,point,heading);
    const closest=at(e,heading,Math.min(length,Math.max(0,along)));
    return distance(point,closest)>meleeReach(e);
  });
  const clearOfWindups=point=>threats.every(e=>{
    if(e.pendingAttack==='charge'&&e.windupMs>0){
      const lock={x:e.x+(e.lockX??0),y:e.y+(e.lockY??0)};
      return !lane(e,point,angle(e,lock),Math.max(distance(e,lock),e.chargeWarningLength??215)+20,(e.radius??16)+24)
        && distance(e,point)>42;
    }
    if(e.meleePhase!=='windup'&&e.meleePhase!=='strike')return true;
    const origin={x:e.meleeOriginX??e.x,y:e.meleeOriginY??e.y};
    return distance(origin,point)>meleeReach(e)+(e.meleeShape?.width??0)/2;
  });
  const safeEnds=ends.filter(({p})=>!wake||clearOfWindups(p)&&clearOfMelee(p,500));
  return ranked(safeEnds,({a,p})=>{
    const firing=rushN&&reach>=rushN.travel&&enemies.some(e=>distance(e,p)<360&&cone(p,e,a+(rush==='b'?Math.PI:0),360,rushN?.halfAngle??0)&&s.clearSight(p,e));
    const crosses=body?enemies.filter(e=>(e.chilled||e.frozen)&&lane(s.player,e,a,reach,35)).length:0;
    const field=wake==='a'?s.player:p;
    const dwell=wakeN&&reach>=(wakeN.travel??0)?enemies.reduce((score,e)=>{
      const sample=predict(e,Math.min(wakeN.duration,500));
      return score+(s.clearSight(field,sample)?Math.max(0,1-distance(sample,field)/wakeN.radius):0);
    },0):0;
    const value=(rush&&firing?1:0)+crosses*3+(dwell>.25?dwell*2:0);
    if(!value||!wake)return value;
    const exit=[a,a+Math.PI,a+Math.PI/2,a-Math.PI/2].some(heading=>{
      const end=at(p,heading,90), mid=at(p,heading,45);
      return (s.clearWalk?.(p,end)??s.clearSight(p,end))&&[mid,end].every(point=>
        safeHazards(s,point)&&clearOfWindups(point)&&clearOfMelee(point,500));
    });
    return value * (exit ? 1 : .45);
  })?.p;
}

// Predict the first solid contact along a straight throw or projectile path from visible geometry.
function trace(s,origin,a,range){
  let low=0,high=range;
  if(s.clearSight(origin,at(origin,a,range)))return {point:at(origin,a,range),blocked:false};
  for(let i=0;i<8;i++){
    const mid=(low+high)*.5;
    if(s.clearSight(origin,at(origin,a,mid)))low=mid;else high=mid;
  }
  return {point:at(origin,a,Math.max(0,low-6)),blocked:true};
}
const offsets=[0,.17,-.17,.37,-.37,.65,-.65,1,-1];
function grenadePlan(s){
  const form=formOf(s,'implosion-grenade');
  if(!form||!s.combat.grenades||s.combat.grenadeCooldownRemainingMs>0||s.combat.weapon==='rocket')return;
  const n=tuning(s,'implosion-grenade');
  const enemies=visible(s).filter(e=>distance(e,s.player)<660).slice(0,10);
  const aims=enemies.flatMap(e=>offsets.slice(0,5).map(offset=>angle(s.player,e)+offset));
  const probe=a=>({a,...trace(s,s.player,a,462)});
  const score=({a,point})=>{
    if(distance(point,s.player)<165)return 0;
    return enemies.reduce((total,e)=>{
      const d=distance(point,e);
      if(!s.clearSight(point,e))return total;
      const edge=d-(e.radius??16);
      const eligible=e.id>0&&!e.pod&&!e.champion&&(form==='a'?d<=n.pullRadius:lane(point,e,a+Math.PI,n.laneLength,n.laneHalfWidth));
      const after=edge-(eligible?Math.max(0,Math.min(d-24,n.pullCap)):0);
      return total+(edge<=n.radius?1:after<=n.radius?2:0);
    },0);
  };
  const result=ranked(aims.map(probe),score);
  const best=result&&score(result);
  if(!best||best<2)return;
  // Grenade keydown uses the facing from the last simulation update.
  const current=probe(s.player.angle);
  const ready=score(current)>=best;
  return {point:at(s.player,ready?current.a:result.a,250),ready};
}
const grenadeAim=new WeakMap();
export function keys(s, keys) {
  if(!formOf(s,'implosion-grenade'))return;
  const plan=grenadePlan(s),previous=keys.indexOf('g');
  if(previous>=0)keys.splice(previous,1);
  if(plan&&keys[0]!=='e'){
    grenadeAim.set(s,plan.point);
    if(plan.ready)keys.unshift('g');
  }
}

function shotScore(s,from,e,others) {
  const a=angle(from,e),bank=formOf(s,'ricochet-rounds'),lance=formOf(s,'ice-lance');
  const chain=formOf(s,'chain-reaction'),seismic=formOf(s,'seismic-impact');
  const bankN=tuning(s,'ricochet-rounds'),lanceN=tuning(s,'ice-lance');
  const chainN=tuning(s,'chain-reaction'),seismicN=tuning(s,'seismic-impact');
  let score=0;
  if(formOf(s,'shattershot')==='a'&&e.chilled)score+=1+Math.min(1,e.health/120);
  for(const other of others){
    if(other.id===e.id||!s.clearSight(e,other))continue;
    if(bank==='b'&&cone(e,other,a,bankN.range,bankN.halfAngle))score+=.8;
    if(e.chilled&&(lance==='a'?cone(e,other,a,lanceN.reach,lanceN.halfAngle):lance==='b'&&lane(e,other,a,lanceN.length,lanceN.halfWidth)))score+=1.4;
    if(chain&&lane(e,other,a,92,32)){
      score+=.7;
      if(chain==='b'&&others.some(third=>third.id!==e.id&&third.id!==other.id&&
        cone(other,third,a,chainN.sideRange,chainN.sideMax)&&!cone(other,third,a,chainN.sideRange,chainN.sideMin)&&s.clearSight(other,third)))score+=.7;
    }
  }
  if(seismic){
    const contact=trace(s,e,a,72);
    if(contact.blocked)score+=.5+others.filter(other=>s.clearSight(contact.point,other)&&
      (seismic==='a'?lane(contact.point,other,a+Math.PI/2,seismicN.length,seismicN.halfWidth)||lane(contact.point,other,a-Math.PI/2,seismicN.length,seismicN.halfWidth):
        cone(contact.point,other,a+Math.PI,seismicN.length,seismicN.halfAngle))).length*.5;
  }
  return score;
}

export function aim(s,target) {
  const throwAt=grenadeAim.get(s);
  if(throwAt)return throwAt;
  const cards=s.build?.handlingVariants;
  if(!cards||!['chain-reaction','seismic-impact','ricochet-rounds','shattershot','ice-lance'].some(id=>cards[id]))return;
  const enemies=visible(s).filter(e=>distance(s.player,e)<610).slice(0,12);
  const bankMemory=cardMemory(s,'ricochet-rounds'), bankN=tuning(s,'ricochet-rounds');
  if(cards['ricochet-rounds']==='a'&&s.combat.weapon!=='rocket'&&!s.combat.reloading&&
      s.elapsed-(bankMemory.at??-Infinity)>=bankN.cooldown/1000){
    const probes=enemies.slice(0,5).flatMap(e=>offsets.map(offset=>angle(s.player,e)+offset));
    const bank=ranked(probes.map(a=>({a,...trace(s,s.player,a,Math.min(s.weaponRange,620))})),({a,point,blocked})=>{
      const travel=distance(s.player,point);
      if(!blocked||travel<35||enemies.some(e=>lane(s.player,e,a,travel,(e.radius??16)+9)))return 0;
      const d=Math.min(...enemies.filter(e=>s.clearSight(point,e)).map(e=>distance(point,e)));
      return Math.max(0,bankN.range-d);
    });
    if(bank&&(!target||distance(s.player,target)>130)){
      bankMemory.at=s.elapsed;
      return at(s.player,bank.a,200);
    }
  }
  const opts=enemies.filter(e=>e.clear);
  const focused=cards.shattershot==='a';
  const focus=cardMemory(s,'shattershot');
  const seed=focused&&s.elapsed-focus.at<=tuning(s,'shattershot').streakGap/1000&&
    opts.find(e=>e.id===focus.id&&e.chilled&&distance(s.player,e)<430);
  if(seed){focus.at=s.elapsed;return seed;}
  const best=ranked(opts,e=>shotScore(s,s.player,e,enemies)+(e.id===target?.id?0.1:0));
  if(focused){focus.id=best?.chilled?best.id:undefined;focus.at=s.elapsed;}
  return best;
}

export function weapon(s,desired,target){
  if(formOf(s,'ricochet-rounds')==='a'&&desired==='rocket')return 'rifle';
  if(!target||!Number.isFinite(target.id))return;
  if((formOf(s,'chain-reaction')||formOf(s,'seismic-impact')||formOf(s,'shattershot')==='b'&&target.chilled)&&
      distance(s.player,target)<185&&s.resources?.ammo?.shotgun?.magazine>0)return 'shotgun';
}
export function move(s,movement){
  if(!['ice-lance','chain-reaction','ricochet-rounds'].some(id=>formOf(s,id)))return;
  const enemies=visible(s).filter(e=>distance(s.player,e)<360).slice(0,7);
  if(enemies.length<2||enemies.some(e=>distance(s.player,e)<105))return;
  const opts=s.candidates.filter(c=>c.legal&&safe(s,c)&&enemies.every(e=>distance(c,e)>89));
  const evaluate=p=>Math.max(0,...enemies.filter(e=>s.clearSight(p,e)).map(e=>shotScore(s,p,e,enemies)));
  const base=evaluate(movement.x===undefined?s.player:movement);
  return ranked(opts,p=>evaluate(p)-base-.65);
}
