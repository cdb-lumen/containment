/** Native Spitter-only studio and room views for the third V5 art pass. MIT. */
const shots = {};
const enemy=(elite,pose='idle', {x=0,z=0,aim=1.13,frame=.79}={})=>
  ({kind:'enemy',family:'spitter',elite,pose,x,z,aim,frame,settleFrames:88});
const front=[1.34,.83,.68], muzzle=[.77,.57,1.10];
const close={view:'gameplay',webpQuality:1,span:2.08,focus:[0,.48,0],
  frameSubject:true,subjectHeight:.76,cameraDirection:front};
const room={room:'infested-workshop',origin:[585/32,445/32],roomLighting:true,
  view:'gameplay',webpQuality:1,cameraDirection:[.26,1.8,1.04],span:3.72,focus:[0,.46,.17]};

for(const [width,height] of [[1440,810],[480,270]]){
  const shot=(name,settings,subjects)=>{
    shots[`spitter-${name}-${width}`]={width,height,...settings,subjects};
  };
  shot('base-studio',close,[enemy(false)]);
  shot('elite-idle',{...close,cameraDirection:muzzle},[enemy(true)]);
  shot('elite-spit',{...close,cameraDirection:front,subjectHeight:.75},[enemy(true,'spit')]);
  shot('elite-spit-load',{...close,cameraDirection:muzzle},[enemy(true,'spit',{frame:.40})]);
  shot('base-move',close,[enemy(false,'walk')]);
  shot('elite-reservoir',{...close,cameraDirection:[-1.10,.91,-1.34]},[enemy(true)]);
  shot('elite-shoulders',{...close,cameraDirection:[.12,2.4,.74]},[enemy(true)]);
  shot('lit-pack',room,[
    enemy(false,'spit',{x:-1.43,z:-.05,aim:.82,frame:.64}),
    enemy(true,'spit',{x:.15,z:.62,aim:1.16,frame:.79}),
    enemy(false,'spit',{x:1.67,z:.37,aim:2.11,frame:.87}),
  ]);
}
process.stdout.write(JSON.stringify(shots,null,2)+'\n');
