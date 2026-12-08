import * as T from 'three';
import {matronModel} from './MatronModel';
import {broodPodModel} from './BroodPodModel';
import {setActorLOD} from './ActorLOD';
import {alien,disposeModel,type ActorModel} from './models';
type Baseline={rootScale:T.Vector3;bodyPosition:T.Vector3;bodyQuaternion:T.Quaternion;bodyScale:T.Vector3};
/** Retain prepared rigs/materials after death instead of rebuilding and releasing GPU programs. */
export class ActorPool {
 private free=new Map<string,ActorModel[]>();
 private keys=new WeakMap<ActorModel,string>();
 private baselines=new WeakMap<ActorModel,Baseline>();
 private sanitize(model:ActorModel){
  const baseline=this.baselines.get(model);
  model.root.position.set(0,0,0);model.root.rotation.set(0,0,0);
  if(baseline)model.root.scale.copy(baseline.rootScale);
  model.root.visible=true;
  if(baseline){
   model.body.position.copy(baseline.bodyPosition);
   model.body.quaternion.copy(baseline.bodyQuaternion);
   model.body.scale.copy(baseline.bodyScale);
  }
  model.body.visible=true;
  model.dissolve?.(0);
  model.root.traverse(node=>{
   if(node instanceof T.Bone)node.matrixAutoUpdate=true;
   if(node instanceof T.Mesh)node.frustumCulled=false;
  });
 }
 take(kind:string,elite=false,champion?:string){
  const matron=kind==='carrier' && champion==='matron';
  const key=matron?'matron':`${kind}:${elite}`;
  let model=this.free.get(key)?.pop();
  if(!model){
   model=matron?matronModel():kind==='brood-pod'?broodPodModel():alien(kind,elite);
   this.baselines.set(model,{
    rootScale:model.root.scale.clone(),
    bodyPosition:model.body.position.clone(),
    bodyQuaternion:model.body.quaternion.clone(),
    bodyScale:model.body.scale.clone(),
   });
  }
  this.sanitize(model);this.keys.set(model,key);return model;
 }
 release(model:ActorModel){
  model.root.removeFromParent();const key=this.keys.get(model);if(!key){disposeModel(model.root);return;}
  const list=this.free.get(key)??[];if(list.includes(model))return;
  if(list.length>=(key.endsWith(':true')?8:24)){model.stop?.();disposeModel(model.root);return;}
  setActorLOD(model.root,false);model.reset?.();this.sanitize(model);list.push(model);this.free.set(key,list);
 }
 dispose(){for(const list of this.free.values())for(const model of list){model.stop?.();disposeModel(model.root);}this.free.clear();}
}
