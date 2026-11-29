import type {DoorPracticalMount} from './DoorPracticalMounts';
import type {Point, RoomTemplate} from '../../game/roguelike/types';
import {canOccupyExpedition,createRoomTemplateGeometry} from '../../game/world/expeditionGeometry';

type Mark = Readonly<{x:number;z:number}>;
type Candidate = Mark & Readonly<{yaw:number;wall:boolean}>;

const deckStep=64;
const supportedRadius=108;
const washReach=6.2;
const distanceSquared=(a:Mark,b:Mark)=>(a.x-b.x)**2+(a.z-b.z)**2;
const hullPoints=(room:RoomTemplate):readonly Point[]=>room.boundary??[
  {x:0,y:0},{x:room.width,y:0},{x:room.width,y:room.height},{x:0,y:room.height},
];

export function deckGuidePracticals(room:RoomTemplate, alreadyLit:readonly Mark[], doors:readonly DoorPracticalMount[]): readonly (Candidate & {reach:number})[]{
  const geometry=createRoomTemplateGeometry(room,room.id);
  const fits=(x:number,z:number,radius=12)=>canOccupyExpedition(geometry,{x,y:z},radius);
  const candidates:Candidate[]=[];
  const hull=hullPoints(room);
  const addEdge=(a:Point,b:Point)=>{
    const dx=b.x-a.x,dz=b.y-a.y,length=Math.hypot(dx,dz);
    if(length<42)return;
    const count=Math.max(1,Math.ceil(length/128));
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,x=a.x+t*dx,z=a.y+t*dz;
      const nx=-dz/length,nz=dx/length;
      const side=[1,-1].find(sign=>fits(x+sign*nx*32,z+sign*nz*32));
      if(side===undefined)continue;
      const mark={x:x+side*nx*3,z:z+side*nz*3,yaw:-Math.atan2(dz,dx),wall:true};
      candidates.push(mark);
    }
  };
  for(let i=0;i<hull.length;i++)addEdge(hull[i],hull[(i+1)%hull.length]);
  // Raised architectural solids also carry lamps on the faces looking into
  // the deck. Freestanding lane marks remain completely flush.
  for(const rect of [...room.obstacles,...room.incidentObstacles??[]]){
    const {x,y,width,height}=rect;
    if(width<64||height<44)continue;
    const corners=[{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}];
    for(let i=0;i<corners.length;i++)addEdge(corners[i],corners[(i+1)%corners.length]);
  }

  const selected:(Candidate & {reach:number})[]=[];
  for(const door of doors){
    for(const side of [-1,1]){
      const z=(door.z+side*(door.width*.5+.42))*32;
      const x=(door.x+door.inward*2.5)*32;
      if(fits(x-14,z,8)&&fits(x+14,z,8)){
        selected.push({x,z,yaw:0,wall:false,reach:3.5});
      }
    }
  }

  let uncovered:Mark[]=[];
  for(let z=deckStep/2;z<room.height;z+=deckStep)for(let x=deckStep/2;x<room.width;x+=deckStep){
    const point={x,z};
    if(!fits(x,z)||alreadyLit.some(source=>distanceSquared(source,point)<82**2))continue;
    uncovered.push(point);
    // Try the side of the sampling lane first. Keeping the fixtures off
    // its centre leaves the walkable route visually continuous.
    const lane=[x+20,x-20,x].find(mark=>fits(mark,z-16)&&fits(mark,z+16));
    if(lane!==undefined)candidates.push({x:lane,z,yaw:Math.PI/2,wall:false});
  }
  uncovered=uncovered.filter(point=>selected.every(mark=>distanceSquared(mark,point)>=62**2));
  while(uncovered.length){
    let winner:Candidate|undefined;
    let score=0;
    for(const candidate of candidates){
      const coverage=uncovered.reduce((count,point)=>count+
        Number(distanceSquared(point,candidate)<supportedRadius**2),0);
      const weighted=coverage*(candidate.wall?1.26:1);
      if(weighted>score){winner=candidate;score=weighted;}
    }
    if(!winner)break;
    const chosen=winner;
    selected.push({...chosen,reach:washReach});
    uncovered=uncovered.filter(point=>distanceSquared(point,chosen)>=supportedRadius**2);
  }
  return selected;
}
