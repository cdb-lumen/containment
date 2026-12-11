import {carryTarget} from './handling/logistics.mjs';

const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const coldCast = (s, id) => [['tactical','q'],['power','f'],['overdrive','v']].find(([slot]) =>
  s.abilityAims?.[slot]?.targets.includes(id) &&
  ['cryo-nova','glacier','whiteout','frost-trail'].includes(s.abilities.slots?.[slot]?.id))?.[1];

export function gunneryTactic({s, perceived, escape, lessonTarget, actions, now, weaponHold, nextInput, current, ammo, desired, movement}) {
  const station = !escape && !lessonTarget && s.iceStitchTuning;
  let stationTarget, keepMarkedWeapon = true;
  if (station && s.build?.stationCards?.includes('spotter-sight') && !actions.length) {
    const armed = s.build.stationCards.includes('ice-stitch');
    const contacts = perceived.enemies.filter(e => e.id > 0 && e.visible && e.clear && e.vulnerable !== false);
    // A paying shot is selected from the game's native-contact preview. Keep
    // the policy's own clear/visible check for the outgoing firing target.
    const openings = (s.gunneryCues ?? []).filter(cue => !cue.needsRemark && !cue.futile &&
      contacts.some(e => e.id === cue.firingTarget));
    const cue = openings.find(cue => cue.readiness === 'fire-now') ?? openings[0];
    const live = cue && s.enemies.find(e => e.id === cue.firingTarget && e.visible && e.clear);
    const opening = live && {...live, gunneryOpening:cue.link, holdFire:cue.readiness !== 'fire-now'};
    const marked = contacts.find(e=>e.id===s.spotterMarkId);
    const tuning=s.stationLinkTuning??{}, owns=id=>s.build.stationCards.includes(id)&&tuning[id];
    const pilot=owns('pilot-light'), yard=owns('switchyard'), returning=owns('return-round'), bank=owns('bank-warrant');
    if(marked&&bank&&s.bankAim)stationTarget=s.bankAim;
    else if(opening){stationTarget=opening;desired=current;}
    else if(marked&&pilot&&!marked.burning){
      stationTarget=marked;
      for(const [slot,key] of [['tactical','q'],['power','f'],['overdrive','v']]){
        if(s.abilityAims?.[slot]?.targets.includes(marked.id)&&['napalm-charge','meltdown'].includes(s.abilities.slots?.[slot]?.id)){actions.push(key);break;}
      }
    }
    else if(marked&&yard&&distance(marked,s.player)>=yard.distance&&contacts.some(e=>e.id!==marked.id&&distance(e,marked)<=yard.range)){
      if(!marked.shocked)for(const [slot,key] of [['tactical','q'],['power','f'],['overdrive','v']]){
        if(s.abilityAims?.[slot]?.targets.includes(marked.id)&&['overload','tesla-pylon'].includes(s.abilities.slots?.[slot]?.id)){actions.push(key);break;}
      }
    }else if((returning||marked&&!armed&&!pilot&&!yard&&!bank)&&s.build.handlingVariants?.['piercing-rounds']==='a'){
      // Tag the front with a fresh gun, then keep the line and finish it. A
      // shotgun cannot settle Carry Through, however good its ordinary shot.
      const guns = [['rifle',16,16,2100],['pistol',17,31.45,1800],['plasma',16,16,1200]];
      const order = marked ? [...guns.filter(([id])=>id===current), ...guns.filter(([id])=>id!==current)] : guns;
      for(const [id,damage,tagDamage,range] of order){
        const rounds=ammo?.[id]?.magazine;
        if(!rounds||s.reloadingWeapons?.includes(id)||(!marked&&
          (id===current||now<weaponHold||now<nextInput)))continue;
        const front=carryTarget(perceived,contacts,perceived.player,{id:marked?.id,range,
          mustSurvive:marked?0:tagDamage,finishBudget:damage*Math.min(rounds,8)});
        if(!front)continue;
        stationTarget=front;desired=id;keepMarkedWeapon=false;break;
      }
    }else if(marked&&returning){
      const form=s.build.handlingVariants?.['piercing-rounds'], range=distance(marked,s.player);
      const ux=(marked.x-s.player.x)/(range||1),uy=(marked.y-s.player.y)/(range||1);
      const rear=contacts.find(e=>e.id!==marked.id&&(e.x-marked.x)*ux+(e.y-marked.y)*uy>0&&
        Math.abs((e.x-marked.x)*uy-(e.y-marked.y)*ux)<(e.radius??14));
      if(form==='b'||rear){
        const guns=['rifle','pistol','plasma'];
        const gun=[current,...guns].find(id=>guns.includes(id)&&ammo?.[id]?.magazine>0&&!s.reloadingWeapons?.includes(id));
        if(gun){stationTarget=marked;desired=gun;keepMarkedWeapon=false;}
      }
      if(form==='b')movement=s.candidates.filter(c=>c.legal).sort((a,b)=>Math.abs(b.dx*uy-b.dy*ux)-Math.abs(a.dx*uy-a.dy*ux))[0]??movement;
    }
    // With the tool alone the mark pays only a stagger: follow it when it is no farther than the nearest foe, never past
    // nearer attackers (round-28 always-wager cohort: every death held Spotter Sight without a link).
    else if (marked && (armed || distance(marked,s.player) <= Math.min(...contacts.map(e=>distance(e,s.player))) + 40)) {
      stationTarget=armed ? undefined : marked;
      if (!marked.chilled && !marked.frozen && armed) {
        const chill=coldCast(s,marked.id);
        if(chill)actions.push(chill);
      }
    } else if (!s.spotterMarkId && now>=weaponHold && now>=nextInput) {
      const rear=contacts.filter(e=>distance(e,s.player)<s.weaponRange&&e.health>station.damage*2&&(armed&&s.iceStitchSetupCandidates?.includes(e.id)||pilot||yard||returning||bank))
        .sort((a,b)=>armed ? Number(!!(b.chilled||b.frozen))-Number(!!(a.chilled||a.frozen)) ||
          Number(!!coldCast(s,b.id))-Number(!!coldCast(s,a.id)) || distance(b,s.player)-distance(a,s.player) :
          distance(b,s.player)-distance(a,s.player))[0];
      const alternate=['rifle','pistol'].find(id=>id!==current&&ammo?.[id]?.magazine>0&&!s.reloadingWeapons?.includes(id));
      if(rear&&alternate){
        const chill=armed&&!rear.chilled&&!rear.frozen&&coldCast(s,rear.id);
        if(chill)actions.push(chill);
        desired=alternate;stationTarget=rear;
      }
    }
  }
  return {stationTarget, desired, movement, keepMarkedWeapon};
}

export function wantsGunnery({build, policy, preferredDivision}) {
  return build.stationNear?.length && (!build.stationNearSources || build.stationNearSources.includes('gunnery')) ||
    !build.stationCards?.includes('ice-stitch') &&
      (build.cryoChill || policy==='ice-stitch' || preferredDivision==='cryo');
}
