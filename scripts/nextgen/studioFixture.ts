import {icon} from '../../src/ui/icons';
import {AcidPoolMaterial} from '../../src/render/acidPool';
import {groundIndicatorMaterial} from '../../src/render/vfx/GroundIndicatorMaterial';
import * as T from 'three';
import type {DepthRenderer} from '../../src/render/DepthRenderer';
import type {DepthGame, GameEffect} from '../../src/DepthGame';
import type {RigId, AbilityEvent, AbilitiesSnapshot} from '../../src/game/abilities/contract';
import type {WeaponId} from '../../src/game/combat/types';
import type {StandardEnemyId} from '../../src/game/enemies/types';
import {MELEE_ATTACKS} from '../../src/game/enemies/meleeAttacks';
import {marine} from '../../src/render/models';
import {loadPickupModels,pickupModel} from '../../src/render/PickupModels';
import {weaponModel} from '../../src/render/weapons';
import {acquireOriginalShipKit,type OriginalKitPack} from '../../src/render/world/OriginalShipKitAssets';
import {acquireRoomKit, KIT_URLS} from '../../src/render/world/RoomKitAssets';
import {registerGeometry, GEOMETRY_CLASSES} from '../../src/render/post/GeometryBuffer';
import {disposeModel} from '../../src/render/meshParts';
import {retireRoomModels} from '../../src/render/RoomModelCache';
import {cineActorEdge,cineSupply,type CineSupply,renderCineRoom,cineReflection,cineRoomFinishes,cineFitSubject,cineCamera,cineLights,cineSet,cineGrade,glowDecal,type Cine} from './studio/cinematic';

type Mark = {x?:number; z?:number; aim?:number; y?:number; scale?:number; shadow?:number;
  /** Key-art plate this subject belongs to (`cine.plate`); default 'background'. */
  layer?:string};
type Subject = Mark & (
  {kind:'marine'; rig:RigId; weapon:WeaponId; pose?:string; frame?:number; reload?:number; ghost?:boolean;
    /** Key-art options: aim pitch in radians, the authored portrait clip, and seconds of idle before the still. */
    aimPitch?:number; portraitClip?:boolean; settle?:number}
  | {kind:'enemy'; family:StandardEnemyId|'queen'; elite?:boolean; champion?:'warden'|'matron'; pose?:'idle'|'walk'|'attack'|'melee'|'windup'|'spit'|'ram-load'|'charge'|'stun'|'hit'|'frozen'; frame?:number; settleFrames?:number; burning?:boolean; poisoned?:boolean; shocked?:boolean}
  | {kind:'pod'; swollen?:boolean; hatchRemainingMs?:number}
  | {kind:'acid-pool'; radius:number}
  | {kind:'ordnance'; weapon:'plasma'|'rocket'|'acid'; from:[number,number,number]}
  | {kind:'supply'; id:string; finish?:CineSupply}
  | {kind:'pickup'; id:'health'|'armor'|'ammo'|'grenade'|'credits'}
  | {kind:'weapon'; id:WeaponId}
  | {kind:'prop'; kit:keyof typeof KIT_URLS; name:string; tint?:number; glow?:number}
  | {kind:'room-piece'; pack:OriginalKitPack; name:string; emissiveGain?:number}
  | {kind:'glyph'; name:string; color:number}
  | {kind:'ring'; color:number; radius:number}
  | {kind:'light'; color:number; intensity:number; distance:number}
);
export type StudioShot = {
  exportCarry?:boolean; width:number; height:number; subjects:Subject[]; view?:'product'|'gameplay'; span:number;
  focus?:[number,number,number]; key?:[number,number,number]; rim?:[number,number,number];
  cameraDirection?:[number,number,number]; breachLight?:boolean;
  roomLighting?:boolean; card?:boolean; subjectHeight?:number; frameSubject?:boolean; webpQuality?:number; format?:'png'|'webp';
  framePortrait?:boolean; rimColor?:number; transparent?:boolean; room?:string; origin?:[number,number]; lesson?:boolean|'blocked-shot'; effect?:AbilityEvent; effectFrames?:number;
  deployables?:AbilitiesSnapshot['deployables']; zones?:AbilitiesSnapshot['zones']; links?:AbilitiesSnapshot['links'];
  extraEffects?:{x:number;z:number;event:AbilityEvent}[];
  boonEffects?:GameEffect[];
  /** Breach set dressing uses the same upward flame flow as live fuel pools. */
  flames?:{x:number; y:number; z:number; height:number; width:number; lean:number}[];
  /** Opt-in cinematic card renderer (scripts/nextgen/studio/cinematic.ts). */
  cine?:Cine;
};

export async function shootStudio(owner:DepthRenderer, game:DepthGame, input:StudioShot) {
  const cine=input.cine, supersample=cine?.ss??1;
  // Cinematic cards render supersampled; studio.mjs downsizes to the planned size.
  const shot:StudioShot={...input,width:input.width*supersample,height:input.height*supersample};
  if(shot.exportCarry){
    const subject=shot.subjects[0];
    if(subject.kind!=='marine')throw Error('A carry study needs a marine');
    const actor=marine();
    try{
      actor.setRig?.(subject.rig); actor.equip?.(subject.weapon);
      actor.setMotionSeed?.(1729); actor.setMotionOptions?.(1,true);
      for(let tick=0;tick<60;tick++)actor.animate(tick/60,0,0,0);
      actor.syncWeaponPose?.();
      actor.root.updateMatrixWorld(true);
      // The contract root supplies glTF's Z-up conversion. Blender's correction
      // expects each joint in contract space before that root transform.
      const source=actor.root.getObjectByName('origin')!.parent!;
      const inverse=source.matrixWorld.clone().invert(), poses:Record<string,number[]>={};
      source.traverse(joint=>{poses[joint.name]=new T.Matrix4().multiplyMatrices(inverse,joint.matrixWorld).toArray();});
      return JSON.stringify(poses);
    }finally{actor.stop?.();disposeModel(actor.root);}
  }
  const {renderer,scene}=owner;
  const post=owner['post'], abilities=owner['interimAbilities'];
  const postTime=post['time'];
  const postOptions=post['options'], postTier=post['tier'], inkStrength=post['styleStrength'];
  const finalAA=post.diagnosticFinalAA;
  let supplyModels:T.Group|undefined;
  const size=renderer.getSize(new T.Vector2()), ratio=renderer.getPixelRatio();
  const original=new Map(scene.children.map(child=>[child,child.visible]));
  const background=scene.background, fog=scene.fog;
  const stage=new T.Group();
  const effects=owner['effects'];
  const disposable:Array<()=>void>=[];
  const [originX,originZ]=shot.origin??[0,0];
  const worldX=originX*32, worldY=originZ*32;
  const target=(event:AbilityEvent)=>({...event,
    targetX:event.targetX===undefined?undefined:event.targetX+worldX,
    targetY:event.targetY===undefined?undefined:event.targetY+worldY,
  });
  stage.position.set(originX,0,originZ);
  const center=new T.Vector3(...(shot.focus??[0,.6,0])).add(stage.position);
  const aspect=shot.width/shot.height;
  const ortho=new T.OrthographicCamera(-shot.span*aspect/2,shot.span*aspect/2,shot.span/2,-shot.span/2,.05,150);
  const camera:T.OrthographicCamera|T.PerspectiveCamera=cine?cineCamera(cine,stage.position,aspect):ortho;
  const direction=shot.cameraDirection?new T.Vector3(...shot.cameraDirection).normalize():shot.view==='gameplay'
    ? new T.Vector3(0,1,.72).normalize()
    : new T.Vector3(4,3.2,6).normalize();
  ortho.position.copy(center).addScaledVector(direction,12);
  ortho.lookAt(center); ortho.updateMatrixWorld();
  const key=new T.DirectionalLight(shot.framePortrait?0xffead4:0xd9e8ff,shot.framePortrait?3.0:2.3),rim=new T.DirectionalLight(shot.rimColor??0xa5e6ec,shot.framePortrait?1.4:1.9);
  key.position.set(...(shot.key??[-3,7,4]));
  rim.position.set(...(shot.rim??[4,2,-5]));
  if(cine?.lights)disposable.push(cineLights(cine.lights,stage));
  else if(shot.card && !shot.roomLighting){
    stage.add(key,key.target,rim,rim.target,new T.HemisphereLight(0x788d9c,0x29303a,1.55));
    key.position.add(stage.position);key.target.position.copy(stage.position);
    rim.position.add(stage.position);rim.target.position.copy(stage.position);
    if(!shot.room)key.intensity=3.1;
    rim.intensity=shot.framePortrait?2.1:shot.room?.75:1.1;
  }
  else if(!shot.room)stage.add(key,rim,new T.HemisphereLight(0xb5dded,0x253036,shot.framePortrait?.82:1.9));
  else if(shot.origin){
    key.intensity=1.15;
    stage.add(key,key.target);
  }
  if(shot.breachLight){
    key.intensity=.58;
    rim.intensity=3.4;
    stage.traverse(child=>{if(child instanceof T.HemisphereLight)child.intensity=.20;});
  }
  let firstSubject:T.Object3D|undefined;
  let lessonCover:T.Object3D|undefined;
  // Key-art plates: which plate each stage object belongs to (only read when cine.plate is set).
  const plateOf=new Map<T.Object3D,string>();
  try {
    if(shot.card||cine){
      post.setOptions({...postOptions,inkOutlines:cine?.ink??'full',stylizedShading:true,
        resolutionScale:1,adaptiveResolution:false,bloom:cine?.postBloom??false,lensEffects:false,distortion:false,atmosphere:cine?.atmosphere??false},postTier);
      post.setStyleStrength('bold');
      // The 2× card is already supersampled by the interface's downsampling.
      post.diagnosticFinalAA=false;
    }
    post['time']=0;
    post.distortion.clear();
    for(const subject of shot.subjects){
      let root:T.Object3D;
      switch(subject.kind){
        case 'marine': {
          const actor=marine();
          actor.setRig?.(subject.rig); actor.equip?.(subject.weapon);
          if(shot.framePortrait)actor.setAimPitch?.(-.30);
          if(subject.aimPitch!==undefined)actor.setAimPitch?.(subject.aimPitch);
          actor.setMotionSeed?.(1729); actor.setMotionOptions?.(1,true);
          const walking=subject.pose==='walk', firing=subject.pose==='fire';
          const aim=subject.aim??.9;
          for(let tick=0;tick<(subject.settle===undefined?30:Math.round(subject.settle*60));tick++){
            actor.setAction?.(walking||firing?'':subject.pose??'',subject.frame??.55);
            actor.animate(tick/60,walking?1:0,aim,firing&&tick===26?1:0,subject.reload??0);
          }
          if(shot.framePortrait||subject.portraitClip)actor.posePortrait?.();
          actor.syncWeaponPose?.();
          root=actor.root;
          if(subject.ghost)root.traverse(object=>{
            if(!(object instanceof T.Mesh))return;
            const ghost=(material:T.Material)=>{
              if(!(material instanceof T.MeshStandardMaterial))return material;
              const copy=material.clone();
              copy.transparent=true;copy.opacity=.51;copy.depthWrite=false;
              // Material clones keep base geometry shading but need the actor hooks.
              copy.onBeforeCompile=material.onBeforeCompile;
              copy.customProgramCacheKey=material.customProgramCacheKey;
              copy.userData.containmentPreserveGeometry=true;
              disposable.push(()=>copy.dispose());
              return copy;
            };
            const original=object.material;
            object.material=Array.isArray(original)?original.map(ghost):ghost(original);
            disposable.push(()=>{object.material=original;});
          });
          disposable.unshift(()=>{actor.stop?.();disposeModel(actor.root);});
          break;
        }
        case 'enemy': {
          const pool=owner['actorPool'],actor=pool.take(subject.family,subject.elite??false,subject.champion);
          actor.reset?.(); actor.setMotionSeed?.(1729); actor.setThreat?.(0,null,subject.champion,1);
          const lead=subject.settleFrames??90;
          for(let tick=0;tick<lead;tick++)actor.animate(tick/60,0,subject.aim??-2);
          if(subject.pose==='attack'||subject.pose==='melee'||subject.pose==='windup'){
            const shape=subject.family==='queen'?undefined:MELEE_ATTACKS[subject.family]?.shape;
            actor.setAttackState?.(subject.pose==='windup'?'windup':'strike',subject.frame??.45,subject.aim??-2,shape);
            if(subject.pose!=='windup'){
              actor.attack?.();
              if(subject.pose==='attack'&&subject.champion==='warden')actor.setBossState?.(0,0,250);
              if(subject.pose==='attack'&&subject.champion==='matron')actor.setBossState?.(0,320,0);
            }
          }
          if(subject.pose==='spit'||subject.pose==='ram-load'){
            const spit=subject.pose==='spit', attack=spit?'spit':'charge', duration=spit?500:850;
            actor.setThreat?.(duration,attack,subject.champion,1);
            actor.setThreat?.(duration*(1-(subject.frame??.72)),attack,subject.champion,1);
          }
          if(subject.pose==='charge')actor.setBossState?.(0,0,250);
          if(subject.pose==='stun')actor.setBossState?.(650,0,0);
          if(subject.pose==='hit')actor.hit?.(.85,subject.aim??-2,true);
          if(subject.pose==='frozen'||subject.burning||subject.poisoned||subject.shocked){
            actor.setAffliction?.({chilled:subject.pose==='frozen',frozen:subject.pose==='frozen',burning:!!subject.burning,poisoned:!!subject.poisoned,shocked:!!subject.shocked});
          }
          for(let tick=0;tick<18;tick++)actor.animate((lead+tick)/60,subject.pose==='walk'?1:0,subject.aim??-2);
          if(shot.breachLight)actor.setStageLight?.(.58);
          root=actor.root; disposable.push(()=>{actor.root.removeFromParent();pool.release(actor);});
          // The title banks a cutout in the aperture. Its deck reflection belongs to the floor.
          const floorSpill=shot.transparent ? actor.root.getObjectByName('warden-maw-spill') : undefined;
          if(floorSpill?.visible){
            floorSpill.visible=false;
            disposable.push(()=>{floorSpill.visible=true;});
          }
          break;
        }
        case 'pod': {
          const pool=owner['actorPool'], actor=pool.take('brood-pod',false);
          const remaining=T.MathUtils.clamp(subject.hatchRemainingMs??(subject.swollen?1100:2400),0,2400);
          const fraction=remaining/2400;
          actor.setPodCountdown?.(remaining,remaining<=500?'opening':fraction<=.65?'swelling':'sealed',fraction);
          root=actor.root;
          disposable.push(()=>{root.removeFromParent();pool.release(actor);});
          break;
        }
        case 'ordnance': {
          const plasma=subject.weapon==='plasma';
          const flash=new T.MeshBasicMaterial({color:plasma?0xe9faff:0xffc174});
          const wake=new T.MeshStandardMaterial({color:plasma?0x348bf3:0x705052,
            emissive:plasma?0x369eff:0x403b40,emissiveIntensity:plasma?1.3:.48});
          const group=new T.Group();
          const tail=new T.Vector3(...subject.from).sub(new T.Vector3(subject.x,subject.y,subject.z));
          const streak=(start:T.Vector3,end:T.Vector3,tip:number,base:number,material:T.Material)=>{
            const axis=new T.Vector3().subVectors(end,start);
            const mesh=new T.Mesh(new T.CylinderGeometry(base,tip,axis.length(),8),material);
            mesh.position.copy(start).lerp(end,.5);
            mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
            group.add(mesh);
            disposable.push(()=>mesh.geometry.dispose());
          };
          if(subject.weapon==='acid'){
            flash.color.setHex(0xc3eb57);
            streak(new T.Vector3(),tail,.044,.018,flash);
          }else if(plasma){
            streak(new T.Vector3(),tail,.15,.035,wake);
            // Offset the hot channel to the camera side so the blue wake cannot bury it.
            const core=new T.Vector3(0,.048,.09);
            streak(core,tail.clone().multiplyScalar(.88).add(core),.095,.015,flash);
            const sparks=[[-.31,.29,.18],[-.15,.16,.44],[.04,.36,.22],[.16,.14,.31],[-.29,-.12,.24],[.11,-.23,.37]];
            for(const offset of sparks){
              const end=new T.Vector3(...offset);
              streak(end.clone().multiplyScalar(.16),end.multiplyScalar(1.2),.03,.007,flash);
            }
          }else{
            const dir=tail.clone().normalize();
            const len=Math.min(.62,Math.max(.34,tail.length()*.25));
            const orient=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir);
            const casing=new T.MeshStandardMaterial({color:0xb8c4ce,metalness:.35,roughness:.38});
            const bandMat=new T.MeshStandardMaterial({color:0xf28b2a,emissive:0xc95a12,emissiveIntensity:.35,roughness:.42});
            const finMat=new T.MeshStandardMaterial({color:0x36444e,metalness:.4,roughness:.5});
            streak(new T.Vector3(),dir.clone().multiplyScalar(len*.26),.046,.004,casing);
            streak(dir.clone().multiplyScalar(len*.26),dir.clone().multiplyScalar(len*.42),.046,.046,bandMat);
            streak(dir.clone().multiplyScalar(len*.42),dir.clone().multiplyScalar(len*.92),.044,.044,casing);
            streak(dir.clone().multiplyScalar(len*.92),dir.clone().multiplyScalar(len*1.04),.034,.044,finMat);
            // Swept tail stabilizer fins at the nozzle collar.
            for(let f=0;f<4;f++){
              const fin=new T.Mesh(new T.BoxGeometry(.008,.11,.095),finMat);
              const q=orient.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),f*Math.PI/2));
              fin.quaternion.copy(q);
              const radial=new T.Vector3(Math.cos(f*Math.PI/2),0,Math.sin(f*Math.PI/2)).applyQuaternion(orient).multiplyScalar(.048);
              fin.position.copy(dir).multiplyScalar(len*.84).add(radial);
              group.add(fin);
              disposable.push(()=>fin.geometry.dispose());
            }
            // Inner thruster flare cone without bulky outlined smoke spheres.
            streak(dir.clone().multiplyScalar(len*1.04),dir.clone().multiplyScalar(len*1.58),.012,.040,flash);
            disposable.push(()=>{casing.dispose();bandMat.dispose();finMat.dispose();});
          }
          root=group;
          disposable.push(()=>{flash.dispose();wake.dispose();});
          break;
        }
        case 'supply': {
          if(!supplyModels){
            supplyModels=await loadPickupModels(renderer);
            const textures=new Set<T.Texture>();
            const materials=new Set<T.Material>();
            supplyModels.traverse(object=>{
              if(!(object instanceof T.Mesh))return;
              for(const material of Array.isArray(object.material)?object.material:[object.material]){
                materials.add(material);
                for(const value of Object.values(material))if(value instanceof T.Texture)textures.add(value);
              }
            });
            const models=supplyModels;
            disposable.push(()=>{
              disposeModel(models);
              for(const material of materials)material.dispose();
              for(const texture of textures)texture.dispose();
            });
          }
          const source=supplyModels.getObjectByName(subject.id);
          if(!(source instanceof T.Mesh)||!(source.material instanceof T.MeshStandardMaterial))
            throw Error('Missing studio supply '+subject.id);
          if(subject.finish){
            const item=cineSupply(source,subject.finish);
            root=item.root;root.rotation.y=subject.aim??0;disposable.push(item.dispose);
            break;
          }
          const mesh=source.clone();
          mesh.material=source.material.clone();
          root=new T.Group();root.add(mesh);
          root.rotation.y=subject.aim??0;
          disposable.push(()=>mesh.material.dispose());
          break;
        }
        case 'pickup':
          root=pickupModel(await loadPickupModels(owner.renderer),subject.id);
          for(const mesh of [...root.children])if(mesh instanceof T.Mesh&&mesh.material.name==='supply-locator'){
            mesh.geometry.dispose();mesh.removeFromParent();
          }
          disposable.push(()=>disposeModel(root));
          break;
        case 'weapon': {
          const gun=weaponModel(subject.id).root;
          gun.rotation.y=Math.PI/2;
          gun.updateMatrixWorld(true);
          const bounds=new T.Box3().setFromObject(gun);
          const center=bounds.getCenter(new T.Vector3());
          gun.position.set(-center.x,.05-bounds.min.y,-center.z);
          root=new T.Group();
          root.add(gun);
          disposable.push(()=>disposeModel(root));
          break;
        }
        case 'light':
          root=new T.PointLight(subject.color,subject.intensity,subject.distance);
          break;
        case 'glyph': {
          const image=new Image();
          const glyph=icon(subject.name).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
            .replace('currentColor', '#'+subject.color.toString(16).padStart(6,'0'));
          image.src='data:image/svg+xml,'+encodeURIComponent(glyph);
          await image.decode();
          const map=new T.Texture(image);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
          const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
          const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
          root=new T.Mesh(geometry,material);
          disposable.push(()=>{map.dispose();geometry.dispose();material.dispose();});
          break;
        }
        case 'acid-pool': {
          const mat=new AcidPoolMaterial(1);
          mat.opacity=.88;
          const pool=new T.Mesh(new T.CircleGeometry(subject.radius,40),mat);
          pool.rotation.x=-Math.PI/2;pool.position.y=.028;
          root=pool;disposable.push(()=>{pool.geometry.dispose();mat.dispose();});
          break;
        }
        case 'ring': {
          const ring=new T.Mesh(new T.RingGeometry(subject.radius-.035,subject.radius,72),
            new T.MeshStandardMaterial({color:subject.color,emissive:subject.color,emissiveIntensity:1.1,side:T.DoubleSide}));
          ring.geometry.rotateX(-Math.PI/2);
          root=ring;disposable.push(()=>{ring.material.dispose();ring.geometry.dispose();});
          break;
        }
        case 'room-piece': {
          const kit=await acquireOriginalShipKit(subject.pack,undefined,renderer);
          disposable.push(()=>retireRoomModels(kit));
          const source=kit.getObjectByName(subject.name);
          if(!source)throw Error('Missing room set piece '+subject.name);
          root=new T.Group();
          const part=source.clone(true);
          part.position.set(0,0,0);root.add(part);
          const bounds=new T.Box3().setFromObject(root,true),center=bounds.getCenter(new T.Vector3());
          part.position.set(-center.x,-bounds.min.y,-center.z);root.rotation.y=subject.aim??0;
          part.traverse(node=>{if(node instanceof T.Mesh){node.castShadow=true;node.receiveShadow=true;}});
          break;
        }
        case 'prop': {
          const kit=await acquireRoomKit(KIT_URLS[subject.kit]);
          disposable.push(()=>retireRoomModels(kit));
          const prop=kit.getObjectByName(subject.name);
          if(!prop)throw Error(`Unknown ${subject.kit} prop ${subject.name}`);
          root=new T.Group();root.add(prop.clone(true));root.children[0].position.set(0,0,0);
          if(subject.tint!==undefined||subject.glow!==undefined)root.traverse(object=>{
            if(!(object instanceof T.Mesh)||!(object.material instanceof T.MeshStandardMaterial))return;
            const material=object.material.clone();
            if(subject.tint!==undefined)material.color.setHex(subject.tint);
            if(subject.glow!==undefined){material.emissive.setHex(subject.glow);material.emissiveIntensity=.7;}
            material.roughness=.72;
            object.material=material;
            disposable.push(()=>material.dispose());
          });
          break;
        }
      }
      root.position.set(subject.x??0,subject.y??(subject.kind==='pickup'?.1:0),subject.z??0);
      root.scale.multiplyScalar(subject.scale??1);
      if(subject.kind==='prop')root.rotation.y=subject.aim??0;
      const radius=subject.kind==='ring'||subject.kind==='glyph'||subject.kind==='light'||subject.kind==='acid-pool'||shot.transparent?0:subject.shadow??(subject.kind==='marine'?.7:subject.kind==='enemy'?.58:.42);
      if(radius>0){
        const shadow=new T.Mesh(new T.PlaneGeometry(radius*2,radius*1.55),groundIndicatorMaterial('contact',0x000609));
        shadow.rotation.x=-Math.PI/2;shadow.position.set(root.position.x,.012,root.position.z);
        stage.add(shadow);registerGeometry(shadow);plateOf.set(shadow,'background');
        disposable.push(()=>{shadow.material.dispose();shadow.geometry.dispose();});
      }
      root.visible=true; stage.add(root);firstSubject??=root;plateOf.set(root,subject.layer??'background');
      if(shot.lesson==='blocked-shot'&&subject.kind==='prop')lessonCover=root;
      registerGeometry(root,subject.kind==='marine'?GEOMETRY_CLASSES.marine:subject.kind==='enemy'?(shot.card&&(subject.champion||subject.family==='queen')?GEOMETRY_CLASSES.boss:GEOMETRY_CLASSES.enemy):undefined);
      if(cine?.roomBeauty && ['room-piece','prop','supply'].includes(subject.kind)){
        disposable.push(cineRoomFinishes(root,(subject.kind==='room-piece'?subject.emissiveGain:undefined)??cine.roomBeauty.emissiveGain??1));
      }
    }
    if(cine?.actorEdge && firstSubject)disposable.push(cineActorEdge(firstSubject,stage.position,cine.actorEdge));
    for(const child of original.keys()){
      if(shot.room){
        const roomLights=cine?.lights?.room??(shot.card&&!shot.roomLighting?'hide':'keep');
        if(roomLights==='hide'&&(child===owner['atmosphere'].root||child===owner['lighting'].root||child instanceof T.Light))child.visible=false;
        if(child===owner['player'].root||[...owner['actors'].values()].some(actor=>actor.root===child))child.visible=false;}
      else child.visible=false;
    }
    if(cine?.roomBeauty && shot.room){
      disposable.push(cineRoomFinishes(owner['world'],cine.roomBeauty.emissiveGain??1));
    }
    if(shot.card)scene.fog=null;
    if(!shot.room&&!cine?.set){
      scene.background=new T.Color(shot.transparent?0:0x102a31);
      scene.fog=null;
    }
    if(cine?.set)disposable.push(cineSet(cine.set,stage,scene));
    if(!shot.transparent&&!shot.room&&!cine?.set){
      const floor=new T.Mesh(new T.PlaneGeometry(80,80),new T.MeshStandardMaterial({color:0x102126,roughness:1}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.035;
      stage.add(floor);registerGeometry(floor,GEOMETRY_CLASSES.floor);
      disposable.push(()=>{floor.geometry.dispose();floor.material.dispose();});

    }
    scene.add(stage);
    if(shot.lesson==='blocked-shot'&&lessonCover){
      const bounds=new T.Box3().setFromObject(lessonCover);
      const muzzle=new T.Vector3(-1.8,bounds.max.y*.66,.15);
      const impact=new T.Vector3(bounds.min.x,muzzle.y,muzzle.z);
      const shotMaterial=new T.MeshStandardMaterial({color:0xbbeb54,emissive:0x8bcc25,emissiveIntensity:1.8});
      const trail=new T.Mesh(new T.CylinderGeometry(.021,.045,muzzle.distanceTo(impact),8),shotMaterial);
      trail.rotation.z=Math.PI/2;
      trail.position.copy(muzzle).lerp(impact,.5);
      const splash=new T.Mesh(new T.IcosahedronGeometry(.12,0),shotMaterial);
      splash.position.copy(impact);
      stage.add(trail,splash);
      registerGeometry(trail);
      registerGeometry(splash);
      disposable.push(()=>{trail.geometry.dispose();splash.geometry.dispose();shotMaterial.dispose();});
    }else if(shot.lesson){
      const attacker=shot.subjects.find(subject=>subject.kind==='enemy');
      const escape=shot.subjects.find(subject=>subject.kind==='marine');
      if(attacker&&escape&&attacker.family!=='queen'){
        const shape=MELEE_ATTACKS[attacker.family].shape;
        const x=(attacker.x??0)*32,y=(attacker.z??0)*32,angle=attacker.aim??0;
        const warningShape=attacker.champion==='warden'?{kind:'line' as const,range:145,width:44,halfAngle:0}:shape;
        const length=warningShape.range/32,half=warningShape.width/64;
        const footprint=new T.Shape();
        if(warningShape.kind==='line'){
          footprint.moveTo(0,-half);footprint.lineTo(length,-half);footprint.lineTo(length,half);footprint.lineTo(0,half);
        }else{
          footprint.moveTo(0,0);
          for(let i=0;i<=28;i++){
            const theta=(i/14-1)*warningShape.halfAngle;
            footprint.lineTo(Math.cos(theta)*length,Math.sin(theta)*length);
          }
        }
        footprint.closePath();
        const groundMark=(shape:T.Shape,color:number,opacity:number)=>{
          if(cine){
            // Cinematic lessons: the telegraph is a glowing perspective floor decal.
            const decal=glowDecal(shape,color,opacity*.55,.05);stage.add(decal);
            disposable.push(()=>decal.traverse(object=>{if(object instanceof T.Mesh){object.geometry.dispose();(object.material as T.Material).dispose();}}));
            return decal;
          }
          const mark=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({
            color,emissive:color,emissiveIntensity:.48,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,
          }));
          mark.geometry.rotateX(Math.PI/2);stage.add(mark);registerGeometry(mark);
          disposable.push(()=>{mark.geometry.dispose();mark.material.dispose();});
          return mark;
        };
        const warning=groundMark(footprint,0xff2340,.4);
        warning.position.set(x/32,.015,y/32);warning.rotation.y=-angle;
        const arrowShape=new T.Shape();
        arrowShape.moveTo(-.07,0);arrowShape.lineTo(.07,0);arrowShape.lineTo(.07,.93);
        arrowShape.lineTo(.22,.93);arrowShape.lineTo(0,1.38);arrowShape.lineTo(-.22,.93);arrowShape.lineTo(-.07,.93);arrowShape.closePath();
        groundMark(arrowShape,0xbce9ff,.9).position.set((escape.x??0)-.6,.04,(escape.z??0)-1.15);

      }
    }
    if(shot.boonEffects?.length){
      effects.clear();
      for(const receipt of shot.boonEffects)effects.event({...receipt,x:receipt.x+worldX,y:receipt.y+worldY,
        targetX:receipt.targetX===undefined?undefined:receipt.targetX+worldX,
        targetY:receipt.targetY===undefined?undefined:receipt.targetY+worldY,
      });
      for(const mesh of effects['meshes']())if(mesh.parent===scene)mesh.visible=true;
      for(let tick=0;tick<(shot.effectFrames??4);tick++)effects.update(1/60,camera,[]);
    }
    if(shot.effect){
      const effect=shot.effect;
      abilities.clear(); abilities.root.visible=true;
      const kit=abilities.kit;
      if(kit){kit.time=0;kit['serial']=0;}
      if(kit&&cine){
        // Gameplay caps each batch's screen coverage; a close card lens would cull the hero effect.
        for(const batch of Object.values(kit.batches) as {maxCoverage:number}[]){
          const budget=batch.maxCoverage;batch.maxCoverage=Infinity;
          disposable.push(()=>{batch.maxCoverage=budget;});
        }
      }
      for(const receipt of shot.extraEffects??[])abilities.event(target(receipt.event),receipt.x*32+worldX,receipt.z*32+worldY);
      abilities.event(target(effect),(shot.subjects[0]?.x??0)*32+worldX,(shot.subjects[0]?.z??0)*32+worldY);
      const deployables=shot.deployables?.map(d=>({...d,x:d.x+worldX,y:d.y+worldY}))??[];
      const zones=shot.zones?.map(z=>({...z,x:z.x+worldX,y:z.y+worldY,x2:z.x2+worldX,y2:z.y2+worldY}))??[];
      const links=shot.links?.map(l=>({...l,x:l.x+worldX,y:l.y+worldY,targetX:l.targetX+worldX,targetY:l.targetY+worldY}))??[];
      const snapshot=game.abilities.snapshot;
      for(let tick=0;tick<(shot.effectFrames??10);tick++){
        abilities.update({...snapshot,rig:effect.rig,deployables,zones,links},1/60,true,undefined,firstSubject,camera);
      }
      if(kit && shot.flames?.length){
        shot.flames.forEach((f,i)=>{
          const x=f.x+originX,z=f.z+originZ;
          kit.flowFlame(x,f.y,z,x+f.lean,f.y+f.height,z+.12,f.width,7+i*13,1);
          kit.flowFlame(x,f.y,z+.025,x+f.lean*.42,f.y+f.height*.49,z+.145,f.width*.54,29+i*7,.86,true);
        });
        kit.batches.flame.end();
      }
    }
    renderer.setPixelRatio(1); renderer.setSize(shot.width,shot.height,false);
    if(cine?.fitSubject && firstSubject && camera instanceof T.PerspectiveCamera){
      cineFitSubject(camera,firstSubject,cine.fitSubject,shot.width,shot.height);
    }
    if((shot.framePortrait||shot.frameSubject)&&firstSubject&&camera instanceof T.OrthographicCamera){
      stage.updateMatrixWorld(true);
      const bounds=new T.Box2(),point=new T.Vector3(),projected=new T.Vector2();
      firstSubject.traverseVisible(object=>{
        if(!(object instanceof T.Mesh)||object.name==='deck-contact')return;
        if(object instanceof T.SkinnedMesh)object.skeleton.update();
        const positions=object.geometry.getAttribute('position');
        for(let index=0;index<positions.count;index++){
          object.getVertexPosition(index,point).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
          bounds.expandByPoint(projected.set(point.x,point.y));
        }
      });
      const size=bounds.getSize(new T.Vector2()),middle=bounds.getCenter(new T.Vector2());
      const frameHeight=Math.max(size.y/(shot.subjectHeight??(shot.frameSubject?.8:.9)),size.x/(aspect*(shot.frameSubject?.78:.98)));
      camera.left=middle.x-frameHeight*aspect/2;camera.right=middle.x+frameHeight*aspect/2;
      camera.bottom=middle.y-frameHeight/2;camera.top=middle.y+frameHeight/2;
      camera.updateProjectionMatrix();
    }
    if(shot.card&&!shot.room&&!shot.transparent&&!cine){
      // A small recess, rails and panel joints keep isolated subjects on a ship deck.
      const deck=new T.Group();
      const deckPlane=new T.Plane(new T.Vector3(0,1,0),.029);
      const projectToDeck=(x:number,y:number)=>{
        const start=new T.Vector3(x,y,-1).unproject(camera);
        const direction=new T.Vector3(x,y,1).unproject(camera).sub(start).normalize();
        return new T.Ray(start,direction).intersectPlane(deckPlane,new T.Vector3())!;
      };
      const joint=new T.MeshStandardMaterial({color:0x091519,roughness:1});
      const lip=new T.MeshStandardMaterial({color:0x28424b,roughness:1});
      const mark=(x:number,y:number,width:number,height:number,material:T.MeshStandardMaterial)=>{
        const points=[projectToDeck(x,y),projectToDeck(x+width,y),
          projectToDeck(x+width,y+height),projectToDeck(x,y+height)];
        const geometry=new T.BufferGeometry().setFromPoints(points);
        geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
        deck.add(new T.Mesh(geometry,material));
        disposable.push(()=>geometry.dispose());
      };
      mark(-1.05,-.56,2.1,.046,joint);
      mark(-1.05,-.51,2.1,.015,lip);
      mark(-.76,-.5,.006,1.55,joint);
      mark(.73,-1.05,.006,.55,joint);
      for(const x of [-.93,.76]){
        mark(x,-.41,.17,.16,joint);
        for(let slat=0;slat<4;slat++)mark(x+.014+slat*.038,-.39,.013,.12,lip);
      }
      scene.add(deck);registerGeometry(deck,GEOMETRY_CLASSES.floor);
      disposable.push(()=>{deck.removeFromParent();joint.dispose();lip.dispose();});
    }
    const plate=cine?.plate, plateMatte=plate!==undefined&&plate!=='background';
    const plateUndo:(()=>void)[]=[];
    const restorePlate=()=>{while(plateUndo.length)plateUndo.pop()!();};
    const litBackground=scene.background;
    if(plate!==undefined){
      // Render one plate of the scene: other plates keep casting shadows and lighting
      // (their meshes draw with a material that writes neither colour nor depth).
      const ghost=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
      disposable.push(()=>ghost.dispose(),restorePlate);
      const conceal=(root:T.Object3D)=>root.traverse(node=>{
        if((node as T.Sprite).isSprite){if(node.visible){node.visible=false;plateUndo.push(()=>{node.visible=true;});}return;}
        if(!(node instanceof T.Mesh||node instanceof T.Line||node instanceof T.Points))return;
        const material=node.material;
        node.material=Array.isArray(material)?material.map(()=>ghost):ghost;
        plateUndo.push(()=>{node.material=material;});
      });
      for(const child of stage.children){
        if(child.name==='cine-set'){
          for(const part of child.children)if((part.userData.cinePlate??'background')!==plate)conceal(part);
        }else if(plateOf.has(child)&&plateOf.get(child)!==plate)conceal(child);
      }
      if(shot.room&&plateMatte){
        // Authored rooms keep several floor/kit batches beside world in the scene.
        conceal(owner['world']);
        for(const child of original.keys()){
          if(child!==owner['world']&&child.visible)child.traverseVisible(node=>{
            if(node instanceof T.Mesh||node instanceof T.Sprite||node instanceof T.Line||node instanceof T.Points){
              const mask=node.layers.mask;node.layers.disableAll();
              plateUndo.push(()=>{node.layers.mask=mask;});
            }
          });
        }
      }
      // The matte passes below assume the first pass is over black.
      if(plateMatte)scene.background=new T.Color(0);
    }
    post.setCamera(camera); post.setSize(shot.width,shot.height,1);
    const output=document.createElement('canvas');
    output.width=shot.width; output.height=shot.height;
    const ctx=output.getContext('2d',{willReadFrequently:true})!;
    if(cine)renderer.shadowMap.needsUpdate=true;
    if(cine?.hide&&abilities.kit)for(const name of cine.hide){
      const batch=(abilities.kit.batches as Record<string,{mesh:T.Object3D}>)[name];
      if(batch){const visible=batch.mesh.visible;batch.mesh.visible=false;disposable.push(()=>{batch.mesh.visible=visible;});}
    }
    const environmentIntensity=scene.environmentIntensity;
    if(cine?.environment!==undefined)scene.environmentIntensity=environmentIntensity*cine.environment;
    disposable.push(()=>{scene.environmentIntensity=environmentIntensity;});
    if(cine?.roomBeauty?.studioReflection!==undefined){
      disposable.push(cineReflection(renderer,scene,cine.roomBeauty.studioReflection));
    }
    const mood=post['mood'];
    if(cine?.exposure||cine?.grading)post.setMood({...mood,grade:{...mood.grade,...(cine.exposure?{exposure:cine.exposure}:{}),...cine.grading}});
    const gameCamera=owner.camera;
    if(cine){
      // Soft particles and affliction cards read the owner's camera; borrow it for the card.
      owner.camera=camera;
      const afflictions=owner['afflictions'];
      afflictions.update(stage.children,camera,1.3);afflictions.root.visible=true;
    }
    const renderCard=()=>{
      if(cine?.roomBeauty && camera instanceof T.PerspectiveCamera){
        renderCineRoom(renderer,scene,camera,shot.width,shot.height,cine.roomBeauty);
      }else post.render(0);
    };
    // A shot-level engine grade is held for every pass of the shot (matte passes included).
    if(cine?.grading)disposable.push(()=>post.setMood(mood));
    try{renderCard();}finally{owner.camera=gameCamera;if(cine?.exposure&&!cine?.grading)post.setMood(mood);}
    ctx.drawImage(renderer.domElement,0,0);
    if(cine?.grade)cineGrade(ctx,shot.width,shot.height,cine.grade);
    if(!cine&&!shot.transparent&&(!shot.room||shot.card&&shot.subjects.some(subject=>subject.kind==='ordnance'))){
      const gradient=ctx.createRadialGradient(shot.width*.5,shot.height*.56,shot.height*.16,shot.width*.5,shot.height*.56,shot.width*.63);
      gradient.addColorStop(0,'transparent');gradient.addColorStop(1,'rgba(1,8,12,.69)');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,shot.width,shot.height);
    }
    // Ordnance trails get emissive plumes/impacts aligned to exact projected warhead endpoints.
    for(const subject of shot.subjects){
      if(subject.kind!=='ordnance')continue;
      const project=(point:T.Vector3)=>{
        point.add(stage.position).project(camera);
        return [(point.x+1)*shot.width/2,(1-point.y)*shot.height/2] as const;
      };
      const [x,y]=project(new T.Vector3(subject.x,subject.y,subject.z));
      const [tx,ty]=project(new T.Vector3(...subject.from));
      if(subject.weapon==='plasma'){
        ctx.save();
        ctx.globalCompositeOperation='screen';
        ctx.lineCap='round';
        const wake=ctx.createLinearGradient(tx,ty,x,y);
        wake.addColorStop(0,'rgba(67,175,255,0)');
        wake.addColorStop(.5,'rgba(52,169,255,.40)');
        wake.addColorStop(1,'#c7f7ff');
        ctx.strokeStyle=wake;
        ctx.lineWidth=shot.height*.012;
        ctx.shadowColor='#2d9dff';
        ctx.shadowBlur=shot.height*.029;
        ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x,y);ctx.stroke();
        const radius=shot.height*.096;
        const impact=ctx.createRadialGradient(x,y,0,x,y,radius);
        impact.addColorStop(0,'#f1feff');
        impact.addColorStop(.07,'#a8eeff');
        impact.addColorStop(.23,'rgba(53,174,255,.58)');
        impact.addColorStop(1,'rgba(36,134,255,0)');
        ctx.shadowBlur=0;ctx.fillStyle=impact;
        ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
        ctx.restore();
      }else if(subject.weapon==='rocket'){
        ctx.save();
        const len=Math.hypot(tx-x,ty-y)||1, ux=(tx-x)/len, uy=(ty-y)/len;
        const nozzleX=x+ux*shot.width*.035, nozzleY=y+uy*shot.width*.035;
        // Soft smoke plume along the back of the wake.
        const smoke=ctx.createLinearGradient(tx,ty,nozzleX,nozzleY);
        smoke.addColorStop(0,'rgba(110,128,140,0)');
        smoke.addColorStop(.45,'rgba(145,160,170,.24)');
        smoke.addColorStop(1,'rgba(255,155,70,.52)');
        ctx.strokeStyle=smoke;
        ctx.lineCap='round';
        ctx.lineWidth=shot.height*.028;
        ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(nozzleX,nozzleY);ctx.stroke();
        // Fiery screen-blended exhaust core at the tail nozzle.
        ctx.globalCompositeOperation='screen';
        const jet=ctx.createLinearGradient(nozzleX+ux*shot.width*.09,nozzleY+uy*shot.width*.09,nozzleX,nozzleY);
        jet.addColorStop(0,'rgba(255,112,28,0)');
        jet.addColorStop(.6,'rgba(255,168,58,.75)');
        jet.addColorStop(1,'#fff6d4');
        ctx.strokeStyle=jet;
        ctx.shadowColor='#ff7a22';
        ctx.shadowBlur=shot.height*.024;
        ctx.lineWidth=shot.height*.014;
        ctx.beginPath();ctx.moveTo(nozzleX+ux*shot.width*.09,nozzleY+uy*shot.width*.09);ctx.lineTo(nozzleX,nozzleY);ctx.stroke();
        const r=shot.height*.055;
        const flare=ctx.createRadialGradient(nozzleX,nozzleY,0,nozzleX,nozzleY,r);
        flare.addColorStop(0,'rgba(255,246,205,.92)');
        flare.addColorStop(.35,'rgba(255,146,44,.45)');
        flare.addColorStop(1,'rgba(255,96,20,0)');
        ctx.shadowBlur=0;ctx.fillStyle=flare;
        ctx.fillRect(nozzleX-r,nozzleY-r,r*2,r*2);
        ctx.restore();
      }else if(subject.weapon==='acid'){
        ctx.save();
        ctx.globalCompositeOperation='screen';
        ctx.lineCap='round';
        const jet=ctx.createLinearGradient(tx,ty,x,y);
        jet.addColorStop(0,'rgba(116,208,42,.08)');
        jet.addColorStop(.5,'rgba(155,235,58,.45)');
        jet.addColorStop(1,'#e2ff8f');
        ctx.strokeStyle=jet;
        ctx.lineWidth=shot.height*.011;
        ctx.shadowColor='#96e835';
        ctx.shadowBlur=shot.height*.022;
        ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x,y);ctx.stroke();
        const r=shot.height*.072;
        const splash=ctx.createRadialGradient(x,y,0,x,y,r);
        splash.addColorStop(0,'rgba(226,255,145,.88)');
        splash.addColorStop(.35,'rgba(136,222,44,.42)');
        splash.addColorStop(1,'rgba(88,168,28,0)');
        ctx.shadowBlur=0;ctx.fillStyle=splash;
        ctx.fillRect(x-r,y-r,r*2,r*2);
        ctx.restore();
      }
    }
    if(shot.transparent||plateMatte){
      // Two-matte extraction against dark sunken & mid-gray backdrops preserves opaque dark ink lines,
      // dark creature shells, soft frost/smoke transmittance, and additive energy glows cleanly.
      const e0Render=(color:number)=>{
        scene.background=new T.Color(color);
        renderCard();ctx.drawImage(renderer.domElement,0,0);
        return ctx.getImageData(0,0,shot.width,shot.height).data;
      };
      const foreground=ctx.getImageData(0,0,shot.width,shot.height);
      if(shot.framePortrait){
        scene.background=new T.Color(0xffffff);
        renderCard();ctx.drawImage(renderer.domElement,0,0);
        const white=ctx.getImageData(0,0,shot.width,shot.height).data;
        const backdrop=Math.max(1,white[0]-foreground.data[0]);
        for(let i=0;i<white.length;i+=4){
          const alpha=Math.max(0,Math.min(1,1-(white[i]-foreground.data[i])/backdrop));
          foreground.data[i+3]=Math.round(255*alpha);
        }
      }else{
        const blackFg=foreground.data;
        const grayFg=e0Render(0x707880);
        const fxMeshes=shot.boonEffects?.length?effects['meshes']().filter((m:T.Object3D)=>m.visible):[];
        stage.visible=false;abilities.root.visible=false;
        for(const m of fxMeshes)m.visible=false;
        const grayBg=e0Render(0x707880);
        const blackBg=e0Render(0x000000);
        for(const m of fxMeshes)m.visible=true;
        for(let i=0;i<blackFg.length;i+=4){
          let transSum=0,transCount=0;
          for(let c=0;c<3;c++){
            const db=grayBg[i+c]-blackBg[i+c];
            if(db>24){
              transSum+=Math.max(0,Math.min(1,(grayFg[i+c]-blackFg[i+c])/db));
              transCount++;
            }
          }
          const opAlpha=transCount?1-transSum/transCount:1;
          const glowAlpha=Math.max(
            Math.max(0,blackFg[i]-blackBg[i])/255,
            Math.max(0,blackFg[i+1]-blackBg[i+1])/255,
            Math.max(0,blackFg[i+2]-blackBg[i+2])/255,
          );
          const alpha=Math.max(0,Math.min(1,Math.max(opAlpha,glowAlpha>0.03?glowAlpha:0)));
          blackFg[i+3]=Math.round(alpha*255);
          if(alpha>0.015){
            for(let c=0;c<3;c++){
              const clean=(blackFg[i+c]-(1-alpha)*blackBg[i+c])/alpha;
              blackFg[i+c]=Math.max(0,Math.min(255,Math.round(clean)));
            }
          }else{
            blackFg[i]=blackFg[i+1]=blackFg[i+2]=blackFg[i+3]=0;
          }
        }
      }
      if(cine?.litFogMatte&&plate==='fog'){
        // Find the display-space opacity of the isolated haze against the lit
        // geometry. Its RGB stays the original fog colour under parallax.
        restorePlate();stage.visible=true;scene.background=litBackground;
        const readLit=()=>{
          renderCard();ctx.drawImage(renderer.domElement,0,0);
          return ctx.getImageData(0,0,shot.width,shot.height).data;
        };
        const full=readLit();
        const fogParts=stage.getObjectByName('cine-set')?.children.filter(n=>n.userData.cinePlate==='fog'&&n.visible)??[];
        for(const part of fogParts)part.visible=false;
        const clear=readLit();
        for(const part of fogParts)part.visible=true;
        const rgba=foreground.data;
        for(let i=0;i<rgba.length;i+=4){
          if(full[i]===clear[i]&&full[i+1]===clear[i+1]&&full[i+2]===clear[i+2]){
            rgba[i]=rgba[i+1]=rgba[i+2]=rgba[i+3]=0;continue;
          }
          let dot=0,lengthSq=0;
          for(let c=0;c<3;c++){
            const direction=rgba[i+c]-clear[i+c];
            dot+=(full[i+c]-clear[i+c])*direction;
            lengthSq+=direction*direction;
          }
          if(lengthSq)rgba[i+3]=255*Math.max(0,Math.min(1,dot/lengthSq));
        }
      }
      // Lift the studio print's plate whites while retaining the game ink.
      if(shot.framePortrait){
        for(let i=0;i<foreground.data.length;i+=4){
          const peak=Math.max(foreground.data[i],foreground.data[i+1],foreground.data[i+2]);
          const gain=1+.22*T.MathUtils.smoothstep(peak,38,176);
          for(let c=0;c<3;c++)foreground.data[i+c]*=gain;
        }
      }
      ctx.putImageData(foreground,0,0);
      if((shot.framePortrait||shot.transparent)&&firstSubject&&!shot.breachLight&&cine?.contactShadow!==false){
        const foot=firstSubject.getWorldPosition(new T.Vector3()).project(camera);
        ctx.save();
        ctx.globalCompositeOperation='destination-over';
        ctx.translate((foot.x*.5+.5)*shot.width,(.5-foot.y*.5)*shot.height);
        ctx.scale(1,.28);
        const radius=shot.width*(shot.framePortrait?.24:.18),shadow=ctx.createRadialGradient(0,0,0,0,0,radius);
        shadow.addColorStop(0,shot.framePortrait?'rgba(0, 6, 9, .65)':'rgba(0, 4, 8, .55)');
        shadow.addColorStop(1,'rgba(0, 6, 9, 0)');
        ctx.fillStyle=shadow;ctx.fillRect(-radius,-radius,radius*2,radius*2);
        ctx.restore();
      }
    }
    // Always preserve PNG lossless alpha when shot.transparent is true so studio.mjs can encode clean RGBA WebP/PNG.
    return output.toDataURL(shot.transparent||shot.format==='png'||supersample>1?'image/png':'image/webp',shot.webpQuality??.88);
  } finally {
    abilities.clear();
    if(shot.boonEffects?.length)effects.clear();
    stage.removeFromParent();
    for(const release of disposable.reverse())release();
    for(const [child,visible] of original)child.visible=visible;
    scene.background=background;scene.fog=fog;
    renderer.setPixelRatio(ratio);renderer.setSize(size.x,size.y,false);
    if(shot.card||cine){
      post.setOptions(postOptions,postTier);
      post.setStyleStrength(inkStrength);
      post.diagnosticFinalAA=finalAA;
    }
    post['time']=postTime;
    post.setCamera(owner.camera);post.setSize(size.x,size.y,ratio);
  }
}
