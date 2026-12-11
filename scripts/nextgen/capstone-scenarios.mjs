const builds = [
 ['icebreaker','cryo',{tactical:'cryo-nova',power:'glacier'},['phase-drain','piercing-rounds']],
 ['backdraft','pyro',{tactical:'flashfire',power:'napalm-charge'},['phase-drain','piercing-rounds']],
 ['jumper-cable','arc',{tactical:'overload',power:'tesla-pylon'},['phase-drain','piercing-rounds']],
 ['body-check','breacher',{tactical:'seismic-slam',power:'bulwark'},['phase-drain','piercing-rounds']],
 ['thermal-shock','cryo',{tactical:'cryo-nova',power:'napalm-charge'},['shattershot','incendiary']],
 ['superconductor','cryo',{tactical:'cryo-nova',power:'tesla-pylon'},['cryogenic','aftershock']],
 ['brittle-impact','cryo',{tactical:'seismic-slam',overdrive:'whiteout'},['cryogenic','ricochet-rounds']],
 ['plasma-arc','pyro',{tactical:'overload',power:'napalm-charge'},['incendiary','aftershock']],
 ['meteor-slam','pyro',{dash:'afterburn',tactical:'seismic-slam'},['incendiary','ricochet-rounds']],
 ['ground-fault','arc',{tactical:'seismic-slam',power:'tesla-pylon'},['arc-filament','ricochet-rounds']],
 ['flashover','cryo',{dash:'frost-trail',tactical:'cryo-nova',power:'napalm-charge',overdrive:'meltdown'},['glacial-wake','volatile-remains']],
 ['cold-circuit','cryo',{dash:'static-step',tactical:'cryo-nova',power:'tesla-pylon',overdrive:'whiteout'},['glacial-wake','crossfire']],
 ['avalanche','cryo',{dash:'ram',tactical:'seismic-slam',power:'glacier',overdrive:'whiteout'},['glacial-wake','ricochet-rounds']],
 ['live-fuse','pyro',{dash:'static-step',tactical:'overload',power:'napalm-charge',overdrive:'meltdown'},['volatile-remains','crossfire']],
 ['comet-trail','pyro',{dash:'afterburn',tactical:'seismic-slam',power:'bulwark',overdrive:'meltdown'},['volatile-remains','ricochet-rounds']],
 ['short-circuit','arc',{dash:'static-step',tactical:'overload',power:'bulwark',overdrive:'railbreaker'},['crossfire','ricochet-rounds']],
 ['demolition-protocol','breacher',{dash:'ram',tactical:'seismic-slam',power:'bulwark'},['breacher','ricochet-rounds']],
 ['zero-kelvin','cryo',{dash:'frost-trail',tactical:'cryo-nova',overdrive:'whiteout'},['cryogenic','shattershot']],
 ['firestorm','pyro',{dash:'afterburn',tactical:'flashfire',power:'napalm-charge'},['incendiary','scavenger']],
 ['storm-network','arc',{dash:'static-step',tactical:'overload',power:'tesla-pylon'},['arc-filament','aftershock']],
];
async function stageCapstone([id,source,slots,boons]){
 const d=window.__containmentDebug,g=d.game,kit={dash:'evade',...slots};
 const resonant=['flashover','cold-circuit','avalanche','live-fuse','comet-trail','short-circuit'].includes(id);
 await d.stageDraft({source,kit,boons,offerKey:id});
 if(!d.grantOffer(id)||!g.expedition.build.mutations.includes(id))throw Error('Capstone offer did not commit: '+id);
 await d.gotoRoom('awakening-bay',{seed:1729,carryBuild:true});
 d.invulnerable(true);g.enemies.reset();
 const wall=['brittle-impact','meteor-slam','ground-fault','demolition-protocol'].includes(id);
 let x=320,y=440,angle=-Math.PI/2,positions=[[320,345],[389,327],[251,327]];
 if(id==='avalanche'||id==='short-circuit')positions=[[320,345],[320,275],[275,290]];
 if(wall){
  let lane;
  for(let py=200;py<=680&&!lane;py+=20)for(let px=180;px<=940&&!lane;px+=20)for(const a of [-Math.PI/2,0,Math.PI,Math.PI/2]){
   const point=(r,s=0)=>[px+Math.cos(a)*r-Math.sin(a)*s,py+Math.sin(a)*r+Math.cos(a)*s];
   const pack=[point(100),point(95,75),point(95,-75)];
   if(d.canStand(px,py,28)&&pack.every(([tx,ty])=>d.canStand(tx,ty,33)&&d.clearShot(tx,ty,{x:px,y:py}))&&!d.canStand(...point(135),33)){lane={px,py,a,pack};break;}
  }
  if(!lane)throw Error('No wall-slam lane');
  ({px:x,py:y,a:angle,pack:positions}=lane);
 }
 Object.assign(g.player,{x,y,angle,vx:0,vy:0});d.setInput({x:0,y:0,fire:false,angle,autoAim:false});
 d.step(3800);g.enemies.reset();d.refresh();
 for(const [index,[tx,ty]] of positions.entries())if(!d.canStand(tx,ty,33)||!d.clearShot(tx,ty)||!d.spawn((resonant&&index===0||id==='zero-kelvin'&&index===0)?'crawler':'brute',tx,ty))throw Error('Invalid pack position '+[tx,ty]);
 d.refresh();
 
 const before=g.combat.protocolTriggers[id],tick=1000/60,triggered=()=>g.combat.protocolTriggers[id]>before;
 const step=n=>{for(let i=0;i<n&&!triggered();i++)d.step(tick);};
 const fire=n=>{g.switchWeapon('rifle');d.setInput({fire:true});for(let i=0;i<n&&!triggered();i++){const t=g.targets()[0];if(t)d.setInput({angle:Math.atan2(t.y-g.player.y,t.x-g.player.x)});d.step(tick);}d.setInput({fire:false,angle});};
 const cast=slot=>{if(slot==='overdrive')d.fillOverdrive();if(!g.useAbility(slot))throw Error('Cast denied: '+slot);};
 g.setAimPoint({x:x+Math.cos(angle)*105,y:y+Math.sin(angle)*105});
 step(2);
 // Declared here because this function runs inside the page, where module constants do not exist.
 const dashLinks={icebreaker:['freeze',1200],backdraft:['burn',1500],'jumper-cable':['shock',900],'body-check':['shock',900]};
 if(dashLinks[id]){g.mutations.applyAbilityStatus(g.targets()[0],...dashLinks[id]);cast('dash');step(35);}
 else if(wall){if(id==='brittle-impact'||id==='meteor-slam')fire(10);if(!triggered())cast('tactical');step(120);}
 else if(resonant){
  // Invoke the native status and launch interfaces directly to control their ordering.
  const [target,...pack]=g.targets(),m=g.mutations;
  const status=(t,kind,amount)=>m.applyAbilityStatus(t,kind,amount);
  if(id==='flashover'){
   status(target,'freeze',1200);
   if(g.damage(target.id,target.health+100,undefined,'ability').died)m.kill(target);
  }else if(id==='cold-circuit'){
   status(target,'shock',900);status(target,'chill',1);
  }else if(id==='live-fuse'){
   for(const t of [target,...pack])status(t,'shock',900);
   status(target,'burn',1500);
  }else{
   if(id==='avalanche')status(target,'chill',2);
   if(id==='comet-trail')status(target,'burn',1500);
   m.launchAbility(target,0,-580);
   step(90);
  }
 }
 else if(id==='superconductor'){fire(10);if(!triggered())cast('power');step(100);}
 else if(id==='plasma-arc'){fire(10);if(!triggered())cast('tactical');step(100);}
 else if(id==='storm-network'){cast('tactical');step(90);}
 else if(id==='zero-kelvin'){fire(8);if(!triggered())cast('tactical');fire(80);}
 else if(id==='firestorm'){fire(15);step(160);}
 else {fire(10);if(!triggered())cast('tactical');step(3);fire(50);}
 if(!triggered())throw Error('Capstone did not trigger: '+id+' '+JSON.stringify(g.targets()));
 d.step(2*tick);d.refresh();
 d.capstoneProof={id,before,after:g.combat.protocolTriggers[id]};
}
const augments=['fault-line','pilgrim-pylon','ember-relay'];
export const CAPSTONE_SCENARIOS=[
 {id:'shop-augments',diagnosticOnly:true,state:'reward',phase:'reward',
  required:augments.map(id=>`[data-purchase="rig-return"][data-augment="${id}"]`),
  setup:async()=>{const d=window.__containmentDebug;
   await d.gotoRoom('breached-loading-bay',{phase:'reward',runStructure:true});
   const g=d.game,run=g.expedition.run;
   g.expedition={...g.expedition,run:{...run,guardianRoute:'plate-breaker',junctions:{3:'direct'}}};
   g.combat.setCredits(240);d.setKit({dash:'afterburn',tactical:'seismic-slam',power:'tesla-pylon',overdrive:'whiteout'});
  }},
 ...builds.map(build=>({id:'capstone-'+build[0],diagnosticOnly:true,state:'playing',room:'awakening-bay',capstone:true,setup:stageCapstone,setupArgument:build})),
];
