import { isStationId, stationLinks, followUpKey, parseFollowUpKey, stationForLink, STATIONS, STATION_CATALOG_EDITION, type FollowUpStage, type StationLinkId } from './stations';
import {isHandlingForm,isHandlingId,withHandling,parseHandlingVariants,type ModuleDecision} from './handlingVariants';
import {hazardWager,type HazardWager} from './hazardWagers';
import {signalReward} from './types';
import {progressionFor} from './progression';
import {serviceStock,serviceCost,type ServiceId,type DetourChoice} from './economy';
import type {RigId} from '../abilities/contract';
import {RIG_CATALOG} from '../abilities/catalog';
import {createRun,generateRun,clearRoom,finishReward,enterRoom,endRun,freezeRunState,isValidRunState,usesHandlingDraft} from './run';
import {createBuild,addMutation,isValidBuildState} from './builds';
import {DRAFT_TUNING,broodPiece,signalStock,acceptsOfferDecision,applyOfferDecision,moduleHandlingFor,defaultSignal,draftCache,draftStartingCache,grantsInstallBonus,isNewHandling,levelableKeys,lockoutModuleAvailable,nextLuck,openingDivision,reservedPart,signalOptions,signalOffer,sourceAvailable,suppliesPart,type DraftOffer,type FollowUp,type RewardCatalog,type SignalOffer} from './cacheDraft';
import { stationStock, CORE_DIVISION_IDS,abilityOfKey,kitOf,type CoreDivisionId,type RewardSourceId} from './divisions';
import {CAPSTONE_IDS,hasHistoricalCatalog,type HeldSpread,type ProtocolCheckpoint,isValidRunResources,isValidCheckpointExtensions,normalizeCheckpoint,parseCheckpoint,serializeCheckpoint} from './checkpoints';
import type {BuildState,HazardKind,MutationId,RunCheckpoint,RunNode,RunResources,RunState} from './types';

export type Expedition = Readonly<{run:RunState;build:BuildState;resources:RunResources;abilities?:RunCheckpoint['abilities'];stats?:RunCheckpoint['stats'];heldSpread?:HeldSpread; wager?:Readonly<{depth:number;catalog:RewardCatalog}>}>;
export type ExpeditionRuntimeState = Pick<Expedition,'abilities'|'stats'>;
type SnapshotRuntime = ExpeditionRuntimeState & Pick<Expedition,'heldSpread'|'wager'>;
export type ExpeditionStartOptions = {openingCore?:import('../abilities/contract').AbilityId;shipConditions?:boolean;difficulty?:import('../difficulty').DifficultyId;rigSelect?:boolean;version?:1|2|3;rig?:RigId;startingBoon?:MutationId;startingForm?:import('./handlingVariants').HandlingForm;recipePin?:import('./stations').StationLinkId;liaison?:CoreDivisionId};
const resourcesCopy=(resources:RunResources):RunResources=>Object.freeze({...resources,ammo:Object.freeze(Object.fromEntries(Object.entries(resources.ammo).map(([key,ammo])=>[key,Object.freeze({...ammo})])) as RunResources['ammo'])});
// The receipt belongs to the pending Cache, not to the underlying route state.
export function withoutRerollSpend<T>(run:T):T {
  if (!run || typeof run !== 'object' || !Object.hasOwn(run,'rerollSpend')) return run;
  const {rerollSpend:_spend,...route}=run as T & {rerollSpend?:number};
  return route as T;
}
function assertExpedition(expedition:Expedition):void {
  if(!expedition||!isValidRunState(withoutRerollSpend(expedition.run))||!isValidBuildState(expedition.build)||!isValidRunResources(expedition.resources)||!isValidCheckpointExtensions(expedition))throw new Error('Invalid expedition');
}
function snapshot(run:RunState,build:BuildState,resources:RunResources,runtime:SnapshotRuntime={}):Expedition {
  const wager=run.signal?.wagerRule===1&&run.signal.depth===runtime.wager?.depth?runtime.wager:undefined;
  const handlingVariants=parseHandlingVariants(build.handlingVariants,build.mutations);
  if(handlingVariants===null)throw new Error('Invalid handling variants');
  const result=Object.freeze({
    run:freezeRunState(run),
    build:Object.freeze({...build,...(handlingVariants?{handlingVariants}:{}),mutations:Object.freeze([...build.mutations]),...(build.stationCards?{stationCards:Object.freeze([...build.stationCards])}:{}),...(build.augmentUpgrades?{augmentUpgrades:Object.freeze([...build.augmentUpgrades])}:{}),...(build.kit?{kit:Object.freeze({...build.kit})}:{}),...(build.ranks?{ranks:Object.freeze(Object.fromEntries(Object.entries(build.ranks).map(([key,rank])=>[key,Object.freeze({...rank})])))}:{})}),
    resources:resourcesCopy(resources),
    ...(runtime.abilities?{abilities:Object.freeze({...runtime.abilities})}:{}),
    ...(wager?{wager}:{}),
    ...(run.pendingChoice&&runtime.heldSpread?{heldSpread:runtime.heldSpread}:{}),
    ...(runtime.stats?{stats:copyStats(runtime.stats)}:{}),
  });assertExpedition(result);return result;
}
const copyStats=(stats:NonNullable<RunCheckpoint['stats']>):NonNullable<RunCheckpoint['stats']>=>Object.freeze({...stats,kills:Object.freeze({...stats.kills,byFamily:Object.freeze({...stats.kills.byFamily})}),damageDealt:Object.freeze({...stats.damageDealt}),abilityUses:Object.freeze({...stats.abilityUses}),roomTimeMs:Object.freeze({...stats.roomTimeMs}),...(Object.hasOwn(stats,'lastDamage')?{lastDamage:stats.lastDamage?Object.freeze({...stats.lastDamage}):null,recentDamage:Object.freeze((stats.recentDamage??[]).map(receipt=>Object.freeze({...receipt})))}:{})});
function currentNode(expedition:Expedition){
  assertExpedition(expedition);
  return generateRun(expedition.run.seed,expedition.run.version,expedition.run.roomOrder).nodes.find(node=>node.id===expedition.run.currentNodeId)!;
}
const offerSeed=(expedition:Expedition):number=>{
  let hash=expedition.run.seed;
  for(const char of expedition.run.currentNodeId)hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
  return hash;
};
export function createExpedition(seed:number,resources:RunResources,options:ExpeditionStartOptions={}):Expedition {
  if(!isValidRunResources(resources)||resources.health<=0)throw new Error('A run must start alive');
  // Division Protocol runs start with no rig: the kit is drafted slot by slot. `rig` remains the legacy full-kit preset
  // for old run versions, the rig-select phase and fixtures that stage a complete kit.
  const version=options.version??3,rig=options.rig??(version!==3||options.rigSelect?'breacher':undefined);
  if(version!==1&&version!==2&&version!==3)throw new Error('Unsupported run version');
  if(rig!==undefined&&!Object.hasOwn(RIG_CATALOG,rig))throw new Error('Unknown starting rig');
  if(options.recipePin&&version===3&&!stationLinks(STATION_CATALOG_EDITION).some(link=>link.id===options.recipePin))throw new Error('Unknown station recipe');
  // A repeated Core joins the first roll of a drafted kit's Starting Cache. A preset kit has no Starting Cache of Cores.
  const openingCore=!rig&&!options.rigSelect&&!options.startingBoon&&openingDivision(options.openingCore)?options.openingCore:undefined;
  const run:RunState=version===3?{...createRun(seed),...(options.recipePin?{recipePin:options.recipePin}:{}),...(openingCore?{openingCore}:{}),...(!rig&&!options.rigSelect&&!options.startingBoon&&options.liaison?{liaison:options.liaison}:{}),phase:options.rigSelect?'rig-select':options.startingBoon?'combat':'starting-boon',...(!options.rigSelect&&!options.startingBoon?{supportDraftFromRoll:0,moduleDraftFromRoll:0 as const,handlingDraftFromRoll:0 as const}:{})}:{version,seed,currentNodeId:generateRun(seed,version).startId,completedNodeIds:[],phase:'combat',...(version===2?{draftRoll:0}:{})};
  const build=createBuild(rig);
  const starting = options.startingBoon;
  if (!starting || options.rigSelect) return snapshot(run,build,resources);
  const fitted = addMutation(build,starting);
  const form = options.startingForm;
  return snapshot(form && version===3 ? {...run,startingForm:form} : run,
    form && isHandlingId(starting) ? withHandling(fitted,starting,form) : fitted,resources);
}
/** Choose once before the starting boon. Legacy starts choose their kit in the factory. */
export function chooseExpeditionRig(expedition:Expedition,id:RigId):Expedition {
  assertExpedition(expedition);
  if(expedition.run.phase!=='rig-select'||!Object.hasOwn(RIG_CATALOG,id))throw new Error('Rig selection unavailable');
  const {kit:_kit,ranks:_ranks,...build}=expedition.build;
  return snapshot({...expedition.run,phase:'starting-boon',supportDraftFromRoll:0,moduleDraftFromRoll:0,handlingDraftFromRoll:0},{...build,rig:id},expedition.resources,expedition);
}
/** The host supplies authoritative combat resources; changing rooms never resets them. */
export function completeExpeditionRoom(expedition:Expedition,resources:RunResources,hazardPayout?:number):Expedition {
  assertExpedition(expedition);
  if(!isValidRunResources(resources)||resources.health<=0)throw new Error('A dead player cannot clear a room');
  const run=clearRoom(expedition.run);
  return snapshot({...run,...(run.phase==='reward'&&run.version===3?{supportDraftFromRoll:0,moduleDraftFromRoll:0 as const,handlingDraftFromRoll:0 as const}:{}),...(hazardPayout!==undefined?{hazardPayout}:{})},expedition.build,resources,expedition);
}
const DRAFT_REWARDS=['upgrade','rare-upgrade'];
const nextNode=(expedition:Expedition)=>{const graph=generateRun(expedition.run.seed,expedition.run.version,expedition.run.roomOrder),node=graph.nodes.find(candidate=>candidate.id===expedition.run.currentNodeId)!;return graph.nodes.find(candidate=>candidate.id===node.next[0]);};
/** Reward source of the pending draft: the player's signal for this room, or the seeded default. */
export function expeditionRewardSource(expedition:Expedition,catalog:RewardCatalog='current'):RewardSourceId|null {
  const node=currentNode(expedition),{run,build}=expedition;
  if(run.phase!=='reward'||!DRAFT_REWARDS.includes(node.reward))return null;
  const elite=node.reward==='rare-upgrade';
  // A Module the player already chose is still paid while anything can be levelled, even if fewer than three targets remain.
  const reward=signalReward(run.signal);
  if(run.signal?.depth===node.depth&&(run.bonusDraft||(reward!==undefined&&reward!=='hits')||(run.signal.reward!==undefined)||sourceAvailable(build,node.depth,run.signal.source,elite,catalog,run.signal.stationEdition)||run.signal.source==='overclock'&&!elite&&levelableKeys(build).length>0))return run.signal.source;
  return defaultSignal(run.seed,node.depth,build,elite,run.liaison,catalog);
}
/** Cards of the pending draft. Rerolls replay from the seed and prefer cards not shown before. */
export function expeditionRewardOffers(expedition:Expedition):readonly DraftOffer[] {
  return rewardSpreads(expedition).at(-1)??Object.freeze([]);
}
function rewardSpreads(expedition:Expedition):readonly (readonly DraftOffer[])[] {
  const revision=expedition.run.pendingChoice?expedition.heldSpread:undefined;
  return rollRewardSpreads(expedition,revision==='legacy-late'&&!usesHandlingDraft(expedition.run),revision==='historical'?'historical':'current');
}

/** The follow-up that brought the player to this Cache, and the card that carries it. Read from the run, so it survives Continue. */
export type CacheStep = Readonly<{link:StationLinkId;stage:FollowUpStage;card?:string}>;
export function expeditionCacheStep(expedition:Expedition):CacheStep|null {
  const {run,build}=expedition,node=currentNode(expedition),{signal}=run;
  if(run.phase!=='reward'||run.bonusDraft||!signal||signal.depth!==node.depth||signal.source!==expeditionRewardSource(expedition))return null;
  if(signal.part){
    const link=signal.part;
    return {link,stage:'part',card:expeditionRewardOffers(expedition).find(offer=>suppliesPart(build,offer,link,node.depth))?.key};
  }
  const shown=Object.entries(run.followUps??{}).find(([,depth])=>depth===node.depth),parsed=shown&&parseFollowUpKey(shown[0]);
  if(!parsed||parsed.stage==='part')return null;
  const card=parsed.stage==='link'?parsed.link.id as StationLinkId:STATIONS[stationForLink(parsed.link)].tool;
  return signal.stationKey===card?{link:parsed.link.id as StationLinkId,stage:parsed.stage,card}:null;
}

export function holdExpeditionChoice(expedition:Expedition,key:string|null,decision?:ModuleDecision):Expedition {
  const offer=expeditionRewardOffers(expedition).find(card=>card.key===key);
  const fitted=offer&&isNewHandling(offer,expedition.build);
  const module=offer&&moduleHandlingFor(expedition.build,offer,currentNode(expedition).depth);
  if(decision!==undefined&&(!offer||!acceptsOfferDecision(expedition.build,offer,currentNode(expedition).depth,decision)))throw new Error('Invalid handling decision');
  if(key!==null&&(!(offer||key==='claim'&&expeditionClaimPending(expedition))||
    !fitted&&!module&&!expeditionSignalOptions(expedition,key==='claim'?undefined:key).length))throw new Error('Choice is not available');
  const {pendingChoice:_held,pendingChoiceForm:_form,pendingModuleDecision:_module,...run}=expedition.run;
  return snapshot(key===null?run:{...run,pendingChoice:key,...(module&&decision?{pendingModuleDecision:decision}:isHandlingForm(decision)?{pendingChoiceForm:decision}:{})},expedition.build,expedition.resources,{
    ...expedition,heldSpread:key===null?undefined:expedition.heldSpread??'current',
  });
}

function rollRewardSpreads(expedition:Expedition,legacyLateSpread=false,catalog:RewardCatalog='current'):readonly (readonly DraftOffer[])[] {
  const node=currentNode(expedition),{run,build}=expedition,starting=run.phase==='starting-boon';
  const source=starting?null:expeditionRewardSource(expedition,catalog);
  if(!starting&&!source)return Object.freeze([]);
  const spreads:(readonly DraftOffer[])[]=[],excluded:string[]=[];
  for(let roll=0;roll<=(run.draftRoll??0);roll++){
    const seed=((offerSeed(expedition)^(run.bonusDraft?0x2b795e37:0))+Math.imul(roll,0x9e3779b9))>>>0;
    // Replay each roll at its own rules milestone, including the cards excluded by rerolls.
    const supportForms=roll>=(run.supportDraftFromRoll??Infinity);
    const offers=starting?draftStartingCache(seed,build,excluded,run.liaison,run.openingCore):draftCache(build,{seed,depth:node.depth,source:source!,stationEdition:run.signal?.stationEdition&&run.signal.stationEdition!==1&&progressionFor(node).guardian?undefined:run.signal?.stationEdition,stationKey:run.signal?.stationKey,recipePin:run.signal?.recipePin,part:run.signal?.depth===node.depth&&run.signal.source===source?run.signal.part:undefined,luck:run.luck??0,exclude:excluded,elite:node.reward==='rare-upgrade',reward:expeditionActiveReward(expedition)??undefined,legacyLateSpread,supportForms,handlingLateSpread:roll>=(run.handlingDraftFromRoll??Infinity),moduleLateSpread:roll>=(run.moduleDraftFromRoll??Infinity),catalog,broodCatalog:expedition.wager?.catalog,...(run.bonusDraft?{bonus:true}:{})});
    const plainModule=roll<(run.moduleDraftFromRoll??Infinity);
    spreads.push(Object.freeze(offers.map(offer=>{
      const issued:DraftOffer={...offer,...(supportForms?{supportForms:true as const}:{})};
      // Issuing rules are reconstructed from the roll, not serialized as part of the card receipt.
      if(plainModule&&offer.kind==='overclock') Object.defineProperty(issued,'plainModule',{value:true});
      return Object.freeze(issued);
    })));
    excluded.push(...offers.map(offer=>offer.key));
  }
  return spreads;
}
/** Lock the current source for the continuation, even if the updated build would pick a different default. */
function installBonusRun(expedition:Expedition,offer:DraftOffer,build:BuildState,seen:boolean):RunState|undefined{
  const {run:{pendingChoice:_choice,pendingChoiceForm:_form,pendingModuleDecision:_module,hazardPayout:_payout,rerollSpend:_spend,...run}}=expedition;
  const node=currentNode(expedition);
  const reward=expeditionActiveReward(expedition);
  const cost=expeditionActiveHazard(expedition);
  const reason=reward==='jam'?'jam':reward==='lockout'&&lockoutModuleAvailable(expedition.build,expeditionRewardOffers(expedition))?'lockout':undefined;
  if(run.version!==3||run.phase!=='reward'||run.bonusDraft||(!reason&&(reward==='lockout'||!grantsInstallBonus(expedition.build,offer,node.depth,run.swapped))))return;
  const source=expeditionRewardSource(expedition);
  // A card that says "pick again" is always paid: when the swap spends the source, the bonus Cache fills from the fallback pools.
  if(!source||source==='overclock'||isStationId(source))return;
  const next:RunState={...run,bonusDraft:true,...(reason?{bonusDraftReason:reason}:{}),...(reason==='lockout'&&cost&&cost!=='lockout'?{bonusDraftCost:cost,...(run.signal?.wagerRule?{wagerRule:1 as const}:{})}:{}),draftRoll:0,supportDraftFromRoll:0,moduleDraftFromRoll:0,handlingDraftFromRoll:0,...(seen?{installPrototypeSeen:true as const}:{}),signal:{depth:node.depth,source:reason==='lockout'?'overclock':source}};
  if(expeditionRewardOffers({...expedition,run:next,build}).length)return next;
}
/**
 * The two reward sources the player may pick for the next draft room (the door choice), or [] when the
 * room ahead pays no draft. Pass the card about to be claimed so the options reflect the build after it.
 */
function heldDecision(expedition:Expedition,key?:string):ModuleDecision|undefined {
  const {run}=expedition;
  return key!==undefined&&run.pendingChoice===key ? run.pendingModuleDecision??run.pendingChoiceForm : undefined;
}
export function expeditionSignalOptions(expedition:Expedition,key?:string,decision=heldDecision(expedition,key)):readonly RewardSourceId[] {
  return expeditionSignalOffer(expedition,key,decision).options;
}
/** The follow-up one of those signals carries, or null. */
export function expeditionFollowUp(expedition:Expedition,key?:string,decision=heldDecision(expedition,key)):FollowUp|null {
  return expeditionSignalOffer(expedition,key,decision).followUp??null;
}
/** Ordinary Cache rooms after `depth`: the ones that can still carry a station card. */
export function laterCacheRooms(run:RunState,depth:number):number {
  return generateRun(run.seed,run.version,run.roomOrder).nodes.filter(node=>
    node.depth>depth&&node.reward==='upgrade'&&!progressionFor(node).guardian).length;
}
/**
 * The card the named-part signal's Cache will reserve, and the build it will be offered to, so a swap can be named
 * before the signal is taken. Null when no signal carries a part.
 */
export function expeditionPartPreview(expedition:Expedition,key?:string,decision=heldDecision(expedition,key)):Readonly<{offer:DraftOffer;build:BuildState;depth:number;link:StationLinkId}>|null {
  const {followUp}=expeditionSignalOffer(expedition,key,decision);
  if(followUp?.stage!=='part')return null;
  const target=expedition.run.phase==='starting-boon'?currentNode(expedition):nextNode(expedition)!;
  const build=buildAfterPick(expedition,key,decision);
  const offer=reservedPart(build,{seed:offerSeed({...expedition,run:{...expedition.run,currentNodeId:target.id}}),depth:target.depth},followUp.link);
  return offer?{offer,build,depth:target.depth,link:followUp.link}:null;
}
function expeditionSignalOffer(expedition:Expedition,key?:string,decision=heldDecision(expedition,key)):SignalOffer {
  const {run}=expedition,starting=run.phase==='starting-boon',none:SignalOffer={options:Object.freeze([])};
  if(run.version!==3||!starting&&run.phase!=='reward')return none;
  const target=starting?currentNode(expedition):nextNode(expedition);
  if(!target||!DRAFT_REWARDS.includes(target.reward))return none;
  const build=buildAfterPick(expedition,key,decision);
  if(key!==undefined&&key!=='claim'){
    const spreads=rewardSpreads(expedition),offer=spreads.at(-1)?.find(candidate=>candidate.key===key);
    if(!offer)throw new Error('Offer is not available');
    if(installBonusRun(expedition,offer,build,spreads.flat().some(offer=>offer.tier>=2)))return none;
  }
  return signalOffer(run.seed,target.depth,build,target.reward==='rare-upgrade',run.liaison,'current',progressionFor(target).guardian?undefined:STATION_CATALOG_EDITION,run.recipePin,
    {laterRooms:laterCacheRooms(run,target.depth),followUps:run.followUps,claims:run.stationClaims});
}
export function expeditionActiveHazard(expedition:Expedition,depth?:number):HazardKind|null {
  const {run}=expedition;
  if(run.bonusDraft||(run.phase!=='combat'&&run.phase!=='reward')||!run.signal?.hazard||run.signal.depth!==(depth??currentNode(expedition).depth))return null;
  return run.signal.hazard===true?'hits':run.signal.hazard??null;
}
export function expeditionActiveReward(expedition:Expedition,depth?:number):HazardKind|null {
  return expeditionActiveHazard(expedition,depth)?signalReward(expedition.run.signal)??null:null;
}
export const expeditionHazardActive=(expedition:Expedition)=>expeditionActiveHazard(expedition)!==null;
export function expeditionHazardOptions(expedition:Expedition,key?:string,decision=heldDecision(expedition,key)):readonly RewardSourceId[] {
  const {run}=expedition;
  if(run.version!==3||run.phase!=='reward')return [];
  const target=nextNode(expedition);
  if(target?.reward!=='upgrade'||target.depth<DRAFT_TUNING.hazard.minDepth||progressionFor(target).guardian)return [];
  const {options,followUp}=expeditionSignalOffer(expedition,key,decision);
  if(!options.length)return [];
  const build=buildAfterPick(expedition,key,decision);
  // A follow-up is taken as offered: no hazard rides on it.
  return stockedHazardSources(options.filter(source=>source!==followUp?.source),build,target.depth);
}
function stockedHazardSources(options:readonly RewardSourceId[],build:BuildState,depth:number,catalog?:RewardCatalog){
  return options.filter(source=>CORE_DIVISION_IDS.some(division=>division===source&&signalStock(build,division,depth,false,catalog)>=DRAFT_TUNING.signalMinCards));
}
export function expeditionBroodPiece(expedition:Expedition,source:RewardSourceId,key?:string,active=false) {
  const division=CORE_DIVISION_IDS.find(id=>id===source);
  if(!division)return undefined;
  const target=active?currentNode(expedition):nextNode(expedition);
  return target?broodPiece(buildAfterPick(expedition,key),division,target.depth,active?expedition.wager?.catalog:undefined):undefined;
}
export function buildAfterPick(expedition:Expedition,key?:string,decision=heldDecision(expedition,key)){
  const offer=key===undefined?undefined:expeditionRewardOffers(expedition).find(card=>card.key===key);
  return offer?applyOfferDecision(expedition.build,offer,currentNode(expedition).depth,decision):expedition.build;
}
export function expeditionHazardLock(expedition:Expedition,key?:string){
  const kit=kitOf(buildAfterPick(expedition,key));
  return kit.tactical??kit.power??null;
}
export function expeditionHazardWager(expedition:Expedition,source:RewardSourceId,key?:string,decision=heldDecision(expedition,key)):HazardWager|null {
  const division=CORE_DIVISION_IDS.find(id=>id===source);
  if(!division||!expeditionHazardOptions(expedition,key,decision).includes(division))return null;
  const depth=nextNode(expedition)!.depth;
  return wagerForBuild(expedition.run.seed,depth,division,buildAfterPick(expedition,key,decision));
}

/** Replay the offer after the preceding Cache pick has already been applied. */
export function checkpointHazardWager(run:RunState,build:BuildState,target:RunNode,source:RewardSourceId,catalog?:RewardCatalog):HazardWager|null {
  if(target.reward!=='upgrade'||target.depth<DRAFT_TUNING.hazard.minDepth||progressionFor(target).guardian)return null;
  const division=CORE_DIVISION_IDS.find(id=>id===source);
  const options=signalOptions(run.seed,target.depth,build,false,run.liaison,catalog);
  if(!division||!stockedHazardSources(options,build,target.depth,catalog).includes(division))return null;
  return wagerForBuild(run.seed,target.depth,division,build,catalog);
}

function wagerForBuild(seed:number,depth:number,division:CoreDivisionId,build:BuildState,catalog?:RewardCatalog):HazardWager {
  const kit=kitOf(build);
  return hazardWager(seed,depth,division,{
    lock:!!(kit.tactical??kit.power),
    brood:!!broodPiece(build,division,depth,catalog),
    module:levelableKeys(build).length>0,
  });
}

export function expeditionHazardKind(expedition:Expedition,source:RewardSourceId,key?:string):HazardKind|null {
  return expeditionHazardWager(expedition,source,key)?.cost??null;
}
function requireHazard(expedition:Expedition,signal:RewardSourceId|undefined,key?:string,decision?:ModuleDecision):void {
  if(signal===undefined||!expeditionHazardOptions(expedition,key,decision).includes(signal))throw new Error('Hazard is not available');
}
/** Leaves the reward with the chosen signal recorded for the room ahead; a stale signal never survives. */
function withSignal(run:RunState,signal:RewardSourceId|undefined,offered:SignalOffer,depth:number,wager:HazardWager|null,build:BuildState):RunState {
  const {signal:_stale,...rest}=run;
  if(signal===undefined)return rest;
  if(!offered.options.includes(signal))throw new Error('Signal is not available');
  const stationKey=isStationId(signal)?stationStock(signal,build,depth,STATION_CATALOG_EDITION,run.recipePin):undefined;
  // The follow-up is spent once it has been put to the player, whichever signal they take.
  const {followUp}=offered;
  const followUps=followUp?{followUps:{...run.followUps,[followUpKey(followUp.link,followUp.stage)]:depth}}:{};
  const part=followUp?.stage==='part'&&followUp.source===signal?{part:followUp.link}:{};
  return {...rest,...followUps,signal:{depth,source:signal,...part,stationEdition:STATION_CATALOG_EDITION,...(run.recipePin&&STATION_CATALOG_EDITION>=6?{recipePin:run.recipePin}:{}),...(stationKey?{stationKey}:{}),...(wager?{wagerRule:1 as const,hazard:wager.cost==='hits'?true as const:wager.cost,...(wager.reward!==wager.cost?{reward:wager.reward}:{})}:{})}};
}
export function rerollCost(expedition:Expedition):number{if((expedition.run.rerollTokens??0)>0)return 0;return 75*((expedition.run.draftRoll??0)+1)+currentNode(expedition).depth*10;}
export function rerollExpedition(expedition:Expedition):Expedition{
 const cost=rerollCost(expedition),roll=expedition.run.draftRoll??0;
 if(expedition.run.version===1||roll>=2||!expeditionRewardOffers(expedition).length||expedition.resources.credits<cost)throw new Error('Reroll unavailable');
 const {pendingChoice:_choice,pendingChoiceForm:_form,pendingModuleDecision:_module,...run}=expedition.run;
 // An older Cache already rerolled without a receipt has an unknown opening balance.
 const spend=signalReward(run.signal)==='misfire'&&(roll===0||run.rerollSpend!==undefined)
   ?{rerollSpend:(run.rerollSpend??0)+cost}:{};
 return snapshot({...run,...spend,draftRoll:roll+1,...(run.version===3?{supportDraftFromRoll:run.supportDraftFromRoll??(roll===0?1:2),handlingDraftFromRoll:run.handlingDraftFromRoll??(roll===0?1:2),moduleDraftFromRoll:run.moduleDraftFromRoll??(roll===0?1:2)}:{}),...((expedition.run.rerollTokens??0)>0?{rerollTokens:expedition.run.rerollTokens!-1}:{})},expedition.build,{...expedition.resources,credits:expedition.resources.credits-cost},expedition);
}
/**
 * Commit one offered card and consume the reward in the same transition. `signal` is the player's
 * choice for the next draft room (see expeditionSignalOptions); omit it to let the seed decide.
 */
export function claimExpeditionOffer(expedition:Expedition,key:string,signal?:RewardSourceId,hazard=false,decision?:ModuleDecision):Expedition {
  const spreads=rewardSpreads(expedition),offer=spreads.at(-1)?.find(candidate=>candidate.key===key);
  if(!offer)throw new Error('Offer is not available');
  const starting=expedition.run.phase==='starting-boon',node=currentNode(expedition);
  if(!acceptsOfferDecision(expedition.build,offer,node.depth,decision))throw new Error('Invalid handling decision');
  const held=heldDecision(expedition,key);
  if(held!==undefined&&held!==decision)throw new Error('Handling decision is not the held choice');
  if(hazard)requireHazard(expedition,signal,key,decision);
  const offered=signal===undefined?{options:[]}:expeditionSignalOffer(expedition,key,decision);
  const build=applyOfferDecision(expedition.build,offer,node.depth,decision);
  // Remember every ability swapped out: a later refit back to it pays no bonus pick.
  const out=expedition.run.version===3&&offer.kind==='ability'&&offer.replaces?abilityOfKey(offer.replaces):undefined;
  const swapped=out&&!expedition.run.swapped?.includes(out)?{swapped:[...(expedition.run.swapped??[]),out]}:{};
  const luck=settledLuck(expedition,spreads),bonus=installBonusRun(expedition,offer,build,spreads.flat().some(card=>card.tier>=2));
  if(bonus){if(signal!==undefined)throw new Error('Signal is not available');return snapshot({...bonus,...swapped},build,expedition.resources,expedition);}
  const {pendingChoice:_held,pendingChoiceForm:_form,pendingModuleDecision:_module,handlingDraftFromRoll:_handlingDraft,supportDraftFromRoll:_supportDraft,moduleDraftFromRoll:_moduleDraft,openingCore:_opening,...startingRun}=expedition.run;
  const advanced:RunState=starting?{...startingRun,phase:'combat' as const,draftRoll:0,...(expedition.build.rig&&isHandlingForm(decision)?{startingForm:decision}:{})}:finishReward(withoutRerollSpend(expedition.run));
  const stationClaims=offer.station?{stationClaims:{...advanced.stationClaims,[offer.station]:node.depth}}:{};
  const run=withSignal({...advanced,...swapped,...stationClaims,...(expedition.run.version===3?{luck}:{})},signal,offered,starting?node.depth:node.depth+1,hazard&&signal?expeditionHazardWager(expedition,signal,key,decision):null,build);
  return snapshot(run,build,expedition.resources,expedition);
}
/** @deprecated Use claimExpeditionOffer; kept for callers that still pass a boon id. */
export const claimExpeditionMutation=(expedition:Expedition,id:MutationId):Expedition=>claimExpeditionOffer(expedition,id);
function settledLuck(expedition:Expedition,spreads=rewardSpreads(expedition)):number {
  return expedition.run.installPrototypeSeen?0:nextLuck(expedition.run.luck??0,spreads.flat());
}
/** Credits for declining a Cache: the payout when it has no cards, and the smaller one for passing on its cards. */
export const CACHE_SALVAGE=Object.freeze({empty:60,pass:35});
/**
 * What declining the pending Cache pays right now, or 0 when it cannot be declined. The right to pass covers every
 * Cache with cards except the Starting Cache and the bonus Cache of an Install bonus: both are a pick the run owes.
 */
export function expeditionSalvageValue(expedition:Expedition):number {
  const {run}=expedition;
  if(run.phase!=='reward'||!DRAFT_REWARDS.includes(currentNode(expedition).reward))return 0;
  if(!expeditionRewardOffers(expedition).length)return CACHE_SALVAGE.empty;
  return run.bonusDraft?0:CACHE_SALVAGE.pass;
}
/** True when the pending reward can end without a card: a salvaged or empty Cache, or a medical or supply stop. */
export function expeditionClaimPending(expedition:Expedition):boolean {
  if(expedition.run.phase!=='reward')return false;
  const {reward}=currentNode(expedition);
  return DRAFT_REWARDS.includes(reward)?expeditionSalvageValue(expedition)>0:['healing','supplies'].includes(reward);
}
/** Medical/supply adapters apply their receipt first; this boundary commits it once. Declining a Cache also ends here and settles its pity. */
export function claimExpeditionResources(expedition:Expedition,resources:RunResources,signal?:RewardSourceId,hazard=false):Expedition {
  const node=currentNode(expedition);
  const draft=DRAFT_REWARDS.includes(node.reward);
  if(!expeditionClaimPending(expedition))throw new Error('No resource reward is pending');
  if(!isValidRunResources(resources)||resources.health<=0)throw new Error('Invalid resource receipt');
  if(hazard)requireHazard(expedition,signal);
  const offered=signal===undefined?{options:[]}:expeditionSignalOffer(expedition);
  return snapshot(withSignal({...finishReward(withoutRerollSpend(expedition.run)),...(draft&&expedition.run.version===3?{luck:settledLuck(expedition)}:{})},signal,offered,node.depth+1,hazard&&signal?expeditionHazardWager(expedition,signal):null,expedition.build),expedition.build,resources,expedition);
}
export function chooseExpeditionRoute(expedition:Expedition,nodeId:string,detour?:DetourChoice):Expedition {
  assertExpedition(expedition);return snapshot(enterRoom(expedition.run,nodeId,undefined,detour),expedition.build,expedition.resources,expedition);
}
/** Separate from generic routing, so skip/continue can never authorize the sacrifice. */
export function authorizeExpeditionDestruction(expedition:Expedition):Expedition {
 if(currentNode(expedition).templateId!=='manual-control-chamber')throw new Error('Not at manual controls');
 return snapshot(enterRoom(expedition.run,currentNode(expedition).next[0],'destroy-ship'),expedition.build,expedition.resources,expedition);
}
export function defeatExpedition(expedition:Expedition):Expedition {
  assertExpedition(expedition);return snapshot(endRun(expedition.run),expedition.build,expedition.resources,expedition);
}
/** The held spread and the wager are separate receipts. New writes always use the full tally. */
export function expeditionSaveFields(expedition:Expedition,counts?:ProtocolCheckpoint['protocolTriggers']){
  const {wager,heldSpread,...fields}=expedition;
  const {run}=fields;
  return {...fields,...(counts?{protocolTriggers:counts}:{}),
    ...(run.pendingChoice?{heldSpread:heldSpread??'current'}:{}),
    ...(run.signal?.wagerRule===1?{wagerCatalog:wager?.catalog??'current'}:{}),
  };
}

export function expeditionCheckpoint(expedition:Expedition,savedAt:number,runtime:ExpeditionRuntimeState={}):RunCheckpoint {
  assertExpedition(expedition);
  const checkpoint:RunCheckpoint={version:1,savedAt,...expeditionSaveFields(expedition),...runtime};
  const serialized=serializeCheckpoint(checkpoint);if(!serialized)throw new Error('Expedition is not at a save boundary');
  return parseCheckpoint(serialized)!;
}
export function restoreExpedition(checkpoint:RunCheckpoint):Expedition {
  const serialized=serializeCheckpoint(normalizeCheckpoint(checkpoint));if(!serialized)throw new Error('Invalid checkpoint');
  const valid=parseCheckpoint(serialized)!,{pendingChoice,pendingChoiceForm,pendingModuleDecision,...run}=valid.run;
  const historical=hasHistoricalCatalog(valid);
  const wager=run.signal?.wagerRule===1?Object.freeze({
    depth:run.signal.depth,catalog:valid.wagerCatalog??(historical?'historical':'current'),
  } as const):undefined;
  const restored=snapshot(run,valid.build.kit||valid.build.rig?valid.build:{...valid.build,rig:'breacher'},valid.resources,{...valid,wager});
  if(!pendingChoice)return restored;
  const revision=valid.heldSpread??(historical?'historical':'current');
  const select=(heldSpread:HeldSpread)=>snapshot({...run,pendingChoice,...(pendingChoiceForm?{pendingChoiceForm}:{}),...(pendingModuleDecision?{pendingModuleDecision}:{})},restored.build,restored.resources,{...restored,heldSpread});
  const eligible=(selected:Expedition)=>{
    const offer=expeditionRewardOffers(selected).find(card=>card.key===pendingChoice);
    return !!(offer&&(isNewHandling(offer,selected.build)||moduleHandlingFor(selected.build,offer,currentNode(selected).depth)))||
      (!!offer||pendingChoice==='claim'&&expeditionClaimPending(selected))&&
      expeditionSignalOptions(selected,pendingChoice==='claim'?undefined:pendingChoice).length>0;
  };
  const selected=select(revision);
  if(eligible(selected))return selected;
  // Only pre-catalog records can need the original late draft.
  if(!valid.heldSpread&&!historical&&!usesHandlingDraft(run)&&Object.keys(valid.protocolTriggers??{}).length<CAPSTONE_IDS.length&&
    currentNode(restored).depth>=DRAFT_TUNING.lateMoveMinDepth){
    const legacy=select('legacy-late');
    if(eligible(legacy))return legacy;
  }
  return restored;
}

/** Free allocation and paid receipts stay at this service until explicit departure. */
export function markExpeditionAllocation(expedition:Expedition,resources:RunResources):Expedition{
 const node=currentNode(expedition);if(expedition.run.phase!=='reward'||!['healing','supplies'].includes(node.reward))throw new Error('Service unavailable');
 return snapshot({...expedition.run,service:{nodeId:node.id,allocationClaimed:true,purchases:expedition.run.service?.purchases??[]}},expedition.build,resources,expedition);
}
export function recordExpeditionPurchase(expedition:Expedition,id:ServiceId,resources:RunResources,build:BuildState=expedition.build):Expedition{
 const node=currentNode(expedition);if(expedition.run.phase!=='reward'||!['healing','supplies'].includes(node.reward)||!serviceStock(expedition.run,id)||expedition.resources.credits<serviceCost(id,node.depth))throw new Error('Purchase unavailable');
 if(resources.credits!==expedition.resources.credits-serviceCost(id,node.depth))throw new Error('Invalid purchase receipt');
 const tokens=expedition.run.rerollTokens??0;if(id==='reroll'&&tokens>=3)throw new Error('Reroll storage full');
 return snapshot({...expedition.run,...(id==='reroll'?{rerollTokens:tokens+1}:{}),...(id==='revive'?{finaleRevive:true as const}:{}),service:{nodeId:node.id,allocationClaimed:expedition.run.service?.allocationClaimed??false,purchases:[...(expedition.run.service?.purchases??[]),id]}},build,resources,expedition);
}
