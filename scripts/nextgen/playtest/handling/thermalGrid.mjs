// Thermal and Power Grid tactics use perceived contacts and legal movement only.
import {cardMemory, formOf, predict, tuning} from './context.mjs';
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
// Only enemies the marine can hurt: an escort held at its hatch or a shutter-protected spitter is never a seed, rod, pair or aim.
const contacts = s => s.enemies.filter(e=>e.visible&&e.clear&&e.health>0&&!e.arrivalProtected&&e.vulnerable!==false);
const neighbors = (s, enemies, source, range, eligible=()=>true) =>
  enemies.filter(e=>e.id!==source.id&&distance(e,source)<=range&&eligible(e)&&s.clearSight(source,e));
const ranked = (options, score) => options.map(o=>[o,score(o)])
  .sort((a,b)=>b[1]-a[1]||(a[0].id??0)-(b[0].id??0))[0];
const dashLength = s => ({afterburn:240,evade:130})[s.abilities.slots?.dash?.id]??150;
const offset = (a,b,len,angle=0) => {
  const bearing=Math.atan2(b.y-a.y,b.x-a.x)+angle;
  return {x:a.x+len*Math.cos(bearing),y:a.y+len*Math.sin(bearing)};
};
function observeCrossfire(s,enemies){
  const memory=cardMemory(s,'crossfire');
  if(memory.time===s.elapsed)return memory;
  const touched=enemies.find(e=>memory.previous?.some(p=>p.id===e.id&&p.health>e.health));
  if(touched)memory.primer={...touched,weapon:s.combat.weapon,at:s.elapsed};
  memory.previous=enemies;
  memory.time=s.elapsed;
  return memory;
}
function crossTarget(s,enemies,primer,form){
  if(!primer||s.elapsed-primer.at>=tuning(s,'crossfire').window/1000)return;
  if(form==='a')return enemies.find(e=>e.id===primer.id&&e.health>15);
  return ranked(enemies.filter(e=>e.id!==primer.id&&distance(e,primer)<=tuning(s,'crossfire').range),e=>e.health)?.[0];
}
export function aim(s,target){
  const kinds=['scavenger','combustion','volatile-remains','fragmentation','ball-lightning','crossfire'];
  if(!kinds.some(id=>formOf(s,id)))return;
  const enemies=contacts(s);
  const cross=formOf(s,'crossfire');
  if(cross){
    const m=observeCrossfire(s,enemies);
    const follow=crossTarget(s,enemies,m.primer,cross);
    if(follow)return follow;
    const seed=ranked(enemies,e=>cross==='a'?e.health:neighbors(s,enemies,e,tuning(s,'crossfire').range).length*100-Math.min(e.health,99));
    if(seed)return seed[0];
  }
  const combustion=formOf(s,'combustion');
  const burnN=tuning(s,'combustion');
  if(combustion==='a'){
    const seed=ranked(enemies.filter(e=>!e.burning&&distance(e,s.player)<dashLength(s)),e=>neighbors(s,enemies,e,burnN.radius).length*100+e.health);
    if(seed&&seed[1]>0)return seed[0];
  }
  if(combustion==='b'){
    const seed=ranked(enemies.filter(e=>distance(e,s.player)>=burnN.minRange),e=>neighbors(s,enemies,e,burnN.radius).length*100+(e.burning?50:0)+Math.min(e.health,40));
    if(seed)return seed[0];
  }
  const kindling=formOf(s,'scavenger');
  if(kindling){
    const carrier=ranked(enemies.filter(e=>kindling==='b'||!e.burning),e=>
      neighbors(s,enemies,e,tuning(s,'scavenger').range,o=>!o.burning).length*120+
      (kindling==='a'?Math.min(e.health,119):(e.burning?55:0)-Math.min(e.health,55)));
    if(carrier&&carrier[1]>(kindling==='a'?119:55))return carrier[0];
  }
  const frag=formOf(s,'fragmentation');
  if(frag){
    const n=tuning(s,'fragmentation');
    const kill=ranked(enemies,e=>{
      const dx=e.x-s.player.x,dy=e.y-s.player.y,d=Math.hypot(dx,dy)||1;
      const count=neighbors(s,enemies,e,n.reach,o=>{
        const x=o.x-e.x,y=o.y-e.y,r=Math.hypot(x,y)||1;
        return (frag==='a'?(x*dx+y*dy):Math.abs(y*dx-x*dy))/(d*r)>=Math.cos(n.halfAngle*Math.PI/180);
      }).length;
      return count*65-Math.min(e.health,170);
    });
    if(kill&&kill[1]>0)return kill[0];
  }
  const fuse=formOf(s,'volatile-remains');
  if(fuse){
    const n=tuning(s,'volatile-remains');
    const kill=ranked(enemies,e=>{
      if(fuse==='b'&&(distance(e,s.player)>dashLength(s)+n.trigger||!s.clearDashLanding(offset(s.player,e,dashLength(s)))))return -Infinity;
      const pack=neighbors(s,enemies.map(other=>predict(other,n.delay??0)),e,n.radius);
      return pack.length*48-Math.min(e.health,110);
    });
    if(kill&&kill[1]>0)return kill[0];
  }
  const relay=formOf(s,'ball-lightning');
  const relayN=tuning(s,'ball-lightning');
  const orb=relay==='a'&&s.combat.weapon!=='rocket'&&(s.handlingCharges?.orbs??[]).find(p=>
    distance(s.player,p)<=s.weaponRange+relayN.shotRange&&s.clearSight(s.player,p)&&neighbors(s,enemies,p,relayN.radius).length);
  if(orb)return orb;
  const rod=relay&&enemies.find(e=>e.id===s.handlingCharges?.rodId);
  if(rod){
    const pair=ranked(neighbors(s,enemies,rod,Infinity),e=>{
      const point=relay==='a'?{x:(e.x+rod.x)/2,y:(e.y+rod.y)/2}:e;
      if(relay==='a'?!s.clearSight(s.player,point):distance(point,s.player)>dashLength(s)+relayN.dashRange||!s.clearDashLanding(offset(s.player,point,dashLength(s))))return 0;
      return 1+neighbors(s,enemies,point,relayN.radius).length;
    });
    if(pair&&pair[1]>0)return pair[0];
  }
  return undefined;
}

export function weapon(s,_desired,target){
  const cross=formOf(s,'crossfire');
  if(!cross||!target)return;
  const enemies=contacts(s),m=observeCrossfire(s,enemies),current=s.combat.weapon;
  if(!m.primer||s.elapsed-m.primer.at>=tuning(s,'crossfire').window/1000||!crossTarget(s,enemies,m.primer,cross))return;
  if(m.primer.weapon!==current)return current;
  const options=distance(s.player,target)<155?['shotgun','rifle','pistol','plasma']:['rifle','pistol','plasma','shotgun'];
  return options.find(id=>id!==current&&s.resources.ammo[id]?.magazine>0&&!s.reloadingWeapons?.includes(id));
}

export function move(s){
  if(formOf(s,'combustion')!=='b')return;
  const seed=contacts(s).find(e=>e.burning&&distance(s.player,e)<tuning(s,'combustion').minRange);
  if(!seed)return;
  return ranked(s.candidates.filter(c=>c.legal&&s.clearSight(c,seed)),c=>distance(c,seed))?.[0];
}

export function dash(s){
  if(!s.abilities.slots?.dash?.ready)return;
  const mine=formOf(s,'aftershock'),burn=formOf(s,'combustion'),fuse=formOf(s,'volatile-remains'),relay=formOf(s,'ball-lightning');
  if(!mine&&burn!=='a'&&fuse!=='b'&&relay!=='b')return;
  const enemies=contacts(s),p=s.player,len=dashLength(s);
  const fuseN=tuning(s,'volatile-remains'),relayN=tuning(s,'ball-lightning'),mineN=tuning(s,'aftershock');
  const safe=end=>s.clearDashLanding(end)&&!enemies.some(e=>e.meleePhase==='windup'&&distance(e,end)<120);
  if(burn==='a'){
    for(const seed of enemies.filter(e=>e.burning&&distance(p,e)<=len+20)){
      const end=offset(p,seed,len);
      if(safe(end))return end;
    }
  }
  const crossings=[
    ...(fuse==='b'?(s.handlingCharges?.fuses??[]).map(seed=>({seed,n:fuseN,trigger:fuseN.trigger})):[]),
    ...(relay==='b'?(s.handlingCharges?.orbs??[]).map(seed=>({seed,n:relayN,trigger:relayN.dashRange})):[]),
  ];
  for(const {seed,n,trigger} of crossings){
    if(distance(p,seed)>len+trigger||!neighbors(s,enemies,seed,n.radius).length)continue;
    const choices=[0,.35,-.35,.72,-.72,1.3,-1.3,Math.PI].map(a=>offset(p,seed,len,a)).filter(safe);
    const landing=ranked(choices,end=>{
      const dx=end.x-p.x,dy=end.y-p.y;
      const along=Math.max(0,Math.min(1,((seed.x-p.x)*dx+(seed.y-p.y)*dy)/(len*len)));
      const closest={x:p.x+along*dx,y:p.y+along*dy};
      if(distance(closest,seed)>trigger||!s.clearSight(closest,seed))return -Infinity;
      const margin=Math.min(175,...enemies.map(e=>distance(end,e)));
      return margin-distance(closest,seed)*.35;
    });
    if(landing&&Number.isFinite(landing[1]))return landing[0];
  }
  if(!mine||!enemies.length||len<(mineN.travel??0))return;
  const lead=ranked(enemies,e=>-distance(e,p))[0];
  const d=distance(lead,p);
  if(mine==='a'&&(d<65||d>185))return;
  const proposals=(mine==='a'?[Math.PI,2.4,-2.4]:[0,.35,-.35,.8,-.8]).map(angle=>offset(p,lead,len,angle)).filter(safe);
  const best=ranked(proposals,end=>{
    const center=mine==='a'?p:end;
    const entering=enemies.filter(e=>{
      const predicted=predict(e,mineN.arm);
      return distance(predicted,center)<=mineN.trigger+(e.radius??0)&&s.clearSight(center,predicted);
    }).length;
    return entering*(mineN.radius+(mine==='a'?distance(end,lead):0));
  });
  return best&&best[1]>0?best[0]:undefined;
}
