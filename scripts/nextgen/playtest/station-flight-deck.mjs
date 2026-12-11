const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const toward = (from,to) => ({dx:Math.sign(to.x-from.x),dy:Math.sign(to.y-from.y)});

export function tactic({s,perceived,escape,lessonTarget,actions,desired,movement}) {
  const ordinary={desired,movement};
  const {flightDeckSite:site,returnPadTuning:tool,flightDeckDashDistance:dashDistance}=s;
  if(!tool||escape||lessonTarget||s.abilities.dashing||s.combat.health<=35)return ordinary;
  const hasCold=s.build.stationCards.includes('cold-crossing');
  const contacts=perceived.enemies.filter(e=>e.visible&&e.clear&&!e.arrivalProtected&&e.vulnerable!==false);
  const nearest=contacts.slice().sort((a,b)=>distance(a,s.player)-distance(b,s.player)||a.id-b.id)[0];
  const safe=at=>!s.hazards.some(h=>distance(at,h)<h.radius+tool['pad radius']);
  if(!nearest)return ordinary;
  if(site&&!site.spent){
    const fromPad=distance(s.player,site.at);
    const ready=hasCold?!!site.cue:contacts.some(e=>distance(e,site.at)<=tool.reach);
    if(ready&&fromPad>tool['pad radius']&&safe(site.at)){
      const direction=toward(s.player,site.at);
      const legal=s.candidates.filter(c=>c.legal&&Math.hypot(c.dx,c.dy)>0);
      const best=legal.find(c=>c.dx===direction.dx&&c.dy===direction.dy)
        ??legal.sort((a,b)=>(b.dx*(site.at.x-s.player.x)+b.dy*(site.at.y-s.player.y))-(a.dx*(site.at.x-s.player.x)+a.dy*(site.at.y-s.player.y)))[0];
      if(best)return {desired,movement:best};
    }
    return ordinary;
  }
  if(hasCold&&!nearest.chilled){
    for(const [slot,key] of [['tactical','q'],['power','f'],['overdrive','v']]){
      if(['cryo-nova','glacier','whiteout'].includes(s.abilities.slots?.[slot]?.id)&&
         s.abilities.slots[slot].ready&&s.abilityAims?.[slot]?.targets.includes(nearest.id)){
        actions.splice(0,actions.length,key);
        return {...ordinary,stationTarget:nearest,keepMarkedWeapon:false};
      }
    }
    return ordinary;
  }
  if(!s.abilities.slots?.dash?.ready||actions.length||!dashDistance||!s.clearDashLanding||!safe(s.player)||
    distance(nearest,s.player)>tool.reach+tool['dash distance'])return ordinary;
  const dirs=s.candidates.filter(c=>c.legal&&(c.dx||c.dy));
  const score=c=>{
    const d=Math.hypot(c.dx,c.dy);
    const ux=c.dx/d,uy=c.dy/d,x=nearest.x-s.player.x,y=nearest.y-s.player.y;
    return hasCold?Math.abs(x*uy-y*ux)+Math.max(0,-(ux*x+uy*y))*2:ux*x+uy*y;
  };
  for(const dir of dirs.sort((a,b)=>score(a)-score(b))){
    const d=Math.hypot(dir.dx,dir.dy);
    const end={x:s.player.x+dir.dx/d*dashDistance,y:s.player.y+dir.dy/d*dashDistance};
    if(!s.clearDashLanding(end)||!safe(end)||contacts.some(e=>e.meleePhase==='windup'&&distance(e,end)<tool.reach))continue;
    actions.push('Shift');
    return {...ordinary,movement:dir};
  }
  return ordinary;
}

export const wantsSignal = ({build}) => !build.stationCards?.includes('return-pad') ||
  !build.stationCards.includes('cold-crossing');
