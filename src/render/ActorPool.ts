import {matronModel} from './MatronModel';
import {broodPodModel} from './BroodPodModel';
import {setActorLOD} from './ActorLOD';
import {alien,disposeModel,type ActorModel} from './models';
/** Retain prepared rigs/materials after death instead of rebuilding and releasing GPU programs. */
export class ActorPool {
 private free=new Map<string,ActorModel[]>();
 private keys=new WeakMap<ActorModel,string>();
 take(kind:string,elite=false,champion?:string){
  const matron=kind==='carrier' && champion==='matron';
  const key=matron?'matron':`${kind}:${elite}`;
  const model=this.free.get(key)?.pop()??(matron?matronModel():kind==='brood-pod'?broodPodModel():alien(kind,elite));
  model.root.visible=true;this.keys.set(model,key);return model;
 }
 release(model:ActorModel){
  model.root.removeFromParent();const key=this.keys.get(model);if(!key){disposeModel(model.root);return;}
  const list=this.free.get(key)??[];if(list.includes(model))return;
  if(list.length>=4){model.stop?.();disposeModel(model.root);return;}
  setActorLOD(model.root,false);model.reset?.();list.push(model);this.free.set(key,list);
 }
 dispose(){for(const list of this.free.values())for(const model of list){model.stop?.();disposeModel(model.root);}this.free.clear();}
}
