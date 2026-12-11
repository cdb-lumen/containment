// Cinematic shot book: rig portraits, title plates and ending. One owner per book; entries here win over studio-plan.mjs.
// Every image is a render from the engine (see artifacts/nextgen/aaa-art/briefs/INGAME.md); nothing is painted afterwards.
import {RIG} from '../presets.mjs';

const WEAPON={breacher:'shotgun',cryo:'rifle',pyro:'rocket',arc:'plasma'};
/** One cold teal rim, identical on all four portraits. */
/** Key colour: the rig accent lifted 30 % toward white, so the white armour keeps its value. */
const keyColor=rig=>{const c=RIG[rig],m=v=>Math.round(v+(255-v)*.3);return (m(c>>16&255)<<16)|(m(c>>8&255)<<8)|m(c&255);};
const TEAL_RIM={color:0x5fd6e6,intensity:9,from:[2.6,2.7,-3.4],to:[0,1.15,0],angle:24,penumbra:.8,decay:0};

/** Rig portrait: the game's marine in its rig and weapon, transparent, figure filling the square. */
function portrait(rig,{aim,pitch=0,eye,target=[0,1.05,0],fov=30,key={},fit={},clip=false,settle}){
  return {
    width:640,height:640,span:2.4,transparent:true,format:'png',
    subjects:[{kind:'marine',rig,weapon:WEAPON[rig],pose:'idle',aim,aimPitch:pitch,portraitClip:clip,settle,shadow:0}],
    cine:{
      ss:2,postBloom:false,environment:.45,ink:'full',contactShadow:false,
      camera:{fov,eye,target},
      fitSubject:{height:fit.height??1.08,width:fit.width??.9,center:fit.center??[.5,.6]},
      lights:{
        key:{kind:'spot',color:keyColor(rig),intensity:5.5,from:[-1.6,4.2,3.6],to:[0,1.1,0],angle:28,penumbra:.85,decay:0,shadow:true,shadowIntensity:.5,...key},
        rim:[TEAL_RIM],
        fill:{sky:0x7f9fb0,ground:0x2a3036,intensity:.6},
        // A soft camera-side fill keeps the dark undersuit and far limbs off black.
        accents:[{color:0x9fb8c8,intensity:3,at:[.6,1.3,3.4],distance:8,decay:.5}],
      },
    },
  };
}

export const PORTRAITS={
  // Become the breach: shotgun shouldered across the chest, leaning in, seen from a low firing-side three-quarter.
  breacher:{aim:.9,eye:[.2,.85,4.6],target:[0,1.2,0],fit:{height:1.38,center:[.5,.71]}},
  // Still, shatter, survive: the mirror side at eye level, rifle levelled a touch low.
  cryo:{aim:2.15,pitch:-.12,eye:[-.2,1.3,4.6],target:[0,1.2,0],fit:{height:1.38,center:[.5,.71]}},
  // Leave nothing standing: launcher on the shoulder, muzzle swung toward the lens from below.
  pyro:{aim:1.3,eye:[.35,.75,4.6],target:[0,1.25,0],fit:{height:1.3,center:[.5,.67]}},
  // Command the current: long plasma profile across the frame from a high three-quarter.
  arc:{aim:.6,pitch:.08,eye:[-.3,1.8,4.6],target:[0,1.15,0],fit:{height:1.38,width:.96,center:[.5,.71]}},
};

// Key art uses one camera for both the still and each depth plane.
const PLATES=['background','midground','hero','foreground','fog'];
const piece=(pack,name,x,z,aim=0,scale=1)=>({kind:'room-piece',pack,name,x,z,aim,scale,shadow:0});
const CHECKPOINT='p11-room41-crew-checkpoint';
const TEAL=0x75d9df;
export const TITLE={
  width:2560,height:1440,span:4,transparent:false,format:'png',explicit:true,
  room:'crew-checkpoint',origin:[668/32,440/32],
  subjects:[
    {kind:'marine',rig:'breacher',weapon:'shotgun',pose:'idle',aim:2.27,aimPitch:-.11,x:4.57,z:-.26,scale:1.04,shadow:0,layer:'hero'},
    {kind:'enemy',family:'brute',pose:'attack',frame:.55,aim:.38,x:.10,z:-.02,shadow:0,layer:'midground'},
    {kind:'enemy',family:'crawler',pose:'walk',aim:.18,x:2.31,z:.60,scale:.78,shadow:0,layer:'midground'},
    {kind:'enemy',family:'crawler',pose:'windup',frame:.68,aim:-.36,x:1.83,z:-.66,scale:.86,shadow:0,layer:'midground'},
    // The lane continues through two further scanner portals behind the lunge.
    piece('security','security-scanner-gate',-4.1,-.48,1.46,1.06),
    piece(CHECKPOINT,'scanner-portal-0',-8.5,-.88,-.08,1.12),
    piece('p11-room41-transmission-chamber','transmitter-drawers',-10.3,1.23,.84,.96),
    {kind:'prop',kit:'industrial',name:'Prop_Crate_Large',x:5.1,z:2.28,aim:.22,scale:.60,tint:0x27343c,shadow:0,layer:'foreground'},
  ],
  cine:{
    ss:2,litFogMatte:true,environment:.3,roomBeauty:{exposure:1.09,emissiveGain:.30,studioReflection:.061,ink:.46},
    camera:{fov:27,eye:[8.12,1.49,1.28],target:[0,1.26,.24]},
    lights:{room:'hide',
      key:{kind:'spot',color:0xffe6c6,intensity:4.0,from:[6.5,3.8,-2.1],to:[4.62,1.35,-.36],angle:27,penumbra:.88,decay:0,shadow:true},
      rim:[{color:TEAL,intensity:9.2,from:[1.1,2.5,-2.6],to:[4.62,1.22,-.36],angle:30},
        {color:TEAL,intensity:5,from:[-4.1,3.8,-.4],to:[1,.8,-.25],angle:24},
        {color:0xf2aca0,intensity:2.2,from:[3.8,2.6,.2],to:[.2,1,-.25],angle:24}],
      fill:{sky:0x9ebdc8,ground:0x29373b,intensity:.18},
      accents:[{at:[-3,1.4,.4],color:TEAL,intensity:19,distance:7},{at:[-8,2,.4],color:TEAL,intensity:26,distance:9}]},
    set:{background:0x10232a,haze:{near:7,far:24,color:0x203e46},
      workLamp:{at:[-3.1,2.4,.15],yaw:1.48,width:1.82,color:0x79becb},
      deck:{color:0x12212a,seam:.40,roughness:.72,metalness:.27,tile:1.7,y:.032,plates:'geometry',register:'architecture'},
      backdrop:{kind:'bulkhead',distance:.8,yaw:1.42,width:7.6,height:4.8,offset:[2.6,0,5.37],
        color:0x2d3b46,glow:0x385459,glowIntensity:.20,ribs:3},
      vapor:[{at:[1.6,-.3,.14],width:4.8,height:1.45,lean:.34,yaw:1.38,color:0x52828a,opacity:.36,layer:'fog'},
        {at:[1.86,-.18,-.78],width:3.3,height:.79,lean:-.28,yaw:1.38,color:0x799a9b,opacity:.30,layer:'fog'}],
      shafts:[{at:[-1.6,2.60,.22],width:2.5,height:2.9,color:TEAL,opacity:.42,yaw:80,tilt:-17}],
      veils:[{at:[1.95,-.22,.05],width:3.8,height:.86,color:0x467c84,opacity:.39,edge:.34,yaw:79,layer:'fog'}]},
  },
};

const FIRE=0xff843b;
const burnPositions=[[-3.8,-5.7],[-2.9,-6.2],[-2,-6.8]];
export const ENDING={
  width:1920,height:1080,span:4,transparent:false,format:'png',explicit:true,origin:[-300,-300],
  subjects:[
    {kind:'marine',rig:'breacher',weapon:'pistol',pose:'idle',aim:-1.69,aimPitch:-.60,reload:.6,x:-.55,y:1.04,z:.05,shadow:0},
    piece('p11-control','uplink-tracking-dish',1.35,-2,-.28,1.04),
    {...piece('security','security-console',-.83,-.89,.12,.87),y:1.04},
    ...[-4.4,-1.23,1.94,5.11].flatMap(x=>[
      piece('p11-clinical-security','passenger-sleeper-carrier',x,2.43,-.08,.42),
      {...piece('p11-room41-passenger-vault','passenger-block-0',x,2.43,-.08,.49),y:1.34,emissiveGain:5.8}]),

    piece(CHECKPOINT,'scanner-portal-0',-3.10,-6.00,1.57,.83),
    piece('p11-room41-breached-loading-bay','peeled-hull',-4.1,-7.3,-.2,.43),
    piece('industrial','pipe-manifold',4.55,-3.95,.1,.78),
    piece('p11-room41-transmission-chamber','transmitter-drawers',.75,-4.02,-.1,.72),
  ],
  effect:{ability:'napalm-charge',rig:'pyro',slot:'power',phase:'ready',element:'pyro',angle:0,targetX:-96,targetY:-192},
  boonEffects:burnPositions.map(([x,z])=>({type:'boon',boon:'burn',x:x*32,y:z*32,radius:20})),effectFrames:12,
  flames:[[-3.97,.24,-6.8,1.55,.61,-.3],[-3.65,.32,-6.2,2.36,.74,.34],[-3.25,.25,-6.4,1.58,.64,.27],
    [-2.90,.32,-6.65,2.14,.78,-.31],[-2.43,.30,-6.47,1.62,.62,.22],[-2.02,.24,-6.55,1.07,.59,.16]]
    .map(([x,y,z,height,width,lean])=>({x,y,z,height,width,lean})),
  cine:{
    ss:2,environment:.3,roomBeauty:{exposure:1.10,emissiveGain:.70,studioReflection:.062,ink:.47},
    camera:{fov:34,eye:[-2.35,4.57,8.35],target:[.18,2.15,-.8]},
    lights:{
      key:{kind:'spot',color:0xace2e5,intensity:4.0,from:[1.2,6.6,2.1],to:[1.2,2,-1.9],angle:28,penumbra:.84,decay:0,shadow:true},
      rim:[{color:FIRE,intensity:6.5,from:[-3.2,2.4,-5.8],to:[-.55,2.35,.05],angle:23,distance:8.1},
        {color:0x72cfdf,intensity:5.4,from:[3.1,4.6,-4.6],to:[.7,2.0,-.1],angle:27,distance:7.6}],
      fill:{sky:0x8cb5c1,ground:0x233440,intensity:.22},
      accents:[{color:FIRE,intensity:28,at:[-3.2,1.54,-5.35],distance:8},{color:TEAL,intensity:4,at:[-.60,2.2,-.8],distance:2}]},
    set:{background:0x10232b,haze:{near:10,far:26,color:0x182e36},
      bench:{width:3.85,depth:2.85,top:1.04,trim:0x456b70},
      deck:{color:0x182b32,roughness:.65,metalness:.28,tile:1.6,plates:'geometry',register:'architecture'},
      backdrop:{kind:'bulkhead',distance:4.65,width:28.8,height:5.8,color:0x2b414a,glow:0x6da1a1,glowIntensity:.38,ribs:9,pipes:false,door:0,openDoor:true,doorWidth:3.2,offset:[-3.1,0,0]},
      signal:{from:[1.35,3.97,-2],to:[1.35,11,-2],radius:.032,color:0x9feefb},
      vapor:[{at:[-2.85,.75,-6.2],width:3,height:3.6,lean:.17,yaw:0,color:0x4c4947,opacity:.53}]},
  },
};

export default function applyKeyBook(plan){
  for(const [rig,spec] of Object.entries(PORTRAITS))plan['portrait-'+rig]=portrait(rig,spec);
  plan['key-title']=TITLE;
  for(const layer of PLATES)plan['key-title-'+layer]={...TITLE,cine:{...TITLE.cine,plate:layer}};
  plan['key-ending']=ENDING;
}
