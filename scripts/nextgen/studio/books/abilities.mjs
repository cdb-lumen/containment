// Cinematic staging for the ability, workshop and lesson cards.
// Stage marks are metres. The studio's event and snapshot endpoints use 32 units/m.
const U = 32;
const xy = ([x,z]) => ({x:x*U,y:z*U});
const target = ([x,z]) => ({targetX:x*U,targetY:z*U});
const camera = (eye,look,fov=31,roll=0) => ({eye,target:look,fov,roll});
const colors = {breacher:0xf2b632,cryo:0x7fd8ff,pyro:0xff7424,arc:0xa97dff};
const weapons = {breacher:'shotgun',cryo:'rifle',pyro:'rocket',arc:'plasma'};
const marine = (rig,pose,[x,z],extra={}) => ({kind:'marine',rig,weapon:weapons[rig],pose,x,z,aim:0,...extra});
const enemy = (family,pose,[x,z],extra={}) => ({kind:'enemy',family,pose,x,z,aim:Math.PI,...extra});
const glow = (color,[x,z],intensity=5,y=.7,distance=2.7) => ({kind:'light',color,x,y,z,intensity,distance});
const crate = ([x,z],scale=.5,aim=0) => ({kind:'prop',kit:'industrial',name:'Prop_Crate_Large',x,z,scale,aim});
const ring = (color,[x,z],radius,y=0) => ({kind:'ring',color,x,z,radius,y});
const crack = (color,x,z,scale,y) => ({kind:'glyph',name:'fault-line',color,x,z,scale,y});
const boon = (kind,at,detail={}) => ({type:'boon',boon:kind,...xy(at),...detail});
const line = (kind,a,b) => boon(kind,a,target(b));
const hit = (weapon,at,angle=0) => ({type:'hit',weapon,...xy(at),angle,contact:'damage'});
const ability = (rig,id,slot,phase,detail={}) => ({
  ability:id,rig,slot,phase,element:rig==='breacher'?'kinetic':rig,angle:0,...detail,
});
const origin = ([x,z],event) => ({x,z,event});
const barrier = (id,kind,at,detail={}) => {
  const [ability,element] = {
    barrier:['bulwark','kinetic'],'ice-wall':['glacier','cryo'],pylon:['tesla-pylon','arc'],
  }[kind];
  return {id,kind,ability,element,...xy(at),angle:0,length:95,thickness:24,radius:42,
    remainingMs:4200,durationMs:6000,health:100,maxHealth:100,...detail};
};
const zone = (id,ability,element,at,radius,ms=5000) => ({
  id,ability,element,...xy(at),shape:'circle',x2:at[0]*U,y2:at[1]*U,width:0,radius:radius*U,
  remainingMs:ms*.77,durationMs:ms,attached:false,
});
const strip = (id,ability,element,from,to,width,ms) => ({
  ...zone(id,ability,element,from,0,ms),shape:'strip',x2:to[0]*U,y2:to[1]*U,width:width*U,
});
const link = (id,ability,from,to) => ({id,ability,element:'arc',...xy(from),...target(to),width:28});
// Heading from one stage mark toward another (subjects and events share atan2(dz,dx)).
const face = (from,to) => Math.atan2(to[1]-from[1],to[0]-from[0]);

const deck = {
  set:{
    backdrop:{distance:5.7,doorIntensity:.33,glowIntensity:.85,pipes:true},
    haze:{near:4.7,far:16},
    veils:[{at:[0,.02,-4.8],width:19,height:3,color:0x243b49,opacity:.32}],
  },
  lights:{fill:{intensity:.35},key:{angle:26,color:0xe9e9ea}},
  grade:{bloom:{threshold:.7,strength:.74,radius:8},contrast:1.08,saturation:1.11,vignette:.49},
};

// Objects merge, arrays and scalars replace (the presets' rule).
const deep = (a={},b={}) => Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>{
  const x=a[k], y=b[k], obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  return [k,y===undefined?x:obj(x)&&obj(y)?deep(x,y):y];
}));

// Light in camera space so the source stays to one side of the silhouette
// through reverse angles and profile shots. The set stands behind the action.
const stations = {
  breacher:['industrial','Prop_Crate_Tarp_Large',.76],
  cryo:['station','computer-system',1.9],
  arc:['industrial','Prop_Locker',.85],
  pyro:['industrial','Prop_Barrel1',1.18],
};
function lightStage(id,shot){
  const lesson=id.startsWith('lesson-'),cutout=id.startsWith('route-workshop-');
  const {set,lights}=shot.cine;
  const camera={...shot.cine.camera};
  if(id==='reward-twin-pylon'){
    camera.eye=[-1.82,.52,3.8];camera.target=[.40,1.30,-.70];camera.fov=38;
  }
  if(id==='reward-twin-glacier'){
    camera.eye=[.90,.60,5.25];camera.target=[.15,1.05,-.65];camera.fov=37;
  }
  if(id==='lesson-brute')camera.fov=34;
  if(id==='route-workshop-pilgrim-pylon'){
    camera.eye=[1,.75,4.65];camera.target=[-.18,1.1,-.38];camera.fov=34;
  }
  if(id==='route-workshop-siege-plow'){
    camera.eye=[2.1,1.35,7.4];camera.fov=26;
  }
  if(id==='route-workshop-meltdown-core'){
    // Keep the expanding front above the gameplay effect's lower HUD mask.
    camera.target=[0,.02,.22];camera.fov=39;shot.effectFrames=4;
  }
  const [tx,,tz]=camera.target,dx=camera.eye[0]-tx,dz=camera.eye[2]-tz;
  const yaw=Math.atan2(dx,dz),c=Math.cos(yaw),s=Math.sin(yaw);
  const mark=(right,y,depth)=>[tx+c*right+s*depth,y,tz-s*right+c*depth];
  const operator=shot.subjects.find(subject=>subject.kind==='marine');
  const rig=operator.rig;
  const accent=lights.rim.at(-1).color;
  const wall=lesson?3.7:5.2;
  const [kit,name,scale]=stations[rig];
  const dressing=(kit,name,scale,right,depth,angle)=>{
    const [x,,z]=mark(right,0,depth);
    return {kind:'prop',kit,name,scale,x,z,aim:yaw+angle,shadow:0};
  };
  shot.transparent=cutout;
  shot.webpQuality=.90;
  shot.subjects=shot.subjects.map(subject=>subject.kind==='light'
    ?{...subject,intensity:subject.intensity*.48,y:Math.max(.65,subject.y)}:subject);
  // The blocked-shot fixture takes its last prop as the cover. Keep the
  // teaching crate after the dressing and the original actor at index zero.
  const dressingIndex=shot.lesson==='blocked-shot'?1:shot.subjects.length;
  if(!cutout)shot.subjects.splice(dressingIndex,0,
    dressing(kit,name,scale,-2.65,-wall+.63,.13),
    dressing('station','wall-detail',2.45,3.2,-wall+.32,-.02),
  );
  if(!cutout&&camera.eye[1]<1.6&&Math.abs(s)>.42){
    // At a grazing angle the lens looks past the end of the fixture bulkhead.
    // Return the far wall around the bay using the game's station modules.
    const side=-Math.sign(s);
    for(const z of [-2.7,2.7])shot.subjects.push({
      kind:'prop',kit:'station',name:'wall-pillar',scale:5.4,x:side*7.2,z,
      aim:-side*Math.PI/2,tint:0x465967,shadow:0,
    });
  }
  const practicals=cutout?[]:[{at:mark(-3.4,2.1,-wall+1.6),distance:7,color:0xa1d8e6,intensity:8,decay:1.5}];
  if(['reward-cycling','reward-forked-overload','reward-scorched-fan'].includes(id)){
    const [x,y,z]=mark(1.7,1.8,1.65);
    practicals.push({at:[x+(operator.x??0)-tx,y,z+(operator.z??0)-tz],distance:4.8,color:0xbad4ea,intensity:6.5,decay:1.5});
  }
  if(id==='reward-siege-plow'){
    practicals.push({at:[-2.6,2.7,2.3],distance:5,color:0xf2dab9,intensity:14,decay:1.45});
  }
  if(cutout){
    // The alpha extraction has no floor to bounce light back into the suit.
    // A broad low lamp reveals the near hip, greaves and weapon underside.
    const [x,y,z]=mark(2.2,1.15,2.2);
    practicals.push({at:[x+(operator.x??0)-tx,y,z+(operator.z??0)-tz],distance:7,color:0xc2e0eb,intensity:15,decay:1.15});
  }
  shot.cine={
    ...shot.cine,camera,environment:cutout?1.05:.38,postBloom:false,
    set:cutout?undefined:{
      deck:{...set.deck,color:lesson?0x394e59:0x3c515d,tile:4.7,roughness:.89,metalness:.10,wear:.26},
      backdrop:{...set.backdrop,kind:'bulkhead',distance:wall,width:24,height:6.4,ribs:7,
        color:0x4c606c,glow:0x9ac4d2,glowIntensity:.92,
        door:lesson?0x6a8c9a:accent,doorWidth:1.15,doorIntensity:.19,pipes:true},
      background:0x253d4a,haze:{near:Math.hypot(dx,dz)+.5,far:Math.hypot(dx,dz)+11,color:0x354953},
      veils:[{at:mark(0,.02,-wall+.45),width:23,height:3,color:0x557180,opacity:.18,yaw:yaw*180/Math.PI}],
      shafts:[{at:mark(-2.2,5,-wall+.85),width:1.25,height:5,color:0xb8dae2,opacity:.08,tilt:-12}],
    },
    lights:{room:'hide',
      key:{kind:cutout?'directional':'spot',color:0xffe8d1,intensity:cutout?3.7:2.7,from:mark(-4.2,4.7,cutout?3.4:1.7),to:mark(.2,.6,-.3),
        angle:43,penumbra:.9,decay:0,shadow:true},
      rim:[{color:accent,intensity:3.75,from:mark(3.2,3.9,-4),to:mark(0,.9,.2),angle:37,penumbra:.92,decay:0}],
      fill:cutout?{sky:0xd8e7ed,ground:0xbcc9ca,intensity:1.04}:{sky:0xb8d5df,ground:0x8c8580,intensity:.6},
      accents:practicals,
    },
    grade:cutout?undefined:{contrast:1.015,saturation:1.06,brightness:1,vignette:.19,
      bloom:{threshold:.86,strength:.22,radius:5}},
  };
}

export default function apply(plan,cine) {
  function stage(family,id,rig,cam,marks,action={},look={}) {
    const key = family==='workshop'?'route-workshop-'+id:family+'-'+id;
    const source = plan[key];
    plan[key] = {...source,effect:undefined,extraEffects:undefined,boonEffects:undefined,
      deployables:[],zones:[],links:[],effectFrames:6,transparent:false,subjects:marks,...action,
      cine:cine(family,{...deck,rig,camera:cam,
        set:deep(deck.set,look.set),
        lights:deep(deck.lights,look.lights),
        grade:deep(deck.grade,look.grade),
        ...(look.hide?{hide:look.hide}:{}),
        ...(look.accent?{accent:look.accent}:{}),
      }),
    };
  }
  const reward = (...args) => stage('reward',...args);
  const breach = (phase,detail) => ability('breacher','ram','dash',phase,detail);
  const slam = (phase,detail) => ability('breacher','seismic-slam','tactical',phase,detail);
  const bulwark = (phase,detail) => ability('breacher','bulwark','power',phase,detail);
  const wallSlam = (at,force=530) => ({type:'wall-slam',...xy(at),wall:{x:-.86,y:.51},impulse:force,family:'crawler'});

  // Kinetic studies: separate the direct wall hit, secondary burst and persistent geometry.
  // D tracking profile: hip-height long lens, mid-dash left to right, the wake streaking behind.
  reward('reserve-thruster','breacher',camera([.2,1.05,7.2],[.25,.95,0],24,-7),[
    marine('breacher','ram',[.55,0],{frame:.35,aim:0}),
    enemy('stalker','walk',[2.5,-1.5],{aim:face([2.5,-1.5],[.55,0])}),
    glow(colors.breacher,[-.4,.1],5,.5),
  ],{
    effect:breach('dash-end',{angle:0,...target([.55,0])}),effectFrames:8,
    extraEffects:[origin([-2.6,0],breach('dash-start',{angle:0,length:100}))],
  });

  reward('slide-loader','breacher',camera([1.3,1.55,4.6],[-.5,.87,.22],30,2),[
    marine('breacher','walk',[-.7,.1],{aim:.30,reload:.43}),
    enemy('stalker','walk',[1.16,-.70],{scale:.86,aim:2.9}),
    glow(colors.breacher,[-.2,.37],4,1.11),
  ],{
    effect:breach('dash-end',{angle:.3,...target([-.7,.1])}),effectFrames:10,
    extraEffects:[origin([-2.05,-.32],breach('dash-start',{angle:.3,length:44}))],
  });

  // C victim-first: the crawler slammed into the crate fills the foreground; the Breacher fires from behind.
  {
    const gun=[-1.35,-1.9], victim=[.5,.85], box=[1.38,1.05];
    reward('kinetic','breacher',camera([-.2,.95,3.05],[.05,.75,-.6],40,2),[
      marine('breacher','fire',gun,{aim:face(gun,victim)}),
      crate(box,.5,.35),
      enemy('crawler','hit',victim,{scale:1.45,y:.42,aim:face(victim,gun)}),
      glow(0xff9b36,[.9,.95],7,.62),
    ],{
      boonEffects:[{...wallSlam([.95,.85]),wall:{x:-.9,y:-.3}},hit('shotgun',[.35,.62],face(gun,victim))],effectFrames:3,
    });
  }

  reward('demolition','breacher',camera([2.31,2.9,5.08],[.25,.84,-.09],33,-1),[
    marine('breacher','ram',[-1.25,.63],{aim:-.55,frame:.56}),
    crate([1.56,-1.34],.62,.51),
    enemy('crawler','hit',[.60,-.16],{scale:1.23,y:.56,aim:-.32}),
    enemy('stalker','hit',[1.40,.60],{aim:.7,y:.25}),
    glow(0xffac4d,[1.18,-.75],10,.43),
  ],{
    boonEffects:[wallSlam([1.21,-.85]),boon('blast',[1.08,-.64],{radius:52})],effectFrames:6,
  });

  reward('afterquake','breacher',camera([2.3,4.0,6.37],[-.35,.49,.05],34,1),[
    marine('breacher','seismic-slam',[-.9,.05],{frame:.75,aim:.13}),
    enemy('crawler','hit',[1.4,-.78],{y:.26,aim:2.75,scale:1.1}),
    enemy('stalker','hit',[.95,1.14],{y:.25,aim:-2.63,scale:.93}),
    ring(0xbe7238,[-.9,.05],2.05,.027),ring(0x9e612e,[-.9,.05],2.94,.027),
  ],{
    effect:slam('impact',{radius:91}),effectFrames:17,
    boonEffects:[boon('impact',[-.9,.05],{radius:98})],
  },{hide:['solid']});

  reward('reinforced-bulwark','breacher',camera([-2.44,2.38,6.05],[.3,1,.12],34),[
    marine('breacher','fire',[-1.65,.53],{aim:-.18}),
    enemy('brute','hit',[1.56,.36],{scale:.83,aim:2.8,y:.13}),
    glow(0xffc15e,[.75,-.10],5,.65),
  ],{
    deployables:[barrier(1,'barrier',[.125,0],{angle:-.34,length:74})],
    effect:bulwark('impact',{...target([.54,-.03])}),
    boonEffects:[line('impact',[.42,.15],[1.59,.34]),hit('shotgun',[1.49,.27],-.18)],effectFrames:5,
  });

  reward('recovery','breacher',camera([.45,2.24,5.39],[-.23,.81,.19],31,1),[
    marine('breacher','idle',[-1.00,.20],{aim:.20}),
    enemy('crawler','hit',[.61,.35],{aim:-2.95,y:-.09,scale:1.06}),
    glow(0x74e9bf,[-.75,.48],6,1.02,2.1),
  ],{
    boonEffects:[{type:'corpse',...xy([.61,.35]),family:'crawler',weapon:'shotgun',angle:.17},
      boon('shield',[-1,.20],{radius:19})],effectFrames:8,
  },{accent:0x66cdb3});

  // Cryo studies: keep freeze, fracture, wall and runway from sharing a single silhouette.
  // Leave the selected Vortex Nova and workshop Ice Road pilots intact.
  const glacier = (phase,detail) => ability('cryo','glacier','power',phase,detail);
  reward('cryo','cryo',camera([2.35,2.1,4.75],[.03,.66,.01],30,-2),[
    marine('cryo','fire',[-1.42,.34],{aim:-.13}),
    enemy('stalker','frozen',[.98,-.02],{aim:2.55,scale:1.04}),
    glow(0x7fdaff,[.72,.1],6,.6),
  ],{
    boonEffects:[hit('rifle',[.86,-.02],-.13),
      boon('frost',[1.04,-.04],{radius:27})],effectFrames:3,
  });

  reward('executioner','cryo',camera([-.70,2.44,5.18],[-.12,.73,.01],34,1),[
    marine('cryo','fire',[-1.33,.36],{aim:-.16}),
    enemy('brute','frozen',[.87,.01],{scale:.85,aim:2.77}),
    enemy('crawler','hit',[1.77,-.58],{aim:2.75,scale:.98}),
    glow(0xa4eaff,[.64,.18],7,.59),
  ],{
    boonEffects:[boon('shatter',[.77,.04],{radius:45}),hit('rifle',[.77,.04],-.16)],effectFrames:7,
  });

  reward('tactical-salvage','cryo',camera([1.53,2.12,4.88],[-.43,.67,.29],31,2),[
    marine('cryo','cryo-nova',[-.92,.1],{aim:.30,frame:.70}),
    enemy('crawler','frozen',[.48,.40],{aim:-2.75,y:-.09,scale:1.12}),
    glow(0x7fd8ff,[-.62,.14],5,1.07),
  ],{
    boonEffects:[{type:'corpse',...xy([.48,.40]),family:'crawler',angle:.30,weapon:'rifle'},
      boon('charge',[-.83,.08],{durationMs:580}),boon('charge',[-.63,.18],{durationMs:580})],
    effectFrames:8,
  });

  // F construct hero: lens at the foot of the near wall; both walls tower, the marine beyond the gap.
  {
    const gun=[-1.45,1.05], walls=[[-.4,-.8],[2.1,-.8]];
    reward('twin-glacier','cryo',camera([3.3,.45,1.6],[-.2,1.2,-.4],38,0),[
      marine('cryo','glacier',gun,{aim:0,frame:.60}),
      enemy('stalker','hit',[3.4,-2.2],{scale:1.1,aim:face([3.4,-2.2],gun)}),
      glow(0x9aeaff,[.85,-.4],3,1.4),
    ],{
      deployables:walls.map((at,i)=>barrier(i+1,'ice-wall',at,{angle:0,length:91})),
      effect:glacier('cast',{...target([.85,-.8])}),effectFrames:12,
    });
  }

  const harvest = (family,targets,camera,marks,frames) => stage(family,'shard-harvest','cryo',camera,[
    ...marks,glow(0xa3e6ff,[-.21,.08],7,.63),
  ],{
    boonEffects:[boon('shatter',[-.22,.07],{radius:31}),...targets.map(at=>line('frost',[-.19,.07],at))],
    effectFrames:frames,
  });
  const threeShards=[[1.35,-1.30],[2.25,-.11],[1.73,1.06]];
  harvest('reward',threeShards,camera([1.13,3.46,5.64],[.03,.62,.01],32),[
    marine('cryo','fire',[-1.77,.27],{aim:-.13}),
    enemy('crawler','frozen',[-.22,.07],{scale:1.2,y:-.065,aim:2.8}),
    ...threeShards.map((at,i)=>enemy(i===1?'stalker':'crawler','hit',at,{scale:.96,aim:Math.atan2(.07-at[1],-.22-at[0])})),
  ],5);
  const fiveShards=[[.59,-1.54],[1.84,-1.20],[2.39,-.17],[2.05,.86],[1.19,1.66]];
  harvest('workshop',fiveShards,camera([.75,4.18,6.12],[.18,.49,.11],31),[
    marine('cryo','fire',[-1.7,.29],{aim:-.14,scale:1.12}),
    enemy('crawler','frozen',[-.22,.07],{scale:1.35,y:-.07,aim:2.8}),
    ...fiveShards.map((at,i)=>enemy(i===2?'stalker':'crawler','hit',at,{scale:.9,aim:Math.atan2(.07-at[1],-.22-at[0])})),
  ],5);

  reward('ice-road','cryo',camera([2.10,3.28,6.03],[.09,.61,.03],32,-2),[
    marine('cryo','frost-trail',[-1.09,.58],{aim:-.19,frame:.52,scale:1.08}),
    enemy('crawler','frozen',[1.71,-.25],{aim:2.85,scale:1.15}),
    glow(colors.cryo,[-.86,.47],5,.22),
  ],{
    effect:glacier('cast',{...target([.25,.28])}),effectFrames:8,
    zones:[strip(20,'frost-trail','cryo',[-2.63,.86],[2.65,-.25],1.66,5000)],
  },{hide:['shard']});

  // Arc studies: shot-to-target, victim-to-victim hops, pylon links, and one sustained tether.
  const overload = (phase,detail) => ability('arc','overload','tactical',phase,detail);
  const pylon = (phase,detail) => ability('arc','tesla-pylon','power',phase,detail);
  reward('arc','arc',camera([.4,2.50,5.75],[.08,.72,.07],30,1),[
    marine('arc','fire',[-1.17,.65],{aim:-.51}),
    enemy('stalker','hit',[.69,-.34],{aim:2.55,shocked:true,scale:1.13}),
    enemy('crawler','hit',[1.70,.61],{aim:-2.2,shocked:true,scale:1.13,y:.12}),
    glow(0x9588ff,[1.34,.04],8,.65),
  ],{
    boonEffects:[hit('plasma',[.69,-.34],-.51),line('arc',[.69,-.34],[1.70,.61])],effectFrames:4,
  });

  // A over-shoulder: the chain leaves the plasma rifle and hops away into depth toward the lit door.
  const chain=[[-.55,1.35],[.25,.05],[1.75,-.75],[.45,-2.0],[2.0,-3.15]];
  reward('forked-overload','arc',camera([.75,2.5,4.6],[.55,.6,-1.5],30,-3),[
    marine('arc','overload',chain[0],{aim:face(chain[0],chain[1]),frame:.55}),
    ...chain.slice(1).map((at,i)=>enemy(i===1?'stalker':'crawler','hit',at,
      {aim:face(at,chain[i]),scale:[1.1,1.05,1.3,1.45][i],shocked:true})),
    glow(colors.arc,[.0,-.4],5,.6,3.2),
  ],{
    effect:overload('impact',{}),
    extraEffects:chain.slice(0,-1).map((at,i)=>origin(at,overload('link',target(chain[i+1])))),effectFrames:13,
  },{grade:{bloom:{threshold:.86,strength:.3,radius:7}},
    lights:{key:{from:[2.4,4.8,4.4],to:[-.4,.9,.8],angle:18,intensity:4}}});

  const splitPylons=[[.83,-.93],[.83,.79]], splitter=[-1.42,.16];
  reward('twin-pylon','arc',camera([3.68,3.02,5.65],[.24,.79,.07],28,0),[
    marine('arc','tesla-pylon',splitter,{aim:.07,frame:.56}),
    enemy('crawler','hit',[2.29,-.10],{aim:2.8,shocked:true,scale:1.09}),
    glow(0xb188ff,[.9,.45],4,1),
  ],{
    deployables:splitPylons.map((at,i)=>barrier(i+1,'pylon',at,{radius:23,durationMs:9000,remainingMs:6980})),
    links:splitPylons.map((at,i)=>link(i+1,'tesla-pylon',at,splitter)),
    effect:pylon('cast',target([.83,-.07])),effectFrames:9,
  });

  const pilgrim = (family,marineAt,pylonAt,victimAt,cam,aim=-.18) => stage(family,'pilgrim-pylon','arc',cam,[
    marine('arc','walk',marineAt,{aim,scale:family==='workshop'?1.09:1}),
    enemy('stalker','walk',victimAt,{aim:2.78,scale:.94}),
    glow(0xa788ff,pylonAt,5,.24),
  ],{
    deployables:[barrier(1,'pylon',pylonAt,{radius:26,durationMs:9000,remainingMs:5830})],
    links:[link(1,'tesla-pylon',pylonAt,marineAt)],
    effect:pylon('link',{...target(marineAt),width:28,transformation:'pilgrim-pylon'}),
    effectFrames:8,
  });
  pilgrim('reward',[.53,.1],[-1.92,.56],[1.97,-.45],camera([1.63,2.25,5.57],[-.07,.82,.18],31,1));
  pilgrim('workshop',[.70,.20],[-2.15,.68],[2.79,-.56],camera([-1.22,3.31,6.12],[-.12,.70,.23],31,-1));

  const liveWire = (family,start,end,cross,cam) => stage(family,'live-wire','arc',cam,[
    marine('arc','overload',start,{aim:Math.atan2(end[1]-start[1],end[0]-start[0]),frame:.57}),
    enemy('brute','hit',end,{scale:.77,aim:2.7,shocked:true}),
    enemy('stalker','windup',cross,{scale:1.2,y:.20,frame:.84,aim:1.19,shocked:true}),
    glow(0xb890ff,cross,5,.84),
  ],{
    links:[link(1,'overload',start,end)],effect:overload('cast',{...target(end)}),
    boonEffects:[boon('arc',cross),hit('plasma',cross,1.55)],effectFrames:4,
  });
  liveWire('reward',[-1.5,.60],[1.77,-.32],[.36,.1],camera([.43,2.6,5.3],[.08,.72,.10],32));
  liveWire('workshop',[-2.00,.67],[2.20,-.41],[.38,.05],camera([2.1,3.7,6.08],[.17,.77,.13],29,-1));

  reward('cycling','arc',camera([.55,2.38,5.42],[.12,.64,.06],32,1),[
    marine('arc','fire',[-1.40,.51],{aim:-.40}),
    enemy('crawler','hit',[.51,-.53],{aim:2.8,shocked:true,scale:1.08}),
    enemy('stalker','hit',[1.80,.41],{aim:-2.65,shocked:true}),
    glow(0xcbb1ff,[1.12,-.05],8,.76,2.4),
  ],{
    boonEffects:[boon('charge',[1.20,-.08],{durationMs:3000}),boon('arc',[1.2,-.08],{radius:38})],
    effectFrames:7,
  });

  // Fire studies move from the residual pool to propagation and the core's terminal blast.
  // The approved Pyro family pilot stays in studio-plan.mjs.
  const flashfire = (phase,detail) => ability('pyro','flashfire','tactical',phase,detail);
  const napalm = (phase,detail) => ability('pyro','napalm-charge','power',phase,detail);
  reward('scorched-fan','pyro',camera([2.35,3.54,5.49],[.15,.62,-.09],31,-2),[
    marine('pyro','flashfire',[-1.40,.52],{aim:-.20,frame:.61}),
    enemy('stalker','hit',[1.61,-.18],{aim:2.8,burning:true,y:.12}),
    glow(0xff9a34,[1.09,-.04],7,.33),
  ],{
    effect:flashfire('impact',{radius:54,arcRadians:1.08,angle:-.22,length:100,...target([1.13,-.01])}),
    zones:[zone(1,'flashfire','pyro',[1.13,-.01],1.39,2500)],effectFrames:23,
  });

  // E high three-quarter: the three pools lie side by side across the aim line, deck edge to edge.
  const fuel=[[.95,-1.55],[1.35,0],[1.75,1.55]];
  reward('napalm-triplet','pyro',camera([-2.6,5.4,4.9],[.6,.1,-.1],34,0),[
    marine('pyro','napalm-charge',[-1.6,0],{aim:0,frame:.52}),
    enemy('crawler','hit',[1.4,.05],{aim:Math.PI,burning:true,scale:1.1}),
    enemy('crawler','hit',[1.0,-1.6],{aim:2.6,burning:true}),
    enemy('stalker','walk',[2.7,.9],{aim:-2.8}),
    glow(0xff8e36,[1.3,0],5,.4),
  ],{
    effect:napalm('ready',{...target([1.35,0])}),
    zones:fuel.map((at,i)=>zone(i+1,'napalm-charge','pyro',at,.8,6000)),effectFrames:6,
  },{set:{backdrop:{yaw:-Math.PI/2}}});

  const relay = (family,poolAt,victimAt,cam) => {
    const source=[poolAt[0]+.14,poolAt[1]-.02];
    const heading=Math.atan2(victimAt[1]-source[1],victimAt[0]-source[0]);
    stage(family,'ember-relay','pyro',cam,[
      marine('pyro','walk',[-1.76,-.60],{aim:.24,scale:family==='workshop'?1.06:1}),
      enemy('crawler','hit',source,{aim:-2.75,scale:1.10,burning:true}),
      enemy('stalker','hit',victimAt,{aim:2.68,burning:true,scale:.98}),
      glow(0xff8234,source,5,.43),
      glow(0xff8530,victimAt,5,.63),
    ],{
      effect:flashfire('impact',{radius:26,...target(victimAt),transformation:'ember-relay'}),
      zones:[zone(2,'napalm-charge','pyro',poolAt,1,6000)],
      boonEffects:[hit('pistol',[source[0]+.45,source[1]+.45*Math.tan(heading)],heading),
        hit('pistol',[victimAt[0]-.38,victimAt[1]-.38*Math.tan(heading)],heading),
        boon('burn',victimAt,{radius:13}),
        ...[.25,.42,.58,.74,.9].map(t=>boon('burn',[source[0]+(victimAt[0]-source[0])*t,source[1]+(victimAt[1]-source[1])*t],{radius:4}))],
      effectFrames:9,
    });
  };
  relay('reward',[-.05,-.36],[1.86,.51],camera([1.75,2.84,5.73],[.10,.65,-.04],31,1));
  relay('workshop',[-.39,-.43],[2.67,.54],camera([-.12,3.36,5.83],[.27,.64,.06],29,-1));

  const core = (family,marineAt,cam,frames,victims,aim=.22) => stage(family,'meltdown-core','pyro',cam,[
    marine('pyro','meltdown',marineAt,{frame:family==='workshop'?.23:.36,aim,scale:family==='workshop'?1.09:1}),
    ...victims.map(([x,z,y,kind])=>enemy(kind,'hit',[x,z],{y,burning:true,scale:1.03,aim:Math.atan2(marineAt[1]-z,marineAt[0]-x)})),
    glow(0xff8523,marineAt,8,.27,4.6),
  ],{
    effect:ability('pyro','meltdown','overdrive','burst',{radius:family==='workshop'?154:132}),
    boonEffects:[{type:'explosion',elements:['fire'],...xy(family==='workshop'?[-.03,-.23]:marineAt),radius:family==='workshop'?45:50}],
    effectFrames:frames,
  });
  core('reward',[-.43,.04],camera([2.22,2.79,5.76],[-.15,.83,.16],31,-1),12,
    [[1.63,-.99,.59,'crawler'],[.76,1.24,.39,'stalker']]);
  core('workshop',[-.31,-.02],camera([.57,3.54,6.42],[.05,.68,.05],29),8,
    [[1.79,-1.33,.44,'stalker'],[2.30,.58,.37,'crawler'],[-1.88,.75,.25,'crawler']]);

  reward('wildfire','pyro',camera([2.20,2.31,5.16],[.09,.61,.16],31,1),[
    marine('pyro','walk',[-1.69,-.63],{aim:.31}),
    enemy('crawler','hit',[-.10,-.14],{scale:1.09,burning:true,aim:-2.65}),
    enemy('stalker','hit',[1.22,.25],{burning:true,aim:-2.55,scale:1.03}),
    glow(0xff742a,[.84,.12],8,.57),
  ],{
    effect:flashfire('ready',{}),
    extraEffects:[origin([-.10,-.14],flashfire('burst',{radius:14})),
      origin([1.20,.25],flashfire('burst',{radius:12}))],
    boonEffects:[boon('burn',[.42,.02],{radius:5}),boon('burn',[.8,.14],{radius:5})],effectFrames:10,
  });

  reward('acid','cryo',camera([.2,2.38,5.25],[.02,.68,-.05],31,-1),[
    marine('cryo','fire',[-1.27,.35],{aim:-.29}),
    enemy('spitter','hit',[1.04,-.27],{aim:2.63,poisoned:true,scale:1.08}),
    glow(0xa6ec42,[.99,-.10],7,.67),
  ],{
    boonEffects:[hit('rifle',[1.04,-.27],-.29),boon('poison',[1.04,-.27],{radius:38})],effectFrames:8,
  },{accent:0x9ceb49});

  // The selected Brute lesson remains in the pilot block of studio-plan.mjs.
  // Teaching diagrams keep the warning legible and put a solid marine beyond its edge.
  const lesson = (id,cam,marks,action={},look={}) => stage('lesson',id,id,cam,marks,{lesson:true,...action},
    {...look,set:{...look.set,backdrop:{...deck.set.backdrop,door:0x579bb4,doorIntensity:.28}},
      grade:{bloom:{threshold:.74,strength:.48,radius:7},contrast:1.04,saturation:1.05,vignette:.30,...look.grade},
      lights:{...deck.lights,key:{...deck.lights.key,intensity:3.1},...look.lights}});
  lesson('crawler',camera([.78,4.96,5.06],[.01,.26,.12],34),[
    enemy('crawler','windup',[-1.42,-.68],{aim:.14,frame:.80,scale:1.42}),
    marine('breacher','ram',[.83,1.37],{aim:1.54,frame:.32,scale:.86}),
    glow(0xc75838,[-.62,-.06],3,.23,2.4),
  ],{},{set:{deck:{y:-.028}}});

  lesson('stalker',camera([.80,5.75,5.77],[.18,.32,.03],31),[
    enemy('stalker','windup',[-1.64,-.46],{aim:0,frame:.78,scale:1.16}),
    marine('breacher','ram',[1.55,1.19],{aim:1.57,frame:.35,scale:.98}),
    glow(0xef6755,[-1.31,-.34],3,.26),
  ],{},{set:{deck:{y:-.035}},grade:{brightness:1.06},
    lights:{key:{from:[-2.5,4,2.1],to:[-.65,.32,-.02],angle:33}}});

  lesson('spitter',camera([-.61,4.45,5.01],[-.26,.50,.23],34,0),[
    enemy('spitter','spit',[-2.05,.15],{aim:0,frame:.77,scale:1.04}),
    crate([.18,.15],.49,0),
    marine('breacher','ram',[1.31,.28],{aim:-2.95,frame:.32}),
    glow(0xb1e43b,[-.48,.21],5,.54,2.1),
  ],{lesson:'blocked-shot'});

  lesson('carrier',camera([-1.32,5.46,5.17],[.03,.47,.32],32,-2),[
    enemy('carrier','windup',[-1.08,-.59],{aim:.28,frame:.83,scale:1.05}),
    marine('breacher','ram',[1.03,1.60],{aim:1.26,frame:.40,scale:.9}),
    glow(0xca74fa,[-1.40,-.44],4,.89),
  ]);

  lesson('warden',camera([-1.32,6.3,6.14],[.10,.48,.12],32,1),[
    enemy('brute','ram-load',[-2.15,-.38],{champion:'warden',aim:0,frame:.72,scale:.86}),
    marine('breacher','ram',[1.16,1.61],{aim:1.59,frame:.42,scale:1.0}),
    crate([2.88,-.42],.44),
    glow(0xe35444,[-1.24,-.39],4,.35),
  ]);

  lesson('matron',camera([-.76,4.55,5.22],[.06,.53,.05],33),[
    enemy('carrier','attack',[.88,-.23],{champion:'matron',aim:2.9,frame:.66,scale:.92}),
    marine('breacher','fire',[-1.60,.52],{aim:-.28,scale:.93}),
    ring(0xb74931,[.88,-.23],.92,.024),
    glow(0xbd75ed,[1.10,-.41],6,1.15,3.8),
  ],{
    lesson:false,
    boonEffects:[{type:'enemy-warning',...xy([.88,-.23]),radius:46,durationMs:1000},
      hit('shotgun',[.62,-.14],-.28),line('impact',[-.38,.19],[.69,-.13])],
    effectFrames:3,
  });

  // dir 1 pushes toward +x (pass-1 layout); dir -1 mirrors the whole set-up toward -x.
  const plow = (family,marineAt,wallAt,victims,cam,dir=1) => stage(family,'siege-plow','breacher',cam,[
    marine('breacher','walk',marineAt,{aim:dir>0?-.13:Math.PI+.13,scale:family==='workshop'?1.06:1}),
    ...victims.map(([x,z,y,kind])=>enemy(kind,'hit',[x,z],{y,scale:1.04,aim:dir>0?2.9:-.24})),
    glow(0xffc165,[wallAt[0]+.68*dir,wallAt[1]],6,.40),
  ],{
    deployables:[barrier(1,'barrier',wallAt,{angle:dir>0?-.24:Math.PI+.24,length:76})],
    effect:bulwark('impact',{...target([wallAt[0]+.33*dir,wallAt[1]-.02]),transformation:'siege-plow'}),
    boonEffects:[boon('impact',[wallAt[0]+.64*dir,wallAt[1]-.07],{radius:35})],
    effectFrames:8,
  });
  plow('reward',[-1.60,.55],[-.10,.03],[[1.70,.57,.32,'stalker']],
    camera([-2.43,2.80,5.63],[.14,1.18,.09],33));
  plow('workshop',[-1.90,.48],[-.25,.04],[[1.52,.80,.40,'stalker'],[2.33,-.27,.35,'crawler']],
    camera([-1.52,3.54,5.93],[.20,1.05,.12],31,1));

  // This frozen build does not draw the fissure snapshot. After the beam and impact
  // fade, Railbreaker's deck trench and a few floor-bound crack glyphs describe the fissure.
  const fissure = (family,start,end,marineAt,victims,cam) => {
    const angle=Math.atan2(end[1]-start[1],end[0]-start[0]);
    const workshop=family==='workshop';
    stage(family,'fault-line','breacher',cam,[
      marine('breacher','seismic-slam',marineAt,{frame:.73,aim:angle,scale:family==='workshop'?1.08:1}),
      ...victims.map(([x,z,kind])=>enemy(kind,'hit',[x,z],{scale:1.06,aim:angle+Math.PI})),
      glow(0xfaa358,[.74,.15],5,.22),
      ...[[.12,0xc07a45,1.25,.032],[.3,0xe79853,1.4,.035],[.48,0xd98a4a,1.3,.033],[.66,0xe79853,1.15,.034],[.84,0x9e5429,.95,.031]]
        .map(([t,color,size,y])=>crack(color,start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t,size,y)),
      ...[.25,.55,.85].map(t=>glow(0xff9a48,[start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t],4,.18,1.8)),
    ],{
      effect:slam('cast',{angle,durationMs:15}),
      extraEffects:[origin(start,ability('breacher','railbreaker','overdrive','impact',{
        angle,length:Math.hypot(end[0]-start[0],end[1]-start[1])*U,width:20,
      }))],
      zones:[strip(1,'seismic-slam','kinetic',start,end,1.3,family==='workshop'?4500:3000)],
      effectFrames:122,
    },{grade:{bloom:{threshold:.77,strength:.52,radius:8}}});
  };
  fissure('reward',[-1.12,.69],[2.46,-.69],[-1.45,.80],[[.80,-.04,'stalker'],[1.74,-.49,'crawler']],
    camera([2.14,3.28,5.41],[.18,.56,.11],31,-2));
  fissure('workshop',[-1.65,.55],[3.57,-1.03],[-1.90,.65],[[1.16,-.30,'stalker'],[2.47,-.68,'crawler']],
    camera([-.48,3.73,5.77],[.26,.53,.01],30,2));

  reward('universal','arc',camera([.70,3.6,5.31],[-.13,.65,.14],32,-2),[
    marine('arc','tesla-pylon',[-1.65,.67],{aim:-.35,frame:.52}),
    enemy('crawler','hit',[.49,.47],{aim:-2.06,scale:1.12}),
    enemy('stalker','hit',[1.40,-1.04],{aim:2.12,scale:1.01}),
    glow(0x9fe0fa,[.56,-.19],5,.32),
  ],{
    deployables:[barrier(1,'pylon',[.73,-.34],{radius:24,durationMs:9000,remainingMs:8800})],
    effect:pylon('impact',{...target([.73,-.34])}),effectFrames:9,
  },{accent:0x9fe0fa});

  // ---------------------------------------------------------------------------------------------
  // Pass 2: composition. Later stage() calls replace the pass-1 staging of the same card.
  // Shot types (NOTES.md): A over-shoulder, B reverse, C victim-first, D tracking profile,
  // E high three-quarter, F construct hero. The 'fire' pose keeps its weapon level only for
  // aims between about -0.6 and 0.6 rad, so reverse shots turn the lens rather than the marine.

  // B reverse: Overdrive charge crackles over the rig as the shot lands; a stalker closes from the near left.
  {
    const gun=[-.45,-.5], victim=[1.4,0];
    reward('drive-dynamo','arc',camera([-.15,1.55,4.5],[.15,1.05,-.3],30,2),[
      marine('arc','fire',gun,{aim:face(gun,victim)}),
      enemy('crawler','hit',victim,{aim:face(victim,gun),scale:1.2,shocked:true}),
      enemy('stalker','walk',[-1.45,1.45],{aim:face([-1.45,1.45],gun),scale:1.15}),
      glow(0xbb96ff,[-.45,-.25],7,1.0,2.2),
    ],{
      effect:ability('arc','overclock','overdrive','overdrive-ready',{}),
      boonEffects:[hit('plasma',[1.25,-.04],face(gun,victim)),
        ...[[-.45,-.5],[-.8,-.35],[-.1,-.3],[-.5,-.15]].map((at,i)=>boon('charge',at,{durationMs:500+i*180}))],
      effectFrames:9,
    });
  }

  // B reverse: the kill refunds the tactical; frozen kill shatters in the near foreground, recharge flare on the rig.
  {
    const gun=[.85,-.55], kill=[-.55,1.75];
    reward('tactical-salvage','cryo',camera([-.35,1.7,4.95],[.45,1.0,-.4],30,-2),[
      marine('cryo','cryo-nova',gun,{aim:1.35,frame:.70}),
      enemy('crawler','frozen',kill,{aim:face(kill,gun),scale:1.3,y:-.05}),
      enemy('stalker','walk',[2.3,-1.9],{aim:face([2.3,-1.9],gun)}),
      glow(0x7fd8ff,[.85,-.3],6,1.1,2.4),
    ],{
      boonEffects:[{type:'corpse',...xy(kill),family:'crawler',angle:face(gun,kill),weapon:'rifle'},
        boon('shatter',kill,{radius:30}),
        boon('charge',[.95,-.45],{durationMs:580}),boon('charge',[.7,-.4],{durationMs:700})],
      effectFrames:8,
    });
  }

  // B reverse: the planted Breacher faces the lens; the second pulse rolls toward us over the first ring's fading footprint.
  {
    const at=[0,-.6];
    reward('afterquake','breacher',camera([.2,2.5,5.3],[0,.6,-.4],32,1),[
      marine('breacher','seismic-slam',at,{frame:.75,aim:1.45}),
      enemy('crawler','hit',[-1.5,1.35],{y:.4,aim:face([-1.5,1.35],at),scale:1.25}),
      enemy('stalker','hit',[1.55,1.0],{y:.3,aim:face([1.55,1.0],at),scale:1.1}),
      ring(0xbe7238,at,2.05,.027),ring(0x9e612e,at,2.94,.027),
    ],{
      effect:slam('impact',{radius:91}),effectFrames:17,
      boonEffects:[boon('impact',at,{radius:98})],
    },{hide:['solid']});
  }

  // B reverse from the brood's side: the boosted shot bursts out of the barrier face toward the lens; the brute recoils in front.
  {
    const gun=[-.75,-1.0], wall=[.35,-.95], brute=[2.05,-1.35];
    const aim=face(gun,brute);
    reward('reinforced-bulwark','breacher',camera([3.3,1.5,3.35],[-.15,1.0,-.9],32,-2),[
      marine('breacher','fire',gun,{aim}),
      enemy('brute','hit',brute,{scale:.9,aim:face(brute,gun),y:.1}),
      glow(0xffc15e,[.8,-.3],6,.9),
    ],{
      deployables:[barrier(1,'barrier',wall,{angle:aim,length:74})],
      effect:bulwark('impact',{...target([wall[0]+.3,wall[1]+.2])}),
      boonEffects:[line('impact',[wall[0]+.2,wall[1]+.15],brute),hit('shotgun',[brute[0]-.2,brute[1]-.1],aim)],effectFrames:5,
    });
  }

  // B reverse: recovery wraps the Breacher's armour right after the close kill lying in the near foreground.
  {
    const at=[.1,-.55], kill=[-.45,1.35];
    reward('recovery','breacher',camera([.55,1.65,4.75],[-.05,.9,-.4],30,1),[
      marine('breacher','idle',at,{aim:1.75}),
      enemy('crawler','hit',kill,{aim:face(kill,at),y:-.09,scale:1.25}),
      enemy('stalker','walk',[2.0,-2.2],{aim:face([2.0,-2.2],at)}),
      glow(0x74e9bf,[.1,-.2],7,1.05,2.2),
    ],{
      boonEffects:[{type:'corpse',...xy(kill),family:'crawler',weapon:'shotgun',angle:face(at,kill)},
        boon('shield',at,{radius:22})],effectFrames:8,
    },{accent:0x66cdb3});
  }

  // B reverse from the wall: the concussive burst and the thrown crawler fill the foreground; the Breacher charges at us.
  {
    const at=[-.75,-1.35], box=[1.45,1.6], thrown=[.6,1.35];
    reward('demolition','breacher',camera([.25,1.4,4.2],[-.1,.85,-.6],34,2),[
      marine('breacher','ram',at,{aim:face(at,box),frame:.56}),
      crate(box,.6,.4),
      enemy('crawler','hit',thrown,{scale:1.3,y:.55,aim:face(thrown,at)}),
      enemy('stalker','hit',[-1.5,.9],{aim:face([-1.5,.9],at),y:.2}),
      glow(0xffac4d,[1.1,1.3],10,.5),
    ],{
      boonEffects:[{...wallSlam([1.15,1.45]),wall:{x:-.75,y:-.65}},boon('blast',[1.05,1.35],{radius:52})],effectFrames:6,
    });
  }

  // B reverse: Meltdown's ring and incandescent debris leave the marine toward the lens; two enemies thrown.
  core('reward',[0,-.7],camera([.55,1.85,4.55],[0,.85,-.4],32,-3),12,
    [[-1.4,.85,.75,'crawler'],[1.45,1.55,.45,'stalker']],1.45);

  // C victim-first: the afflicted enemy fills the near half; the firer stands smaller behind, lit.
  // Lens beside the victim looking back across it, so the 'fire' aim stays sideways.
  {
    const gun=[1.55,-.95], victim=[-.75,.35];
    reward('cryo','cryo',camera([-1.75,.95,2.75],[.35,.8,-.6],38,1),[
      marine('cryo','fire',gun,{aim:face(gun,victim)}),
      enemy('stalker','frozen',victim,{aim:face(victim,gun),scale:1.3}),
      glow(0x7fdaff,[-.5,.5],6,.7),
    ],{
      boonEffects:[hit('rifle',[-.55,.25],face(gun,victim)),boon('frost',victim,{radius:30})],effectFrames:3,
    });
  }
  {
    const gun=[1.75,-1.05], brute=[-.7,.35], adjacent=[-1.75,-.75];
    reward('executioner','cryo',camera([-1.55,1.25,3.25],[.3,.95,-.6],38,-1),[
      marine('cryo','fire',gun,{aim:face(gun,brute)}),
      enemy('brute','frozen',brute,{scale:.92,aim:face(brute,gun)}),
      enemy('crawler','hit',adjacent,{aim:face(adjacent,brute),scale:1.1}),
      glow(0xa4eaff,[-.4,.5],7,.8),
    ],{
      boonEffects:[boon('shatter',brute,{radius:48}),hit('rifle',[-.45,.25],face(gun,brute))],effectFrames:7,
    });
  }
  {
    const gun=[1.55,-.8], victim=[-.8,.55];
    reward('acid','cryo',camera([-1.85,.9,2.85],[.3,.75,-.5],38,-1),[
      marine('cryo','fire',gun,{aim:face(gun,victim)}),
      enemy('spitter','hit',victim,{aim:face(victim,gun),poisoned:true,scale:1.3}),
      glow(0xa6ec42,[-.6,.7],7,.75),
    ],{
      boonEffects:[hit('rifle',[-.6,.45],face(gun,victim)),boon('poison',victim,{radius:40})],effectFrames:8,
    },{accent:0x9ceb49});
  }
  {
    const gun=[-1.6,-.6], tagged=[.85,.65], next=[1.95,-1.0];
    reward('arc','arc',camera([2.0,1.0,3.05],[-.3,.8,-.6],38,1),[
      marine('arc','fire',gun,{aim:face(gun,tagged)}),
      enemy('stalker','hit',tagged,{aim:face(tagged,gun),shocked:true,scale:1.3}),
      enemy('crawler','hit',next,{aim:face(next,tagged),shocked:true,scale:1.15}),
      glow(0x9588ff,[1.3,-.1],8,.7),
    ],{
      boonEffects:[hit('plasma',tagged,face(gun,tagged)),line('arc',tagged,next)],effectFrames:4,
    });
  }
  {
    const gun=[1.8,-1.25], first=[-.55,.75], neighbour=[-1.75,-.55];
    reward('wildfire','pyro',camera([-1.35,.95,3.3],[.1,.75,-.6],38,1),[
      marine('pyro','walk',gun,{aim:face(gun,first)}),
      enemy('crawler','hit',first,{scale:1.35,burning:true,aim:face(first,gun)}),
      enemy('stalker','hit',neighbour,{burning:true,aim:face(neighbour,first),scale:1.1}),
      glow(0xff742a,[-1.1,.1],8,.6),
    ],{
      boonEffects:[{type:'boon',boon:'combustion',...xy(first),radius:30},boon('burn',neighbour,{radius:16}),...[.3,.55,.8].map(t=>boon('burn',[first[0]+(neighbour[0]-first[0])*t,first[1]+(neighbour[1]-first[1])*t],{radius:5}))],
      effectFrames:10,
    });
  }
  // Ember Relay: the burning occupant of the fire zone stands in front; its spark crosses clear deck to the outside target.
  {
    const gun=[-1.85,-.25], pool=[.75,.8], source=[.85,.85], outside=[1.95,-1.6];
    const heading=face(source,outside);
    reward('ember-relay','pyro',camera([1.35,.95,3.35],[.15,.75,-.7],38,1),[
      marine('pyro','walk',gun,{aim:face(gun,source)}),
      enemy('crawler','hit',source,{aim:face(source,gun),scale:1.35,burning:true}),
      enemy('stalker','hit',outside,{aim:face(outside,source),burning:true,scale:1.05}),
      glow(0xff8234,source,6,.45),glow(0xff8530,outside,5,.63),
    ],{
      effect:flashfire('impact',{radius:26,...target(outside),transformation:'ember-relay'}),
      zones:[zone(2,'napalm-charge','pyro',pool,1,6000)],
      boonEffects:[hit('pistol',[source[0]-.35,source[1]-.45],heading),boon('burn',outside,{radius:13}),
        ...[.3,.5,.7,.88].map(t=>boon('burn',[source[0]+(outside[0]-source[0])*t,source[1]+(outside[1]-source[1])*t],{radius:4}))],
      effectFrames:9,
    });
  }
  // Shard Harvest: the breaking frozen body is the foreground; three shards leave it for three enemies in depth.
  {
    const gun=[-1.75,-.15], body=[.8,.95], shards=[[-.45,-1.35],[.95,-2.05],[2.35,-.95]];
    reward('shard-harvest','cryo',camera([1.65,1.05,3.45],[.25,.7,-.9],38,-1),[
      marine('cryo','fire',gun,{aim:face(gun,body)}),
      enemy('crawler','frozen',body,{scale:1.45,y:-.065,aim:face(body,gun)}),
      ...shards.map((at,i)=>enemy(i===1?'stalker':'crawler','hit',at,{scale:1.1,aim:face(at,body)})),
      glow(0xa3e6ff,body,7,.63),
    ],{
      boonEffects:[boon('shatter',body,{radius:31}),...shards.map(at=>line('frost',body,at))],
      effectFrames:5,
    });
  }

  // D tracking profile, mirrored: the Breacher skids right to left, shells seating mid-slide; wake on the right.
  reward('slide-loader','breacher',camera([.1,1.0,7.0],[.05,.95,0],24,7),[
    marine('breacher','walk',[.55,.1],{aim:Math.PI,reload:.43}),
    enemy('stalker','walk',[-2.2,-1.5],{aim:face([-2.2,-1.5],[.55,.1])}),
    glow(colors.breacher,[.9,.3],5,1.0),
  ],{
    effect:breach('dash-end',{angle:Math.PI,...target([.55,.1])}),effectFrames:10,
    extraEffects:[origin([3.0,.1],breach('dash-start',{angle:Math.PI,length:80}))],
  });

  // D tracking profile: hip-height side view down the ice runway; the marine slides along it, a chilled crawler shares the lane.
  reward('ice-road','cryo',camera([.2,2.35,6.4],[.2,.7,0],26,-5),[
    marine('cryo','frost-trail',[-.15,.3],{aim:0,frame:.52,scale:1.08}),
    enemy('crawler','frozen',[1.85,.15],{aim:Math.PI,scale:1.2}),
    glow(colors.cryo,[-.4,.4],5,.3),
  ],{
    effect:glacier('cast',{...target([1.2,.3])}),effectFrames:8,
    zones:[strip(20,'frost-trail','cryo',[-3.4,.3],[3.4,.3],1.66,5000)],
  },{hide:['shard']});

  // D tracking profile: the Arc marine strides right, the pilgrim pylon trailing on its live link.
  pilgrim('reward',[.75,.05],[-1.55,.25],[2.6,-1.6],camera([-.25,1.1,6.6],[-.2,1.0,0],26,-5),0);

  // D profile along the held tether: marine at the left, the anchor brute at the right, a stalker crossing mid-line.
  liveWire('reward',[-1.75,.05],[1.85,-.1],[.1,.1],camera([0,1.15,5.9],[0,1.0,0],28,0));

  // E high three-quarter: the stagger fissure runs corner to corner across the deck.
  fissure('reward',[-1.45,.75],[2.95,-1.05],[-1.85,.95],[[.75,-.05,'stalker'],[1.95,-.6,'crawler']],
    camera([-2.0,4.1,4.3],[.55,.15,-.25],34,-2));

  // E high three-quarter: Gravity Anchor's construct pulls the pack across the deck toward one point.
  {
    const anchor=[.55,-.75], at=[-.55,1.35];
    reward('universal','arc',camera([.25,5.0,4.75],[.25,.1,-.55],36,2),[
      marine('arc','tesla-pylon',at,{aim:face(at,anchor),frame:.52}),
      ...[[-1.35,-1.35,'crawler'],[2.05,-1.25,'stalker'],[1.65,.45,'crawler'],[-.85,-.1,'crawler']].map(([x,z,kind])=>
        enemy(kind,'hit',[x,z],{aim:face([x,z],anchor),scale:1.1})),
      ring(0x9fe0fa,anchor,1.95,.026),ring(0x6fb7d0,anchor,1.2,.026),
      glow(0x9fe0fa,anchor,6,.4,3),
    ],{
      deployables:[barrier(1,'pylon',anchor,{radius:24,durationMs:9000,remainingMs:8800})],
      effect:pylon('impact',{...target(anchor)}),effectFrames:9,
    },{accent:0x9fe0fa});
  }

  // F construct hero: the lens at the foot of the twin coils; both links converge on the marine behind them.
  {
    const at=[2.25,-.95], coils=[[-.65,1.25],[.55,.4]];
    reward('twin-pylon','arc',camera([-1.45,.4,3.15],[.45,1.35,-.75],36,1),[
      marine('arc','tesla-pylon',at,{aim:face(at,[-.05,.85]),frame:.56}),
      enemy('crawler','hit',[-.95,-1.2],{aim:face([-.95,-1.2],at),shocked:true,scale:1.1}),
      glow(0xb188ff,[0,.8],5,1.2),
    ],{
      deployables:coils.map((c,i)=>barrier(i+1,'pylon',c,{radius:23,durationMs:9000,remainingMs:6980})),
      links:coils.map((c,i)=>link(i+1,'tesla-pylon',c,at)),
      effect:pylon('cast',target([-.05,.85])),effectFrames:40,
    });
  }

  // F construct hero: very low at the plow's leading face; a stalker is launched off it.
  plow('reward',[1.45,.2],[-.15,.05],[[-1.45,.7,.45,'stalker']],camera([-2.05,.35,2.6],[.25,1.2,-.45],38,2),-1);

  // A over-shoulder, mirrored: the fan sweeps away from the Pyro into depth and leaves its fire pool at the far end.
  {
    const at=[.55,1.35], aim=-1.95, pool=[at[0]+Math.cos(aim)*2.9,at[1]+Math.sin(aim)*2.9];
    reward('scorched-fan','pyro',camera([-.35,2.75,4.75],[-.45,.55,-1.4],30,2),[
      marine('pyro','flashfire',at,{aim,frame:.61}),
      enemy('stalker','hit',pool,{aim:face(pool,at),burning:true,y:.12,scale:1.2}),
      enemy('crawler','hit',[pool[0]+.9,pool[1]+.35],{aim:face([pool[0]+.9,pool[1]+.35],at),burning:true,scale:1.15}),
      glow(0xff9a34,pool,7,.4),
    ],{
      effect:flashfire('impact',{radius:54,arcRadians:1.08,angle:aim,length:100,...target(pool)}),
      zones:[zone(1,'flashfire','pyro',pool,1.39,2500)],effectFrames:23,
    });
  }

  // A over-shoulder, mirrored and low: the plasma round leaves the rifle; the ball lightning it spawns hangs among the pack.
  {
    const at=[.6,1.5], orb=[-.55,-1.35];
    reward('cycling','arc',camera([-.75,2.25,6.25],[-.4,.8,-1.5],30,2),[
      marine('arc','fire',at,{aim:face(at,orb)}),
      enemy('crawler','hit',[-1.15,-1.0],{aim:face([-1.15,-1.0],at),shocked:true,scale:1.2}),
      enemy('stalker','hit',[.25,-2.05],{aim:face([.25,-2.05],at),shocked:true,scale:1.1}),
      glow(0xcbb1ff,orb,8,.85,2.6),
    ],{
      boonEffects:[hit('plasma',[-1.0,-.9],face(at,orb)),boon('charge',orb,{durationMs:3000}),boon('arc',orb,{radius:40})],
      effectFrames:7,
    });
  }

  // Workshops: each restaged against its reward sibling.
  // D tracking profile: the faster plow moving right with the marine behind it, brood thrown off its face.
  plow('workshop',[-1.05,.05],[.55,0],[[2.0,.45,.45,'stalker'],[2.55,-.45,.3,'crawler']],camera([.3,1.1,7.4],[.35,1.0,0],22,-5));

  // A over-shoulder, mirrored: down the longer crack into depth, staggered enemies along it.
  fissure('workshop',[.35,1.0],[-.75,-3.6],[.55,1.35],[[-.05,-.75,'stalker'],[-.5,-2.3,'crawler']],
    camera([-.4,2.55,4.6],[-.3,.45,-1.4],30,2));

  // E high three-quarter: five shard paths read as a star from above.
  harvest('workshop',fiveShards,camera([-2.1,5.0,4.3],[.55,.1,-.1],32,-2),[
    marine('cryo','fire',[-1.7,.29],{aim:-.14,scale:1.12}),
    enemy('crawler','frozen',[-.22,.07],{scale:1.35,y:-.07,aim:2.8}),
    ...fiveShards.map((at,i)=>enemy(i===2?'stalker':'crawler','hit',at,{scale:.95,aim:Math.atan2(.07-at[1],-.22-at[0])})),
  ],5);

  // E high three-quarter: the longer relay reach across open deck.
  relay('workshop',[-.39,-.43],[2.67,.54],camera([-2.6,4.6,4.4],[.55,.1,-.1],30,-1));

  // E high three-quarter: the heavier terminal blast at centre with its thrown targets.
  core('workshop',[-.31,-.02],camera([.2,5.1,4.7],[0,.1,-.35],32),8,
    [[1.79,-1.33,.44,'stalker'],[2.30,.58,.37,'crawler'],[-1.88,.75,.25,'crawler']]);

  // F construct hero: the pilgrim pylon towers in the foreground; the marine strides away beyond it, link live.
  stage('workshop','pilgrim-pylon','arc',camera([1.55,.35,3.25],[-.35,1.2,-.9],30,-1),[
    marine('arc','walk',[-1.25,-1.35],{aim:face([.75,1.05],[-1.25,-1.35]),scale:1.09}),
    enemy('stalker','walk',[-2.9,-2.6],{aim:face([-2.9,-2.6],[-1.25,-1.35]),scale:.94}),
    glow(0xa788ff,[.75,1.05],5,.24),
  ],{
    deployables:[barrier(1,'pylon',[.75,1.05],{radius:26,durationMs:9000,remainingMs:5830})],
    links:[link(1,'tesla-pylon',[.75,1.05],[-1.25,-1.35])],
    effect:pylon('link',{...target([-1.25,-1.35]),width:28,transformation:'pilgrim-pylon'}),
    effectFrames:40,
  });

  // A over-shoulder, mirrored: along the sustained line into depth, anchor at the far end, crosser mid-line.
  liveWire('workshop',[.65,1.5],[-1.05,-2.9],[-.2,-.7],camera([-.2,2.3,4.7],[-.4,.75,-1.4],28,2));

  for(const [id,shot] of Object.entries(plan)){
    if(/^(reward-|route-workshop-|lesson-)/.test(id))lightStage(id,shot);
  }
}
