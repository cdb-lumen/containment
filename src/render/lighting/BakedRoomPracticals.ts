import {Color, DataTexture, Group, LinearFilter, MeshBasicMaterial, RGBAFormat, Vector4} from 'three';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';
import type {ShipPlan} from '../../game/roguelike/shipArchitecturePlan';
import {doorPracticalMounts} from './DoorPracticalMounts';
import type {Point, RoomTemplate} from '../../game/roguelike/types';
import {IncidentPieces} from '../world/Inc13StoryIncidents';
import {arenaKeySource} from './ArenaKey';
import {deckGuidePracticals} from './DeckGuidePracticals';
import {applyInteriorCutaway} from '../world/OriginalInteriorCutaways';
import {installedKitPracticals,type KitPlacement} from './KitPracticalMounts';

const size=128;
type Practical={x:number;y:number;z:number;color:number;reach:number;gain:number;guide?:boolean};
type PracticalBake={map:DataTexture;bounds:Vector4};
export const roomPracticalMap={value:null as DataTexture|null};
export const roomPracticalBounds={value:new Vector4()};

export function publishBakedRoomPracticals(world:Group):void{
  const bake=world.getObjectByName('inc13-baked-room-practicals')?.userData.practicalBake as PracticalBake|undefined;
  roomPracticalMap.value=bake?.map??null;
  if(bake)roomPracticalBounds.value.copy(bake.bounds);
  else roomPracticalBounds.value.set(0,0,0,0);
}

function bakePracticalWash(room:RoomTemplate,lamps:Practical[]):PracticalBake{
  const bytes=new Uint8Array(size*size*2*4);
  const sources=lamps.map(lamp=>({...lamp,tint:new Color(lamp.color).multiplyScalar(lamp.gain)}));
  for(let level=0;level<2;level++){
    const surfaceHeight=level*1.05;
    for(let row=0;row<size;row++)for(let column=0;column<size;column++){
      const x=(column+.5)*room.width/size,z=(row+.5)*room.height/size;
      let r=0,g=0,b=0,guideR=0,guideG=0,guideB=0,guideWeight=0;
      for(const lamp of sources){
        const dx=(lamp.x-x)/32,dz=(lamp.z-z)/32,dy=lamp.y/32-surfaceHeight;
        const radius2=dx*dx+dy*dy+dz*dz;
        const skirt=1-radius2/(lamp.reach*lamp.reach);
        if(skirt<=0)continue;
        if(lamp.guide){
          const contribution=skirt*skirt*(level===0?.65:.21);
          guideWeight=Math.max(guideWeight,lamp.gain*contribution);
          guideR=Math.max(guideR,lamp.tint.r*contribution);
          guideG=Math.max(guideG,lamp.tint.g*contribution);
          guideB=Math.max(guideB,lamp.tint.b*contribution);
        }else{
          const facing=level===0?.35+.65*Math.max(0,dy)/Math.sqrt(Math.max(.01,radius2)):.67;
          const weight=skirt*skirt*facing;
          r+=lamp.tint.r*weight;g+=lamp.tint.g*weight;b+=lamp.tint.b*weight;
        }
      }
      r+=guideR;g+=guideG;b+=guideB;
      const index=((level*size+row)*size+column)*4;
      bytes[index]=Math.round(Math.min(1,r)*255);
      bytes[index+1]=Math.round(Math.min(1,g)*255);
      bytes[index+2]=Math.round(Math.min(1,b)*255);
      bytes[index+3]=Math.round(Math.min(1,guideWeight)*255);
    }
  }
  const map=new DataTexture(bytes,size,size*2,RGBAFormat);
  map.name='room-practical-wash';map.minFilter=map.magFilter=LinearFilter;map.needsUpdate=true;
  return {map,bounds:new Vector4(32/room.width,32/room.height,.5/size,1-.5/size)};
}

export function addBakedRoomPracticals(root:Group,room:RoomTemplate,world:Group):void{
  const plan=SHIP_ARCHITECTURE_PLANS[room.id as keyof typeof SHIP_ARCHITECTURE_PLANS] as ShipPlan|undefined;
  if(!plan)return;
  const pieces=new IncidentPieces(),lamps:Practical[]=[];
  function strip(x:number,y:number,z:number,length:number,yaw:number,color:number,reach:number,gain:number){
    if(y<3){
      // The original hatch is a flush floor insert. Keep this inset below
      // the crest of its rim so it never reads as a raised obstruction.
      pieces.box(x,.693,z,length,.014,4.6,color,yaw);
    }else{
      pieces.box(x,y+1.1,z,length+2,3,6,0x343b3e,yaw);
      pieces.box(x,y+2.7,z,length,1.2,4,color,yaw);
    }
    lamps.push({x,y,z,color,reach,gain});
  }
  const doors=doorPracticalMounts(world);
  for(const door of doors){
    const {x,y,z,width,inward}=door;
    const color=inward>0?0x88a69a:0xb29a76;
    // The narrow diffusers stay on the inboard shoulder of the cap,
    // clear of the centre's existing ready-state indicator.
    for(const offset of [-.23,.23]){
      pieces.box(x*32,y*32+.34,(z+offset*width)*32,
        width*.25*32,.75,2.3,color,Math.PI/2);
    }
    lamps.push({x:(x+inward*.78)*32,y:(y-.23)*32,z:z*32,color,reach:3.8,gain:.37});
  }
  const placements=(root.userData.placements??[]) as readonly KitPlacement[];
  for(const {asset,bounds:[min,max]} of placements){
    if(!asset.startsWith('scanner-portal-'))continue;
    const x=(min[0]+max[0])*16,z=(min[2]+max[2])*16;
    const y=max[1]*32,color=0x82a8a0;
    // The rebuilt lintel runs north-south. Seat the two diffusers on
    // its cap at the same stations as the existing reader indicators.
    for(const offset of [-57,57]){
      pieces.box(x-4,y+.35,z+offset,25,.8,2.8,color,Math.PI/2);
    }
    lamps.push({x:x-14,y:y-7.5,z,color,reach:3.7,gain:.32});
  }
  const mount=(point:Point,height:number,length:number,yaw:number,color:number,reach:number,gain:number)=>
    strip(point.x,height,point.y,length,yaw,color,reach,gain);
  switch(room.id){
    case 'manual-control-chamber': {
      // The centre authorization bank sits in the shallow booth blocker.
      const console=room.obstacles.find(rect=>rect.width>rect.height*3&&
        plan.arena.x>=rect.x&&plan.arena.x<=rect.x+rect.width&&
        rect.y<plan.arena.y&&plan.arena.y-rect.y<240);
      if(console)mount({x:console.x+console.width*.39,y:console.y+console.height*.84},
        45,21,0,0xa3d6c1,3.35,.55);
      break;
    }
    case 'coolant-plant': {
      const pump=room.incidentObstacles?.at(-1);
      if(pump)mount({x:pump.x+pump.width*.79,y:pump.y+pump.height*.5},47,23,0,0xa8d7d9,2.5,.42);
      break;
    }
    case 'swarm-junction':
      for(const [index,breach] of room.breaches.entries()){
        const yaw=[0,-.88,-.48,Math.PI*.84][index]??0;
        // The torn hatch's outflow covers its centre. Mount the inset on
        // the upstream lip, clear of the painted runoff at every rotation.
        const inset={x:breach.x-11*Math.sin(yaw),y:breach.y-11*Math.cos(yaw)};
        mount(inset,2.5,20,yaw,0xc48ca5,1.75,.67);
      }
      break;
    case 'shielding-gate': {
      const rail=room.incidentObstacles?.find(rect=>rect.width>rect.height*3);
      if(rail)mount({x:rail.x+rail.width*.52,y:rail.y+6},25,rail.width*.60,0,0x9e9dd0,2.5,.42);
      break;
    }
  }
  const key=arenaKeySource(room.id);
  if(key){
    const occupied=[...lamps.filter(source=>source.reach>=2.4),{x:key.x*32,z:key.z*32}];
    const washColor=room.id==='manual-control-chamber'?0xb0b7b0:
      new Color(0xaeb9b8).lerp(new Color(key.color),.19).getHex();
    const dimLane=['manual-control-chamber','swarm-junction','transmission-chamber','infested-workshop','containment-annulus'].includes(room.id);
    const gain=dimLane?.93:room.id==='coolant-plant'?.72:.83;
    for(const guide of deckGuidePracticals(room,occupied,doors)){
      const {x,z,yaw,wall,reach}=guide;
      const y=wall?20:14;
      // Mount physical sconce housings ONLY along walls/doors/obstacles; never scatter
      // loose unlit 3D floor boxes in the middle of walkable corridors.
      if(wall){
        pieces.box(x,y,z,24,3.2,3.8,0x273336,yaw);
        for(const side of [-1,1]){
          const along=side*5.5;
          pieces.box(x+along*Math.cos(yaw),y+1.8,z-along*Math.sin(yaw),
            8.5,.8,2.2,0x8aa39f,yaw);
        }
      }
      lamps.push({x,y:wall?y:12,z,color:washColor,reach,gain,guide:true});
    }
  }
  for(const {x,y,z,length,yaw=0,color,reach,gain} of installedKitPracticals(room.id,placements)){
    // These low-profile lenses reuse the kit's support and the shared
    // practical draw. The lower deck wash can also reach the shaft well.
    pieces.box(x,y+.6,z,length,1.6,3,color,yaw);
    lamps.push({x,y,z,color,reach,gain});
  }
  if(!lamps.length)return;
  const bake=bakePracticalWash(room,lamps);
  if(!pieces.parts.length){
    const holder=new Group();holder.name='inc13-baked-room-practicals';
    holder.userData.practicalBake=bake;
    root.add(holder);
    return;
  }
  const material=new MeshBasicMaterial({vertexColors:true});
  applyInteriorCutaway(material,{defaultPlinth:.08});
  const mesh=pieces.finish(root,'baked-room-practicals',0,0,material,true);
  mesh.castShadow=false;
  mesh.receiveShadow=false;
  mesh.userData.practicalBake=bake;
  material.addEventListener('dispose',()=>bake.map.dispose());
}
