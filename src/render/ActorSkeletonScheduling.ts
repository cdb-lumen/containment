import * as T from 'three';
import {isAnatomicalBone} from './motion/AnatomicalFrost';

const families:Readonly<Partial<Record<string,string>>>={
 marine:'marine',dretch:'crawler',basilisk:'stalker',marauder:'spitter',dragoon:'carrier',brute:'brute',tyrant:'brute',
};

type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute;
type WeightedSlots={indices:Attribute;weights:Attribute;indexVersion:number;weightVersion:number;slots:ReadonlySet<number>};
const weightedByGeometry=new WeakMap<T.BufferGeometry,WeightedSlots>();
const version=(attribute:Attribute)=>attribute instanceof T.InterleavedBufferAttribute?attribute.data.version:attribute.version;

export function weightedSlots(geometry:T.BufferGeometry):ReadonlySet<number>|undefined {
 const indices=geometry.getAttribute('skinIndex'),weights=geometry.getAttribute('skinWeight');
 if(!indices||!weights)return;
 const indexVersion=version(indices),weightVersion=version(weights),cached=weightedByGeometry.get(geometry);
 if(cached&&cached.indices===indices&&cached.weights===weights&&cached.indexVersion===indexVersion&&cached.weightVersion===weightVersion)return cached.slots;
 const slots=new Set<number>();
 for(let i=0;i<indices.count;i++)for(let c=0;c<4;c++)if(weights.getComponent(i,c)!==0)slots.add(indices.getComponent(i,c));
 weightedByGeometry.set(geometry,{indices,weights,indexVersion,weightVersion,slots});
 return slots;
}

/** Source skins and rigid frost islands share a palette across geometry swaps. */
export function scheduleActorSkeletons(root:T.Object3D,assetName?:string):void {
 const family=assetName&&families[assetName];
 const palettes=new Map<T.Skeleton,Set<number>>();
 const meshesBySkeleton=new Map<T.Skeleton,Array<{mesh:T.SkinnedMesh;geometry:T.BufferGeometry}>>();
 root.traverse(object=>{
  if(!(object instanceof T.SkinnedMesh))return;
  const slots=weightedSlots(object.geometry);
  if(!slots)return;
  let used=palettes.get(object.skeleton);
  if(!used){used=new Set();palettes.set(object.skeleton,used);}
  for(const slot of slots)used.add(slot);
  let tracked=meshesBySkeleton.get(object.skeleton);
  if(!tracked){tracked=[];meshesBySkeleton.set(object.skeleton,tracked);}
  tracked.push({mesh:object,geometry:object.geometry});
 });
 const diagnostics:{bones:number;weighted:number}[]=[];
 for(const [skeleton,used]of palettes){
  if(family)skeleton.bones.forEach((bone,i)=>{if(isAnatomicalBone(bone.name,family))used.add(i);});
  const entry={bones:skeleton.bones.length,weighted:used.size};
  diagnostics.push(entry);
  if(used.size>=skeleton.bones.length||[...used].some(i=>i<0||i>=skeleton.bones.length))continue;
  const tracked=meshesBySkeleton.get(skeleton)??[];
  let slots=[...used],seeded=false,bypassed=false;
  const offset=new T.Matrix4(),original=skeleton.update.bind(skeleton);
  skeleton.update=()=>{
   if(bypassed){original();return;}
   for(const item of tracked){
    if(item.mesh.geometry===item.geometry)continue;
    item.geometry=item.mesh.geometry;
    const next=weightedSlots(item.geometry);
    if(next){
     let grown=false;
     for(const slot of next)if(!used.has(slot)){used.add(slot);grown=true;}
     if(grown){
      entry.weighted=used.size;
      if(used.size>=skeleton.bones.length||[...used].some(i=>i<0||i>=skeleton.bones.length)){bypassed=true;original();return;}
      slots=[...used];seeded=false;
     }
    }
   }
   const matrices=skeleton.boneMatrices;
   if(!matrices||!seeded){
    original();
    if(skeleton.boneMatrices)seeded=true;
    return;
   }
   let changed=false;
   for(const index of slots){
    offset.multiplyMatrices(skeleton.bones[index].matrixWorld,skeleton.boneInverses[index]);
    for(let c=0;c<16;c++){
     const value=Math.fround(offset.elements[c]),at=index*16+c;
     if(matrices[at]!==value){matrices[at]=value;changed=true;}
    }
   }
   if(changed&&skeleton.boneTexture)skeleton.boneTexture.needsUpdate=true;
  };
 }
 root.userData.perf13Skeletons=diagnostics;
}
