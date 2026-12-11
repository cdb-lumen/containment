import { STATIONS, isStationId, isStationEdition, stationsInEdition, STATION_LINKS, stationCard, isStationCardId, stationForLink, stationLinks, linkPartner, followUpKey, parseFollowUpKey } from './stations';
import {isHandlingId,isModuleDecision,isHandlingForm} from './handlingVariants';
import {possibleHazardWager} from './hazardWagers';
import {HAZARD_KINDS,signalReward} from './types';
import type { RoomKind, RunGraph, RunNode, RunPhase, RunState, TemplateId } from './types';

import {SERVICE_IDS,SERVICE_CATALOG,DETOUR_DEPTHS,GUARDIAN_SUPPLY_DEPTH,type DetourChoice} from './economy';
import {isJunction} from './shipConditions';
import {CORE_DIVISION_IDS,HAZARD_MIN_DEPTH,REWARD_SOURCE_IDS,isDraftableAbility} from './divisions';
import {DRAFT_TUNING,openingDivision} from './cacheDraft';
import {progressionFor} from './progression';
import {ROOM_STORY_ROUTE} from './storyRooms';
const SERVICE_RECEIPT_LIMIT=SERVICE_IDS.reduce((sum,id)=>sum+SERVICE_CATALOG[id].stock,0);
export const RUN_LENGTH = 20;
export const runLength=(version:1|2|3=3)=>version===1?6:version===2?12:RUN_LENGTH;
export const ACT_NAMES=["Cargo", "Quarantine", "The Core"] as const;

export const ROOM_KIND_LABELS: Readonly<Record<RoomKind, string>> = Object.freeze({
  combat: 'Standard encounter', medical: 'Medical station', armory: 'Supply cache',
  elite: 'Elite encounter', boss: 'Final boss',
});
export const ROOM_REWARD_LABELS: Readonly<Record<RunNode['reward'], string>> = Object.freeze({
  upgrade: 'Mutation', healing: 'Healing', supplies: 'Ammo and supplies',
  'rare-upgrade': 'Rare mutation', victory: 'Victory',
});

/** Labels describe future host rewards; this module does not award resources. */
export function getRouteLabel(node: RunNode): string {
  const encounter = node.id.endsWith('r3-safe') ? 'Safer encounter' : ROOM_KIND_LABELS[node.kind];
  return `${encounter} · ${ROOM_REWARD_LABELS[node.reward]}`;
}

function isSeed(seed: unknown): seed is number {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}

/** Private Mulberry32 stream. No clock, Math.random, or mutable global state. */
function randomFor(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

function shuffle<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** Every choice advances one depth, so all eight legal routes end after six rooms. */
function generateLegacyRun(seed: number): RunGraph {
  if (!isSeed(seed)) throw new RangeError('Run seed must be an unsigned 32-bit integer.');
  const random = randomFor(seed);
  const templates = shuffle<TemplateId>([
    'receiving', 'forklift-loop', 'cold-aisle', 'freight-crossing',
    'pump-ring', 'specimen-bay', 'security-lock',
  ], random);
  const layers = [
    ['r0-start'],
    shuffle(['r1-medical', 'r1-armory'], random),
    ['r2-combat'],
    shuffle(['r3-safe', 'r3-elite'], random),
    shuffle(['r4-medical', 'r4-armory'], random),
    ['r5-boss'],
  ].map(layer => layer.map(id => `${seed}:${id}`));
  let templateIndex = 0;
  const nodes: RunNode[] = [];
  for (let depth = 0; depth < layers.length; depth += 1) {
    for (const id of layers[depth]) {
      const kind: RoomKind = id.endsWith('boss') ? 'boss'
        : id.endsWith('elite') ? 'elite'
        : id.endsWith('medical') ? 'medical'
        : id.endsWith('armory') ? 'armory' : 'combat';
      const reward: RunNode['reward'] = kind === 'boss' ? 'victory'
        : kind === 'elite' ? 'rare-upgrade'
        : kind === 'medical' ? 'healing'
        : kind === 'armory' ? 'supplies' : 'upgrade';
      nodes.push(Object.freeze({
        id, depth, kind, reward,
        templateId: kind === 'boss' ? 'reactor-vault' : templates[templateIndex++ % templates.length],
        next: Object.freeze([...(layers[depth + 1] ?? [])]),
      }));
    }
  }
  return Object.freeze({ seed, startId: layers[0][0], bossId: layers[5][0], nodes: Object.freeze(nodes) });
}

/** New runs use three acts; version one remains byte-for-byte deterministic for old saves. */
import {orderRoom,type RoomOrder} from './orderJunctions';

export function generateRun(seed:number,version:1|2|3=3,order?:RoomOrder):RunGraph{
 if(version===3)return generateStoryRun(seed,order);
 if(version===1)return generateLegacyRun(seed);
 if(!isSeed(seed))throw new RangeError('Run seed must be an unsigned 32-bit integer.');
 const random=randomFor(seed),decks:TemplateId[][]=[
  shuffle<TemplateId>(['receiving','forklift-loop','freight-crossing','rail-depot'],random),
  shuffle<TemplateId>(['cold-aisle','specimen-bay','quarantine-cross','cryo-gallery','filtration'],random),
  shuffle<TemplateId>(['pump-ring','security-lock','turbine-hall','waste-processing','power-conduits','hive-approach'],random),
 ];
 const kinds:RoomKind[][]=[['combat'],['combat','elite'],['medical','armory'],['elite'],['combat'],['combat','elite'],['medical','armory'],['elite'],['combat'],['combat','elite'],['medical','armory'],['boss']];
 const layers=kinds.map((list,depth)=>shuffle(list,random).map(kind=>({id:`${seed}:v2-r${depth}-${kind}`,kind})));
 const nodes:RunNode[]=layers.flatMap((layer,depth)=>layer.map(({id,kind})=>Object.freeze({id,depth,kind,
  templateId:kind==='boss'?'reactor-vault' as const:decks[Math.floor(depth/4)][depth%4],
  reward:kind==='boss'?'victory' as const:kind==='elite'?'rare-upgrade' as const:kind==='medical'?'healing' as const:kind==='armory'?'supplies' as const:'upgrade' as const,
  next:Object.freeze((layers[depth+1]??[]).map(n=>n.id)),
 })));
 return Object.freeze({seed,nodes:Object.freeze(nodes),startId:layers[0][0].id,bossId:layers[11][0].id});
}

/** Twenty encounters, with rewards independent from encounter kind. Legacy saves keep their graphs. */
function generateStoryRun(seed:number,order?:RoomOrder):RunGraph {
 if(!isSeed(seed))throw new RangeError('Run seed must be an unsigned 32-bit integer.');
 const id=(depth:number)=>`${seed}:v3-r${depth}`;
 const nodes:RunNode[]=ROOM_STORY_ROUTE.map((_,depth)=>Object.freeze({
  id:id(depth),depth,templateId:ROOM_STORY_ROUTE[orderRoom(order,depth).depth].templateId,
  kind:depth===5||orderRoom(order,depth).depth===15?'elite' as const:'combat' as const,
  reward:depth===19?'victory' as const:depth===5||depth===15?'rare-upgrade' as const:
   [3,11].includes(depth)?'healing' as const:[7,14,18].includes(depth)?'supplies' as const:'upgrade' as const,
  next:Object.freeze(depth===19?[]:[id(depth+1)]),
 }));
 return Object.freeze({seed,nodes:Object.freeze(nodes),startId:id(0),bossId:id(19)});
}

export function freezeRunState(state: RunState): RunState {
  return Object.freeze({
    ...state,
    completedNodeIds: Object.freeze([...state.completedNodeIds]),
    ...(state.liaison ? {liaison:state.liaison} : {}),
    ...(state.swapped ? {swapped:Object.freeze([...state.swapped])} : {}),
    ...(state.roomOrder ? {roomOrder:Object.freeze({...state.roomOrder})} : {}),
    ...(state.junctions ? {junctions:Object.freeze({...state.junctions})} : {}),
    ...(state.contract ? {contract:Object.freeze({...state.contract})} : {}),
    ...(state.service ? {service:Object.freeze({...state.service,purchases:Object.freeze([...state.service.purchases])})} : {}),
    ...(state.detour ? {detour:Object.freeze({...state.detour})} : {}),
    ...(state.stationClaims ? {stationClaims:Object.freeze({...state.stationClaims})} : {}),
    ...(state.signal ? {signal:Object.freeze({...state.signal})} : {}),
  });
}

export function createRun(seed: number): RunState {
  const graph = generateRun(seed);
  return freezeRunState({ version: 3, seed, runStructure:1, currentNodeId: graph.startId, completedNodeIds: [], phase: 'combat',draftRoll:0 });
}

const PHASES: readonly RunPhase[] = ['rig-select', 'starting-boon', 'combat', 'reward', 'route', 'complete', 'dead'];
const STATE_KEYS = ['version', 'seed', 'currentNodeId', 'completedNodeIds', 'phase'];

/** The active roll cannot be regenerated by the pre-handling late-spread rules. */
export const usesHandlingDraft = (run: RunState): boolean =>
  (run.draftRoll??0)>=(run.handlingDraftFromRoll??Infinity);

/** Validate an ordered path, not just membership in the generated graph.
 * Combat/dead exclude the current room; reward/route/complete include it.
 * Only the boss can complete a run, and the boss never has a reward/route phase.
 */
export function isValidRunState(value: unknown): value is RunState {
  return validRunState(value, false);
}

/** Restore an otherwise valid checkpoint with a misplaced, well-formed signal. */
export function normalizeCheckpointSignal(value: unknown): unknown {
  const signal=(value as RunState|null)?.signal;
  if (!signal?.stationEdition && !signal?.reward && !signal?.wagerRule && !isValidRunState(value) && validRunState(value, true)) {
    const { signal: _signal, ...run } = value;
    return run;
  }
  return value;
}
export function normalizeCheckpointBonus(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const {bonusDraft,installPrototypeSeen:_seen,...rest}=value as Record<string,unknown>;
  return !Object.hasOwn(rest,'bonusDraftReason')&&bonusDraft===true&&!bonusDraftRoom(rest)?rest:value;
}
function bonusDraftRoom(record: Record<string,unknown>): boolean {
  if(record.version!==3||record.phase!=='reward'||!isSeed(record.seed))return false;
  const node=generateRun(record.seed,3,record.roomOrder as RoomOrder|undefined).nodes.find(node=>node.id===record.currentNodeId);
  return node?.reward==='upgrade'||node?.reward==='rare-upgrade';
}
function validRunState(value: unknown, ignoreSignalDepth: boolean): value is RunState {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (!STATE_KEYS.every(key => Object.hasOwn(record,key)) || keys.some(key=>!STATE_KEYS.includes(key)&&!['runStructure','roomOrder','guardianRoute','weaponLessons','contract','junctions','draftRoll','bonusDraft','bonusDraftReason','bonusDraftCost','wagerRule','hazardPayout','installPrototypeSeen','startingForm','pendingChoice','pendingChoiceForm','pendingModuleDecision','supportDraftFromRoll','moduleDraftFromRoll','handlingDraftFromRoll','service','detour','rerollTokens','finaleRevive','signal','luck','swapped','liaison','stationClaims','recipePin','followUps','openingCore'].includes(key)))return false;
  if(Object.hasOwn(record,'liaison')&&(record.version!==3||!CORE_DIVISION_IDS.some(id=>id===record.liaison)))return false;
  // The repeated Core only shapes the Starting Cache, so no later save carries it.
  if(Object.hasOwn(record,'openingCore')&&(record.version!==3||record.phase!=='starting-boon'||!openingDivision(record.openingCore)))return false;
  if(record.swapped!==undefined){const out=record.swapped;if(record.version!==3||!Array.isArray(out)||!out.length||out.length>32||new Set(out).size!==out.length||!out.every(isDraftableAbility))return false;}
  if(Object.hasOwn(record,'pendingChoiceForm')&&(!isHandlingForm(record.pendingChoiceForm)||
    typeof record.pendingChoice!=='string'||!isHandlingId(record.pendingChoice)))return false;
  if(Object.hasOwn(record,'pendingModuleDecision')&&(!isModuleDecision(record.pendingModuleDecision)||
    Object.hasOwn(record,'pendingChoiceForm')||typeof record.pendingChoice!=='string'||!record.pendingChoice.startsWith('overclock:')))return false;
  if(Object.hasOwn(record,'startingForm')&&(record.version!==3||!isHandlingForm(record.startingForm)))return false;
  if(Object.hasOwn(record,'supportDraftFromRoll')&&(typeof record.moduleDraftFromRoll!=='number'||
    ![0,1,2].includes(record.supportDraftFromRoll as number)||Number(record.supportDraftFromRoll)<record.moduleDraftFromRoll||
    Number(record.supportDraftFromRoll)>(typeof record.draftRoll==='number'?record.draftRoll:0)))return false;
  if(Object.hasOwn(record,'moduleDraftFromRoll')&&(record.version!==3||typeof record.handlingDraftFromRoll!=='number'||
    ![0,1,2].includes(record.moduleDraftFromRoll as number)||Number(record.moduleDraftFromRoll)<record.handlingDraftFromRoll||
    Number(record.moduleDraftFromRoll)>(typeof record.draftRoll==='number'?record.draftRoll:0)))return false;
  if(Object.hasOwn(record,'handlingDraftFromRoll')&&(record.version!==3||(record.phase!=='reward'&&record.phase!=='starting-boon')||
    (record.handlingDraftFromRoll!==0&&record.handlingDraftFromRoll!==1&&record.handlingDraftFromRoll!==2)||
    record.handlingDraftFromRoll>(typeof record.draftRoll==='number'?record.draftRoll:0)))return false;
  if(record.pendingChoice!==undefined&&(record.phase!=='reward'&&record.phase!=='starting-boon'||typeof record.pendingChoice!=='string'||!record.pendingChoice.length||record.pendingChoice.length>128))return false;
  if(record.installPrototypeSeen!==undefined&&(record.installPrototypeSeen!==true||record.bonusDraft!==true))return false;
  if(record.luck!==undefined&&(record.version!==3||!Number.isInteger(record.luck)||Number(record.luck)<0||Number(record.luck)>8))return false;
  if ((record.version !== 1 && record.version !== 2 && record.version !== 3) || !isSeed(record.seed) || typeof record.currentNodeId !== 'string') return false;
  if(record.signal!==undefined){
    const signal=record.signal as RunState['signal'];
    if(record.version!==3||!signal||typeof signal!=='object'||Array.isArray(signal)||
      !['depth,source','depth,hazard,source','depth,hazard,reward,source','depth,hazard,source,wagerRule','depth,hazard,reward,source,wagerRule'].includes(Object.keys(signal).filter(key=>key!=='stationEdition'&&key!=='stationKey'&&key!=='recipePin'&&key!=='part').sort().join(','))||
      !Number.isInteger(signal.depth)||signal.depth<0||signal.depth>=RUN_LENGTH||!REWARD_SOURCE_IDS.includes(signal.source))return false;
    if(Object.hasOwn(signal,'recipePin')&&(!isStationEdition(signal.stationEdition)||signal.stationEdition<6||!stationLinks(signal.stationEdition).some(link=>link.id===signal.recipePin)))return false;
    if(Object.hasOwn(signal,'stationEdition')&&!isStationEdition(signal.stationEdition))return false;
    // A Cache that promised a link's missing part names its own Division's link, carries no hazard and was recorded as offered.
    if(Object.hasOwn(signal,'part')){
      const link=isStationEdition(signal.stationEdition)&&signal.stationEdition>=8?stationLinks(signal.stationEdition).find(link=>link.id===signal.part):undefined;
      if(!link||linkPartner(link)!==signal.source||Object.hasOwn(signal,'hazard')||
        (record.followUps as Record<string,unknown>|undefined)?.[followUpKey(link.id,'part')]!==signal.depth)return false;
    }
    if(isStationId(signal.source)){
      const station=STATIONS[signal.source];
      if(!isStationEdition(signal.stationEdition)||!stationsInEdition(signal.stationEdition).includes(station.id)||signal.depth<station.minimumDepth||record.bonusDraft||
        !(signal.stationKey===station.tool&&stationCard(station.tool)?.kind==='station-tool'||stationLinks(signal.stationEdition).some(link=>signal.stationKey===link.id&&link.sources.includes(station.id)&&signal.depth>=link.minDepth)))return false;
    }else if(Object.hasOwn(signal,'stationKey'))return false;
    const cost=signal.hazard===true?'hits':signal.hazard;
    if(Object.hasOwn(signal,'hazard')&&
      ((signal.hazard!==true&&!HAZARD_KINDS.some(kind=>kind!=='hits'&&kind===signal.hazard))||
        !CORE_DIVISION_IDS.some(id=>id===signal.source)))return false;
    if(Object.hasOwn(signal,'reward')&&(!Object.hasOwn(signal,'hazard')||
      !HAZARD_KINDS.some(kind=>kind===signal.reward)||signal.reward===cost))return false;
    const division=CORE_DIVISION_IDS.find(id=>id===signal.source);
    const reward=signalReward(signal);
    if(Object.hasOwn(signal,'wagerRule')&&signal.wagerRule!==1)return false;
    if((signal.reward!==undefined||signal.wagerRule===1)&&
      (!division||!cost||!reward||!possibleHazardWager(record.seed,signal.depth,division,cost,reward,signal.wagerRule===1)))return false;
  }
  if(record.runStructure!==undefined&&(record.runStructure!==1||record.version!==3))return false;
  if(record.rerollTokens!==undefined&&(!Number.isInteger(record.rerollTokens)||Number(record.rerollTokens)<0||Number(record.rerollTokens)>3))return false;
  if(record.service!==undefined){const q=record.service as RunState['service'];if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).sort().join(',')!=='allocationClaimed,nodeId,purchases'||q.nodeId!==record.currentNodeId||typeof q.allocationClaimed!=='boolean'||!Array.isArray(q.purchases)||q.purchases.length>SERVICE_RECEIPT_LIMIT||q.purchases.length>0&&!q.allocationClaimed||Array.from({length:q.purchases.length},(_,i)=>i).some(i=>!Object.hasOwn(q.purchases,i))||q.purchases.some(id=>!SERVICE_IDS.includes(id)||id==='rig-return'&&(record.version!==3||!String(record.currentNodeId).endsWith(':v3-r7'))||id==='final-fitting'&&(record.version!==3||!String(record.currentNodeId).endsWith(':v3-r18')))||SERVICE_IDS.some(id=>q.purchases.filter(x=>x===id).length>SERVICE_CATALOG[id].stock))return false;}
  if(record.detour!==undefined){const q=record.detour as RunState['detour'];if(record.version!==3||!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).sort().join(',')!=='choice,depth'||!Number.isInteger(q.depth)||!DETOUR_DEPTHS.some(d=>d+1===q.depth)||!['direct','salvage'].includes(q.choice))return false;}
  if(record.draftRoll!==undefined&&(record.version===1||!Number.isInteger(record.draftRoll)||Number(record.draftRoll)<0||Number(record.draftRoll)>2))return false;
  if (typeof record.phase !== 'string' || !PHASES.includes(record.phase as RunPhase)) return false;
  if (!Array.isArray(record.completedNodeIds) || record.completedNodeIds.length > RUN_LENGTH) return false;
  if (!record.completedNodeIds.every(id => typeof id === 'string')) return false;
  const graph = generateRun(record.seed,record.version as 1|2|3);
  const current = graph.nodes.find(node => node.id === record.currentNodeId);
  if (!current) return false;
  if(record.roomOrder!==undefined){
    const order=record.roomOrder;
    if(record.runStructure!==1||!order||typeof order!=='object'||Array.isArray(order))return false;
    for(const depth of [5,13]){
      const choice=(order as RoomOrder)[depth];
      if(current.depth>depth ? choice!=='direct'&&choice!=='salvage' : choice!==undefined)return false;
    }
    if(Object.keys(order).some(key=>key!=='5'&&key!=='13'))return false;
  }
  if(record.contract!==undefined){
    const contract=record.contract as RunState['contract'];
    if(record.runStructure!==1||!contract||typeof contract!=='object'||Array.isArray(contract)||Object.keys(contract).some(key=>!['earned','progress','lastPayout'].includes(key))||(contract.lastPayout!==undefined&&typeof contract.lastPayout!=='boolean')||!Number.isFinite(contract.progress)||contract.progress<0||contract.progress>20000||!Number.isInteger(contract.earned)||contract.earned<0||contract.earned>3)return false;
  }
  if(record.junctions!==undefined){
    if(record.runStructure!==1||!record.junctions||typeof record.junctions!=='object'||Array.isArray(record.junctions))return false;
    if(Object.entries(record.junctions).some(([key,value])=>key!==String(Number(key))||!isJunction(Number(key))||Number(key)>current.depth||(value!=='direct'&&value!=='salvage')))return false;
  }
  if(record.bonusDraft!==undefined&&(record.bonusDraft!==true||!bonusDraftRoom(record)))return false;
  if(Object.hasOwn(record,'bonusDraftReason')){
    const signal=record.signal as RunState['signal'];
    if((record.bonusDraftReason!=='jam'&&record.bonusDraftReason!=='lockout')||record.bonusDraft!==true||current.reward!=='upgrade'||current.depth<HAZARD_MIN_DEPTH||progressionFor(current).guardian||
      signal?.depth!==current.depth||signal.hazard!==undefined||(record.bonusDraftReason==='lockout'?signal.source!=='overclock':!CORE_DIVISION_IDS.some(id=>id===signal.source)))return false;
  }
  if(Object.hasOwn(record,'wagerRule')&&(record.wagerRule!==1||!Object.hasOwn(record,'bonusDraftCost')))return false;
  if(Object.hasOwn(record,'bonusDraftCost')){
    const cost=HAZARD_KINDS.find(kind=>kind!=='lockout'&&kind===record.bonusDraftCost);
    if(record.bonusDraftReason!=='lockout'||!cost||!CORE_DIVISION_IDS.some(source=>
      possibleHazardWager(Number(record.seed),current.depth,source,cost,'lockout',record.wagerRule===1)))return false;
  }
  const payoutKind=signalReward(record.signal as RunState['signal']);
  const owesPayout=record.phase==='reward'&&(payoutKind==='swift'||payoutKind==='misfire');
  if(owesPayout!==Object.hasOwn(record,'hazardPayout'))return false;
  if(owesPayout&&(typeof record.hazardPayout!=='number'||!Number.isFinite(record.hazardPayout)||record.hazardPayout<0||
    (payoutKind==='swift'?record.hazardPayout>DRAFT_TUNING.hazard.swiftHeal:record.hazardPayout!==DRAFT_TUNING.hazard.misfireCredits)))return false;
  if(record.finaleRevive!==undefined&&(record.finaleRevive!==true||record.version!==3||current.depth<18))return false;
  // A signal names the reward source of the room being fought or the one about to be entered.
  if(!ignoreSignalDepth&&record.signal!==undefined){const depth=(record.signal as NonNullable<RunState['signal']>).depth;if(depth!==current.depth&&!(record.phase==='route'&&depth===current.depth+1))return false;}
  // A hazard rides only on a signal for an ordinary Cache room at or past the hazard depth, and never into a bonus Cache.
  if(!ignoreSignalDepth&&(record.signal as RunState['signal'])?.hazard){
    const {depth,hazard,reward}=record.signal as NonNullable<RunState['signal']>,target=depth===current.depth?current:graph.nodes.find(node=>current.next.includes(node.id));
    if(!target||target.reward!=='upgrade'||depth<HAZARD_MIN_DEPTH||record.bonusDraft)return false;
    // Legacy hits checkpoints may already contain a signal from before Guardian offers were excluded.
    if((hazard!==true||reward!==undefined)&&progressionFor(target).guardian)return false;
  }
  if(!ignoreSignalDepth&&isStationId((record.signal as RunState['signal'])?.source)){
    const signal=record.signal as NonNullable<RunState['signal']>;
    const target=signal.depth===current.depth?current:graph.nodes.find(node=>current.next.includes(node.id)&&node.depth===signal.depth);
    if(!target||target.reward!=='upgrade'||progressionFor(target).guardian)return false;
  }
  if(Object.hasOwn(record,'recipePin')&&(record.version!==3||!stationLinks(7).some(link=>link.id===record.recipePin)))return false;
  if(Object.hasOwn(record,'followUps')){
    const followUps=record.followUps;
    if(record.version!==3||!followUps||typeof followUps!=='object'||Array.isArray(followUps))return false;
    const entries=Object.entries(followUps);
    // One follow-up per signal step, each for an ordinary Cache already reached or the one ahead.
    const latest=current.depth+(record.phase==='route'?1:0);
    if(!entries.length||new Set(entries.map(([,depth])=>depth)).size!==entries.length||
      entries.some(([key,depth])=>!parseFollowUpKey(key,8)||!Number.isInteger(depth)||Number(depth)<STATIONS.gunnery.minimumDepth||Number(depth)>latest||
        !graph.nodes.some(node=>node.depth===depth&&node.reward==='upgrade'&&!progressionFor(node).guardian)))return false;
    // A part or a link is only ever named for a tool already held, so its tool was claimed in an earlier Cache.
    // A tool offer needs no claim: the player may have declined it.
    const claims=record.stationClaims as Record<string,unknown>|undefined;
    if(entries.some(([key,depth])=>{
      const {link,stage}=parseFollowUpKey(key,8)!;
      if(stage==='tool')return false;
      const claimed=claims?.[STATIONS[stationForLink(link)].tool];
      return typeof claimed!=='number'||claimed>=Number(depth);
    }))return false;
  }
  if(Object.hasOwn(record,'stationClaims')){
    const claims=record.stationClaims as RunState['stationClaims'];
    if(record.version!==3||!claims||typeof claims!=='object'||Array.isArray(claims)||
      !Object.keys(claims).length||new Set(Object.values(claims)).size!==Object.keys(claims).length||
      Object.keys(claims).some(key=>!isStationCardId(key)))return false;
    const validClaim=(depth:number|undefined,min:number)=>depth!==undefined&&Number.isInteger(depth)&&depth>=min&&
      (depth<current.depth||depth===current.depth&&record.phase==='route')&&
      Array.isArray(record.completedNodeIds)&&record.completedNodeIds.some(id=>graph.nodes.some(node=>node.id===id&&node.depth===depth&&node.reward==='upgrade'&&!progressionFor(node).guardian));
    for (const station of Object.values(STATIONS)) {
      if (Object.hasOwn(claims,station.tool)&&!validClaim(claims[station.tool],station.minimumDepth)) return false;
    }
    for (const link of STATION_LINKS) {
      if (!Object.hasOwn(claims,link.id)) continue;
      const depth=claims[link.id];
      if (!validClaim(depth,link.minDepth)||link.requiresAll.some(req=>req.kind==='tool'&&
        (claims[req.id]===undefined||claims[req.id]!>=depth!))) return false;
    }
  }
  if(record.service!==undefined&&(!['reward','route'].includes(String(record.phase))||!['healing','supplies'].includes(current.reward)))return false;
  if(record.service!==undefined&&(record.service as NonNullable<RunState['service']>).purchases.includes('route-ammo')&&(!record.guardianRoute||current.depth!==GUARDIAN_SUPPLY_DEPTH))return false;
  if(record.weaponLessons!==undefined&&(record.version!==3||![1,2,3].some(value=>value===record.weaponLessons)))return false;
  if(record.guardianRoute!==undefined){
    const junctions=record.junctions as RunState['junctions'];
    if(record.runStructure!==1||current.depth<3||
      !(record.guardianRoute==='plate-breaker'&&junctions?.[3]==='direct'||record.guardianRoute==='brood'&&junctions?.[3]==='salvage'))return false;
  }
  if(record.detour!==undefined){
    const detour=record.detour as NonNullable<RunState['detour']>;
    if(detour.depth!==current.depth)return false;
    const junctions=record.junctions as RunState['junctions'];
    if(record.runStructure===1&&isJunction(current.depth)&&junctions?.[current.depth]!==detour.choice)return false;
  }
  if ((record.phase === 'starting-boon' || record.phase === 'rig-select') && (record.version !== 3 || current.id !== graph.startId)) return false;
  const completed = record.completedNodeIds as string[];
  const cleared = record.phase === 'reward' || record.phase === 'route' || record.phase === 'complete';
  if (completed.length !== current.depth + (cleared ? 1 : 0)) return false;
  if (record.phase === 'complete' && current.id !== graph.bossId) return false;
  if ((record.phase === 'reward' || record.phase === 'route') && current.id === graph.bossId) return false;
  const path = cleared ? completed : [...completed, current.id];
  if (path[0] !== graph.startId || path[path.length - 1] !== current.id) return false;
  if (new Set(path).size !== path.length) return false;
  for (let depth = 0; depth < path.length; depth += 1) {
    const node = graph.nodes.find(candidate => candidate.id === path[depth]);
    if (!node || node.depth !== depth) return false;
    if (depth > 0) {
      const previous = graph.nodes.find(candidate => candidate.id === path[depth - 1]);
      if (!previous?.next.includes(node.id)) return false;
    }
  }
  return true;
}

function requirePhase(state: RunState, phase: RunPhase): void {
  if (!isValidRunState(state)) throw new Error('Invalid run state.');
  if (state.phase !== phase) throw new Error(`Expected ${phase} phase; received ${state.phase}.`);
}

export function clearRoom(state: RunState): RunState {
  requirePhase(state, 'combat');
  const graph = generateRun(state.seed,state.version);
  return freezeRunState({
    ...state,
    completedNodeIds: [...state.completedNodeIds, state.currentNodeId],
    phase: state.currentNodeId === graph.bossId ? 'complete' : 'reward',
  });
}

/** Host calls after applying the pending reward exactly once. */
export function finishReward(state: RunState): RunState {
  requirePhase(state, 'reward');
  const {bonusDraft:_bonus,bonusDraftReason:_reason,bonusDraftCost:_cost,wagerRule:_rule,hazardPayout:_payout,installPrototypeSeen:_seen,pendingChoice:_choice,pendingChoiceForm:_form,pendingModuleDecision:_module,supportDraftFromRoll:_supportDraft,moduleDraftFromRoll:_moduleDraft,handlingDraftFromRoll:_handlingDraft,...rest}=state;
  return freezeRunState({ ...rest, phase: 'route' });
}

export function enterRoom(state: RunState, nextId: string, action?:'destroy-ship',detour?:DetourChoice): RunState {
  requirePhase(state, 'route');
  const current = generateRun(state.seed,state.version).nodes.find(node => node.id === state.currentNodeId)!;
  if (current.templateId === 'manual-control-chamber' && action !== 'destroy-ship') throw new Error('Explicit destruction authorization required.');
  if (!current.next.includes(nextId)) throw new Error('Requested room is not an available route.');
  const {signal:_previousSignal,...rest}=state;
  const advancing=state.signal?.depth===current.depth+1?state:rest;
  if(state.roomOrder&&(current.depth===5||current.depth===13)){
    const choice=detour==='salvage'?'salvage':'direct';
    const {service: _service,detour: _detour,...continuation}=advancing;
    return freezeRunState({...continuation,roomOrder:{...state.roomOrder,[current.depth]:choice},currentNodeId:nextId,phase:'combat',draftRoll:0});
  }
  if(detour!==undefined&&(state.version!==3||!DETOUR_DEPTHS.includes(current.depth as typeof DETOUR_DEPTHS[number])||!['direct','salvage'].includes(detour)))throw new Error('Preparation choice unavailable.');
  const {service: _service,detour: _detour,...continuation}=advancing;
  const junctions=state.runStructure&&isJunction(current.depth+1)?{...state.junctions,[current.depth+1]:detour??'direct'}:state.junctions;
  const guardianRoute=state.runStructure&&current.depth===2&&detour
    ?detour==='direct'?'plate-breaker':'brood':state.guardianRoute;
  return freezeRunState({ ...continuation, ...(guardianRoute?{guardianRoute}:{}), ...(junctions?{junctions}:{}), ...(detour?{detour:{depth:current.depth+1,choice:detour}}:{}),currentNodeId: nextId, phase: 'combat',...(state.version!==1?{draftRoll:0}:{}) });
}

/** Death is terminal and can occur only during an active room. */
export function endRun(state: RunState): RunState {
  requirePhase(state, 'combat');
  return freezeRunState({ ...state, phase: 'dead' });
}
