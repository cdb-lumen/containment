/** Emit the shared native studio description for either roster submission. */
const radii = {crawler:.546875, stalker:.6375, spitter:.703125, carrier:.825, brute:1.340625, warden:2, pod:.546875};
const shots = {};
const portrait = [3,2.4,4.3], front = [.55,1,.86], rear = [-.55,1,-.86];

for (const [family,radius] of Object.entries(radii)) {
  const heavy = ['carrier','brute','warden'].includes(family);
  const shot = (key, direction, subject) => {
    const focus=[0,radius*(family==='pod'?.85:heavy?.76:.53),0];
    let span=radius*(heavy?3.6:3.35);
    // These native strikes carry the whole torso forward from its collider.
    // Centre the fixed comparison camera on the contact pose for both artists.
    if(subject.pose==='attack'&&(family==='crawler'||family==='stalker')){
      const travel=family==='crawler'?1.45:2.95;
      focus[0]=Math.cos(subject.aim)*travel-(family==='crawler'?.77:0);
      focus[2]=Math.sin(subject.aim)*travel+(family==='crawler'?.31:0);
      span*=1.32;
    }else if(subject.pose==='attack'&&family==='brute')span*=1.25;
    shots[key] = {width:480,height:480,view:'gameplay',span,focus,cameraDirection:direction,subjects:[subject]};
  };
  if (family === 'pod') {
    for (const [pose,remaining,view] of [['portrait',2400,portrait],['sealed',2400,front],['swelling',510,front],
      ['opening',250,front],['open',1,front],['rear',1,rear]]) {
      shot('pod-'+pose,view,{kind:'pod',hatchRemainingMs:remaining});
    }
    continue;
  }
  for (const rank of family==='warden'?['boss']:['base','elite']) {
    const core = {kind:'enemy',family:family==='warden'?'brute':family,elite:rank!=='base',
      ...(family==='warden'?{champion:'warden'}:{}),aim:1.17,settleFrames:90};
    const poses = [['portrait','idle',portrait],['idle','idle',front],['stride','walk',front],
      ['load','windup',front],['attack','attack',front],['rear','walk',rear]];
    if(family==='spitter')poses.push(['spit','spit',portrait]);
    if(family==='warden')poses.push(['charge','charge',front],['stun','stun',portrait]);
    for(const [name,pose,view] of poses){
      const action=family==='warden'&&pose==='attack'?'melee':family==='warden'&&pose==='windup'?'ram-load':pose;
      shot(family+'-'+rank+'-'+name,view,{...core,pose:action,frame:.72});
    }
  }
}
console.log(JSON.stringify(shots));
