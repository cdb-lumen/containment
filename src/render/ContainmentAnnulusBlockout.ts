import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {Point,RoomTemplate} from '../game/roguelike/types';
import {act4Architecture} from './Act4Architecture';
import {industrialBoxGeometry,industrialCylinderGeometry} from './world/IndustrialFormKit';

type Plan=Pick<RoomTemplate,'width'|'height'|'boundary'|'voids'|'obstacles'>;
/** Room18 ceramic shielding and flush annular circulation finishes.
 * Game coordinates use 32 units per renderer unit. All equipment stays inside
 * the solid core. The low near-side jacket preserves the stage2 silhouette. */
export function containmentAnnulusBlockout(t:Plan):T.Group{
 const root=new T.Group();root.name='authored-containment-annulus';root.userData.decorativeCoreScale=.78;
 root.userData.stage='model-iteration';
 root.userData.assemblies=['sealed-core','segmented-jacket','radial-feet','inspection-plugs','passenger-vitals','authorization-state'];
 const finish=(name:string,color:number,roughness=.78,metalness=.2)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness});m.name=name;m.userData.actorMaterial=true;return m;};
 const deck=finish('annulus-deck',0x3d4b51),ceramic=finish('annulus-ceramic',0xb8bab0,.9,.03),metal=finish('annulus-bands',0x66777b,.43,.65),dark=finish('annulus-sealed',0x273237),amber=finish('annulus-unarmed-service',0xb49852),vitals=finish('annulus-living-vitals',0x80aca0);
 const circulation=finish('annulus-circulation',0x354247,.92,.06),ceramicShade=finish('annulus-ceramic-shadow',0x737f82,.92,.03);
 // Broad ceramic courses stay flat and dry; no high-frequency glaze pattern
 // competes with the ink contours as the camera moves.
 const boundary=t.boundary!,core=t.voids![0];
 const center={x:(Math.min(...core.map(p=>p.x))+Math.max(...core.map(p=>p.x)))/2,y:(Math.min(...core.map(p=>p.y))+Math.max(...core.map(p=>p.y)))/2};
 const offset={x:center.x-600,y:center.y-440};let sourceCore=false;
 root.userData.coreCenter=center;root.userData.coreOffset=offset;
 const parts=new Map<T.Material,T.BufferGeometry[]>();
 const add=(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0,angle=0)=>{
  g.rotateY(angle);g.translate(x,y,z);
  // Contract only the raised decorative core assembly inside the unchanged
  // sealed footprint. Deck, circulation and low foundation retain authored bounds.
  g.computeBoundingBox();const b=g.boundingBox!;
  if(b.min.y>.30&&b.min.x>11&&b.max.x<26.5&&b.min.z>6&&b.max.z<21.5){
   g.translate(-600/32,0,-440/32);g.scale(.78,1,.78);g.translate(600/32,0,440/32);
  }
  if(sourceCore)g.translate(offset.x/32,0,offset.y/32);
  const flat=g.index?g.toNonIndexed():g;if(flat!==g)g.dispose();
  const list=parts.get(m)??[];list.push(flat);parts.set(m,list);
 };
 const box=(m:T.Material,x:number,z:number,w:number,d:number,bottom:number,height:number,angle=0)=>add(industrialBoxGeometry(w/32,height/32,d/32,height<1?0:undefined),m,x/32,(bottom+height/2)/32,z/32,angle);
 const path=(p:readonly Point[])=>p.map(q=>new T.Vector2(q.x/32,-q.y/32));
 const slab=(outline:readonly Point[],bottom:number,height:number,m:T.Material,holes:readonly (readonly Point[])[]=[])=>{
  const shape=new T.Shape(path(outline));for(const h of holes)shape.holes.push(new T.Path(path(h)));
  // Broad ceramic housings carry the bevel. Thin seal courses and recessed
  // graphite backing stay planar rather than multiplying invisible edge work.
  const r=(m===ceramic||m===ceramicShade)&&bottom>=11?Math.min(.05,height/32*.16):0;
  const g=new T.ExtrudeGeometry(shape,{depth:height/32-2*r,bevelEnabled:r>0,bevelSize:r,bevelThickness:r,bevelOffset:-r,bevelSegments:1,steps:1});g.rotateX(-Math.PI/2);add(g,m,0,bottom/32+r,0);
 };
 slab(boundary,-14,14,deck,t.voids);slab(core,-14,25,dark);
 // The walkable ring is a broad, flush finish, not a raised catwalk.
 const expandedCore=(amount:number)=>core.map(p=>({x:p.x+Math.sign(p.x-center.x)*amount,y:p.y+Math.sign(p.y-center.y)*amount}));
 slab(expandedCore(24),0,.2,dark,[core]);
 slab(expandedCore(124),0,.25,dark,[expandedCore(24)]);
 slab(expandedCore(120),.25,.2,circulation,[expandedCore(28)]);
 sourceCore=true;
 // Sparse expansion joints cross the finish; no arrows or hazard countdown ring.
 for(const x of [470,730])for(const z of [268-74,612+74])box(deck,x,z,2,90,.45,.12);
 for(const x of [306,894])for(const z of [355,525])box(deck,x,z,90,2,.45,.12);
 // The elliptical jacket has three overlapping courses on a continuous backing.
 const sector=(inner:number,outer:number,start:number,end:number)=>{
  const points:Point[]=[];
  for(let j=0;j<=8;j++){const a=start+(end-start)*j/8;points.push({x:600+Math.cos(a)*outer,y:440+Math.sin(a)*outer*157/170});}
  for(let j=8;j>=0;j--){const a=start+(end-start)*j/8;points.push({x:600+Math.cos(a)*inner,y:440+Math.sin(a)*inner*157/170});}
  return points;
 };
 const lid=industrialCylinderGeometry(160/32,18/32);lid.scale(1,1,148/160);add(lid,dark,600/32,20/32,440/32);
 // Broad closed roof tiles replace the featureless blockout disk. Dark joints
 // reveal the sealed backing, never an emissive core or a hole through the lid.
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8;
  slab(sector(57,153,a+.012,a+Math.PI/8-.012),29,i%4===0?5:3,i%4===0?ceramicShade:ceramic);
 }
 // Four broad service panels divide the large closed roof without extra
 // material families. Slots are physical dark inlays, not emissive floor marks.
 for(const a of [Math.PI/4,Math.PI*3/4,Math.PI*5/4,Math.PI*7/4]){
  const x=600+Math.cos(a)*108,z=440+Math.sin(a)*99;
  for(const offset of [-10,0,10])box(dark,x-Math.sin(a)*offset,z+Math.cos(a)*offset,30,3,32.1,.3,-a);
  box(amber,x+Math.cos(a)*23,z+Math.sin(a)*23,7,28,32.1,.3,-a);
 }
 // Paired roof fasteners and segmented seal traces stay on sealed ceramic.
 for(let i=0;i<16;i++){
  const a=(i+.5)*Math.PI/8,top=i%4===0?34:32;
  for(const radius of [70,139]){
   const bolt=new T.CylinderGeometry(1.3/32,1.3/32,.8/32,10);add(bolt,metal,(600+Math.cos(a)*radius)/32,(top+.5)/32,(440+Math.sin(a)*radius*157/170)/32);
  }
 }
 const hatch=industrialCylinderGeometry(60/32,7/32);add(hatch,metal,600/32,31.5/32,440/32);
 const hatchFace=industrialCylinderGeometry(49/32,2/32);add(hatchFace,ceramicShade,600/32,36/32,440/32);
 for(const x of [579,621])box(dark,x,440,6,46,37,1);
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8,start=a-Math.PI/16,end=a+Math.PI/16,near=Math.sin(a)>0;
  const courseHeight=near?9:13,step=near?10:14,top=near?40:52;
  slab(sector(155,177,start,end),11,top-11,dark);
  for(let row=0;row<3;row++){
   // Each upper course overhangs the one below by two game units.
   slab(sector(159,180+row*2,start+.013,end-.013),11+row*step,courseHeight,row===1?ceramicShade:ceramic);
  }
  slab(sector(154,186,start+.006,end-.006),top,2,metal);
  slab(sector(155,184,start,end),11,3,metal);
  // Broad shoes sit ON the plinth. Paired tapered webs transfer jacket load
  // to each shoe, leaving a readable dark channel between them.
  const x=600+Math.cos(a)*204,z=440+Math.sin(a)*174;
  box(metal,x,z,44,30,11,6,-a);
  for(const offset of [-8,8]){
   const shape=new T.Shape([new T.Vector2(-22/32,17/32),new T.Vector2(19/32,17/32),new T.Vector2(9/32,24/32),new T.Vector2(-22/32,(near?38:48)/32)]);
   const r=.018,web=new T.ExtrudeGeometry(shape,{depth:5/32-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelOffset:-r,bevelSegments:1,steps:1});
   web.translate(0,0,(offset-2.5)/32+r);add(web,metal,x/32,0,z/32,-a);
  }
  box(ceramicShade,x+Math.cos(a)*12,z+Math.sin(a)*12,12,26,17,5,-a);
 }
 // Flanged inspection cartridges: a sealed recessed throat, raised collar,
 // and two retaining saddles. No new interaction or opening into the core.
 for(const z of [258,622]){
  box(dark,600,z,58,30,11,13);
  box(metal,600,z-12,58,6,24,7);box(metal,600,z+12,58,6,24,7);
  box(metal,574,z,6,18,24,7);box(metal,626,z,6,18,24,7);
  box(ceramicShade,600,z,40,16,24,3);
  for(const x of [583,617])box(metal,x,z,5,26,27,7);
 }
 // Roof lifting saddles interrupt the regular tile fan without uncovering it.
 for(let i=0;i<8;i++){
  const a=(i+.5)*Math.PI/4,x=600+Math.cos(a)*133,z=440+Math.sin(a)*123;
  box(dark,x,z,32,16,32,4,-a);
  for(const side of [-6,6])box(metal,x-Math.sin(a)*side,z+Math.cos(a)*side,30,4,36,5,-a);
  box(metal,x,z,7,16,39,3,-a);
 }
 // East status rail carries separate recessed instruments in protective frames.
 box(metal,815,440,24,254,11,8);
 for(const [z,mat] of [[350,vitals],[490,amber]] as const){
  box(dark,803,z,66,76,19,9);box(mat,803,z,58,58,28,3);
  for(const x of [773,833])box(metal,x,z,6,76,25,14);
  for(const dz of [-35,35])box(metal,803,z+dz,66,6,25,14);
  // Lower heat-exchanger fins and a conduit elbow remain on the solid rail.
  for(const dz of [-10,0,10])box(ceramicShade,815,z+49+dz,24,4,19,8);
  box(dark,782,z,8,46,31,4);
 }
 const sourceSigns=[{text:'PASSENGERS ALIVE',x:810,z:350,h:31,width:48,depth:30},{text:'NOT ARMED',x:810,z:490,h:31,width:48,depth:30}];
 root.userData.localSigns=sourceSigns.map(sign=>({...sign,x:center.x+(sign.x-600)*.78,z:center.y+(sign.z-440)*.78,h:sign.h+.1,width:sign.width*.78,depth:sign.depth*.78}));
 if(typeof document!=='undefined')for(const sign of sourceSigns){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=240;const ctx=canvas.getContext('2d');if(!ctx)continue;
  ctx.fillStyle='#172126';ctx.fillRect(0,0,512,240);ctx.fillStyle='#dce1cf';ctx.font='bold 58px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const words=sign.text==='PASSENGERS ALIVE'?['PASSENGERS','ALIVE']:['NOT ARMED','MANUAL ONLY'];for(let i=0;i<words.length;i++)ctx.fillText(words[i],256,75+i*95,490);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
  const material=new T.MeshBasicMaterial({map:texture});material.userData.actorMaterial=true;
  material.addEventListener('dispose',()=>texture.dispose());
  const g=new T.PlaneGeometry(sign.width/32,sign.depth/32);g.rotateX(-Math.PI/2);add(g,material,sign.x/32,(sign.h+.1)/32,sign.z/32);
 }
 sourceCore=false;
 // Low perimeter wall cassettes sit against the existing envelope. Rear wall
 // panels are taller; the camera-facing edge stays at the blockout curb height.
 for(let i=0;i<boundary.length;i++){
  const a=boundary[i],b=boundary[(i+1)%boundary.length],dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz),angle=-Math.atan2(dz,dx);
  const x=(a.x+b.x)/2-dz/len*4,z=(a.y+b.y)/2+dx/len*4;
  box(metal,x,z,len-8,8,0,8,angle);
  const count=Math.max(1,Math.floor(len/140)),height=(a.y+b.y)/2<200?22:8;
  for(let j=0;j<count;j++){
   const f=(j+.5)/count,px=a.x+dx*f-dz/len*10,pz=a.y+dz*f+dx/len*10;
   box(dark,px,pz,len/count-10,12,0,height,angle);
   box(ceramicShade,px,pz,len/count-18,10,0,height-3,angle);
   box(metal,px,pz,len/count-10,12,height-3,3,angle);
  }
 }
 // Shielding/service housings use exact live reservations and waist-height
 // cutaways; their continuous bodies join the hull, not the sealed core.
 const bays=act4Architecture('containment-annulus',t,{shell:ceramicShade,recess:dark,edge:metal});if(bays)root.add(bays);
 for(const [material,list] of parts){const g=mergeGeometries(list,false)!;list.forEach(p=>p.dispose());g.computeBoundingBox();g.computeBoundingSphere();const mesh=new T.Mesh(g,material);mesh.userData.bakedEnvironment=true;mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);}
 return root;
}
