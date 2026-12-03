import type {RoomCutawayTargets} from './RoomCutawayTargets';
import * as T from 'three';

type Body = {x:number; y:number; radius:number};
type Actor = Body & {id:number};
type Model = {height:number; root?:T.Object3D};
export type InteriorCutawayPart = {colors:T.BufferAttribute; start:number; end:number};
export type InteriorCutaway = {bounds:T.Box3; parts:InteriorCutawayPart[]; floorCover?:boolean; actorsOnly?:boolean; indices?:{attribute:T.BufferAttribute;start:number;end:number}; hidden:boolean};
type State = {pieces:InteriorCutaway[]; point:T.Vector3; viewProjection:T.Matrix4; actors:Float64Array; box:Float64Array};
const states = new WeakMap<T.Object3D,State>();

/** Room-owned vertex ranges share the ordinary opaque material batches. */
export function registerOriginalInteriorCutaways(root:T.Object3D,pieces:InteriorCutaway[]):void {
  if(states.has(root)){states.get(root)!.pieces.push(...pieces);return;}
  if(pieces.length)states.set(root,{pieces,point:new T.Vector3(),viewProjection:new T.Matrix4(),actors:new Float64Array(1025*6),box:new Float64Array(4)});
}

/** Register independently bounded parts from a merged opaque assembly. */
export function registerInteriorPartCutaways(root:T.Object3D,mesh:T.Mesh):void {
  const ranges=mesh.geometry.userData.cutawayRanges as {bounds:T.Box3;start:number;end:number}[]|undefined;
  const attribute=mesh.geometry.index;
  if(!ranges||!attribute)return;
  mesh.updateWorldMatrix(true,false);
  registerOriginalInteriorCutaways(root,ranges.filter(range=>range.bounds.max.y>.03).map(({bounds,start,end})=>({
    bounds:bounds.clone().applyMatrix4(mesh.matrixWorld),parts:[],indices:{attribute,start,end},hidden:false,
  })));
}

function projectBox(minX:number,maxX:number,minY:number,maxY:number,minZ:number,maxZ:number,
  viewProjection:T.Matrix4,point:T.Vector3,out:Float64Array,offset:number):void {
  const m=viewProjection.elements;
  // In an orthographic view each screen coordinate is affine. The extrema
  // of the box are its projected centre plus or minus its projected extent.
  if(m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1){
    const x=(minX+maxX)*.5,y=(minY+maxY)*.5,z=(minZ+maxZ)*.5;
    const hx=(maxX-minX)*.5,hy=(maxY-minY)*.5,hz=(maxZ-minZ)*.5;
    const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13];
    const ex=Math.abs(m[0])*hx+Math.abs(m[4])*hy+Math.abs(m[8])*hz;
    const ey=Math.abs(m[1])*hx+Math.abs(m[5])*hy+Math.abs(m[9])*hz;
    out[offset]=cx-ex;out[offset+1]=cy-ey;out[offset+2]=cx+ex;out[offset+3]=cy+ey;
    return;
  }
  out[offset]=out[offset+1]=Infinity;out[offset+2]=out[offset+3]=-Infinity;
  for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
    point.set(x?maxX:minX,y?maxY:minY,z?maxZ:minZ).applyMatrix4(viewProjection);
    out[offset]=Math.min(out[offset],point.x);out[offset+1]=Math.min(out[offset+1],point.y);
    out[offset+2]=Math.max(out[offset+2],point.x);out[offset+3]=Math.max(out[offset+3],point.y);
  }
}

const bodyViewProjection = new T.Matrix4();
export function projectBody(body:Body,height:number,camera:T.Camera,point:T.Vector3,out:Float64Array,offset:number,
  viewProjection = bodyViewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)):void {
  projectBox((body.x-body.radius)/32,(body.x+body.radius)/32,0,height,
    (body.y-body.radius)/32,(body.y+body.radius)/32,viewProjection,point,out,offset);
  const m=camera.matrixWorld.elements;
  out[offset+5]=(body.x*m[8]+body.y*m[10])/32;
  out[offset+4]=out[offset+5]-body.radius*Math.hypot(m[8],m[10])/32;
}

/** Remove an overhead assembly locally when it crosses a full actor silhouette.
 * Alpha testing cuts solid metal away; it never turns machinery translucent. */
export function updateOriginalInteriorCutaways(root:T.Object3D|undefined,camera:T.Camera,
  marine:Body,marineHeight:number,enemies:readonly Actor[],models:ReadonlyMap<number,Model>,targets?:RoomCutawayTargets):void {
  if(!root)return;
  const state=states.get(root);if(!state)return;
  const {point,viewProjection,actors,box}=state;
  viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  projectBody(marine,marineHeight,camera,point,actors,0,viewProjection);let bodies=1;
  for(const enemy of enemies){
    const model=models.get(enemy.id);if(model?.root?.visible===false)continue;
    if(bodies===1025)break;
    projectBody(enemy,model?.height??4.7,camera,point,actors,bodies++*6,viewProjection);
  }
  const actorCount=bodies;
  for(let i=0;targets&&i<targets.count&&bodies<1025;i++)
    projectBody(targets.bodies[i],.6,camera,point,actors,bodies++*6,viewProjection);
  for(const piece of state.pieces){
    const b=piece.bounds;
    projectBox(b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z,viewProjection,point,box,0);
    const m=camera.matrixWorld.elements;
    const front=(m[8]>=0?b.max.x:b.min.x)*m[8]+(m[10]>=0?b.max.z:b.min.z)*m[10];
    const targetCount=piece.actorsOnly?actorCount:bodies;
    let hidden=false;
    for(let i=0;!hidden&&i<targetCount;i++){
      const n=i*6;
      // A body touching the front bevel of solid floor cover remains in front.
      // Ground warnings and overhead fixtures still use their full rear extent.
      const depth=piece.floorCover&&i<actorCount?actors[n+5]:actors[n+4];
      hidden=depth<=front&&actors[n]<=box[2]+.015&&actors[n+2]>=box[0]-.015&&actors[n+1]<=box[3]+.015&&actors[n+3]>=box[1]-.015;
    }
    if(hidden===piece.hidden)continue;
    piece.hidden=hidden;
    if(piece.indices){
      const {attribute,start,end}=piece.indices;
      for(let i=start;i<end;i++)attribute.setX(i,hidden?start:i);
      attribute.addUpdateRange(start,end-start);attribute.needsUpdate=true;
    }
    for(const part of piece.parts){
      for(let n=part.start;n<part.end;n++)part.colors.setW(n,hidden?0:1);
      part.colors.needsUpdate=true;
    }
  }
}
