import {captureDoorPracticalMounts} from '../lighting/DoorPracticalMounts';
import {addRoom41Doors} from './Room41Doors';
import {addRoom40Workstation} from './Room40Workstations';
import {addRoom40Cover} from './Room40Cover';
import {addRoom40Doors, ROOM40_IDS} from './Room40Doors';
import type {RoomCutawayTargets} from './RoomCutawayTargets';
import * as T from 'three';
import type {CombatViewport} from '../camera/HudCombatFraming';
import {addMountedIngress} from './MountedIngress';
import {addWarningRepeaters,prepareWarningVertexColors,updateWarningRepeaterVisibility,WARNING_REPEATER_ROOMS} from './WarningRepeaters';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SHIP_ARCHITECTURE_LAYOUTS} from '../../game/roguelike/shipArchitectureLayouts';
import type {RoomTemplate} from '../../game/roguelike/types';
import type {ShipEnvironment} from '../ShipEnvironments';
import {COMMUNAL_ATRIUM_BLOCKOUT} from '../../game/roguelike/authoredRoomTopologies';
import {passengerObservationTexture,serviceCartridge,serviceHousingGeometry} from './EquipmentDetail';
import {industrialBoxGeometry} from './IndustrialFormKit';
import {membraneGeometry} from './OrganicGrowth';
import {addConstructionLanguage} from './ConstructionLanguage';
import {deckMarkingSupported} from './DeckMarkings';

const UNIT=32;
const ROOM_IDEAS:Readonly<Record<string,string>>={
 'awakening-bay':'emergency-wake-manifold','passenger-vault':'occupied-life-support-chain',
 'residential-gallery':'packed-arrival-belongings','communal-atrium':'last-living-garden',
 'crew-checkpoint':'spent-defense-line','armory':'secured-issue-inventory',
 'freight-hold':'colony-supply-manifests','breached-loading-bay':'boarding-scar-veins',
 'relay-racks':'live-relay-buses','transmission-chamber':'uplink-reflector',
 'diagnostic-gallery':'independent-warning-wall','safety-interlock-station':'locked-safety-record',
 'coolant-plant':'pressure-instrument-chain','service-shaft-landing':'isolated-local-power',
 'infested-workshop':'living-machine-seams','swarm-junction':'brood-nursery',
 'shielding-gate':'violet-shield-emitters','containment-annulus':'shielding-test-points',
 'manual-control-chamber':'single-manual-console','overload-floor':'terminal-alarm-sequence',
 'reactor-vault':'queen-nest-foundation',
};
const MOOD_ACCENT:Record<ShipEnvironment,number>={cryogenics:0x9fe8ff,habitation:0xe5ad70,security:0xff7354,cargo:0xddad61,communications:0x71dac4,engineering:0xffc260,maintenance:0x7fcdb9,infested:0x9dff5a,containment:0xb79cff,reactor:0xffad61};

const DISPLAY_TEXT:Readonly<Record<string,readonly string[]>>={
 'diagnostic-gallery':['INDEPENDENT DIAGNOSTIC','OCCUPIED CRYO DECKS','PURGE IS FATAL'],
 'safety-interlock-station':['LOCAL SAFETY RECORD','RESCUE IMPOSSIBLE','RECORD LOCKED'],
 'manual-control-chamber':['MANUAL AUTHORIZATION','PASSENGERS ALIVE','PURGE IS FATAL'],
 'service-shaft-landing':['LOCAL ACCESS ONLY','UPLINK LOST','LOWER DECK SERVICE'],
};

/** Original 5x7 instrument lettering; no font, DOM canvas or external image dependency. */
function instrumentTexture(lines:readonly string[]):T.DataTexture {
 const glyphs:Record<string,string>={
  A:'01110/10001/10001/11111/10001/10001/10001',B:'11110/10001/10001/11110/10001/10001/11110',C:'01111/10000/10000/10000/10000/10000/01111',
  D:'11110/10001/10001/10001/10001/10001/11110',E:'11111/10000/10000/11110/10000/10000/11111',F:'11111/10000/10000/11110/10000/10000/10000',
  G:'01111/10000/10000/10111/10001/10001/01110',H:'10001/10001/10001/11111/10001/10001/10001',I:'11111/00100/00100/00100/00100/00100/11111',
  J:'00111/00010/00010/00010/10010/10010/01100',K:'10001/10010/10100/11000/10100/10010/10001',L:'10000/10000/10000/10000/10000/10000/11111',
  M:'10001/11011/10101/10101/10001/10001/10001',N:'10001/11001/10101/10011/10001/10001/10001',O:'01110/10001/10001/10001/10001/10001/01110',
  P:'11110/10001/10001/11110/10000/10000/10000',Q:'01110/10001/10001/10001/10101/10010/01101',R:'11110/10001/10001/11110/10100/10010/10001',
  S:'01111/10000/10000/01110/00001/00001/11110',T:'11111/00100/00100/00100/00100/00100/00100',U:'10001/10001/10001/10001/10001/10001/01110',
  V:'10001/10001/10001/10001/10001/01010/00100',W:'10001/10001/10001/10101/10101/10101/01010',X:'10001/10001/01010/00100/01010/10001/10001',
  Y:'10001/10001/01010/00100/00100/00100/00100',Z:'11111/00001/00010/00100/01000/10000/11111',
 };
 const width=512,height=128,pixels=new Uint8Array(width*height*4);
 const pixel=(x:number,y:number,r:number,g:number,b:number)=>{const i=((height-1-y)*width+x)*4;pixels[i]=r;pixels[i+1]=g;pixels[i+2]=b;pixels[i+3]=255;};
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixel(x,y,16+(y%8===0?3:0),23,27);
 for(let line=0;line<lines.length;line++){
  const text=lines[line],scale=3,startX=24,startY=12+line*37;
  for(let char=0;char<text.length;char++){
   const rows=glyphs[text[char]]?.split('/');if(!rows)continue;
   for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(rows[y][x]==='1')for(let sy=0;sy<scale;sy++)for(let sx=0;sx<scale;sx++){
    const px=startX+char*6*scale+x*scale+sx,py=startY+y*scale+sy;if(px<width&&py<height)pixel(px,py,line===2?255:202,line===2?178:228,line===2?105:229);
   }
  }
 }
 const texture=new T.DataTexture(pixels,width,height);texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}

function randomSource(seed:number,text:string){
  for(let i=0;i<text.length;i++)seed=Math.imul(seed^text.charCodeAt(i),16777619);
  return()=>{seed=(seed+0x6d2b79f5)>>>0;let t=Math.imul(seed^(seed>>>15),1|seed);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};
}

function insideSolid(x:number,z:number,polygon:readonly {x:number;y:number}[]):boolean {
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}

/** Authored solids are polygons. Only fully-contained roof tiles may carry raised detail. */
export function equipmentReservations(template:RoomTemplate,templateId:string):Array<{x:number;y:number;width:number;height:number}> {
  const reservations=[...template.obstacles];
  if(templateId==='passenger-vault'||templateId==='awakening-bay')return reservations;
  const polygons=templateId==='communal-atrium'?COMMUNAL_ATRIUM_BLOCKOUT.filter(f=>f.kind==='table').map(f=>f.footprint):template.voids??[];
  for(const polygon of polygons){
    const left=Math.min(...polygon.map(p=>p.x)),right=Math.max(...polygon.map(p=>p.x));
    const near=Math.min(...polygon.map(p=>p.y)),far=Math.max(...polygon.map(p=>p.y));
    const width=Math.min(48,(right-left)*.65),height=Math.min(42,(far-near)*.65);
    if(Math.min(width,height)<26)continue;
    let count=0;
    for(const fz of [.26,.74,.5])for(const fx of [.26,.74,.5]){
      if(count===2)break;
      const x=left+(right-left)*fx,y=near+(far-near)*fz;
      if(![-1,0,1].every(sx=>[-1,0,1].every(sz=>insideSolid(x+sx*width*.5,y+sz*height*.5,polygon))))continue;
      reservations.push({x:x-width*.5,y:y-height*.5,width,height});count++;
    }
  }
  return reservations;
}

/** Deterministic, material-merged fittings. Raised detail is supported by existing solids. */
export function addWorldDressing(world:T.Group,template:RoomTemplate,environment:ShipEnvironment,templateId:string,seed=1729,kitReplacement=false):T.Group {
  const root=new T.Group();root.name='g2-world-dressing';
  const overheadWarning=Object.hasOwn(SHIP_ARCHITECTURE_LAYOUTS,templateId)&&WARNING_REPEATER_ROOMS.has(templateId);
  root.userData.seed=seed;root.userData.signature=templateId;root.userData.visualIdea=ROOM_IDEAS[templateId]??'retained-ship-utility';
  const make=(name:string,color:number,metalness:number,roughness:number,emissive=0,intensity=0)=>{
    const m=new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:intensity});
    m.name=`g2-dressing-${name}`;m.userData.actorMaterial=true;return m;
  };
  const steel=make('steel',0x596771,.68,.43),dark=make('graphite',0x15212a,.5,.65),paint=make('enamel',environment==='habitation'?0xa18c70:0x8d9e9d,.15,.78);
  const resin=make('resin',0x364334,.05,.82),signal=make('signal',MOOD_ACCENT[environment],.12,.36,MOOD_ACCENT[environment],.65);
  const vein=make('vein',0x547b3a,.08,.48,environment==='infested'?0x9dff5a:0x6b9a52,environment==='infested'?.62:.18);
  if(environment==='infested'){resin.color.setHex(0x3b2c35);vein.color.setHex(0x677158);vein.emissive.setHex(0x8fb86a);vein.emissiveIntensity=.16;}
  if(templateId==='reactor-vault'){resin.color.setHex(0x49323f);vein.color.setHex(0x70536c);vein.emissive.setHex(0x70536c);vein.emissiveIntensity=.12;}
  const display=make('display',0xd8e5df,.05,.52,MOOD_ACCENT[environment],.65),text=DISPLAY_TEXT[templateId];
  if(text){const texture=instrumentTexture(text);display.map=display.emissiveMap=texture;display.addEventListener('dispose',()=>texture.dispose());root.userData.displayText=[...text];}
  if(templateId==='passenger-vault'){
    const texture=passengerObservationTexture();display.map=display.emissiveMap=texture;
    display.color.setHex(0xd9eef2);display.emissiveIntensity=.24;display.metalness=.22;display.roughness=.23;
    display.addEventListener('dispose',()=>texture.dispose());root.userData.occupiedWindows=16;
  }
  const materials=[steel,dark,paint,resin,signal,vein,display],buckets=new Map<T.Material,T.BufferGeometry[]>();
  const random=randomSource(seed,templateId),matrix=new T.Matrix4(),quat=new T.Quaternion(),axis=new T.Vector3(0,1,0);
  const add=(geometry:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,sx=1,sy=1,sz=1,rotation=0)=>{
    matrix.compose(new T.Vector3(x,y,z),quat.setFromAxisAngle(axis,rotation),new T.Vector3(sx,sy,sz));
    geometry.applyMatrix4(matrix);const list=buckets.get(m)??[];list.push(geometry.index?geometry.toNonIndexed():geometry);if(geometry.index)geometry.dispose();buckets.set(m,list);
  };
  // Tiny inlays stay planar; the silhouette-bearing housings share real bevels.
  const box=(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,rotation=0)=>add(Math.min(w,h,d)>.045?industrialBoxGeometry(w,h,d):new T.BoxGeometry(w,h,d),m,x,y,z,1,1,1,rotation);
  const sphere=(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>add(new T.SphereGeometry(1,12,8),m,x,y,z,w,h,d);
  const pipe=(m:T.Material,a:T.Vector3,b:T.Vector3,r:number)=>{
    const g=new T.CylinderGeometry(r,r,a.distanceTo(b),10,1);g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(axis,b.clone().sub(a).normalize())));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);const list=buckets.get(m)??[];list.push(g.toNonIndexed());g.dispose();buckets.set(m,list);
  };
  const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  // Query the actual renderer's roof so fittings cannot float over lower kit pieces.
  world.updateWorldMatrix(true,true);const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
  let fittings=0;const leakPositions:Array<{x:number;z:number}>=[],leakOrigins:Array<{x:number;y:number;z:number}>=[];
  const reservations=equipmentReservations(template,templateId);
  const signatureIndex=reservations.reduce((best,r,index)=>r.y<reservations[best].y?index:best,0);
  for(const [index,r] of reservations.entries()){
    if(index>=12)break;
    const left=r.x/UNIT,right=(r.x+r.width)/UNIT,near=r.y/UNIT,far=(r.y+r.height)/UNIT,w=right-left,d=far-near;
    if(Math.min(w,d)<.8)continue;
    const cx=(left+right)/2,cz=(near+far)/2;
    // Architecture helpers already own these mounted mechanisms. Preserve the
    // signature screens below without repeating loose generic roof cartridges.
    const looseFittings=Object.hasOwn(SHIP_ARCHITECTURE_LAYOUTS,templateId)||kitReplacement?0:environment==='communications'||environment==='maintenance'||environment==='cargo'||environment==='infested'?0:Math.min(6,Math.ceil(w*d/9));
    for(let n=0;n<looseFittings;n++){
      const margin=Math.min(.52,w*.35,d*.35),x=left+margin+random()*Math.max(0,w-2*margin),z=near+margin+random()*Math.max(0,d-2*margin);
      ray.set(point(x,20,z),down);const hit=ray.intersectObject(world,true).find(h=>h.point.y>.15&&(templateId!=='armory'||h.point.y<1.5));if(!hit)continue;
      const y=hit.point.y+.015,angle=environment==='habitation'||environment==='infested'?random()*Math.PI:w>d?Math.PI/2:0,span=Math.min(.34,w*.12,d*.12);
      if(environment==='habitation'){
        // Luggage, a folded blanket and a worn personal data slate form a lived-in cluster.
        box(paint,x,y+.07,z,span*1.5,.14,span,angle);box(dark,x,y+.146,z,span*1.35,.012,span*.84,angle);
        for(const side of [-1,1])box(steel,x+side*span*.37,y+.156,z,span*.055,.015,span*.82,angle);
        box(resin,x+span*.27,y+.182,z+span*.1,span*.63,.055,span*.62,angle+.12);
        box(dark,x-span*.16,y+.177,z-span*.1,span*.36,.025,span*.49,angle-.18);
        box(signal,x-span*.16,y+.192,z-span*.1,span*.23,.005,span*.32,angle-.18);
      }else if(environment==='security'){
        for(let c=0;c<4;c++)pipe(steel,point(x-span/2+c*.09,y+.035,z),point(x-span/2+c*.09,y+.035,z+.13),.025);
        box(paint,x,y+.02,z-.12,span*1.4,.04,.18,angle);
      }else if(environment==='infested'){
        for(let egg=0;egg<3;egg++)sphere(egg===1?vein:resin,x+(egg-1)*span*.45,y+.17,z+(egg%2)*span*.35,span*.48,.2,span*.45);
        pipe(resin,point(x-span,y,z),point(x+span,y+.02,z),.06);
      }else{
        serviceCartridge({box,pipe,housing:(m,x,y,z,w,h,d,angle)=>add(serviceHousingGeometry(w,h,d),m,x,y,z,1,1,1,angle)},{steel,dark,paint,signal},x,y,z,span,angle,n+index);
      }
      fittings++;
    }
    if(environment==='maintenance'&&leakPositions.length<3){
      // A cut union and residue explain each wet patch. Drips stay inside the solid's reservation.
      const x=left+.15,z=near+d*.58;ray.set(point(x,20,z),down);
      const hit=ray.intersectObject(world,true).find(h=>h.point.y>.2);
      if(hit){const y=hit.point.y;
        pipe(steel,point(x+.24,y+.08,z),point(x,y+.08,z),.055);
        pipe(resin,point(x,y+.02,z),point(x,.035,z),.018);
        box(vein,x,.022,z,.12,.015,.34);leakPositions.push({x:left-.16,z});leakOrigins.push({x,y:y+.02,z});
      }
    }
    // Fine trim, label pads and cable looms belong to equipment roofs, not routes.
    ray.set(point(cx,20,cz),down);let centerHit=ray.intersectObject(world,true).find(h=>h.point.y>.2),highest=centerHit?.point.y??0;
    if(index===signatureIndex){
      for(const fx of [.2,.5,.8])for(const fz of [.2,.5,.8]){
        ray.set(point(left+w*fx,20,near+d*fz),down);const hit=ray.intersectObject(world,true).find(h=>h.point.y>.2);
        if(hit){highest=Math.max(highest,hit.point.y);if(!centerHit)centerHit=hit;}
      }
    }
    if(templateId==='reactor-vault'&&centerHit){
      // Nesting consumes the existing load-bearing machinery. Four distinct
      // infestations retain the same collision footprints and material bins.
      const direction=index%2?1:-1,top=highest+.015,bulge=.32+(index%3)*.14;
      const px=cx+direction*w*.13,pz=cz+(index<2?-.12:.15)*d;
      sphere(resin,px,top+bulge*.63,pz,Math.min(.95,w*.25),bulge,Math.min(.7,d*.26));
      if(index!==1)sphere(resin,cx-direction*w*.22,top+.17,cz+d*.13,Math.min(.48,w*.13),.24,Math.min(.44,d*.17));
      for(let branch=0;branch<2+(index%2);branch++){
        const dz=(branch-1)*d*.18,endX=cx+direction*w*.44;
        const path=[point(px,top+.12,pz),point(cx+direction*w*.28,top+.09,cz+dz),point(endX,top-.05,cz+dz),point(endX,.12,cz+dz+d*.08)];
        add(membraneGeometry(path,.11+branch*.025,.045,undefined,14),branch===0?vein:resin,0,0,0);
      }
      root.userData.consumedArchitecture=(root.userData.consumedArchitecture??0)+1;
    }
    if(!kitReplacement&&environment!=='infested'&&centerHit&&(index<4||index===signatureIndex)){
      const top=centerHit.point.y+.018,sw=Math.min(w*.46,1.6),sd=Math.min(d*.22,.48);
      box(dark,cx,top+.025,cz,sw,.05,sd);
      for(let tick=0;tick<7;tick++)box(tick===0?signal:paint,cx-sw*.4+tick*sw*.12,top+.055,cz,sw*.055,.008,sd*(tick%3===0?.6:.3));
      if(environment==='maintenance'||environment==='engineering'){
        const radius=Math.min(.21,w*.1,d*.1);const dial=new T.TorusGeometry(radius,.025,6,24);dial.rotateX(-Math.PI/2);add(dial,steel,cx,top+.12,cz);
        box(signal,cx,top+.09,cz,radius*1.5,.015,radius*1.5);box(dark,cx,top+.13,cz,.026,.01,radius*1.3,.8);
      }
      if(!overheadWarning&&index===signatureIndex&&(templateId==='diagnostic-gallery'||templateId==='safety-interlock-station'||templateId==='manual-control-chamber'||templateId==='service-shaft-landing')){
        const width=Math.min(w*.72,3.6),panelHeight=Math.min(width/4,d*.62),displayY=highest+.72;
        const tilt=-Math.atan2(26,19),c=Math.cos(tilt),s=Math.sin(tilt);
        // Bring the entire reading surface forward of overhead service runs;
        // reserve its projected shell depth so no part leaves the solid roof.
        const displayZ=Math.min(near+d*.90,far-panelHeight*.5*Math.abs(s)-.12*Math.abs(c)-.03);
        const panelPoint=(x:number,y:number,z:number)=>point(cx+x,displayY+c*y-s*z,displayZ+s*y+c*z);
        for(const side of [-1,1]){
          const px=cx+side*width*.38;ray.set(point(px,20,displayZ),down);const support=ray.intersectObject(world,true).find(h=>h.point.y>0)?.point.y??.02;
          pipe(steel,point(px,support,displayZ-.12),point(px,displayY-.08,displayZ-.12),.045);
        }
        add(industrialBoxGeometry(width,panelHeight,.12).rotateX(tilt),dark,cx,displayY,displayZ);
        const screen=panelPoint(0,0,.067);
        add(new T.PlaneGeometry(width*.9,panelHeight*.80).rotateX(tilt),display,screen.x,screen.y,screen.z);
        for(const side of [-1,1]){
          const edge=panelPoint(side*width*.474,0,.055);
          add(industrialBoxGeometry(width*.025,panelHeight*.92,.035).rotateX(tilt),steel,edge.x,edge.y,edge.z);
        }
        root.userData.storyDisplay={center:screen.toArray(),corners:[[-.45,-.4],[.45,-.4],[.45,.4],[-.45,.4]].map(([x,y])=>panelPoint(x*width,y*panelHeight,.067).toArray()),normal:[0,-s,c]};
        // The manual authorization retains one concentrated console light.
        root.userData.lightFixtures=[{x:cx,y:displayY+.28,z:displayZ,color:MOOD_ACCENT[environment],nativeColor:true}];
      }
      if(templateId==='transmission-chamber'&&index===signatureIndex){
        const dishY=highest+.08,radius=Math.min(1.6,Math.min(w,d)*.3),profile=[new T.Vector2(0,0),new T.Vector2(radius*.3,.05),new T.Vector2(radius*.65,.18),new T.Vector2(radius,.44)];
        pipe(steel,point(cx,centerHit.point.y,cz),point(cx,dishY+.1,cz),.14);add(new T.LatheGeometry(profile.reverse(),40),paint,cx,dishY,cz);
        const rim=new T.TorusGeometry(radius,.035,8,48);rim.rotateX(Math.PI/2);add(rim,signal,cx,dishY+.44,cz);
        pipe(steel,point(cx,dishY,cz),point(cx,dishY+.7,cz),.045);sphere(signal,cx,dishY+.7,cz,.09,.09,.09);
        root.userData.lightFixtures=[{x:cx,y:dishY+.72,z:cz,color:0x71dac4,nativeColor:true}];
      }
    }
  }
  if(overheadWarning){
    const counts=new Map([...buckets].map(([m,list])=>[m,list.reduce((n,g)=>n+g.attributes.position.count,0)]));
    addWarningRepeaters(world,root,template,templateId,{box,pipe,add,vertexCount:m=>(buckets.get(m)??[]).reduce((n,g)=>n+g.attributes.position.count,0)},{structure:resin,screen:display,signal,case:paint,metal:steel,recess:dark});
    root.userData.warningVertexRanges=Object.fromEntries([...buckets].map(([m,list])=>[m.name,{start:counts.get(m)??0,end:list.reduce((n,g)=>n+g.attributes.position.count,0)}]));
  }
  if(templateId==='passenger-vault'){
    // Dark glazing lies below a narrow metal frame on the existing domed lids.
    // The passenger is behind frosted glass; the reservations and lids remain sealed.
    for(const [rowX,rowZ,angle]of [[420,300,0],[780,300,0],[420,580,Math.PI],[780,580,Math.PI]])for(let slot=0;slot<4;slot++){
      // P11 owns the opened north-west carrier, including all of its glazing.
      if(rowX===420&&rowZ===300)continue;
      const dx=(slot-1.5)*1.5625,localZ=.25-.22,c=Math.cos(angle),s=Math.sin(angle);
      const x=rowX/UNIT+c*dx+s*localZ,z=rowZ/UNIT-s*dx+c*localZ;
      // Authored pod banks are cut down to .91m; the former fixed 1.2m
      // windows hovered above them. Sample the actual retained lid at all
      // corners and centre, and omit any unsupported/replaced window.
      const roof:number[]=[];
      for(const sx of [-1,0,1])for(const sz of [-1,0,1]){
        ray.set(point(x+sx*.32,20,z+sz*.655),down);
        const hit=ray.intersectObject(world,true).find(h=>h.point.y>.2);
        if(hit)roof.push(hit.point.y);
      }
      if(roof.length!==9||Math.max(...roof)-Math.min(...roof)>.08)continue;
      const lift=Math.max(...roof)-1.19;
      box(dark,x,1.205+lift,z,.64,.022,1.31,angle);
      box(display,x,1.219+lift,z,.52,.009,1.17,angle);
      for(const side of [-1,1]){
        box(steel,x+side*.292,1.227+lift,z,.025,.025,1.27,angle);
        box(steel,x,1.227+lift,z+side*.625,.59,.025,.025,angle);
      }
      // Individual life-sign index lights complement the retained embossed ECG displays.
      for(let tick=0;tick<slot+1;tick++)box(signal,x+(tick-slot*.5)*.055,1.233+lift,z+.54,.023,.009,.028,angle);
    }
  }
  // Vent portals are flush gratings: enemies emerge here, but the deck stays traversable.
  const onDeck=(x:number,z:number)=>{
    const px=x*UNIT,pz=z*UNIT;
    if(px<0||pz<0||px>template.width||pz>template.height)return false;
    const inside=(polygon:readonly {x:number;y:number}[])=>{let value=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];if((a.y>pz)!==(b.y>pz)&&px<(b.x-a.x)*(pz-a.y)/(b.y-a.y)+a.x)value=!value;
    }return value;};
    return(!template.boundary||inside(template.boundary))&&!template.voids?.some(inside);
  };
  // The Brood kit replaces the old grate-root strands in these rooms.
  const replacedGrowth=['swarm-junction','infested-workshop','breached-loading-bay'].includes(templateId);
  const organic=!replacedGrowth&&(environment==='infested'||templateId==='breached-loading-bay'||templateId==='reactor-vault');
  const growth=environment==='infested'?1:organic?.65:.12;
  for(const [index,b] of template.breaches.entries()){
    if (templateId === 'swarm-junction') break; // Flush torn hatch assets replace the stock grates.
    const x=b.x/UNIT,z=b.y/UNIT;
    // The complete grate (including rails) must lie on deck, not just its
    // centre. Omit grates on openings; mounted ingress owns those breaches.
    if(![-1,0,1].every(sx=>[-1,0,1].every(sz=>deckMarkingSupported(template,x+sx*.70,z+sz*.56))))continue;
    box(dark,x,.012,z,1.28,.012,1.08);
    for(let slat=-4;slat<=4;slat++)box(steel,x+slat*.13,.020,z,.044,.004,.87);
    for(const side of [-1,1]){
      box(steel,x+side*.67,.019,z,.055,.006,1.12);
      box(signal,x+side*.59,.021,z-.42,.07,.002,.12);
    }
    if(organic){
      // Every free-standing growth vertex stays <=3cm: raised eggs only live on solid roofs.
      for(let branch=0;branch<5;branch++){
        const angle=random()*Math.PI*2,reach=(.7+random()*1.6)*growth;
        let a=point(x,.038,z);
        for(let segment=1;segment<=5;segment++){
          const t=segment/5,r=reach*t,wiggle=Math.sin(segment*1.8+branch)*.12;
          const end=point(x+Math.cos(angle)*r-Math.sin(angle)*wiggle,.038,z+Math.sin(angle)*r+Math.cos(angle)*wiggle);
          // Flat underside-supported veins remain below normal actor silhouettes.
          const delta=end.clone().sub(a),length=delta.length();if(!onDeck(a.x,a.z)||!onDeck(end.x,end.z)){a=end;continue;}box(branch%2?resin:vein,(a.x+end.x)/2,.014,(a.z+end.z)/2,length,.024,.025+growth*.018,-Math.atan2(delta.z,delta.x));a=end;
        }
      }
    }
    root.userData.breachCount=index+1;
  }
  if (ROOM40_IDS.has(templateId)) {
    const arrival = make('arrival-status', 0x347457, .1, .5, 0x438b62, .5);
    const frameColor = templateId === 'manual-control-chamber' ? 0x756b57
      : templateId === 'shielding-gate' ? 0x636881 : 0x5d7371;
    const jamb = make('door-enamel', frameColor, .22, .68, frameColor, .44);
    const warning = make('door-hazard-stripe', 0x796445, .12, .79, 0x9a7841, .26);
    materials.push(arrival, jamb, warning);
    const guidance = world.getObjectByName('exit-guidance');
    const doorBox = captureDoorPracticalMounts(world, template.width / (2 * UNIT), box, jamb);
    addRoom40Doors(template, doorBox, jamb, dark, warning, arrival, guidance instanceof T.Mesh ? guidance : undefined);
    addRoom40Cover(template, box, steel, dark);
    addRoom40Workstation(root, templateId);
  } else {
    const doorBox = captureDoorPracticalMounts(world, template.width / (2 * UNIT), box, steel);
    addRoom41Doors(template, doorBox, steel, dark, paint, signal, world.getObjectByName('exit-guidance'));
  }

  const ingressBuckets=new Set(buckets.keys());
  root.userData.mountedIngress=addMountedIngress(templateId,template,{box,vertexCount:m=>(buckets.get(m)??[]).reduce((n,g)=>n+g.attributes.position.count,0)},{steel,dark,signal});
  root.userData.ingressNewFinishes=[...buckets.keys()].filter(m=>!ingressBuckets.has(m)).map(m=>m.name);
  const previousConstructionBuckets=new Set(buckets.keys());
  // An authored form may reuse only an already-populated finish: no new room draw.
  const constructionFallback=buckets.has(steel)?steel:buckets.keys().next().value??dark;
  const retainedConstructionFinish=(material:T.Material)=>buckets.has(material)?material:constructionFallback;
  const constructionFinishes={steel:retainedConstructionFinish(steel),dark:retainedConstructionFinish(dark),paint:retainedConstructionFinish(paint),resin:retainedConstructionFinish(resin),vein:retainedConstructionFinish(vein),signal:retainedConstructionFinish(signal)};
  addConstructionLanguage(world,root,template,environment,templateId,{box,add},constructionFinishes,reservations);
  root.userData.constructionNewFinishes=[...buckets.keys()].filter(material=>!previousConstructionBuckets.has(material)).map(material=>material.name);
  root.userData.fittings=fittings;root.userData.growthIntensity=vein.emissiveIntensity;
  root.userData.leakPositions=leakPositions;
  root.userData.leakOrigins=leakOrigins;
  root.userData.pulseMaterial=vein;
  for(const [material,list] of buckets){
    // Every primitive contributes the same position/normal/uv layout.
    const g=mergeGeometries(list,false);for(const part of list)part.dispose();if(!g)throw Error('World dressing geometry mismatch');
    prepareWarningVertexColors(root,material,g);const mesh=new T.Mesh(g,material);mesh.name=material.name;mesh.userData.bakedEnvironment=true;mesh.castShadow=!material.transparent;mesh.receiveShadow=true;root.add(mesh);
  }
  for(const material of materials)if(!buckets.has(material))material.dispose();
  world.add(root);return root;
}

/** Uniform-only biological breathing; no geometry, textures or arrays allocated per frame. */
export function updateWorldDressing(world:T.Object3D,time:number,reducedMotion=false,camera?:T.Camera,marine?:{x:number;y:number;radius:number},marineHeight=2.05,enemies?:readonly {id:number;x:number;y:number;radius:number}[],models?:ReadonlyMap<number,{height:number;root?:T.Object3D}>,viewport?:CombatViewport,targets?:RoomCutawayTargets):void {
  const root=world.name==='g2-world-dressing'?world:world.getObjectByName('g2-world-dressing');if(!root)return;
  const material=root.userData.pulseMaterial as T.MeshStandardMaterial|undefined;
  updateWarningRepeaterVisibility(root,camera,marine,marineHeight,enemies,models,viewport,targets);
  if(material)material.emissiveIntensity=(root.userData.growthIntensity as number)*(reducedMotion?1:1+Math.sin(time*1.4)*.1);
}
