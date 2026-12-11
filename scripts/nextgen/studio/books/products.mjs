// Product photography on two variants of the same steel requisition deck.
function product(cine, camera, supply, fitSubject) {
  return cine('reward', {
    camera, fitSubject, environment:.64,
    lights:{
      key:{color:0xffe1b5,intensity:3.8,from:[-2.2,3.8,2.1],to:[0,0,0],angle:34},
      rim:[{color:0x5de4eb,intensity:5.2,from:[2.5,2,-2.1],to:[0,.16,0],angle:27}],
      fill:{sky:0x748e9c,ground:0x323d46,intensity:.82},
    },
    set:{
      background:0x253741,deck:{color:supply?0x30414d:0x293a46,tile:supply?1.8:2.5,wear:.12,metalness:.18},
      backdrop:{distance:9,color:0x273c47,door:undefined,glowIntensity:.42},
      haze:{color:0x253741,near:4,far:11},shafts:[],
    },
    grade:{contrast:1.04,saturation:1.04,vignette:.25,bloom:{strength:.25}},
  });
}

// Keep the lens and distance constant across the weapon rack so the pistol
// reads as a sidearm next to the long guns. Move only along the viewing arc.
const weaponEyes = {
  pistol:[.53,.91,1.55], rifle:[.58,.99,1.65],
  shotgun:[.66,.99,1.62], plasma:[.52,.99,1.67], rocket:[.82,1.00,1.58],
};

// The 76×54 art well uses object-fit: cover. Keep the entire prop inside
// the central 56% of the 560×224 source, even on the widest service.
const supplies = {
  ammo:    {aim:.05, eye:[.54,1.07,1.16], width:.51},
  armor:   {aim:.14, eye:[.58,.94,1.13], width:.50},
  grenade: {aim:.02, eye:[.37,1.16,1.17], width:.51},
  heal:    {aim:.10, eye:[.53,1.55,1.06], width:.51},
  medkit:  {aim:.02, eye:[.57,1.15,1.11], width:.51},
  reroll:  {aim:.05, eye:[.55,1.27,1.10], width:.51},
  revive:  {aim:.09, eye:[.61,1.12,1.15], width:.51},
  upgrade: {aim:-.28, eye:[.72,3.0,1.23], width:.51},
};

export default function applyProductBook(plan,cine){
  for(const [id,eye] of Object.entries(weaponEyes)){
    plan['weapon-'+id].cine=product(cine,{fov:29,eye,target:[0,.205,0],roll:9},false, ['plasma','rocket'].includes(id) ? {width:.88,height:.82,center:[.5,.48]} : undefined);
  }
  for(const [id,{aim,eye,width}] of Object.entries(supplies)){
    const shot=plan['service-'+id];
    Object.assign(shot.subjects[0],{aim,finish:{},shadow:0});
    shot.cine=product(cine,{fov:32,eye,target:[0,.24,0]},true,
      {width,height:.82,center:[.5,.49]});
  }
}
