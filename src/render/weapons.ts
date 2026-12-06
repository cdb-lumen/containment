import * as T from 'three';
import {instantiateAsset} from './assets';
import type {WeaponId} from '../game/combat/types';
export type GunModel={root:T.Group;muzzle:T.Object3D;ejection?:T.Object3D;slide:T.Group;id:WeaponId};
export const WEAPON_APPEARANCE:Record<WeaponId,{recoil:number;color:number}>={
 pistol:{recoil:.075,color:0xffdfab},rifle:{recoil:.06,color:0xffcc7f},
 shotgun:{recoil:.12,color:0xffb968},plasma:{recoil:.045,color:0x69ecff},rocket:{recoil:.10,color:0xffad59},
};
/** Shoulder-local response; no weapon impulse moves the simulated actor root. */
export const WEAPON_MOTION:Record<WeaponId,{kick:number;pitch:number;returnRate:number}>={
 pistol:{kick:.016,pitch:.070,returnRate:24},
 rifle:{kick:.010,pitch:.040,returnRate:30},
 shotgun:{kick:.038,pitch:.120,returnRate:18},
 plasma:{kick:.008,pitch:.025,returnRate:16},
 rocket:{kick:.032,pitch:.090,returnRate:14},
};
export const WEAPON_FIT:Record<WeaponId,{scale:number;aimYaw:number}>={pistol:{scale:.65146,aimYaw:-5.69},rifle:{scale:.60640,aimYaw:2.99},shotgun:{scale:.65039,aimYaw:7.62},plasma:{scale:.84341,aimYaw:2.53},rocket:{scale:.84286,aimYaw:3.70}};
/** Wrist centers against the angled foregrip, ribbed pump, plasma foregrip and forward launcher grip. */
export const SUPPORT_WRIST: Partial<Record<WeaponId, readonly [number, number, number]>> = {
 rifle: [.10,-.14,.34], shotgun: [.12,-.12,.44], plasma: [.10,-.15,.24], rocket: [.09,-.20,.27],
};
export function weaponModel(id:WeaponId):GunModel{
 const asset=instantiateAsset(id),root=new T.Group(),slide=new T.Group();root.name=`weapon-${id}`;root.add(slide);slide.add(asset.root);asset.root.scale.multiplyScalar(WEAPON_FIT[id].scale);
 // HERO14: weapons keep their authored grey-metal atlas instead of the actor family tone.
 asset.root.traverse(o=>{if(o instanceof T.Mesh)for(const m of Array.isArray(objectMaterials(o.material))?objectMaterials(o.material):[o.material])m.userData.k10Original=true;});
 const muzzle=asset.root.getObjectByName('muzzle');if(!muzzle)throw new Error(`Missing muzzle socket: ${id}`);
 const ejection=asset.root.getObjectByName('ejection')??undefined;
 return{root,slide,muzzle,ejection,id};
}
/** Tapered ballistic/ordnance dart along +Z with dark rear jacket and bright nose vertex colors. */
export function createProjectileGeometry():T.BufferGeometry{
 const segments=8;
 const rings:readonly (readonly [number,number,number,number,number])[]=[
  [-1.0,.50,.24,.22,.20],
  [-.65,.92,.36,.33,.30],
  [.05,1.0,.62,.58,.54],
  [.48,.78,.94,.92,.90],
 ];
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 for(const [z,radius,r,g,b] of rings){
  for(let s=0;s<segments;s++){
   const angle=(s/segments)*Math.PI*2;
   positions.push(Math.cos(angle)*radius,Math.sin(angle)*radius,z);
   colors.push(r,g,b);
  }
 }
 const tailIndex=rings.length*segments,noseIndex=tailIndex+1;
 positions.push(0,0,-1.0,0,0,1.0);
 colors.push(.22,.20,.18,1,1,1);
 for(let r=0;r<rings.length-1;r++){
  const base=r*segments,nextBase=(r+1)*segments;
  for(let s=0;s<segments;s++){
   const n=(s+1)%segments;
   indices.push(base+s,base+n,nextBase+s,base+n,nextBase+n,nextBase+s);
  }
 }
 const lastBase=(rings.length-1)*segments;
 for(let s=0;s<segments;s++){
  const n=(s+1)%segments;
  indices.push(tailIndex,n,s,lastBase+s,lastBase+n,noseIndex);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 return geometry;
}
function objectMaterials(material:T.Material|T.Material[]):T.Material[]{return Array.isArray(material)?material:[material];}
