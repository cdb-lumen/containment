import * as T from 'three';
import { PINCER_WINDOW_MS } from '../../game/waves/EncounterDirector';
import type { DepthGame } from '../../DepthGame';
import type { EnemySnapshot } from '../../game/enemies/EnemySystem';
import type { ActorModel } from '../models';

import { dashedRing } from '../markers/dashedRing';
import { applySurfacePolygonOffset } from './surfaceDepthLayers';

const localFlushSurface = (m: T.MeshStandardMaterial) => {
  applySurfacePolygonOffset(m, 'flushOverlay');
  m.userData.renderLocalSurface = true;
  return m;
};

export class PincerPresentation {
  readonly root = new T.Group();
  private readonly block = new T.BoxGeometry();
  private readonly sac = new T.SphereGeometry(.5,12,8);
  private readonly ring = dashedRing(.76, .83, 48);
  private readonly metal = new T.MeshStandardMaterial({color:0x535e65,metalness:.25,roughness:.72});
  private readonly warning = localFlushSurface(new T.MeshStandardMaterial({color:0xffb354,emissive:0xc46c25,emissiveIntensity:.35,roughness:.76,side:T.DoubleSide}));
  private readonly shadow = new T.MeshStandardMaterial({color:0x301b22,roughness:.8});
  private readonly signal = localFlushSurface(new T.MeshStandardMaterial({color:0x63cbbb,emissive:0x38897f,emissiveIntensity:.27,roughness:.82,side:T.DoubleSide}));
  private readonly locked = localFlushSurface(new T.MeshStandardMaterial({color:0xc6685a,emissive:0x94271c,emissiveIntensity:.32,roughness:.8,side:T.DoubleSide}));
  private readonly exit = new T.Group();
  private readonly gates = new Map<string,T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>>();
  private readonly queuedBend = this.createRim();
  private readonly recoveryGate = this.createRim();
  private readonly delayedGate = this.createRim(true);
  private readonly seams: T.Mesh[] = [];
  private readonly pinned = new WeakMap<ActorModel, number>();
  registerWarmup(register: (root: T.Object3D) => void) {
    const variants = new T.Group();
    variants.add(
      new T.Mesh(this.sac,this.metal),
      new T.Mesh(this.block,this.shadow),
      new T.Mesh(this.ring,this.warning),
      new T.Mesh(this.ring,this.signal),
      new T.Mesh(this.ring,this.locked),
    );
    register(variants);
  }

  bossPose(model: ActorModel, enemy: EnemySnapshot, game: DepthGame, unit: number) {
    const original = this.pinned.get(model);
    if (original !== undefined) {
      model.body.rotation.x = original;
      this.pinned.delete(model);
    }
    if (enemy.wallStunAngle !== undefined) {
      this.pinned.set(model, model.body.rotation.x);
      model.root.rotation.y = Math.PI / 2 - enemy.wallStunAngle;
      model.body.rotation.x += .10;
    }
    if (enemy.champion === 'matron' && enemy.broodRemainingMs) {
      model.setEmissionRegion?.('matron-vents', .72 + 1.8 * (1 - enemy.broodRemainingMs / 1000));
    }
    if (enemy.podStage !== 'opening') return;
    const parent = game.enemies.snapshot.enemies.find(actor => actor.champion === 'matron');
    const angle = parent ? Math.atan2(parent.y - enemy.y, parent.x - enemy.x) : 0;
    const progress = 1 - (enemy.podRemainingMs ?? 0) / 500;
    model.root.rotation.y = -angle;
    model.root.rotation.z = -.3 * progress;
    let seam = this.seams.find(mesh => !mesh.visible);
    if (!seam) {
      seam = new T.Mesh(this.block, this.shadow);
      this.root.add(seam);
      this.seams.push(seam);
    }
    seam.visible = true;
    seam.position.set(enemy.x / unit, .12, enemy.y / unit);
    seam.rotation.y = -angle;
    seam.scale.set(.20 + .08 * progress, .075, .78);
  }

  releaseActor(model: ActorModel) {
    const tilt=this.pinned.get(model);
    if(tilt!==undefined)model.body.rotation.x=tilt;
    this.pinned.delete(model);
  }

  private readonly brood = new T.Group();
  private readonly broodSac = new T.Mesh(this.sac, this.warning);
  private readonly broodSplits: T.Mesh[] = [];
  private readonly retreats: T.Mesh[] = [];

  private readonly retreatFlinches = new WeakMap<ActorModel, string>();

  retreatPose(model: ActorModel, game: DepthGame, enemy: EnemySnapshot, unit: number, angle: number, stride: number, velocity: {x:number;y:number}) {
    const movement=game.escortMovement(enemy.id);
    if(movement){
      const dx=movement.to.x-enemy.x,dy=movement.to.y-enemy.y;
      if(movement.speed>0&&Math.hypot(dx,dy)>1){
        const direction=Math.atan2(dy,dx);
        velocity.x=Math.cos(direction)*movement.speed;
        velocity.y=Math.sin(direction)*movement.speed;
        return {angle:direction,stride:1};
      }
      return {angle,stride:.32};
    }
    const retreat = game.getEnemyRetreat(enemy.id);
    if (!retreat) return {angle, stride};
    const direction = Math.atan2(retreat.y - enemy.y, retreat.x - enemy.x);
    const key = `${game.roomRevision}:${enemy.id}`;
    if (retreat.flinching && this.retreatFlinches.get(model) !== key) {
      this.retreatFlinches.set(model,key);
      model.hit?.(.3,direction);
    }
    if (!retreat.flinching) {
      velocity.x = Math.cos(direction) * enemy.baseSpeed * 2.4;
      velocity.y = Math.sin(direction) * enemy.baseSpeed * 2.4;
    }
    if (!retreat.escort) return {angle: direction, stride: 1};
    let marker = this.retreats.find(mesh => !mesh.visible);
    if (!marker) {
      marker = this.createRim();
      marker.material = this.signal;
      marker.scale.setScalar(.65);
      this.root.add(marker);
      this.retreats.push(marker);
    }
    marker.visible = true;
    marker.position.set(enemy.x / unit, .036, enemy.y / unit);
    return {angle: retreat.flinching ? angle : direction, stride: retreat.flinching ? 0 : 1};
  }

  private beat = '';

  constructor() {
    this.root.add(this.exit,this.brood);
    this.brood.add(this.broodSac);
    for(let i=0;i<2;i++){
      const rim=this.createRim();
      rim.visible=true;
      rim.material=this.locked;
      rim.position.y=.038+i*.001;
      rim.scale.setScalar(1.12+i*.27);
      this.exit.add(rim);
    }
    this.exit.visible=false;
  }

  update(game: DepthGame, unit: number, _delta: number, menu: boolean) {
    for (const seam of this.seams) seam.visible = false;
    this.brood.visible=false;
    if (!menu) this.updateBrood(game,unit);
    for (const retreat of this.retreats) retreat.visible = false;
    const encounter=game.encounter;
    const pincer=menu||game.status!=='playing'&&game.status!=='paused'?undefined:encounter.pincer;
    const key=pincer?`${game.roomRevision}:${encounter.beat}`:'';
    if(key!==this.beat){
      this.beat=key;
      for(const rim of this.gates.values()){
        rim.removeFromParent();
        rim.geometry.dispose();
      }
      this.gates.clear();
      if(pincer)for(const {breachId} of pincer.flankers){
        const breach=game.geometry.breaches.find(point=>point.id===breachId);
        if(!breach||this.gates.has(breachId))continue;
        const rim=this.createRim(true);
        rim.position.set(breach.x/unit,.034,breach.y/unit);
        this.gates.set(breachId,rim);
      }
    }
    if(pincer)for(const [id,rim] of this.gates){
      const locked=game.closedFlank===id||pincer.state==='sealed';
      rim.visible=locked||pincer.state==='staging'||pincer.elapsedMs<PINCER_WINDOW_MS+650;
      rim.material=locked?this.locked:this.warning;
      this.setProgress(rim,locked||pincer.state==='open'?1:pincer.remainingMs/PINCER_WINDOW_MS);
    }
    this.exit.visible=pincer?.state==='sealed';
    if(this.exit.visible){
      const point=game.geometry.exitPoint;
      this.exit.position.set(point.x/unit,0,point.y/unit);
    }

    const bearing=menu?undefined:game.sealedEntryBearing;
    const closed=bearing&&game.geometry.breaches.find(breach=>breach.x===bearing.to.x&&breach.y===bearing.to.y);
    const reversal=game.rehearsalHatchReversal;
    const delayed=menu?undefined:closed?{breach:closed,arrivals:[4150]}:reversal?{
      breach:reversal.breach,arrivals:[Math.min(650,reversal.remainingMs+reversal.age*2200)]
    }:game.delayedPincerHatch;
    this.delayedGate.visible=!!delayed;
    if(delayed){
      this.delayedGate.position.set(delayed.breach.x/unit,.036,delayed.breach.y/unit);
      this.delayedGate.material=closed?this.locked:this.warning;
      this.setProgress(this.delayedGate,(delayed.arrivals[0]??0)/(reversal&&!closed?650:4150));
    }

    const bend=menu?undefined:game.queuedReserveBend;
    this.queuedBend.visible=!!bend;
    if(bend){
      this.queuedBend.position.set(bend.x/unit,.035,bend.y/unit);
      this.queuedBend.scale.setScalar(.62);
      this.queuedBend.material=bend.recoilAge===undefined?this.warning:this.locked;
    }
    const grille=menu?undefined:game.recoveryGrille;
    this.recoveryGate.visible=!!grille&&grille.escorts>0&&grille.state!=='entered';
    if(grille&&this.recoveryGate.visible){
      this.recoveryGate.position.set(grille.x/unit,.035,grille.y/unit);
      this.recoveryGate.material=grille.state==='closed'?this.locked:this.warning;
    }
  }

  private createRim(countdown=false):T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>{
    const rim=new T.Mesh(countdown?this.ring.clone():this.ring,this.warning);
    rim.rotation.x=-Math.PI/2;
    rim.visible=false;
    this.root.add(rim);
    return rim;
  }

  private setProgress(rim:T.Mesh,progress:number):void{
    const segments=rim.geometry.index!.count/6;
    rim.geometry.setDrawRange(0,Math.ceil(segments*T.MathUtils.clamp(progress,0,1))*6);
  }

  private lastPodRoom = -1;
  private lastPods: readonly {x:number;y:number}[] = [];
  private collapsedPods: readonly {x:number;y:number}[] = [];

  private updateBrood(game: DepthGame, unit: number) {
    const interruption=game.broodInterruption;
    const enemies=game.enemies.snapshot.enemies;
    // A lethal second pod contact can start the interruption after the native
    // collection has already removed the victim. Keep its last rendered mark.
    if(this.lastPodRoom!==game.roomRevision){
      this.lastPods=[];
      this.collapsedPods=[];
      this.lastPodRoom=game.roomRevision;
    }
    const matron=enemies.find(enemy=>enemy.champion==='matron');
    if(!matron)return;
    if(!interruption){
      this.lastPods=enemies.filter(enemy=>enemy.pod);
      this.collapsedPods=[];
    }else if(!this.collapsedPods.length){
      this.collapsedPods=interruption.pods.length?interruption.pods:this.lastPods.slice(0,1);
    }
    if(!matron.broodRemainingMs&&!interruption)return;
    this.brood.visible=true;
    const remaining=interruption?.remainingMs??0;
    this.broodSac.visible=false;
    for(const pod of this.broodSplits)pod.visible=false;
    const wither = Math.min(1, remaining / 1500);
    this.collapsedPods.forEach((point,index)=>{
      const reuseSac=!interruption?.pods.length;
      const pod=reuseSac?this.broodSac:this.broodSplits[index]??new T.Mesh(this.sac,this.metal);
      if(!reuseSac&&!this.broodSplits[index]){
        this.broodSplits.push(pod);
        this.brood.add(pod);
      }
      pod.visible=true;
      const fold = T.MathUtils.smoothstep(1800-remaining, index===0 ? 0 : 120, 650);
      const dx=matron.x-point.x, dz=matron.y-point.y;
      const pull=fold*Math.min(.72,64/Math.max(1,Math.hypot(dx,dz)));
      pod.position.set((point.x+dx*pull)/unit,.36*wither,(point.y+dz*pull)/unit);
      pod.rotation.set(0,-Math.atan2(dz,dx),0);
      pod.scale.set((1.28+.58*fold)*wither,(1.65-1.36*fold)*wither,1.1*wither);
      pod.material=this.metal;
    });
  }

  dispose() {
    this.root.removeFromParent();
    for(const rim of this.gates.values())rim.geometry.dispose();
    this.delayedGate.geometry.dispose();
    for(const resource of [this.block,this.sac,this.ring,this.metal,this.warning,this.shadow,this.signal,this.locked])resource.dispose();
  }
}
