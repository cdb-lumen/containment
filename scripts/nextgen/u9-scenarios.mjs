/** U9 uses native checkpoint boundaries; it never edits story or room state. */
export const U9_SCENARIOS = [
  {id:'u9-combat',state:'playing',rooms:true,required:['#room-objective','#encounter-count'],setup:async room=>{
    const d=window.__containmentDebug;
    await d.gotoRoom(room,{rig:'breacher'});
    d.grantBoons(['breacher','heavy-pellets','chain-reaction','cryogenic']);d.refresh();
    const panel=document.querySelector('#status-hud');
    if(panel.dataset.expanded!=='false')throw Error('Combat narrative expanded');
    if(!document.querySelector('#story-presentation').hidden)throw Error('Combat narrative visible');
    const r=panel.getBoundingClientRect();
    if(r.width*r.height>innerWidth*innerHeight*.1)throw Error('Combat column exceeds 10 percent');
  }},
  {id:'u9-clear',state:'reward',rooms:true,phase:'reward',required:['.room-record','#skip-clear-record'],setup:async room=>{await window.__containmentDebug.gotoRoom(room,{phase:'reward'});}},
  {id:'u9-pause-records',state:'paused',room:'diagnostic-gallery',required:['.room-record-archive'],setup:async()=>{
    const d=window.__containmentDebug;await d.gotoRoom('diagnostic-gallery');d.game.skipStory();d.game.pause();d.refresh();
  }},
];

U9_SCENARIOS.push({id:'u9-results-build',state:'dead',required:['.result-details[open]','.debrief-build .division-loadout li'],setup:async()=>{
  const d=window.__containmentDebug;await d.gotoRoom('armory',{rig:'cryo'});d.grantBoons(['cryogenic','permafrost','spreading-nova','twin-glacier','reserve-thruster','drive-dynamo']);d.game.hurt(100000);d.refresh();
  for(let i=0;i<900&&!document.querySelector('.result-details');i++)await new Promise(requestAnimationFrame);
  document.querySelector('.result-details').open=true;
}});

U9_SCENARIOS.push({id:'u9-combat-settled',state:'playing',rooms:true,required:['#room-objective'],setup:async room=>{
  const d=window.__containmentDebug;await d.gotoRoom(room,{rig:'breacher'});d.grantBoons(['breacher','heavy-pellets','chain-reaction','cryogenic']);d.invulnerable(true);d.setInput({fire:true,angle:null,autoAim:true});d.step(2500);d.setInput({fire:false});d.refresh();
}});
U9_SCENARIOS.push({id:'u9-before-clear',diagnosticOnly:true,state:'reward',rooms:true,phase:'reward',required:['#overlay .panel'],setup:async room=>{await window.__containmentDebug.gotoRoom(room,{phase:'reward'});}});
U9_SCENARIOS.push({id:'u9-before-pause',diagnosticOnly:true,state:'paused',room:'diagnostic-gallery',required:['.pause-panel'],setup:async()=>{const d=window.__containmentDebug;await d.gotoRoom('diagnostic-gallery');d.game.pause();d.refresh();}});
