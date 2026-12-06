/** Emit native studio and prepared-room captures at both desktop review sizes. MIT. */
const shots = {};
const enemy=(family, elite, pose, x=0, z=0, aim=1.13, frame=.46)=>
  ({kind:'enemy', family, elite, pose, aim, x, z, frame, settleFrames:88});
for (const family of ['crawler','spitter']) {
  const crawler=family==='crawler';
  const span=crawler ? 1.44 : 1.88;
  const front=[1.34,.83,.68];
  const rear=[-1.10,.91,-1.34];
  const overhead=[.26,1.8,1.04];
  const focus=[0,crawler ? .27 : .45,0];
  const deck=crawler
    ? {room:'infested-workshop', origin:[585/32,445/32]}
    : {room:'breached-loading-bay', origin:[555/32,575/32]};
  const studio={view:'gameplay',webpQuality:1,span,focus,rim:[4,3,-4]};
  const lit={...deck,roomLighting:true,view:'gameplay',cameraDirection:overhead,webpQuality:1};
  for (const [width,height] of [[1440,810],[480,270]]) {
    const shot=(name,settings,subjects)=>{
      shots[`${family}-${name}-${width}`]={width,height,...settings,subjects};
    };
    shot('base-studio',{...studio,cameraDirection:front,transparent:true},[enemy(family,false,'idle')]);
    shot('elite-studio',{...studio,cameraDirection:crawler ? front : rear,transparent:true},[enemy(family,true,'idle')]);
    if (crawler) {
      shot('base-carapace',{...studio,cameraDirection:[.48,1.72,.93],frameSubject:true,subjectHeight:.80},
        [enemy(family,false,'idle')]);
      shot('base-cool-deck',{...lit,room:'breached-loading-bay',origin:[555/32,575/32],
        span:1.75,focus:[0,.30,0]},[enemy(family,false,'walk')]);
      shot('base-oral',{...studio,cameraDirection:[.57,.43,1.20],frameSubject:true,subjectHeight:.80,transparent:true},
        [enemy(family,false,'windup',0,0,1.13,.58)]);
    } else {
      shot('elite-vials',{...studio,cameraDirection:[.78,.53,1.10],frameSubject:true,subjectHeight:.83},
        [enemy(family,true,'idle')]);
      for (const [rank,elite] of [['base',false],['elite',true]]) {
        shot(rank+'-throat',{...studio,cameraDirection:[.63,.32,1.28],frameSubject:true,subjectHeight:.78,transparent:true},
          [enemy(family,elite,'idle')]);
      }
    }
    const attack=crawler ? 'attack' : 'spit';
    const actionCenter=crawler ? [-.65,-.015,.95] : [.06,.43,.09];
    for (const [rank,elite] of [['base',false],['elite',true]]) {
      shot(rank+'-move',{...studio,cameraDirection:crawler ? overhead : rear},
        [enemy(family,elite,'walk')]);
      shot(rank+'-attack',{...studio,cameraDirection:crawler ? [.72,.72,1.30] : front,
        span:crawler ? (elite ? 1.83 : 1.48) : (elite ? 2.16 : 1.58),
        focus:!crawler && elite ? [.06,.54,.09] : actionCenter},
        [enemy(family,elite,attack,0,0,1.13,crawler ? .42 : .79)]);
    }
    const march=crawler ? [
      enemy(family,true,'walk',-1.18,.15,1.15),
      enemy(family,false,'walk',-.13,-.85,1.31),
      enemy(family,false,'walk',1.96,.79,1.05),
      enemy(family,true,'attack',1.18,-1.23,1.30,.40),
      enemy(family,false,'windup',-.67,.98,1.46,.41),
    ]:[
      enemy(family,true,'spit',-1.40,.33,.84,.82),
      enemy(family,false,'walk',-.20,-.94,1.14),
      enemy(family,false,'spit',1.33,.16,2.31,.65),
      enemy(family,true,'walk',.36,.98,1.38),
    ];
    shot('lit-pack',{...lit,span:crawler ? 3.46 : 3.82,focus:[0,.48,crawler ? .26 : .43]},march);
  }
}
process.stdout.write(JSON.stringify(shots,null,2)+'\n');
