import {Color, DataTexture, LinearFilter, MeshBasicMaterial, RGBAFormat, Vector4, type Group} from 'three';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';
import type {ShipPlan} from '../../game/roguelike/shipArchitecturePlan';
import {shipInteriorFurnishings} from '../../game/roguelike/shipInteriorFurnishings';
import type {Point, RoomTemplate} from '../../game/roguelike/types';
import {IncidentPieces} from '../world/Inc13StoryIncidents';
import {arenaKeySource} from './ArenaKey';
import {deckGuidePracticals} from './DeckGuidePracticals';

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

export function addBakedRoomPracticals(root:Group,room:RoomTemplate):void{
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
  const furnishing=shipInteriorFurnishings(room);
  const hullFixtures=furnishing.flatMap(item=>item.colliders);
  for(const [index,{from,to}] of plan.bays.entries()){
    // Only hull-facing vestibules have a door across the bay segment.
    if(from.x!==to.x || (from.x!==0&&from.x!==room.width))continue;
    const side=from.x===0?-1:1;
    const depth=(from.y+to.y)/2;
    const blocker=hullFixtures.find(rect=>
      (side<0?rect.x<2:rect.x+rect.width>room.width-2)&&rect.y<=depth&&rect.y+rect.height>=depth);
    const inset=blocker?(side<0?blocker.x+blocker.width:room.width-blocker.x):4;
    strip(from.x-side*(inset+1),72,depth,Math.min(65,(to.y-from.y)*.45),Math.PI/2,
      index===0?0x72ad94:0xb08959,3.4,.32);
  }
  for(const aperture of plan.apertures??[]){
    if(aperture.kind!=='door')continue;
    const {from,to}=aperture,dx=to.x-from.x,dz=to.y-from.y;
    strip((from.x+to.x)/2,69,(from.y+to.y)/2,Math.min(54,Math.hypot(dx,dz)*.68),
      -Math.atan2(dz,dx),0x89a39e,3.4,.28);
  }
  // Some rooms use authored scanner or security portals instead of an
  // aperture record. Read the same location and transform as their mesh.
  for(const portal of furnishing){
    if(portal.source!=='portal'||lamps.some(lamp=>Math.hypot(lamp.x-portal.x,lamp.z-portal.z)<42))continue;
    strip(portal.x,71*portal.scale[1],portal.z,38,portal.angle+Math.PI/2,0x80ab9f,3.1,.27);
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
    for(const guide of deckGuidePracticals(room,occupied)){
      const {x,z,yaw,wall,reach}=guide;
      const y=wall?17:.598;
      pieces.box(x,y,z,wall?32:27,wall?4:.095,wall?5:6,0x303e3f,yaw);
      for(const side of [-1,1]){
        const along=side*(wall?7:6);
        pieces.box(x+along*Math.cos(yaw),y+(wall?2.15:.064),z-along*Math.sin(yaw),
          wall?12:10,wall?1:.025,wall?3:2.6,0x859b98,yaw);
      }
      lamps.push({x,y,z,color:washColor,reach,gain,guide:true});
    }
  }
  if(!lamps.length)return;
  const material=new MeshBasicMaterial({vertexColors:true});
  const mesh=pieces.finish(root,'baked-room-practicals',0,0,material,true);
  mesh.castShadow=false;
  mesh.receiveShadow=false;
  const bake=bakePracticalWash(room,lamps);
  mesh.userData.practicalBake=bake;
  material.addEventListener('dispose',()=>bake.map.dispose());
}
