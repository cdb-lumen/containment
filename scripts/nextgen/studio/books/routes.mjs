// The origin is a landmark on the authored ship plan (native units). Eye and
// aim are metres relative to that mark, as used by the cinematic camera.
const piece=(pack,name,x,z,aim=0,scale=1)=>({kind:'room-piece',pack,name,x,z,aim,scale,shadow:0});
const rooms={
  'awakening-bay':{at:[636,298],eye:[-5.8,2.75,7.3],aim:[-.75,.97,.45],key:0xc2dcf1,
    subjects:[piece('p11-room14','escaped-gurney',-2.6,2.8,-.25,1.08)]},
  'passenger-vault':{at:[420,300],eye:[-5.8,3.65,-4.7],aim:[.24,.82,.2],side:1,lamp:false,key:0xc0dce8},
  'residential-gallery':{at:[683,266],eye:[.05,1.65,5.4],aim:[.50,1.32,0],side:1,jamb:false,key:0xffc182},
  'communal-atrium':{at:[595,355],eye:[-4.2,2.6,8.35],aim:[-.4,1.42,-.18],key:0xffe6a8,jamb:false},
  'crew-checkpoint':{exposure:.94,fill:.41,keyHeight:2.2,keyAngle:24,rimHeight:1.7,rimAngle:29,at:[668,440],eye:[-8.4,2.15,2.65],aim:[0,1.11,.42],key:0xe4ddca,jamb:false,lamp:false,
    subjects:[piece('p11-clinical-security','checkpoint-failed-barrier',.85,-1.7,-1.15,.88)]},
  armory:{reflection:.23,fill:.79,at:[515,488],eye:[-4.25,4.25,7.7],aim:[-.42,1.46,0],key:0xffc277},
  'freight-hold':{at:[787,470],eye:[3.5,3.2,-7.8],aim:[.1,.95,-.2],side:1,key:0xffce8b,
    subjects:[{kind:'prop',kit:'industrial',name:'Prop_Crate_Tarp_Large',x:3.1,z:-2.7,aim:-.13,scale:.66}]},
  'breached-loading-bay':{reflection:.18,fill:.68,at:[671,396],eye:[-7,4.95,9],aim:[.2,1.05,0],key:0xffc096,side:1,lamp:false,wall:15,vapor:[{at:[.35,.90,-.35],width:2.9,height:2.6,lean:-.22,color:0x96bac3,opacity:.42}]},
  'relay-racks':{at:[656,511],eye:[-4.3,2.7,7.8],aim:[0,1.05,-.8],key:0xbcecd8,side:1,lamp:false,accents:[{at:[-3.55,1.85,1.9],color:0xe6b77c,intensity:4,distance:3.3}],
    subjects:[piece('p11-room14','relay-sled',-3.15,-.34,-.14,.91)]},
  'transmission-chamber':{at:[816,348],eye:[-4.5,3.55,9.3],aim:[-.35,2.12,0],side:1,jamb:false,lamp:false,key:0xffe1ad,fov:36},
  'diagnostic-gallery':{at:[790,340],eye:[3.7,2.22,5.8],aim:[-.12,1.24,0],side:1,jamb:false,key:0xe9e9da},
  'safety-interlock-station':{emission:.49,exposure:.91,at:[650,364],eye:[2.95,2.1,4.3],aim:[0,.95,0],key:0xffdca2},
  'coolant-plant':{at:[328,310],eye:[3.95,2.55,7.85],aim:[-.3,.65,0],key:0xf7cb9e,jamb:false,lamp:false,vapor:[{at:[.72,.87,.13],width:1.75,height:2.1,lean:.18,color:0xb4e3e3,opacity:.59}]},
  'service-shaft-landing':{reflection:.26,fill:.75,at:[468,430],eye:[-8.5,4.15,6.4],side:1,aim:[.3,1.35,-.3],key:0xe8c5a1},
  'infested-workshop':{at:[580,318],eye:[-3.1,2.3,5.6],aim:[.28,.85,0],key:0xfac19c,jamb:false},
  'swarm-junction':{at:[390,440],eye:[-3.8,2.15,5.15],aim:[.05,1.05,0],key:0xf7b998,side:1,lamp:false,
    subjects:[piece('p11-infested','ruptured-brood-plenum',.24,-.1,-.28,1.1),
      piece('p11-brood','brood-creep-a',-.25,.35,.3,.85),piece('p11-infested','egg-clutch',-1.42,.70,.65,.95)]},
  'shielding-gate':{at:[449,398],eye:[5.9,4.0,7.65],aim:[.1,1.1,.08],key:0xffdfa0,lamp:false,subjects:[piece('p11-incidents','failed-shield-leaves',1.30,1.35,.20,.89)]},
  'containment-annulus':{reflection:.23,fill:.71,at:[740,520],eye:[-8.8,5.4,8.5],aim:[.35,1.43,0],key:0xc2e5df,fov:36},
  'manual-control-chamber':{at:[449,648],eye:[2.2,2.75,5.45],aim:[0,1.1,-.1],key:0xb9d7e5,jamb:false,lamp:false},
  'overload-floor':{emission:.78,exposure:.98,bloom:{threshold:.77,strength:.39,radius:5},reflection:.22,at:[700,508],eye:[-6.7,4.0,9.3],aim:[.1,1.55,0],lamp:false,jamb:false,key:0xffac69,haze:0x303338},
};

function setRoom(plan,cine,id,spec){
  const shot=plan['route-'+id];
  const {at,eye,aim,key,room=id}=spec;
  const length=Math.hypot(eye[0]-aim[0],eye[2]-aim[2]);
  const x=(eye[0]-aim[0])/length,z=(eye[2]-aim[2])/length;
  const point=(right,up,forward)=>[aim[0]+right*z+forward*x,up,aim[2]-right*x+forward*z];
  const haze=spec.haze??0x263e49;
  Object.assign(shot,{room,origin:at.map(v=>v/32),subjects:spec.subjects??[],transparent:false,
    cine:cine('room',{
      camera:{fov:spec.fov??32,eye,target:aim},roomBeauty:{exposure:spec.exposure??1.07,emissiveGain:spec.emission??.74,studioReflection:spec.reflection??.17,ink:.54},
      environment:.33, lights:{room:'hide',accents:spec.accents??[],
        key:{from:point(3.2,5.6,3),to:point(.15,spec.keyHeight??.55,0),color:key,intensity:5.8,angle:spec.keyAngle??32,penumbra:.89,decay:0,shadow:true},
        rim:[{from:point(-4,3.4,-3.8),to:point(0,spec.rimHeight??.8,0),color:0x91cfdf,intensity:5.7,angle:spec.rimAngle??35,decay:0}],
        fill:{sky:0xc1d7e4,ground:0x8c9ca2,intensity:spec.fill??.56}},
      set:{background:haze,
        aperture:spec.jamb===false?undefined:{at:point(0,0,length*.55),yaw:Math.atan2(x,z),
          width:length*.45*Math.tan((spec.fov??32)*Math.PI/360)*4.5,height:eye[1]+1.7,color:0x9bd6d6,side:spec.side??-1},
        workLamp:spec.lamp===false?undefined:{at:point(1.7,spec.lampY??3.6,-2.7),yaw:Math.atan2(x,z)+.18,width:1.45,color:key},
        backdrop:{kind:'bulkhead',distance:spec.wall??(spec.jamb===false?13:9.8),width:40,height:6.8,color:0x37454c,ribs:9,pipes:true,
          yaw:Math.atan2(x,z)+(spec.side===1?-.22:.14),offset:point(1.4,0,0),glow:0x94d5dc,glowIntensity:1.75},
        vapor:spec.vapor?.map(v=>({...v,yaw:Math.atan2(x,z)})),
        shafts:[{at:point(-2,6,-3.6),width:2.8,height:6,color:0xa9dfe8,opacity:.11,tilt:-12}],haze:{near:length*.78,far:length+19,color:haze}},
      grade:{brightness:.99,contrast:1.04,saturation:1.08,vignette:.34,bloom:spec.bloom??{threshold:.78,strength:.25,radius:4}},
    })});
}

// The combat offers share a plant bay. A round or a pod identifies the contract.
const enemy=(family,champion,pose,aim,frame,x=0,z=0)=>({kind:'enemy',family,champion,pose,aim,frame,x,z});
const supply=(id,x=0,z=0,aim=.2,scale=1)=>({kind:'supply',id,x,z,aim,scale,finish:{}});
const contracts={
  'plate-breaker':{room:'coolant-plant',at:[490,465],eye:[-3.8,2.15,7.35],aim:[-.2,1.34,-.1],key:0xeacdb2,fov:33,
    subjects:[enemy('brute','warden','windup',2.4,.48,.22,0),
      {kind:'ordnance',weapon:'plasma',from:[-3.65,.85,1.65],x:-.35,y:1.83,z:.71,shadow:0}]},
  brood:{room:'coolant-plant',at:[490,465],eye:[-2.7,1.65,5.75],aim:[-.2,.94,-.1],key:0xeacdb2,fov:33,
    subjects:[enemy('carrier','matron','attack',2.52,.68,-.65,-.55),
      {kind:'pod',x:.96,z:.68,scale:.82},{kind:'pod',x:1.75,z:.14,scale:.96,hatchRemainingMs:350},
      {kind:'ordnance',weapon:'rocket',from:[2.85,1.3,1.75],x:1.45,y:.76,z:.81,shadow:0}]},
  'warden-cache':{room:'swarm-junction',at:[545,522],eye:[3.45,2.3,6.5],aim:[.12,1.30,0],key:0xffcb92,
    subjects:[enemy('brute','warden','windup',.94,.52,-.72,-.25),supply('cache-closed',1.28,.6,-.48)]},
};

const offers={
  cache:{room:'freight-hold',at:[600,635],eye:[-.95,2.85,3.3],aim:[-.15,1.36,0],key:0xffcf81,
    subjects:[supply('cache-open',.22,-.06,-.12),supply('credits',-1,.37,-.31,.53)]},
  locker:{room:'crew-checkpoint',at:[572,448],eye:[1.25,2.12,3.15],aim:[0,1.24,0],key:0xc2ecde,
    subjects:[supply('health',-.58,0,-.25),{...supply('grenade',.51,.18,-.21,1.08),finish:{singleGrenade:true}}]},
  armor:{room:'armory',at:[545,605],eye:[-1.2,2.47,3.18],aim:[-.1,1.17,0],key:0xd9e4f0,
    subjects:[supply('armor',-.43,0,.4,1.2),supply('grenade',.70,.04,-.43,.88)]},
  medicine:{room:'awakening-bay',at:[380,560],eye:[1.45,2.52,2.8],aim:[-.1,1.38,0],key:0xc2f4dc,
    subjects:[{...supply('health',.02,0,-.25,1.06),finish:{statusColor:0x6bbd92}}]},
  capacitor:{room:'relay-racks',at:[546,440],eye:[-1.38,1.75,2.45],aim:[-.12,1.24,0],key:0x9fe5ff,
    subjects:[{...supply('overdrive',.04,0,.29,1.14),finish:{statusColor:0x39c2d6,cellSocket:true}}]},
  'meltdown-capacitor':{room:'overload-floor',at:[545,570],eye:[1.15,1.68,2.45],aim:[.06,1.26,0],key:0xff8549,
    subjects:[{...supply('overdrive',-.06,0,-.55,1.14),finish:{statusColor:0xff691e,cellSocket:true}}]},
  upgrade:{fill:.38,keyHeight:1.2,room:'infested-workshop',at:[562,423],eye:[2.65,1.85,3.65],aim:[-.12,1.02,0],key:0xf4cc90,
    subjects:[supply('upgrade',.06,0,.24,1.16)]},
};

// Look across the attack axis for the lunge and abdomen, into it for frontal armor.
const creatures={
  crawler:{family:'crawler',pose:'windup',aim:1.04,frame:.85,eye:[-.25,1.7,4.0],key:0x62c5be},
  stalker:{family:'stalker',pose:'attack',aim:2.55,frame:.32,eye:[.35,1.35,4.3],key:0xa9d2ec},
  spitter:{family:'spitter',pose:'spit',aim:1.88,frame:.92,eye:[.35,1.88,4.6],key:0xb1e55a},
  brute:{family:'brute',pose:'attack',aim:1.04,frame:.38,eye:[-.33,2.18,5.7],key:0xff8653},
  carrier:{family:'carrier',pose:'attack',aim:2.86,frame:.44,eye:[-.65,2.85,5.4],key:0xb98beb},
  warden:{family:'brute',champion:'warden',pose:'ram-load',aim:1.28,frame:.92,eye:[-.6,1.42,6.1],key:0xff8a66},
  matron:{family:'carrier',champion:'matron',pose:'attack',aim:2.38,frame:.7,eye:[2.15,2.9,5.05],key:0xe48cca},
  'legacy-queen':{family:'queen',pose:'attack',aim:1.42,frame:.5,eye:[-1.4,7.5,8.5],key:0xcf82ca},
  'protected-passage':{family:'brute',pose:'walk',aim:.48,eye:[.3,1.65,5.3],key:0x97d4db},
};

function setCreature(plan,cine,id,spec){
  const shot=plan['route-'+(id==='legacy-queen'||id==='protected-passage'?id:'threat-'+id)];
  // The breach rig suppresses the projected footprint on transparent cards.
  shot.breachLight=true;
  shot.subjects=[enemy(spec.family,spec.champion,spec.pose,spec.aim,spec.frame)];
  shot.cine=cine('room',{camera:{fov:28,eye:spec.eye,target:[0,.75,0]},
    actorEdge:{color:spec.key,from:[-3.1,2.9,-2.35],gain:.39},
    fitSubject:{width:.61,height:.78,center:[.5,.5]},roomBeauty:{exposure:.96,studioReflection:.42,ink:.44},environment:.6,set:undefined,grade:undefined,postBloom:false,
    lights:{room:'hide',key:{color:0xe9e5d7,from:[2.8,3.8,3.5],to:[0,.65,0],intensity:3.6,angle:45,shadow:false,decay:0},
      rim:[{color:spec.key,intensity:5.0,from:[-3.1,2.9,-2.35],to:[0,.65,0],angle:33,decay:0},
        {kind:'directional',color:0xaaceda,intensity:1.85,from:[-2.4,-1.2,2.1],to:[0,.8,0]}],
      fill:{sky:0x7796a5,ground:0x3c393c,intensity:.53}}});
  // The archival Queen is much larger than the other actors. A distant key
  // reaches both pauldrons and hands without putting a spot inside the mesh.
  if(id==='legacy-queen'){
    const c=shot.cine;
    c.roomBeauty={exposure:2.35,studioReflection:1.04,ink:.36};
    c.actorEdge={color:0xbfcfea,from:[-4.5,3.8,-3.9],gain:.93,exposure:1.04};
    c.lights.key={kind:'directional',color:0xffe6d5,intensity:4.7,from:[-4.2,6.1,5.7],to:[0,1.65,0],shadow:false};
    c.lights.rim=[
      {kind:'directional',color:0xce99d5,intensity:5.2,from:[3.1,4.2,-4],to:[0,1.7,0]},
      {kind:'directional',color:0xb6d6ef,intensity:3.0,from:[2.9,-1.7,3.2],to:[0,1.7,0]},
    ];
  }
}

export default function apply(plan,cine){
  for(const [id,spec] of Object.entries({...rooms,...contracts}))setRoom(plan,cine,id,spec);
  for(const id of Object.keys(contracts)){
    const shot=plan['route-'+id];
    shot.cine.actorEdge={color:id==='brood'?0xc88fd0:0xc9d2dc,from:[-3,3,-3],gain:.12,exposure:.60};
    shot.cine.lights.key.intensity=4.7;shot.cine.lights.rim[0].intensity=5.0;
  }
  for(const [id,spec] of Object.entries(offers)){
    setRoom(plan,cine,id,{...spec,jamb:false,lamp:false,subjects:spec.subjects.map(s=>({...s,y:id==='upgrade'?0:.88,shadow:0}))});
    const shot=plan['route-'+id];
    const installed=id==='upgrade';
    if(!installed)shot.cine.set.bench={width:3.65,depth:1.72,top:.88,trim:spec.key};
    shot.cine.lights.key.angle=installed?19:24;
    shot.cine.lights.key.intensity=installed?6.1:3.0;
    shot.cine.lights.rim[0].intensity=installed?6.0:4.2;
    shot.cine.roomBeauty.studioReflection=installed ? .14 : .25;
  }
  for(const [id,spec] of Object.entries(creatures))setCreature(plan,cine,id,spec);
}
