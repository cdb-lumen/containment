import { ABILITY_CATALOG } from '../../src/game/abilities/catalog';
import {RETURN_PAD} from '../../src/game/roguelike/stations';
import { observeWallBank } from './playtest/station-aim';
import { STATION_LINK_TUNING } from '../../src/game/roguelike/stations';
import { stationStock } from '../../src/game/roguelike/divisions';
import { ICE_STITCH, STATIONS, stationCard, isStationId, STATION_CATALOG_EDITION, type StationEdition } from '../../src/game/roguelike/stations';
import { grantStationCards, stageCryoLane, stageGunneryFormation, stageFlightDeckLane } from './station-fixtures';
import type { StationCardId } from '../../src/game/roguelike/stations';
import {isHandlingId,isHandlingForm,withHandling,withoutHandling,type HandlingForm,type ModuleDecision} from '../../src/game/roguelike/handlingVariants';
import {cardSource, type RunStats} from '../../src/game/abilities/RunStats';
import type {FieldRecord} from '../../src/ui/fieldRecord';
import {applyOffer, applyOfferDecision, DRAFT_TUNING, grantsInstallBonus, isNewAmplifier, type DraftOffer} from '../../src/game/roguelike/cacheDraft';
import {abilityOfKey, dominantDivision, kitOf, type RewardSourceId} from '../../src/game/roguelike/divisions';
import {describeDraftBuild} from './playtest/draft-build';
import {drawnExchange} from '../../src/ui/gameAdapter';
import type {StudioShot} from './studioFixture';
// Imported only by main.ts when ?debug=1. Production gameplay never installs these overrides.
import {setUiFixture, type UiFixture} from '../../src/ui/gameAdapter';
import {abilityFixture, type AbilityFixtureState} from '../../src/ui/fixtures';
import type {RigId} from '../../src/game/abilities/contract';
import type {DepthGame,GameInput,GameEffect} from '../../src/DepthGame';
import type {DepthRenderer} from '../../src/render/DepthRenderer';
import {generateRun,isValidRunState} from '../../src/game/roguelike/run';
import {restoreExpedition,completeExpeditionRoom,expeditionRewardOffers,expeditionRewardSource,expeditionSignalOptions,expeditionHazardOptions,expeditionHazardKind,expeditionHazardWager} from '../../src/game/roguelike/expedition';
import {serializeCheckpoint,parseCheckpoint} from '../../src/game/roguelike/checkpoints';
import {addMutation,isValidBuildState} from '../../src/game/roguelike/builds';
import {canOccupyExpedition,canTraverseExpedition,hasClearExpeditionShot} from '../../src/game/world/expeditionGeometry';
import {WEAPONS} from '../../src/game/combat/catalog';
import {enemyShotRadius} from '../../src/game/combat/enemyContact';
import {ENEMY_ATTACK_SHAPES} from '../../src/game/enemies/attackShapes';
import {MELEE_ATTACKS} from '../../src/game/enemies/meleeAttacks';
import {AREA_ATTACK_RADIUS} from '../../src/game/enemies/QueenBossSystem';
import type {EnemyEvent} from '../../src/game/enemies/EnemySystem';
import {ENEMIES,enemyBodyRadius} from '../../src/game/enemies/catalog';
import type {StandardEnemyId} from '../../src/game/enemies/types';
import type {AbilityKit, BuildState, HazardKind, MutationId, RarityTier, RunState} from '../../src/game/roguelike/types';
import {BOT_NAVIGATION_VERSION,botFiringWaypoint,botPursuitLookAhead,botWaypoint as observeBotWaypoint} from './playtest/bot-navigation';
import {observeAbilityAims, type AimEnemy} from './playtest/ability-aim';
import {BOT_POLICY_VERSION} from './playtest/bot-navigation-version.mjs';
import {I5_ENCOUNTER_TUNING_ENABLED} from '../../src/game/roguelike/i5Tuning';
import {weightedSlots} from '../../src/render/ActorSkeletonScheduling';
import {clearPolygonTopology} from '../../src/game/world/polygonGeometry';
import * as T from 'three';

export type PresentationDebug = {
 setEnabled(value:boolean):void;
 reset():void;
 effect(event:Record<string,unknown>):void;
 step(ms:number,input:GameInput,update:(ms:number,input:GameInput)=>void):void;
};
/** Legacy fallback group names that OriginalRoomInteriors hides once the kit is ready. */
const LEGACY_FALLBACK_NAMES=new Set(['l8-equipment','residential-gallery-equipment-fallback','act1-obstacle-fallbacks','act3-obstacle-fallbacks','act4-obstacle-fallbacks','breached-bay-obstacle-fallbacks','inc13-return-expansion-vessel']);
const COPLANAR_EPSILON_M=0.0035,PRIMITIVE_VERTEX_LIMIT=512,PAIR_LIMIT=200,FOOTPRINT_MIN=1e-4;
type StabilityFace={axis:number;sign:number;coord:number;min:[number,number];max:[number,number];material:T.Material;offset:number;owner:string};
const materialsOf=(mesh:T.Mesh)=>Array.isArray(mesh.material)?mesh.material:[mesh.material];
const isOpaque=(m:T.Material)=>m.visible&&!m.transparent&&(m.opacity??1)>=0.99&&m.depthWrite&&m.colorWrite;
const label=(o:T.Object3D)=>o.name||`${o.type}#${o.id}`;
/** Read-only map stability scan: never mutates geometry, materials or transforms. */
function inspectMapStability(world:T.Object3D|undefined,roomId:string,kitState:string){
 const visibleKitFallbacks:string[]=[],unhookedDoubleSidedOpaque:Array<{object:string;material:string}>=[];
 const faces:StabilityFace[][]=[[],[],[],[],[],[]];
 const local=new T.Box3(),box=new T.Box3(),instance=new T.Matrix4(),full=new T.Matrix4();
 let skippedComplex=0;
 const addFaces=(material:T.Material,matrix:T.Matrix4,owner:string)=>{
  box.copy(local).applyMatrix4(matrix);if(box.isEmpty())return;
  const offset=material.polygonOffset?material.polygonOffsetFactor:0;
  for(let axis=0;axis<3;axis++){
   const u=(axis+1)%3,v=(axis+2)%3;
   const min:[number,number]=[box.min.getComponent(u),box.min.getComponent(v)],max:[number,number]=[box.max.getComponent(u),box.max.getComponent(v)];
   if(max[0]-min[0]<FOOTPRINT_MIN||max[1]-min[1]<FOOTPRINT_MIN)continue;
   for(const sign of [1,-1]){
    const coord=sign>0?box.max.getComponent(axis):box.min.getComponent(axis);
    // Floor undersides are never seen from the gameplay camera.
    if(axis===1&&sign<0&&coord<=0.05)continue;
    faces[axis*2+(sign>0?0:1)].push({axis,sign,coord,min,max,material,offset,owner});
   }
  }
 };
 const visit=(o:T.Object3D)=>{
  if(!o.visible)return;
  if(o.userData?.kitFallback===true||LEGACY_FALLBACK_NAMES.has(o.name))visibleKitFallbacks.push(label(o));
  if(o instanceof T.Mesh&&o.geometry instanceof T.BufferGeometry){
   const materials=materialsOf(o).filter(Boolean);
   const hooked=o.onBeforeRender!==T.Object3D.prototype.onBeforeRender;
   for(const m of materials)if(isOpaque(m)&&m.side===T.DoubleSide&&!m.userData?.renderLocalSurface&&!hooked&&!/foliage|leaf|frond|canopy|fern|moss|glass/i.test(`${o.name} ${m.name}`))unhookedDoubleSidedOpaque.push({object:label(o),material:m.name||m.type});
   const position=o.geometry.getAttribute('position');
   const opaque=materials.length>0&&materials.every(isOpaque);
   const mergedKitBatch=materials.some(m=>Boolean(m.userData?.originalShipKitFinish))||o.name.startsWith('act3-batch-')||o.name.startsWith('act4-batch-');
   if(opaque&&position){
    // Only primitive slabs/boxes: merged kit batches have room-sized AABBs and would be noise.
    if(mergedKitBatch||position.count>PRIMITIVE_VERTEX_LIMIT)skippedComplex++;
    else{
     if(o.geometry.boundingBox)local.copy(o.geometry.boundingBox);else local.setFromBufferAttribute(position as T.BufferAttribute);
     const material=materials[0];
     if(o instanceof T.InstancedMesh){for(let i=0;i<o.count;i++){o.getMatrixAt(i,instance);full.multiplyMatrices(o.matrixWorld,instance);addFaces(material,full,`${label(o)}[${i}]`);}}
     else addFaces(material,o.matrixWorld,label(o));
    }
   }
  }
  for(const child of o.children)visit(child);
 };
 if(world)visit(world);
 const coplanarDifferentMaterialPairs:Array<{a:string;b:string;materials:[string,string];axis:'x'|'y'|'z';normalSign:number;separation:number}>=[];
 for(const bucket of faces){
  bucket.sort((a,b)=>a.coord-b.coord);
  for(let i=0;i<bucket.length&&coplanarDifferentMaterialPairs.length<PAIR_LIMIT;i++){
   const a=bucket[i];
   for(let j=i+1;j<bucket.length&&bucket[j].coord-a.coord<COPLANAR_EPSILON_M;j++){
    const b=bucket[j];
    if(a.material===b.material||a.offset!==b.offset)continue;
    if(Math.min(a.max[0],b.max[0])-Math.max(a.min[0],b.min[0])<FOOTPRINT_MIN||Math.min(a.max[1],b.max[1])-Math.max(a.min[1],b.min[1])<FOOTPRINT_MIN)continue;
    coplanarDifferentMaterialPairs.push({a:a.owner,b:b.owner,materials:[a.material.name||a.material.type,b.material.name||b.material.type],axis:(['x','y','z'] as const)[a.axis],normalSign:a.sign,separation:+(b.coord-a.coord).toFixed(5)});
    if(coplanarDifferentMaterialPairs.length>=PAIR_LIMIT)break;
   }
  }
 }
 return {roomId,kitState,visibleKitFallbacks,unhookedDoubleSidedOpaque,coplanarDifferentMaterialPairs,skippedComplexMeshes:skippedComplex,pairLimitReached:coplanarDifferentMaterialPairs.length>=PAIR_LIMIT};
}
export type PerformanceSample = {frame:number;updateStart:number;update:number;render:number;hud:number;audio:number};
export function installDebug(game:DepthGame,renderer:DepthRenderer,sync:()=>void,beforePrepare:()=>void, uiEvent:(event:Record<string,unknown>)=>void=()=>{},advanceUi:(dt:number)=>void=()=>{},presentation?:PresentationDebug,nativeRead?:()=>GameInput,nativeReady?:()=>boolean,liveObservation=false,observePerformance?:(listener:((sample:PerformanceSample)=>void)|undefined)=>void,prepareAudio?:()=>Promise<void>|undefined,seedFieldRecord?:(record:FieldRecord)=>void){
 let presentationEnabled=false;
 const update=game.update.bind(game),render=renderer.render.bind(renderer),hurt=game.hurt.bind(game),effect=renderer.effect.bind(renderer);
 const events:Array<GameEffect & {at:number}>=[];if(!liveObservation)renderer.effect=e=>{events.push({...e,at:game.elapsed});if(events.length>300)events.shift();effect(e);};
 let realtime=false,nativeInput=false,fastNativeRendering=false,incomingDamageScale=1,nativeRealtimeUiDt:number|null=null;
 const stepCosts:number[]=[];let stepCount=0,stepTotal=0,stepMaximum=0;
 let controls:GameInput={x:0,y:0,fire:false,angle:null,autoAim:true},immune=false,seed=Number(new URLSearchParams(location.search).get('seed')??1729);
 const canStepNative=()=>!renderer.roomLoading&&(!nativeInput||!nativeReady||nativeReady());
 // RAF still owns resource recovery and diagnostics; only explicit steps advance time.
 if(!liveObservation){
  game.update=(dt,input)=>{nativeRealtimeUiDt=null;if(!realtime||nativeInput&&!canStepNative())return;if(nativeInput){const intent=input??nativeRead!();nativeRealtimeUiDt=dt/1000;if(presentationEnabled&&presentation)presentation.step(dt,intent,update);else update(dt,intent);}else update(dt,controls);};
  renderer.render=(g,dt,menu,frameMs)=>{render(g,realtime?dt:0,menu,realtime?frameMs:undefined);if(realtime){const uiDt=nativeInput?(canStepNative()?nativeRealtimeUiDt??0:0):dt;nativeRealtimeUiDt=null;advanceUi(uiDt);}};
  game.hurt=(amount,origin,source={source:'scripted'},guardian,fatalOwner)=>{
    if(!immune)hurt(Number.isFinite(amount)?amount*incomingDamageScale:amount,origin,source,guardian,fatalOwner);
  };
 }
 const refresh=()=>{render(game,0,game.status==='menu');sync();advanceUi(0);};
 const ready=async()=>{if(game.status!=='menu')renderer.beginGameplayPresentation();beforePrepare();await Promise.all([renderer.prepare(game.node),prepareAudio?.()]);refresh();};
 // Scripted route staging makes an explicit choice without changing grantOffer's contract.
 const claimFixtureOffer=(offer:DraftOffer)=>game.chooseOffer(offer.key,undefined,false,isNewAmplifier(offer,game.expedition.build)||game.moduleHandling(offer.key)?.kind==='refit'?'a':game.moduleHandling(offer.key)?'level':undefined);
 const api={game,renderer,events,botWallBank:(enemies:Parameters<typeof observeWallBank>[1])=>observeWallBank(game,enemies),returnPadTuning:Object.fromEntries(RETURN_PAD.stats.map(({key,value})=>[key,value])),flightDeckDashDistance:()=>{const id=game.abilities.snapshot.slots?.dash?.id,shape=id&&ABILITY_CATALOG[id].shape;return shape&&shape.kind==='dash'?shape.distance:undefined;},stationLinkTuning:STATION_LINK_TUNING,iceStitchTuning:Object.fromEntries(ICE_STITCH.stats.map(stat=>[stat.key,stat.value])),prepare:ready,
  seedFieldRecord(record:FieldRecord){if(liveObservation)throw Error('Field record staging requires fixture mode');seedFieldRecord?.(record);},
  async studio(shot:StudioShot){
   if(liveObservation||renderer.roomLoading)throw Error('Studio requires a prepared fixed-step room');
   const {shootStudio}=await import('./studioFixture');
   let seed=1729;
   const random=Math.random;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   try{return await shootStudio(renderer,game,shot);}finally{Math.random=random;}
  },
  /** Passive mode keeps the production update/render/audio effect functions intact. */
  get liveObservation(){return liveObservation;},
  /** Benchmark-only observer; the sample is reused and must be copied by consumers. */
  observePerformance,
  /** Opt-in live RAF benchmark; the normal game loop measures actual simulation/render work. */
  realtime(value:boolean){realtime=value;nativeRealtimeUiDt=null;},
  /** Read the real InputController each fixed tick; never inject bot controls. */
  nativeInput(value:boolean){if(value&&!nativeRead)throw Error('Native input provider unavailable');nativeInput=value;nativeRealtimeUiDt=null;},
  /** Diagnostic draw decimation keeps native simulation, camera and actor updates at 60 Hz. */
  fastNativeRendering(value:boolean){
   if(value&&liveObservation)throw Error('Fast rendering unavailable in live observation mode');
   if(value&&(!nativeInput||!renderer.renderer?.render))throw Error('Fast rendering requires native input and a WebGL renderer');
   fastNativeRendering=value;
  },
  /** Atomically query the same loading/recovery gate used by native gameplay. */
  get canStepNative(){return canStepNative();},
  /** Explicit assisted-playtest setting; ordinary runs retain the exact hurt path. */
  incomingDamageScale(value:number){if(!Number.isFinite(value)||value<=0||value>1)throw Error('incomingDamageScale expects 0 < scale <= 1');if(liveObservation&&value!==1)throw Error('Assistance unavailable in live observation mode');incomingDamageScale=value;},
  /** Bounded accelerated-step timings; these are diagnostic CPU costs, not real-time FPS. */
  /** Presentation-only LOD comparison; never changes native actor state. */
  studyActorLOD(mode:'auto'|'full'|'low'){if(!['auto','full','low'].includes(mode))throw Error('Unknown LOD study mode');renderer.setActorLODStudy(mode);},
  resetStepPerformance(){stepCosts.length=0;stepCount=stepTotal=stepMaximum=0;},
  get stepPerformance(){const sorted=[...stepCosts].sort((a,b)=>a-b),percentile=(fraction:number)=>sorted[Math.max(0,Math.ceil(sorted.length*fraction)-1)]??0;return {samples:stepCount,retained:sorted.length,updateRenderMs:{average:stepCount?stepTotal/stepCount:0,p50:percentile(.5),p95:percentile(.95),max:stepMaximum}};},
  async startRun(value=seed,options:{rigSelect?:boolean;rig?:RigId;liaison?:RunState['liaison']}={}){seed=value;controls={x:0,y:0,fire:false,angle:null,autoAim:true};setUiFixture(game,null);presentationEnabled=false;presentation?.setEnabled(false);presentation?.reset();game.newRun(seed,options);if(options.rigSelect&&options.rig)game.chooseRig(options.rig);events.length=0;await ready();},
  /** Bootstrap the first legacy encounter from an untouched native Starting Cache. */
  async startLegacyRun(value:number,rig:RigId){
   const run=game.expedition.run,build=game.expedition.build;
   if(game.status!=='reward'||run.version!==3||run.phase!=='starting-boon'||run.seed!==value||run.completedNodeIds.length||build.mutations.length||build.rig!==undefined)throw Error('Legacy start requires an untouched Starting Cache for the same seed');
   seed=value;setUiFixture(game,null);nativeRealtimeUiDt=null;presentation?.reset();game.newRun(seed,{version:2,rig});events.length=0;await ready();
  },
  async gotoRoom(templateId:string,options:{version?:1|2|3;phase?:'combat'|'reward'|'route';rig?:RigId;seed?:number;runStructure?:true;carryBuild?:true;roomOrder?:import('../../src/game/roguelike/orderJunctions').RoomOrder}={}){
   const carried=options.carryBuild?game.expedition.build:null;
   if(options.seed!==undefined)seed=options.seed;
   const version=options.version??3,nodes=generateRun(seed,version,options.roomOrder).nodes,index=nodes.findIndex(n=>n.templateId===templateId);
   if(index<0)throw Error(`Room ${templateId} is not in run v${version}`);
   setUiFixture(game,null);presentationEnabled=false;presentation?.setEnabled(false);presentation?.reset();game.newRun(seed,{rigSelect:!!options.rig});if(options.rig&&!game.chooseRig(options.rig))throw Error('Debug rig selection failed');events.length=0;controls={x:0,y:0,fire:false,angle:null,autoAim:true};
   if(index===0){
    const initial=game.expedition.build;
    claimFixtureOffer(expeditionRewardOffers(game.expedition)[0]);
    if(options.rig){
     game.expedition=Object.freeze({...game.expedition,build:initial});
     game.combat.setBuild(initial);game.abilities.setKit(kitOf(initial),0,options.rig);
    }
   }
   else{
    const target=nodes[index],path:typeof nodes[number][]=[];let cursor=target;while(cursor.depth>0){cursor=nodes.find(n=>n.depth===cursor.depth-1&&n.next.includes(cursor.id))!;if(!cursor)throw Error('No route to target');path.unshift(cursor);}
    const previous=path.at(-1)!,serialized=serializeCheckpoint({version:1,savedAt:0,run:{version,seed,...(version===3&&(options.runStructure||options.roomOrder)?{runStructure:1 as const}:{}),...(options.roomOrder?{roomOrder:options.roomOrder}:{}),currentNodeId:previous.id,completedNodeIds:path.map(n=>n.id),phase:'route'},build:{mutations:[],...(options.rig?{rig:options.rig}:{})},resources:game.combat.getRunResources()});
    if(!serialized)throw Error(`Invalid checkpoint before ${templateId}`);
    game.expedition=restoreExpedition(parseCheckpoint(serialized)!);game.node=previous;game.status='route';
    if(previous.templateId==='manual-control-chamber')game.authorizeDestruction();else game.route(nodes[index].id);
   }
   if(game.node.templateId!==templateId)throw Error(`Route did not reach ${templateId}`);
   if(carried){game.expedition=Object.freeze({...game.expedition,build:carried});api.setKit(kitOf(carried),carried.ranks);}
   game.skipStory();await ready();
   if(options.phase&&options.phase!=='combat'){
    game.expedition=completeExpeditionRoom(game.expedition,game.combat.getRunResources());
    game.enemies.reset();game.bullets=[];game.pools=[];game.status='reward';
    if(options.phase==='route'){const offers=expeditionRewardOffers(game.expedition);if(offers.length){claimFixtureOffer(offers[0]);if(game.expedition.run.bonusDraft)claimFixtureOffer(game.rewardOffers[0]);}else game.claimResources();}
    refresh();
   }
  },
  describeDraftBuild(key?:string){
   const offer=game.rewardOffers.find(card=>card.key===key);
   const {run,build}=game.expedition;
   const decision=run.pendingChoice===key?run.pendingModuleDecision??run.pendingChoiceForm:undefined;
   return {...describeDraftBuild(offer?applyOfferDecision(build,offer,game.node.depth,decision):build),followUp:game.followUp(offer?.key)};
  },
  grantOffer(key:string,decision?:ModuleDecision){const committed=game.chooseOffer(key,undefined,false,decision);refresh();return committed;},
  setKit(kit:AbilityKit,ranks?:BuildState['ranks']){
   const {rig:_rig,ranks:oldRanks,...rest}=game.expedition.build;
   const retained=Object.fromEntries(Object.entries(oldRanks??{}).filter(([key])=>!abilityOfKey(key)||Object.values(kit).some(id=>id===abilityOfKey(key))));
   const build:BuildState={...rest,kit:{...kit},ranks:ranks??retained};
   if(!isValidBuildState(build))throw Error('Invalid fixture kit');
   game.expedition=Object.freeze({...game.expedition,build});
   game.combat.setBuild(build);
   game.abilities.setKit(kitOf(build),game.abilities.snapshot.overdrive.charge,dominantDivision(build)??null);
   refresh();
  },
  /** Credits a held card as the simulation would; its first credit of the room sends the same `card-paid` notice,
   *  at the marine for a restore and at `at` (where the hit landed) for damage when given. `every` sends it for any credit the card
   *  takes, as a repeat payment past the game's per-card gap would. */
  creditRoomCard(id:MutationId,amount:number,kind:'damage'|'restore'='damage',at?:{x:number;y:number},every=false){
   if(game.status!=='playing'||!game.expedition.build.mutations.includes(id))throw Error('Room credit fixture requires a playing room and an owned card');
   const {runStats}=game as unknown as {runStats:RunStats};
   const key=`boon:${id}` as const;
   const credit=kind==='restore'?runStats.recordRestore(id,amount):runStats.recordDamage(cardSource(key),amount,key);
   const point=kind==='restore'?game.player:at;
   if((every?credit:credit==='first')&&point)game.emit({type:'card-paid',x:point.x,y:point.y,card:key});
  },
  async stageHazardCombat(hazard:true|HazardKind=true,reward?:HazardKind){
   await api.gotoRoom('diagnostic-gallery',{rig:'cryo',roomOrder:{5:'direct'}});
   const {run}=game.expedition;
   game.expedition=Object.freeze({...game.expedition,run:Object.freeze({...run,signal:Object.freeze({depth:game.node.depth,source:'cryo' as const,hazard:hazard==='hits'?true as const:hazard,...(reward&&reward!==(hazard===true?'hits':hazard)?{reward}:{})})})});
   game.skipStory();
   refresh();
  },
  async stageDraft({source,depth,kit={dash:'evade'},boons=[],handling,ranks,tier,cardClass,offerKey,requiresSignal=false,requiresBonus=false,requiresHazard=false,hazardKinds,hazard=false,reward,requiresMixedWager=false,signalSource,swapped,liaison,stationCards=[],forceStationLive=false}:{
   source:RewardSourceId;depth?:number;kit?:AbilityKit;boons?:MutationId[];ranks?:BuildState['ranks'];
   /** Forms of held Amplifiers in `boons`, staged before the Cache renders; a missing entry is a legacy card (original rule). */
   handling?:Readonly<Record<string,HandlingForm>>;
   tier?:RarityTier|RarityTier[];cardClass?:DraftOffer['class'];offerKey?:string;requiresSignal?:boolean;requiresBonus?:boolean;requiresHazard?:boolean|2;hazard?:boolean|HazardKind;hazardKinds?:HazardKind[];reward?:HazardKind;requiresMixedWager?:boolean;signalSource?:RewardSourceId;
   liaison?:RunState['liaison'];stationCards?:StationCardId[];forceStationLive?:boolean;
   /** Abilities the staged run has already swapped out; the Cache must then hold a Core that returns to one of them. */
   swapped?:NonNullable<RunState['swapped']>;
  }){
   let build:BuildState={kit,mutations:boons,...(stationCards.length?{stationCards}:{}),...(ranks?{ranks}:{})};
   for(const [id,form] of Object.entries(handling??{})){
    if(!isHandlingId(id)||!boons.includes(id)||!isHandlingForm(form))throw Error('Invalid draft fixture handling form');
    build=withHandling(build,id,form);
   }
   if(!isValidBuildState(build))throw Error('Invalid draft fixture build');
   const tiers=tier===undefined?[]:Array.isArray(tier)?tier:[tier];
   for(let candidate=1729;candidate<1985;candidate++){
    const {nodes}=generateRun(candidate,3);
    for(const node of nodes){
     if(depth!==undefined&&node.depth!==depth||!['upgrade','rare-upgrade'].includes(node.reward))continue;
     if(hazard&&(node.reward!=='upgrade'||node.depth<3))continue;
     if(node.reward==='rare-upgrade'&&(source==='logistics'||source==='overclock'))continue;
     const path=[node.id];let cursor=node;
     while(cursor.depth>0){cursor=nodes.find(n=>n.depth===cursor.depth-1&&n.next.includes(cursor.id))!;path.unshift(cursor.id);}
     const stationClaims: Partial<Record<StationCardId,number>> = {};
     let lastClaimDepth=-1;
     for(const id of stationCards){
      const card=stationCard(id)!;
      const minimum=card.kind==='station-tool'?STATIONS[card.definition.source].minimumDepth:card.definition.minDepth;
      const claim=nodes.find(n=>path.includes(n.id)&&n.depth>=minimum&&n.depth>lastClaimDepth&&n.depth<node.depth&&n.reward==='upgrade');
      if(!claim)break;
      stationClaims[id]=lastClaimDepth=claim.depth;
     }
     if(Object.keys(stationClaims).length!==stationCards.length)continue;
     const effectiveReward=reward??hazard;
     const stationEdition:StationEdition=forceStationLive?5:STATION_CATALOG_EDITION;
     const stationKey=isStationId(source)?stationStock(source,build,node.depth,stationEdition):undefined;
     if(isStationId(source)&&!stationKey)continue;
     const run={version:3 as const,seed:candidate,currentNodeId:node.id,completedNodeIds:path,phase:'reward' as const,...(source==='overclock'||isStationId(source)?{handlingDraftFromRoll:0 as const,moduleDraftFromRoll:0 as const,supportDraftFromRoll:0 as const}:{}),...(stationCards.length?{stationClaims}:{}),...(effectiveReward==='swift'?{hazardPayout:DRAFT_TUNING.hazard.swiftHeal}:effectiveReward==='misfire'?{hazardPayout:DRAFT_TUNING.hazard.misfireCredits}:{}),signal:{depth:node.depth,source,...(stationKey?{stationEdition,stationKey}:{}),...(hazard?{hazard:hazard==='hits'?true as const:hazard,...(reward&&reward!==(hazard===true?'hits':hazard)?{reward}:{})}:{})},...(swapped?.length?{swapped}:{}),...(liaison?{liaison}:{})};
     if(!isValidRunState(run))continue;
     // A Misfire receipt is only valid with its credits in hand.
     const held=game.combat.getRunResources();
     const staged=restoreExpedition({version:1,savedAt:0,run,build,resources:effectiveReward==='misfire'?{...held,credits:held.credits+DRAFT_TUNING.hazard.misfireCredits}:held});
     // A source that is not legal at this depth resolves to the seeded default: keep searching until the staged source is the one shown.
     if(expeditionRewardSource(staged)!==source)continue;
     const offers=expeditionRewardOffers(staged);
     if(!offers.length||tiers.some(rank=>!offers.some(card=>card.tier===rank))||cardClass&&!offers.some(card=>card.class===cardClass))continue;
     if(offerKey&&!offers.some(card=>card.key===offerKey))continue;
     if(requiresBonus&&!offers.some(card=>grantsInstallBonus(build,card)))continue;
     if(requiresSignal&&!offers.some(card=>expeditionSignalOptions(staged,card.key).length===2))continue;
     if(requiresHazard&&!offers.some(card=>expeditionHazardOptions(staged,card.key).length>=(requiresHazard===2?2:1)))continue;
     if(requiresMixedWager&&!offers.some(card=>expeditionHazardOptions(staged,card.key).some(id=>{
      const wager=expeditionHazardWager(staged,id,card.key);
      return wager&&wager.cost!==wager.reward;
     })))continue;
     if(hazardKinds&&!offers.some(card=>expeditionHazardOptions(staged,card.key).filter(id=>hazardKinds.includes(expeditionHazardKind(staged,id,card.key)!)).length===2))continue;
     if(signalSource&&!offers.some(card=>expeditionSignalOptions(staged,card.key).includes(signalSource)))continue;
     if(swapped?.length&&!offers.some(card=>card.replaces&&card.ability&&swapped.includes(card.ability)))continue;
     await api.gotoRoom(node.templateId,{seed:candidate});
     if(effectiveReward==='misfire')game.combat.setCredits(game.combat.snapshot.credits+DRAFT_TUNING.hazard.misfireCredits);
     game.expedition=restoreExpedition({version:1,savedAt:0,run,build,resources:game.combat.getRunResources()});
     game.enemies.reset();game.bullets=[];game.pools=[];game.status='reward';
     api.setKit(kit,ranks);
     return;
    }
   }
   throw Error('No matching seeded draft fixture');
  },
  grantStationCards(ids:readonly StationCardId[]){grantStationCards(game,ids);refresh();},
  async stageFlightDeck(cold:boolean){
    await api.gotoRoom('awakening-bay');
    api.setKit({dash:'evade',tactical:'cryo-nova'});
    grantStationCards(game,cold?['return-pad','cold-crossing']:['return-pad']);
    const fixture=stageFlightDeckLane(game);
    refresh();
    return fixture;
  },
  async stageGunneryLink(id: StationCardId){
    await api.gotoRoom('awakening-bay');
    api.setKit({dash:'evade',tactical:id==='pilot-light'?'flashfire':id==='switchyard'?'overload':'cryo-nova'});
    if(id==='bank-warrant')api.grantBoons(['breacher','ricochet-rounds:a']);
    if(id==='pilot-light')api.grantBoons(['incendiary']);
    if(id==='switchyard')api.grantBoons(['arc-filament']);
    if(id==='return-round')api.grantBoons(['piercing-rounds']);
    grantStationCards(game,['spotter-sight',id]);
    const fixture=stageGunneryFormation(game,id);
    refresh();
    return fixture;
  },
  async stageIceStitch(){
    await api.gotoRoom('awakening-bay');
    api.setKit({dash:'evade',tactical:'cryo-nova'});
    grantStationCards(game,['spotter-sight','ice-stitch']);
    const lane=stageCryoLane(game);
    refresh();
    return lane;
  },
  grantBoons(ids:readonly (MutationId|`${MutationId}:${HandlingForm}`)[]){
    let build=game.expedition.build;
    for(const entry of ids){
      const [id,form]=entry.split(':') as [MutationId,string|undefined];
      if(form!==undefined&&(!isHandlingId(id)||!isHandlingForm(form)))throw new Error('Invalid fixture handling form');
      if(!build.mutations.includes(id))build=addMutation(build,id);
      if(isHandlingId(id)&&isHandlingForm(form))build=withHandling(build,id,form);
    }
    game.expedition=Object.freeze({...game.expedition,build});game.combat.setBuild(build);refresh();
  },
  setHandling(id:string,form:HandlingForm|null){
    const old=game.expedition.build;
    if(!isHandlingId(id)||!old.mutations.includes(id)||form!==null&&!isHandlingForm(form))return false;
    const build=form===null?withoutHandling(old,id):withHandling(old,id,form);
    game.expedition=Object.freeze({...game.expedition,build});game.combat.setBuild(build);refresh();return true;
  },
  async stageDeathExchange({kind,room='awakening-bay',bruteLoss=false,depleted=false,repair,acidLoss=false}:{
   kind:'crawler'|'stalker'|'spitter'|'charge'|'pool';room?:string;bruteLoss?:boolean;depleted?:boolean;repair?:'direct'|'salvage';acidLoss?:boolean;
  }){
   const runtime=game as unknown as {clearRoom():void;enemyEvents(events:readonly EnemyEvent[]):void;updateBullets(dt:number):void;hurtCooldown:number};
   if(depleted){
    await api.gotoRoom('diagnostic-gallery',{rig:'cryo',roomOrder:{5:'direct'}});
    game.combat.restoreRunResources({...game.combat.getRunResources(),health:repair==='direct'?75:100,armor:0,credits:240});
    for(let hit=0;hit<4;hit++){
     runtime.hurtCooldown=0;
     game.hurt(29,undefined,{source:'enemy-projectile',enemyFamily:'spitter'});
    }
    runtime.clearRoom();
    claimFixtureOffer(expeditionRewardOffers(game.expedition)[0]);
    if(game.expedition.run.bonusDraft)claimFixtureOffer(game.rewardOffers[0]);
    if(repair==='salvage')api.grantBoons(['pilgrim-pylon']);
    if(game.status==='route')game.route(game.node.next[0],repair,repair==='salvage'?'pilgrim-pylon':undefined);
    await ready();
   }else await api.gotoRoom(room,{rig:'cryo'});
   game.skipStory();
   const impact={x:game.player.x,y:game.player.y};
   const positions=[[-54,0],[54,0],[0,-54],[0,54],[-38,-38],[38,38]];
   const earlier=positions.map(([x,y])=>({x:impact.x+x,y:impact.y+y}))
    .find(p=>canTraverseExpedition(game.geometry,impact,p,game.player.radius));
   if(earlier)Object.assign(game.player,earlier);
   immune=true;
   for(let frame=0;frame<21;frame++) update(50,{x:0,y:0,fire:false,angle:null,autoAim:true});
   immune=false;
   Object.assign(game.player,impact);
   game.enemies.reset();
   const pose=(family:StandardEnemyId,distance:number,base:number)=>{
    for(const offset of [0,1,-1,2,-2,3,-3,4]){
     const angle=base+offset*Math.PI/4,x=impact.x-Math.cos(angle)*distance,y=impact.y-Math.sin(angle)*distance;
     if(canOccupyExpedition(game.geometry,{x,y},ENEMIES[family].radius)&&hasClearExpeditionShot(game.geometry,{x,y},impact)
       &&(family!=='spitter'||canTraverseExpedition(game.geometry,{x,y},impact,ENEMY_ATTACK_SHAPES.spitterProjectileRadius))){
      const spawned=game.enemies.spawn(family,x,y,false);
      if(spawned.spawned)return {x,y,angle,id:spawned.enemy.id};
     }
    }
    throw Error('No clear attack origin in staged death room');
   };
   if(bruteLoss){
    const brute=pose('brute',65,-.85);
    runtime.enemyEvents([{type:'melee-strike',enemyId:brute.id,enemyType:'brute',...brute,shape:MELEE_ATTACKS.brute.shape}]);
    for(let hit=0;hit<(room==='relay-racks'&&kind==='spitter'?3:1);hit++){
     runtime.hurtCooldown=0;
     game.hurt(60,brute,{source:'enemy-contact',enemyFamily:'brute'});
    }
   }
   if(acidLoss){
    for(let hit=0;hit<5;hit++){
     runtime.hurtCooldown=0;
     game.hurt(29,undefined,{source:'acid-pool',enemyFamily:'spitter'});
    }
   }
   game.combat.restoreRunResources({...game.combat.getRunResources(),health:1,armor:0});
   runtime.hurtCooldown=0;
   if(kind==='pool'){
    game.hurt(90,{...impact,radius:AREA_ATTACK_RADIUS*.75},{source:'acid-pool',enemyFamily:'queen'});
   }else if(kind==='charge'){
    const attacker=pose('brute',80,.35);
    runtime.enemyEvents([
     {type:'attack-warning',enemyId:attacker.id,enemyType:'brute',x:attacker.x,y:attacker.y,targetX:impact.x,targetY:impact.y,durationMs:450},
     {type:'contact-attack',attack:'charge',enemyId:attacker.id,enemyType:'brute',damage:90,
      chargeFootprint:{...impact,angle:attacker.angle,shape:{kind:'line',range:5,width:2*ENEMIES.brute.radius,halfAngle:0}}},
    ]);
   }else if(kind==='spitter'){
    const attacker=pose(kind,78,.2);
    runtime.enemyEvents([{type:'hazard-attack',enemyId:attacker.id,enemyType:kind,sourceX:attacker.x,sourceY:attacker.y,
     targetX:impact.x,targetY:impact.y,damage:90}]);
    for(let frame=0;frame<36&&game.status==='playing';frame++)runtime.updateBullets(1/60);
   }else{
    const shape=MELEE_ATTACKS[kind].shape, attacker=pose(kind,shape.range*.7,.35);
    runtime.enemyEvents([
     {type:'melee-strike',enemyId:attacker.id,enemyType:kind,...attacker,shape},
     {type:'contact-attack',enemyId:attacker.id,enemyType:kind,damage:90},
    ]);
   }
   if(game.status!=='dead'||!game.deathExchange?.fatal)throw Error('The staged attack did not produce a fatal exchange');
   refresh();
   for(let frame=0;frame<60&&!document.querySelector('#retry-rig');frame++)await new Promise(requestAnimationFrame);
  },
  spawn(type:StandardEnemyId,x:number,y:number,elite=false){const radius=ENEMIES[type]?.radius;if(!radius||!canOccupyExpedition(game.geometry,{x,y},radius)||Math.hypot(x-game.player.x,y-game.player.y)<radius+game.player.radius+12)return false;const result=game.enemies.spawn(type,x,y,elite);return result.spawned?result.enemy.id:false;},
  enemyBodyRadius,
  canStand(x:number,y:number,radius=16){return canOccupyExpedition(game.geometry,{x,y},radius);},
  botWeaponRange:()=>WEAPONS[game.combat.snapshot.weaponId].projectileSpeed*2,
  botShotClear(x:number,y:number,from:{x:number;y:number}=game.player, weapon=game.combat.snapshot.weaponId){
    return canTraverseExpedition(game.geometry,from,{x,y},WEAPONS[weapon].projectileRadius);
  },
  clearShot(x:number,y:number,from:{x:number;y:number}=game.player){return hasClearExpeditionShot(game.geometry,from,{x,y});},
  /** The runner verifies this build's shared policy before collecting a cohort. */
  get botNavigationVersion(){return BOT_NAVIGATION_VERSION;},
  get botPolicyVersion(){return BOT_POLICY_VERSION;},
  botAbilityAims(enemies:readonly AimEnemy[]){
   const targets=game.targets().filter(t=>hasClearExpeditionShot(game.geometry,game.player,t)).map(t=>{const e=t.id>0?game.enemies.getSnapshot(t.id):undefined;return {...t,radius:e?enemyShotRadius(e.type,e.elite):t.radius};});
   return observeAbilityAims(game,enemies,point=>{
    const p=renderer.camera.position.clone().set(point.x/32,0,point.y/32).project(renderer.camera);
    return renderer.pointer(Math.max(4,Math.min(1916,(p.x+1)*innerWidth/2)),Math.max(4,Math.min(1000,(1-p.y)*innerHeight/2)),targets);
   });
  },
  /** Build-time profile provenance only; this getter never changes simulation state. */
  get encounterTuningEnabled(){return I5_ENCOUNTER_TUNING_ENABLED;},
  get encounterGuardian(){return game.encounterGuardian;},
  /** Read-only marine path observer; never replaces the simulation's enemy navigation. */
  botPursuitLookAhead(target:{x:number;y:number},requireProgress=false){return botPursuitLookAhead(game,target,90,requireProgress);},
  drawnExchange(){
   const marks=drawnExchange(game,renderer);
   const waypoint=(mark:{x:number;y:number})=>canTraverseExpedition(game.geometry,game.player,mark,game.player.radius)?{x:mark.x,y:mark.y}:observeBotWaypoint(game,mark);
   return marks&&{...marks,
    bait:marks.bait&&{...marks.bait,waypoint:waypoint(marks.bait)},
    landing:marks.landing&&{...marks.landing,waypoint:waypoint(marks.landing)}};
  },
  botFiringWaypoint(target:{x:number;y:number}){
   const radius=WEAPONS[game.combat.snapshot.weaponId].projectileRadius;
   return botFiringWaypoint(game,target,point=>canTraverseExpedition(game.geometry,point,target,radius),
    point=>!game.abilities.blocksMovement(game.player,point,game.player.radius));
  },
  botWaypoint(target:{x:number;y:number}){return observeBotWaypoint(game,target);},
  setInput(value:Partial<GameInput>){controls={...controls,...value};},
  step(ms:number){
   if(liveObservation)throw Error('Fixed stepping unavailable in live observation mode');
   if(!Number.isFinite(ms)||ms<0||ms>60000)throw Error('step expects 0..60000 ms');
   if(renderer.roomLoading)throw Error('Room is still loading');
   if(!canStepNative())throw Error('Native gameplay is not ready');
   for(let remaining=ms;remaining>1e-7;){
    if(!canStepNative())break;
    const dt=Math.min(1000/60,remaining),started=performance.now(),input=nativeInput?nativeRead!():controls;
    if(presentationEnabled&&presentation)presentation.step(dt,input,update);else update(dt,input);
    // Only raw GPU submission is omitted. The real scene/camera/effect update still
    // runs for every tick, preserving pointer projection and policy observations.
    const raw=renderer.renderer,draw=raw?.render;
    const suppress=fastNativeRendering&&nativeInput&&remaining-dt>1e-7&&canStepNative()&&game.status==='playing';
    if(suppress)raw.render=function(...args:Parameters<typeof draw>){
     // Room preparation can start inside render; its warmup draws must remain real.
     if(renderer.roomLoading||!canStepNative()||game.status!=='playing')return draw.apply(raw,args);
    };
    try{render(game,dt/1000,game.status==='menu');}finally{if(suppress)raw.render=draw;}
    const cost=performance.now()-started;stepCount++;stepTotal+=cost;stepMaximum=Math.max(stepMaximum,cost);
    if(stepCosts.length===2048)stepCosts.shift();stepCosts.push(cost);advanceUi(dt/1000);remaining-=dt;
   }
   refresh();
  },
  /** Stage a capture with the normal fixed simulation clock and no intermediate draws. */
  stepSimulation(ms:number){
   if(liveObservation||nativeInput)throw Error('Simulation staging requires fixture mode');
   if(!Number.isFinite(ms)||ms<0||ms>60000)throw Error('stepSimulation expects 0..60000 ms');
   if(!canStepNative())throw Error('Room is still loading');
   for(let remaining=ms;remaining>1e-7;){
    const dt=Math.min(1000/60,remaining);
    update(dt,controls);
    remaining-=dt;
   }
  },
  /** Presentation-only settling uses the original renderer/follow-camera path.
   * Simulation, encounter clocks and UI effect clocks remain frozen. */
  settlePresentation(ticks:number){
   if(liveObservation)throw Error('Presentation settling unavailable in live observation mode');
   if(!Number.isInteger(ticks)||ticks<0||ticks>600)throw Error('Presentation settling expects 0..600 ticks');
   if(renderer.roomLoading)throw Error('Room is still loading');
   const elapsed=game.elapsed;
   for(let i=0;i<ticks;i++)render(game,1/60,game.status==='menu');
   if(game.elapsed!==elapsed)throw Error('Presentation settling advanced simulation');
   sync();advanceUi(0);
  },
  invulnerable(value:boolean){if(liveObservation&&value)throw Error('Invulnerability unavailable in live observation mode');immune=value;},
  /** Fill the real runtime meter without injecting a presentation snapshot. */
  fillOverdrive(){game.abilities.addCharge(12000);refresh();},
  /** A presentation-only close-camera stress case; never changes native gameplay defaults. */
  cameraZoom(value:number){if(!Number.isFinite(value)||value<1||value>3)throw Error('cameraZoom expects 1..3');renderer.camera.zoom=value;renderer.camera.updateProjectionMatrix();refresh();},
  /** Presentation-only fixtures: never install simulation APIs or alter hit results. */
  uiFixture(value:UiFixture|null){setUiFixture(game,value);refresh();},
  abilityFixture(rig:RigId,state:AbilityFixtureState,preferences?:UiFixture['preferences']){setUiFixture(game,{abilities:abilityFixture(rig,state),preferences});refresh();if(state==='denied')uiEvent({type:'ability',x:game.player.x,y:game.player.y,ability:{phase:'denied',slot:'tactical',rig,ability:abilityFixture(rig,state).slots?.tactical?.id,element:rig==='breacher'?'kinetic':rig,denial:'cooldown'}});},
  uiEvent(event:Record<string,unknown>){uiEvent(event);refresh();},
  presentation(value:boolean){if(liveObservation){if(!value)throw Error('Production presentation stays enabled in live observation mode');return;}presentationEnabled=value;presentation?.setEnabled(value);refresh();},
  presentationEvent(event:Record<string,unknown>){if(!presentationEnabled)throw Error('Enable presentation first');presentation?.effect(event);refresh();},
  refresh,
  /** Read-only anti-flicker audit of the current room's visible world graph. */
  inspectMapStability(){
   const internal=renderer as unknown as {world?:T.Object3D;kitDressing?:{state?:string}};
   let roomId='unknown',kitState='none';
   try{roomId=game.node?.templateId??game.node?.id??'unknown';}catch{/* no active room */}
   try{kitState=internal.kitDressing?.state??'none';}catch{/* owner disposed */}
   return inspectMapStability(internal.world,roomId,kitState);
  },
  /** Read-only actor/corpse persistence audit: detects vanished combatants, zeroed GPU bones, culled on-screen enemies, and sub-deck sinks. */
  inspectActorVisibility(options:{fast?:boolean}={}){
   const internal=renderer as unknown as {
    roomKey?:string;
    actors?:Map<number,import('../../src/render/models').ActorModel>;
    corpses?:Array<{model:import('../../src/render/models').ActorModel;id:number;x:number;y:number;age:number;podFall?:unknown;evictAge?:number}>;
    ragdolls?:{position(id:number):T.Vector3|undefined;snapshot?:()=>unknown};
   };
   const sim=game.safeguardStats;
   const unaccountedEnemyIds=[...sim.unaccountedIds];
   const missingLiveActors:number[]=[];
   const onscreenCulledLiveActors:number[]=[];
   const zeroBoneMatrixActors:number[]=[];
   const subDeckActors:Array<{id:number;kind:'live'|'corpse';minY:number;maxY:number}>=[];
   let roomId='unknown';
   try{roomId=game.node?.templateId??game.node?.id??'unknown';}catch{/* no active room */}
   if(game.status==='playing'&&!renderer.roomLoading&&internal.roomKey===game.node.id){
    const bounds=game.geometry.bounds;
    const solidDeck=(x:number,y:number)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=4&&y>=4&&x<=bounds.width-4&&y<=bounds.height-4&&clearPolygonTopology(game.geometry,{x,y},{x,y},4);
    const probe=new T.Vector3();
    const box=new T.Box3();
    const measureVisibleBounds=(root:T.Object3D)=>{
     box.makeEmpty();
     root.traverseVisible(node=>{
      if(node instanceof T.Mesh&&node.name!=='debug-collider-disc'&&node.name!=='elite-ground-halo')box.expandByObject(node,true);
     });
     return box;
    };
    const hasZeroWeightedBone=(root:T.Object3D)=>{
     let zero=false;
     root.traverseVisible(object=>{
      if(zero||!(object instanceof T.SkinnedMesh)||!object.skeleton?.boneMatrices)return;
      const matrices=object.skeleton.boneMatrices;
      let nonZero=false;
      for(let i=0;i<matrices.length;i++)if(matrices[i]!==0){nonZero=true;break;}
      if(!nonZero)return;
      const slots=weightedSlots(object.geometry);
      if(!slots)return;
      for(const slot of slots){
       const base=slot*16;
       if(base+15>=matrices.length)continue;
       let allZero=true;
       for(let c=0;c<16;c++)if(matrices[base+c]!==0){allZero=false;break;}
       if(allZero){zero=true;return;}
      }
     });
     return zero;
    };
    const seenZero=new Set<number>();
    for(const enemy of game.enemies.snapshot.enemies){
     if(enemy.health<=0)continue;
     const model=internal.actors?.get(enemy.id);
     const pos=model?.root.position;
     if(!model||!model.root.parent||!pos||!Number.isFinite(pos.x)||!Number.isFinite(pos.y)||!Number.isFinite(pos.z)){
      missingLiveActors.push(enemy.id);
      continue;
     }
     probe.set(enemy.x/32,(model.height||1.2)*.5,enemy.y/32).project(renderer.camera);
     if(!model.root.visible&&Math.abs(probe.x)<=.85&&Math.abs(probe.y)<=.85&&probe.z>-1&&probe.z<1){
      onscreenCulledLiveActors.push(enemy.id);
     }
     if(model.root.visible&&hasZeroWeightedBone(model.root)){
      seenZero.add(enemy.id);
      zeroBoneMatrixActors.push(enemy.id);
     }
     if(solidDeck(enemy.x,enemy.y)){
      if(options.fast){
       if(pos.y<-0.45)subDeckActors.push({id:enemy.id,kind:'live',minY:pos.y,maxY:pos.y});
      }else if(model.root.visible){
       const visibleBounds=measureVisibleBounds(model.root);
       const minTop=Math.min(0.18,Math.max(0.08,(model.height||1)*.18));
       if(!visibleBounds.isEmpty()&&(pos.y<-0.45||visibleBounds.max.y<minTop||(visibleBounds.min.y+visibleBounds.max.y)*.5<-0.05)){
        subDeckActors.push({id:enemy.id,kind:'live',minY:+visibleBounds.min.y.toFixed(4),maxY:+visibleBounds.max.y.toFixed(4)});
       }
      }
     }
    }
    for(const corpse of internal.corpses??[]){
     if(corpse.evictAge!==undefined||corpse.podFall)continue;
     if(corpse.model.root.visible&&!seenZero.has(corpse.id)&&hasZeroWeightedBone(corpse.model.root)){
      zeroBoneMatrixActors.push(corpse.id);
     }
     const anchor=internal.ragdolls?.position(corpse.id);
     const cx=(anchor?.x??corpse.x)*32,cy=(anchor?.z??corpse.y)*32;
     if(!solidDeck(cx,cy))continue;
     const ry=anchor?.y??corpse.model.root.position.y;
     if(options.fast){
      if(ry<-0.45)subDeckActors.push({id:corpse.id,kind:'corpse',minY:ry,maxY:ry});
     }else if(corpse.model.root.visible){
      const visibleBounds=measureVisibleBounds(corpse.model.root);
      if(!visibleBounds.isEmpty()&&(ry<-0.45||visibleBounds.max.y<0.03||(visibleBounds.min.y+visibleBounds.max.y)*.5<-0.15)){
       subDeckActors.push({id:corpse.id,kind:'corpse',minY:+visibleBounds.min.y.toFixed(4),maxY:+visibleBounds.max.y.toFixed(4)});
      }
     }
    }
   }
   return {
    roomId,
    unaccountedEnemyIds,
    missingLiveActors,
    onscreenCulledLiveActors,
    zeroBoneMatrixActors,
    subDeckActors,
    safeguards:{sim,ragdolls:internal.ragdolls?.snapshot?.()??null},
   };
  },
 };
 Object.defineProperty(window,'__containmentDebug',{value:api,configurable:true});
}
