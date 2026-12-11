import { MAX_ACTIVE_ENEMIES } from '../constants';
import { isPayableStationCard, isStationId, STATION_LINKS, isStationCardId, stationCard, type GunneryLinkId, type StationCardId, type StationLinkId } from './stations';
import {handlingOf,isHandlingId,withoutHandling} from './handlingVariants';
import type {RewardCatalog} from './cacheDraft';
import {signalReward} from './types';
import {TRANSFORMATIVE_AUGMENT_IDS,type AugmentId} from '../abilities/augmentCatalog';
import {difficultyId} from '../difficulty';
import {isValidRunStatsSnapshot} from '../abilities/RunStats';
import { CombatSystem } from '../combat/CombatSystem';
import { isValidBuildState } from './builds';
import { stationStock, abilityDivision, abilityOfKey, boonMeta, coreCount, coreDivisions, CROSSLINK_MIN_DEPTH, kitOf, logisticsCardCount, LOGISTICS_LINK_THRESHOLD, ownsCore, crosslinkMinDepth, unmetRequirement, SINGULAR_CORES, WEAPON_CORES } from './divisions';
import { DRAFT_TUNING, fittedLast, acceptsOfferDecision, isNewHandling, levelableKeys, partOpen } from './cacheDraft';
import { checkpointHazardWager, expeditionRewardOffers, rerollCost, withoutRerollSpend } from './expedition';
import { CONTRACT_ENDS, contractIndex } from './contracts';
import { SERVICE_CATALOG } from './economy';
import { generateRun, isValidRunState, normalizeCheckpointBonus, normalizeCheckpointSignal, usesHandlingDraft } from './run';
import { ABILITY_CATALOG, NEUTRAL_DASH } from '../abilities/catalog';
import type { AbilityId } from '../abilities/contract';
import type { BuildState, MutationId, RunCheckpoint, RunResources, RunState } from './types';

/** Inject storage explicitly; this module never reads window or localStorage. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const CHECKPOINT_STORAGE_KEY = 'containment-depth:run:v1';
/** UTF-16 code units; the valid schema contains only bounded, known identifiers. */
export const MAX_CHECKPOINT_LENGTH = 16_384;
/** Persistence format limits, not gameplay balance or inventory capacity rules. */
export const CHECKPOINT_RESOURCE_LIMITS = Object.freeze({
  health: 10_000,
  armor: 10_000,
  credits: 1_000_000_000,
  grenades: 999,
  medkits: 999,
  magazine: 100_000,
  reserve: 100_000,
});

export type SaveCheckpointResult = Readonly<{
  /** skipped preserves the last completed-room save during combat. */
  status: 'saved' | 'skipped' | 'cleared' | 'invalid' | 'unavailable';
}>;

const WEAPONS = ['pistol', 'rifle', 'shotgun', 'plasma', 'rocket'] as const;
const RUN_KEYS = ['version', 'seed', 'currentNodeId', 'completedNodeIds', 'phase'] as const;

const LEGACY_CAPSTONE_IDS = ['thermal-shock','superconductor','brittle-impact','plasma-arc','meteor-slam','ground-fault','demolition-protocol','zero-kelvin','firestorm','storm-network'] as const;
const PRE_LOGISTICS_CAPSTONE_IDS = [...LEGACY_CAPSTONE_IDS,'flashover','cold-circuit','avalanche','live-fuse','comet-trail','short-circuit'] as const;
const FIRST_LOGISTICS_CAPSTONE_IDS = [...PRE_LOGISTICS_CAPSTONE_IDS,'icebreaker','backdraft','jumper-cable','body-check'] as const;
export const CAPSTONE_IDS = [...FIRST_LOGISTICS_CAPSTONE_IDS,'frost-pocket','flash-vent','return-stroke','deck-vise'] as const;
export const STATION_CAPSTONE_IDS = [...CAPSTONE_IDS, ...STATION_LINKS.map(link=>link.id), 'return-pad'] as const;
export function hasHistoricalCatalog(checkpoint: unknown): boolean {
  return typeof checkpoint === 'object' && checkpoint !== null &&
    exactRecord((checkpoint as {protocolTriggers?: unknown}).protocolTriggers, FIRST_LOGISTICS_CAPSTONE_IDS);
}

export type CapstoneId = typeof STATION_CAPSTONE_IDS[number];
export type ProtocolTriggers = Readonly<Record<typeof CAPSTONE_IDS[number],number> & Partial<Record<StationLinkId|'return-pad',number>>>;
export type HeldSpread = 'current' | 'historical' | 'legacy-late';
// Keep outcome indices stable across checkpoint versions. Return Round also
// packs the firing form that was fitted when the result was earned.
const GUNNERY_OUTCOMES = {
  'ice-stitch': ['Iced 1 behind shot','Iced 2 behind shot','Iced 3 behind shot','Hit 1 behind shot','Hit 2 behind shot','Hit 3 behind shot'],
  'bank-warrant': ['Banked target','Staggered heavy target','Staggered target','Hit target'],
  'pilot-light': ['Lit next target','Scorched 1 in line','Scorched 2 in line'],
  switchyard: ['Branched to 1','Branched to 2'],
  'return-round': ['Rebounded into mark','Rebounded into rear target'],
  'return-pad': ['Staggered 1 on return','Staggered 2 on return'],
  'cold-crossing': ['Froze 1 in lane','Froze 2 in lane','Staggered 1 in lane','Staggered 2 in lane','Froze 1, staggered 1 in lane'],
} satisfies Record<GunneryLinkId|'cold-crossing'|'return-pad', readonly string[]>;

export type LastProtocolOutcomes = Partial<Record<keyof typeof GUNNERY_OUTCOMES, number>>;
function isGunneryOutcomeLink(id: string): id is keyof typeof GUNNERY_OUTCOMES { return Object.hasOwn(GUNNERY_OUTCOMES,id); }
const GUNNERY_OUTCOME_OFFSETS = {'ice-stitch':1024,'bank-warrant':2048,'pilot-light':3072,switchyard:4096,'return-round':0,'cold-crossing':5120,'return-pad':6144} as const;
const RETURN_FORMS = ['original','a','b'] as const;
type ReturnForm = typeof RETURN_FORMS[number];
const RETURN_FORM_STRIDE = 256;

export function savedReturnForm(code: number | undefined): ReturnForm | undefined {
  return code === undefined ? undefined : RETURN_FORMS[Math.floor(code / RETURN_FORM_STRIDE)];
}

export function decodeProtocolOutcome(id: string, code: unknown): string | undefined {
  if (!isGunneryOutcomeLink(id) || typeof code !== 'number' || !Number.isSafeInteger(code) || code <= 0) return;
  if (id === 'return-round') {
    const form = savedReturnForm(code);
    if (!form) return;
    const result = code % RETURN_FORM_STRIDE, count = result - 2;
    // Carry Through kills the mark before earning a return. Do not compare
    // this paid form with the build's current fit, which may have changed.
    if (form === 'a' && result === 1) return;
    return GUNNERY_OUTCOMES[id][result - 1] ?? (count > 0 && count <= MAX_ACTIVE_ENEMIES ? `Returned through ${count}` : undefined);
  }
  // A code from another link must not decode merely because it has the same index.
  const offset = GUNNERY_OUTCOME_OFFSETS[id];
  return GUNNERY_OUTCOMES[id][code - offset - 1];
}

export function recordLastProtocolOutcome(last: LastProtocolOutcomes, id: CapstoneId, outcome: string, form: ReturnForm): void {
  if (!isGunneryOutcomeLink(id)) return;
  const index = GUNNERY_OUTCOMES[id].indexOf(outcome);
  const local = index >= 0 ? index + 1
    : id === 'return-round' ? Number(/^Returned through ([1-9]\d*)$/.exec(outcome)?.[1]) + 2 : 0;
  if (!local) return;
  const code = local + (id === 'return-round' ? RETURN_FORMS.indexOf(form) * RETURN_FORM_STRIDE
    : GUNNERY_OUTCOME_OFFSETS[id]);
  if (decodeProtocolOutcome(id,code) === outcome) last[id] = code;
}

export type ClosingLesson = Readonly<{id: string; text: string; cardName?: string}>;

/** Identity of an installed card in the first-payment history: a boon or station card id, or `ability:<id>` for an equipped Core. */
export function paymentSignature(build: BuildState, id: string): string | undefined {
  const ability = abilityOfKey(id);
  if (ability) return !ABILITY_CATALOG[ability].neutral && kitOf(build)[ABILITY_CATALOG[ability].slot] === ability ? 'held' : undefined;
  if (build.mutations.includes(id as MutationId)) return isHandlingId(id) ? handlingOf(build,id) ?? 'original' : 'held';
  if (build.stationCards?.some(card=>card===id)) return 'held';
}

export type ProtocolCheckpoint = RunCheckpoint & Readonly<{
  protocolTriggers?:Partial<ProtocolTriggers>;
  lastProtocolOutcomes?:LastProtocolOutcomes;
  heldSpread?:HeldSpread;
  wagerCatalog?:RewardCatalog;
  paymentHistory?:Readonly<Record<string,string>>;
  unreadLessons?:readonly ClosingLesson[];
  repeatReturnFit?:'a'|'b';
  /** A tactical Core the last ending asked to repeat, kept until a Cache that shows it is resolved. */
  repeatCore?:AbilityId;
  /** The pinned recipe the last ending asked to repeat, kept until a Cache that shows its card is resolved. */
  repeatRecipe?:StationLinkId;
  /** Held station cards with no way to pay, once their free reroll has been granted. The cards stay held as earned history. */
  retiredCards?:readonly StationCardId[];
  /** That free reroll, while the reroll store is full. It is added as soon as one is spent. */
  rerollOwed?:true;
}>;

function exactRecord(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const actual = Reflect.ownKeys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function boundedNumber(value: unknown, min: number, max: number, integer = false): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max &&
    (!integer || Number.isSafeInteger(value));
}

function validRun(value: unknown): value is RunState {
  if(typeof value!=='object'||value===null||Array.isArray(value))return false;
  const record=value as Record<string,unknown>;
  return RUN_KEYS.every(key=>Object.hasOwn(record,key)) &&
    boundedNumber(record.seed, 0, 0xffff_ffff, true) &&
    Array.isArray(record.completedNodeIds) && record.completedNodeIds.length <= 20 &&
    isValidRunState(withoutRerollSpend(value));
}

/** Exact bounded optional runtime data; unknown extension fields are rejected. */
export function isValidCheckpointExtensions(value: unknown): boolean {
  try {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
    const record = value as Record<string,unknown>;
    if (Object.hasOwn(record,'abilities') && (!exactRecord(record.abilities,['overdriveCharge']) || !boundedNumber(record.abilities.overdriveCharge,0,1))) return false;
    if (Object.hasOwn(record,'protocolTriggers')) {
      const counts=record.protocolTriggers;
      const stationKeys = counts && typeof counts==='object'
        ? STATION_CAPSTONE_IDS.filter(id=>!CAPSTONE_IDS.some(core=>core===id)&&Object.hasOwn(counts,id)) : [];
      const keys = stationKeys.length ? [...CAPSTONE_IDS,...stationKeys] : exactRecord(counts,CAPSTONE_IDS) ? CAPSTONE_IDS : exactRecord(counts,FIRST_LOGISTICS_CAPSTONE_IDS) ? FIRST_LOGISTICS_CAPSTONE_IDS : exactRecord(counts,PRE_LOGISTICS_CAPSTONE_IDS) ? PRE_LOGISTICS_CAPSTONE_IDS : LEGACY_CAPSTONE_IDS;
      if (!exactRecord(counts,keys) || !keys.every(id=>boundedNumber(counts[id],0,Number.MAX_SAFE_INTEGER,true))) return false;
    }
    if (Object.hasOwn(record,'lastProtocolOutcomes')) {
      const outcomes = record.lastProtocolOutcomes;
      if (!outcomes || typeof outcomes !== 'object' || Array.isArray(outcomes) ||
          !exactRecord(outcomes,Object.keys(outcomes))) return false;
      const counts = record.protocolTriggers as Record<string,number> | undefined;
      if (!Object.entries(outcomes).every(([id,code]) =>
        decodeProtocolOutcome(id,code) !== undefined && (counts?.[id] ?? 0) > 0)) return false;
    }
    if (Object.hasOwn(record,'stats') && !isValidRunStatsSnapshot(record.stats)) return false;
    return true;
  } catch { return false; }
}

// Project away unrelated boons. Each Cache removes the first held Core in
// replacement priority and appends an unowned Core after Thermal Shock.
const legacyThermalCoreOrders = (() => {
  const pending: MutationId[][] = [
    ['cryogenic','incendiary','thermal-shock'],
    ['incendiary','cryogenic','thermal-shock'],
  ];
  const orders = new Set<string>();
  while(pending.length){
    const order=pending.pop()!, key=order.join(',');
    if(orders.has(key))continue;
    orders.add(key);
    const victim=WEAPON_CORES.find(id=>order.includes(id));
    for(const core of WEAPON_CORES){
      if(!order.includes(core))pending.push([...order.filter(id=>id!==victim),core]);
    }
  }
  return orders;
})();

function validCheckpoint(value: unknown): value is ProtocolCheckpoint {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const optional = ['abilities','stats','difficulty','pendingRigDrill','repairDecision','protocolTriggers','lastProtocolOutcomes','heldSpread','wagerCatalog','paymentHistory','unreadLessons','repeatReturnFit','repeatCore','repeatRecipe','retiredCards','rerollOwed'].filter(key=>Object.hasOwn(value,key));
  if (!exactRecord(value, ['version', 'savedAt', 'run', 'build', 'resources', ...optional]) || !isValidCheckpointExtensions(value) ||
    value.version !== 1 || !boundedNumber(value.savedAt, 0, Number.MAX_SAFE_INTEGER, true) ||
    !validRun(value.run) ||
    !['rig-select','starting-boon','reward','route'].includes(value.run.phase) ||
    !isValidBuildState(value.build) ||
    !isValidRunResources(value.resources) || value.resources.health <= 0) {
    return false;
  }
  if(value.run.signal?.hazard==='lockout'){
    const kit=kitOf(value.build);
    if(!kit.tactical&&!kit.power)return false;
  }
  if(value.run.bonusDraftReason==='lockout'){
    // Old receipts imply the lockout cost. Split wagers record a different cost explicitly.
    const kit=kitOf(value.build);
    if((!value.run.bonusDraftCost&&!kit.tactical&&!kit.power)||!levelableKeys(value.build).length)return false;
  }
  // The pending Cache is the only checkpoint that still contains the payout.
  const {run,build,resources}=value;
  const {paymentHistory,unreadLessons,repeatReturnFit}=value as ProtocolCheckpoint;
  if (Object.hasOwn(value,'paymentHistory')) {
    if (!paymentHistory || !exactRecord(paymentHistory,Object.keys(paymentHistory)) ||
        Object.entries(paymentHistory).some(([id,fit])=>typeof fit!=='string'||paymentSignature(build,id)!==fit)) return false;
  }
  if (Object.hasOwn(value,'unreadLessons')) {
    if (run.phase!=='reward'||!Array.isArray(unreadLessons)||!unreadLessons.length||unreadLessons.length>64) return false;
    const ids=new Set<string>();
    const validText=(text:unknown,max:number)=>typeof text==='string'&&text.trim().length>0&&text.length<=max&&!/[\u0000-\u001f]/.test(text);
    for(const lesson of unreadLessons) {
      if(!lesson||!exactRecord(lesson,Object.hasOwn(lesson,'cardName')?['id','text','cardName']:['id','text'])||
          typeof lesson.id!=='string'||!validText(lesson.text,300)||
          Object.hasOwn(lesson,'cardName')&&!validText(lesson.cardName,120)) return false;
      const ordinary=/^boon:([a-z0-9-]+)(?:#[1-9][0-9]{0,8})?$/.exec(lesson.id);
      const card=ordinary?.[1]??lesson.id;
      if(ids.has(card)||!paymentSignature(build,card)) return false;
      // Boons and equipped Cores prove payment by history; links and Singulars by their trigger count.
      if(ordinary||abilityOfKey(card) ? !paymentHistory?.[card] : !((value.protocolTriggers as Record<string,number>|undefined)?.[card])) return false;
      ids.add(card);
    }
  }
  if(Object.hasOwn(value,'repeatReturnFit')&&(run.recipePin!=='return-round'||repeatReturnFit!=='a'&&repeatReturnFit!=='b'))return false;
  if(Object.hasOwn(value,'repeatCore')){
    const core=(value as ProtocolCheckpoint).repeatCore;
    const ability=typeof core==='string'&&Object.hasOwn(ABILITY_CATALOG,core)?ABILITY_CATALOG[core as AbilityId]:undefined;
    // A Core already equipped has answered its Repeat.
    if(run.phase==='rig-select'||!ability||ability.slot!=='tactical'||ability.neutral||kitOf(build).tactical===core)return false;
  }
  if(Object.hasOwn(value,'repeatRecipe')){
    const goal=(value as ProtocolCheckpoint).repeatRecipe;
    // Only an unfinished pin can be repeated, and a run carries one Repeat: a recipe or a Core.
    if(run.phase==='rig-select'||typeof goal!=='string'||goal!==run.recipePin||build.stationCards?.includes(goal as StationLinkId)||
      Object.hasOwn(value,'repeatCore'))return false;
  }

  if (Object.keys((value as ProtocolCheckpoint).lastProtocolOutcomes ?? {}).some(id =>
    !build.stationCards?.includes(id as GunneryLinkId))) return false;
  const tally=value.protocolTriggers;
  const shape=[LEGACY_CAPSTONE_IDS,PRE_LOGISTICS_CAPSTONE_IDS,FIRST_LOGISTICS_CAPSTONE_IDS,CAPSTONE_IDS,[...CAPSTONE_IDS,...STATION_LINKS.filter(link=>build.stationCards?.includes(link.id)).map(link=>link.id)]]
    .find(keys=>exactRecord(tally,keys));
  if(shape&&build.mutations.some(id=>(CAPSTONE_IDS as readonly string[]).includes(id)&&
    !(shape as readonly string[]).includes(id)))return false;
  if(value.heldSpread==='legacy-late'&&usesHandlingDraft(run))return false;
  if(value.heldSpread==='historical'&&run.supportDraftFromRoll!==undefined)return false;
  if(Object.hasOwn(value,'heldSpread')&&(!run.pendingChoice||
    value.heldSpread!=='current'&&value.heldSpread!=='historical'&&value.heldSpread!=='legacy-late'))return false;
  if(Object.hasOwn(value,'wagerCatalog')&&(run.signal?.wagerRule!==1||
    value.wagerCatalog!=='current'&&value.wagerCatalog!=='historical'))return false;
  const catalog=(value.wagerCatalog as RewardCatalog|undefined)??(hasHistoricalCatalog(value)?'historical':'current');
  const signal=run.signal;
  const stationCards=build.stationCards??[], stationClaims=run.stationClaims??{};
  if(stationCards.length!==Object.keys(stationClaims).length||stationCards.some(id=>stationClaims[id]===undefined))return false;
  if(Object.hasOwn(value,'retiredCards')){
    const retired=(value as ProtocolCheckpoint).retiredCards;
    if(!Array.isArray(retired)||!retired.length||new Set(retired).size!==retired.length||
      retired.some(id=>!stationCards.includes(id)||isPayableStationCard(id)))return false;
  }
  // Only a retired card can be owed a reroll.
  if(Object.hasOwn(value,'rerollOwed')&&((value as ProtocolCheckpoint).rerollOwed!==true||!(value as ProtocolCheckpoint).retiredCards))return false;
  const compensation=(value as ProtocolCheckpoint).retiredCards?1:0;
  if(signal?.stationEdition&&[1,2,4,6].includes(signal.stationEdition)&&
    stationCards.some(id=>id==='return-pad'||id==='cold-crossing'))return false;
  if(signal && isStationId(signal.source) && stationStock(signal.source,build,signal.depth,signal.stationEdition,signal.recipePin)!==signal.stationKey)return false;
  // A promised part is for a recipe the run has not finished: its tool is held, the part is still missing and a card
  // can supply it. No older issuer ever recorded a follow-up, or a station's turn in the rotation.
  if(signal?.part&&(stationCards.includes(signal.part)||!partOpen(build,signal.part,signal.depth)))return false;
  if(run.followUps&&signal?.stationEdition&&signal.stationEdition<8)return false;
  if(tally&&Object.hasOwn(tally,'return-pad')&&!stationCards.includes('return-pad'))return false;
  if(tally&&STATION_LINKS.some(link=>stationCards.includes(link.id)!==Object.hasOwn(tally,link.id)))return false;
  if(run.pendingChoice && (signal?.stationEdition || isStationCardId(run.pendingChoice)) && run.pendingChoice!=='claim'){
    const offers=expeditionRewardOffers({run,build,resources,heldSpread:value.heldSpread as HeldSpread|undefined,
      ...(signal?.wagerRule===1?{wager:{depth:signal.depth,catalog}}:{})});
    if(!offers.some(offer=>offer.key===run.pendingChoice))return false;
  }
  if(signal?.wagerRule===1){
    const graph=generateRun(run.seed,run.version,run.roomOrder);
    const current=graph.nodes.find(node=>node.id===run.currentNodeId)!;
    const ahead=run.phase==='route'&&signal.depth===current.depth+1;
    if(run.phase==='route'&&!ahead)return false;
    // In combat Continue uses the departure save. The first Cache still has
    // that build, even after a reroll or a held choice. The field workshop
    // can change the build on departure, but it leads to a non-wager room.
    if(ahead||run.phase==='reward'){
      const target=ahead?graph.nodes.find(node=>node.id===current.next[0]):current;
      const wager=target&&checkpointHazardWager(run,build,target,signal.source,catalog);
      if(!wager||wager.cost!==(signal.hazard===true?'hits':signal.hazard)||wager.reward!==signalReward(signal))return false;
    }
  }
  // The Module Cache receipt loses the original source and is written only
  // after a pick can change the build. Its coarse validation remains in run.ts.
  const clears=run.completedNodeIds.length;
  if(run.contract){
    const {earned,lastPayout}=run.contract;
    // The path has one clear per depth, starting at zero. Contracts settle on clear.
    const settlements=CONTRACT_ENDS.filter(end=>end<clears).length;
    if(earned>settlements-Number(lastPayout===false)||(lastPayout===true&&earned===0))return false;
  }
  const reward=signalReward(run.signal);
  const payout=run.hazardPayout, spend=run.rerollSpend, roll=run.draftRoll??0;
  let possibleSpend=0;
  // Free tokens are always spent first, so what a Cache's rolls cost is the price of its last rolls after a free prefix.
  // Tokens can only be bought at service stops, never between rolls of this Cache.
  let openingTokenLimit=3;
  if(Object.hasOwn(run,'rerollSpend')&&reward==='misfire'){
    const depth=run.signal!.depth;
    // Service receipts are cleared on departure. Count eligible stops on the completed path instead.
    const stops=run.version===1?0:generateRun(run.seed,run.version,run.roomOrder).nodes.filter(node=>
      node.depth<depth&&run.completedNodeIds.includes(node.id)&&(node.reward==='healing'||node.reward==='supplies')).length;
    const awards=contractIndex(run.seed)===0?run.contract?.earned??0:0;
    openingTokenLimit=Math.min(openingTokenLimit,stops*SERVICE_CATALOG.reroll.stock+awards+compensation);
  }
  // A retired card's reroll can arrive after one was already spent in this Cache.
  const legalSpends=roll+(run.rerollTokens??0)<=openingTokenLimit+compensation?[0]:[];
  if(reward==='misfire'&&payout!==undefined&&!run.rerollTokens){
    for(let draftRoll=roll-1;draftRoll>=0;draftRoll--){
      possibleSpend+=rerollCost({run:{...withoutRerollSpend(run),draftRoll},build,resources});
      if(draftRoll<=openingTokenLimit+compensation)legalSpends.push(possibleSpend);
    }
  }
  if(Object.hasOwn(run,'rerollSpend')&&
    (reward!=='misfire'||payout===undefined||!roll||!boundedNumber(spend,0,possibleSpend,true)||
      !legalSpends.some(legal=>Math.abs(legal-(spend as number))<1e-6)))return false;
  if(payout!==undefined){
    const {health,armor,credits}=resources, slack=1e-6;
    if(reward==='swift'&&(payout+slack<DRAFT_TUNING.hazard.swiftHeal||health+slack<payout)){
      const combat=new CombatSystem();
      combat.setBuild(build);
      const {maxHealth,maxArmor}=combat.mutationResources();
      if(health+slack<maxHealth||health+armor+slack<payout||
        (payout+slack<DRAFT_TUNING.hazard.swiftHeal&&
          (Math.abs(health-maxHealth)>slack||Math.abs(armor-maxArmor)>slack)))return false;
    }
    if(reward==='misfire'&&credits+(spend??possibleSpend)<payout)return false;
  }
  const triggers=(value as ProtocolCheckpoint).protocolTriggers, owned=build.mutations;
  const divisions=coreDivisions(build);
  // Before Division Protocol, Thermal Shock was a rare card with a mutation recipe,
  // not a gated Cross-link. Recognize the original acquisition order on legacy kits.
  const thermalIndex=owned.indexOf('thermal-shock');
  const beforeThermal=owned.slice(0,Math.max(0,thermalIndex));
  const kit=kitOf(build);
  const postThermalCores=owned.slice(thermalIndex+1).filter(id=>WEAPON_CORES.includes(id)).length;
  const missingRecipeCores=Number(!beforeThermal.includes('incendiary'))+Number(!beforeThermal.includes('cryogenic'));
  const legacyThermal=thermalIndex>=0&&(
    (beforeThermal.includes('incendiary')&&
      (beforeThermal.includes('cold-snap')||!build.kit&&beforeThermal.includes('cryogenic')))||
    // Ordinary Caches can replace Cores from the first reward. Ability swaps keep all
    // four preset slots filled and never install Evade or remove Cold Snap.
    // Weapon swaps append their Core without reducing the original recipe's Core count.
    (Object.keys(kit).length===4&&kit.dash!==NEUTRAL_DASH&&
      postThermalCores>0&&
      (beforeThermal.includes('cold-snap')||
        postThermalCores>=missingRecipeCores&&
        // Older builds could hold extra weapon mutations. Only replay the two-Core history.
        (owned.filter(id=>WEAPON_CORES.includes(id)).length!==2||
          legacyThermalCoreOrders.has(owned.filter(id=>id==='thermal-shock'||WEAPON_CORES.includes(id)).join(',')))))
  );
  const firstDepth=(id:MutationId)=>{
    if(id==='thermal-shock'&&legacyThermal)return 1;
    const meta=boonMeta(id);
    return meta.class==='crosslink'?crosslinkMinDepth(meta):
      meta.class==='singular'?DRAFT_TUNING.singularMinDepth:undefined;
  };
  const foughtWith=(id:MutationId)=>{
    const depth=firstDepth(id);
    return depth===undefined||clears>=depth+2;
  };
  if(triggers&&Object.entries(triggers).some(([id,count])=>count>0&&
    (isStationCardId(id) ? !stationCards.includes(id)||clears<(stationClaims[id]??Infinity)+2 : !owned.includes(id as MutationId)||!foughtWith(id as MutationId))))return false;
  // Reward and route include the current clear. A room start resumes the previous saved boundary.
  for(const id of owned){
    const meta=boonMeta(id), depth=firstDepth(id);
    if(depth!==undefined&&clears<depth+1)return false;
    if(meta.class==='singular'&&meta.division!=='logistics'&&coreCount(build,meta.division)<SINGULAR_CORES)return false;
    if(meta.class!=='crosslink'||id==='thermal-shock'&&legacyThermal)continue;
    if(!divisions.length)return false;
    if(meta.logisticsFollowup && unmetRequirement(id,withoutHandling({...build,mutations:build.mutations.filter(held=>held!==id)},id),clears-1))return false;
    if(meta.partner==='logistics'){
      if(logisticsCardCount(build)<LOGISTICS_LINK_THRESHOLD||clears<CROSSLINK_MIN_DEPTH+1)return false;
    }else if(meta.partner&&!ownsCore(build,meta.partner))return false;
    if(meta.division!=='logistics'&&!ownsCore(build,meta.division))return false;
  }
  // A liaison steers a drafted kit only: it never rides a preset rig or the legacy rig choice.
  if (value.run.liaison !== undefined && (value.build.rig !== undefined || value.run.phase === 'rig-select')) return false;
  if (value.run.openingCore !== undefined && value.build.rig !== undefined) return false;
  if (value.run.startingForm !== undefined && (!value.build.rig || !value.build.mutations[0] || !isHandlingId(value.build.mutations[0]))) return false;
  // Initial choices cannot contain an already installed boon or completed room.
  if (['rig-select','starting-boon'].includes(value.run.phase) && (value.build.mutations.length !== 0 || value.run.completedNodeIds.length !== 0)) return false;
  if (value.run.phase === 'starting-boon' && (Object.keys(value.build.ranks ?? {}).length ||
    !value.build.rig && (value.build.kit?.dash !== NEUTRAL_DASH || Reflect.ownKeys(value.build.kit).length !== 1))) return false;
  // A final-fitting receipt must stand for the boon that stop sells this build, fitted last and never levelled since.
  if (value.run.service?.purchases.includes('final-fitting')) {
    const purchases = value.run.service.purchases, fitted = value.build.mutations.at(-1) as AugmentId;
    if (!fittedLast(value.build, value.run.seed, value.run.completedNodeIds.length - 1)) return false;
    // Its workshop upgrade can only have been bought after it.
    if (value.build.augmentUpgrades?.includes(fitted) && !purchases.slice(purchases.indexOf('final-fitting') + 1).includes('upgrade')) return false;
    // A fitting that is the build's first transformative augment leaves its own drill pending; no other fitting leaves one.
    const drilled = TRANSFORMATIVE_AUGMENT_IDS.includes(fitted) && !value.build.mutations.slice(0, -1).some((id) => TRANSFORMATIVE_AUGMENT_IDS.includes(id as AugmentId));
    if (drilled ? value.pendingRigDrill !== fitted : Object.hasOwn(value, 'pendingRigDrill')) return false;
  }
  if (Object.hasOwn(value,'pendingRigDrill') && ((value.run.phase!=='route' && !(value.run.phase==='reward'&&(value.run.bonusDraft||value.run.service?.purchases.some(id=>id==='rig-return'||id==='final-fitting'))))
    || !TRANSFORMATIVE_AUGMENT_IDS.includes(value.pendingRigDrill as AugmentId)
    || !value.build.mutations.includes(value.pendingRigDrill as AugmentId))) return false;
  if (Object.hasOwn(value, 'repairDecision')) {
    const decision = value.repairDecision;
    if (!exactRecord(decision, ['room', 'offer', 'choice', 'hp']) ||
      !value.run.completedNodeIds.includes(decision.room as string) ||
      !['locker', 'infirmary', 'service'].includes(decision.offer as string) ||
      !['took', 'passed'].includes(decision.choice as string) ||
      !boundedNumber(decision.hp, 0, decision.offer === 'service' ? 70 : decision.offer === 'locker' ? 25 : 35)) return false;
  }
  if (value.stats !== undefined) {
    if (!isValidRunStatsSnapshot(value.stats,value.run)) return false;
    for (const tally of [value.stats.damageByCard, value.stats.roomDamageByCard, value.stats.suitByCard, value.stats.roomSuitByCard]) {
      for (const [key, amount] of Object.entries(tally ?? {})) {
        if (amount <= 0) continue;
        const ability=abilityOfKey(key);
        // Older Shard Harvest used Cryo Nova as its fallback source even without a Tactical.
        const oldRelay=ability==='cryo-nova'&&owned.includes('shard-harvest');
        if(ability&&!oldRelay&&!kitOf(value.build.kit||value.build.rig?value.build:{...value.build,rig:'breacher'})[ABILITY_CATALOG[ability].slot])return false;
        if(!key.startsWith('boon:'))continue;
        const rawId=key.slice(5);
        if(isStationCardId(rawId)){
          if(stationCard(rawId)?.kind!=='station-link'||!isStationCardId(rawId)||!stationCards.includes(rawId)||clears<(stationClaims[rawId]??Infinity)+2)return false;
          continue;
        }
        const id = rawId as MutationId;
        // Weapon infusions are the only mutations replaced by refits. Ability keys are handled separately.
        if (!owned.includes(id) && !(WEAPON_CORES.includes(id)&&owned.some(held=>WEAPON_CORES.includes(held)))) return false;
        if((tally===value.stats.damageByCard||tally===value.stats.roomDamageByCard)&&!foughtWith(id))return false;
      }
    }
  }
  if(run.pendingChoiceForm||run.pendingModuleDecision){
    const heldSpread=value.heldSpread as HeldSpread|undefined;
    const offers=expeditionRewardOffers({run,build,resources,heldSpread:heldSpread??(hasHistoricalCatalog(value)?'historical':'current'),
      ...(run.signal?.wagerRule===1?{wager:{depth:run.signal.depth,catalog}}:{})});
        const offer=offers.find(card=>card.key===run.pendingChoice);
    if(!offer)return false;
    if(run.pendingChoiceForm&&!isNewHandling(offer,build))return false;
    if(run.pendingModuleDecision&&(offer.kind!=='overclock'||!acceptsOfferDecision(build,offer,generateRun(run.seed,run.version,run.roomOrder).nodes.find(node=>node.id===run.currentNodeId)!.depth,run.pendingModuleDecision)))return false;
  }
  return true;
}

function validResources(resources: unknown): resources is RunResources {
  if (!exactRecord(resources, ['health', 'armor', 'credits', 'grenades', 'medkits', 'weapon', 'ammo'])) return false;
  const limits = CHECKPOINT_RESOURCE_LIMITS;
  if (!boundedNumber(resources.health, 0, limits.health) ||
    !boundedNumber(resources.armor, 0, limits.armor) ||
    !boundedNumber(resources.credits, 0, limits.credits, true) ||
    !boundedNumber(resources.grenades, 0, limits.grenades, true) ||
    !boundedNumber(resources.medkits, 0, limits.medkits, true) ||
    !WEAPONS.some((weapon) => weapon === resources.weapon) ||
    !exactRecord(resources.ammo, WEAPONS)) return false;

  return WEAPONS.every((weapon) => {
    const ammo = (resources.ammo as Record<string, unknown>)[weapon];
    return exactRecord(ammo, ['magazine', 'reserve']) &&
      boundedNumber(ammo.magazine, 0, limits.magazine, true) &&
      ((weapon === 'pistol' && ammo.reserve === -1) || boundedNumber(ammo.reserve, 0, limits.reserve, true));
  });
}

/**
 * Validate an exact bounded resource snapshot. Zero health is valid here for
 * terminal/combat snapshots, but is rejected by resumable checkpoint validation.
 */
export function isValidRunResources(value: unknown): value is RunResources {
  try {
    return validResources(value);
  } catch {
    return false;
  }
}

/**
 * Serialize a complete version-1 checkpoint supplied with its savedAt timestamp.
 * Initial choices and reward/route boundaries with a living player are resumable. The caller must
 * encode infinite pistol reserve as -1; Infinity is rejected, never JSON-coerced.
 * Invalid input, cyclic objects and throwing getters return null without throwing.
 */
export function serializeCheckpoint(checkpoint: unknown): string | null {
  try {
    if (!validCheckpoint(checkpoint)) return null;
    const serialized = JSON.stringify(checkpoint);
    // Revalidate serialized output to reject inherited toJSON transformations.
    return typeof serialized === 'string' && parseCheckpoint(serialized) !== null ? serialized : null;
  } catch {
    return null;
  }
}

/** Migrate choices from older checkpoints before applying the current phase rules. */
export function normalizeCheckpoint(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !Object.hasOwn(value, 'run')) return value;
  const record = value as Record<string, unknown>;
  const route=withoutRerollSpend(record.run);
  let run = normalizeCheckpointSignal(normalizeCheckpointBonus(route));
  if (isValidRunState(run) && run.version === 3 && run.phase === 'rig-select' &&
    isValidBuildState(record.build) && record.build.kit) run = { ...run, phase: 'starting-boon' };
  const originalBuild=record.build;
  if(!isValidRunState(run)||!isValidBuildState(originalBuild))return value;
  const build=run.phase==='starting-boon'&&!originalBuild.rig&&!originalBuild.kit&&!Object.hasOwn(originalBuild,'ranks')&&!originalBuild.mutations.length
    ?{...originalBuild,kit:{dash:NEUTRAL_DASH}}:originalBuild;
  if(run.bonusDraft&&!run.bonusDraftReason){
    const kit=kitOf(build),source=run.signal?.source,{currentNodeId}=run;
    const node=generateRun(run.seed,run.version,run.roomOrder).nodes.find(node=>node.id===currentNodeId)!;
    // Evidence that a bonus was earned: a Division ability in a slot an Install fills, or, from the refit depth, in any slot a swap can fill.
    const installed=[kit.power,kit.overdrive,kit.dash,...(node.depth>=DRAFT_TUNING.refitMinDepth?[kit.tactical]:[])];
    if(!installed.some(id=>id&&abilityDivision(id))||!source||source==='overclock'){
      const {bonusDraft:_bonus,installPrototypeSeen:_seen,...rest}=run;
      run=rest;
    }
  }
  // A held choice of a card that can no longer be issued reopens the choice.
  const held=(run as RunState).pendingChoice;
  const reopened=!!held&&held===(run as RunState).signal?.stationKey&&!isPayableStationCard(held);
  if(run===route&&build===originalBuild&&!reopened)return value;
  const normalized=run as RunState;
  const settled=route===record.run?normalized:{...normalized,rerollSpend:(record.run as RunState).rerollSpend};
  if(!reopened)return {...record,run:settled,build};
  const {pendingChoice:_held,...open}=settled;
  const {heldSpread:_spread,...saved}=record;
  return {...saved,run:open,build};
}

/**
 * A save from an older edition can hold a card with no native payment. The card, its claim and its tallies are kept
 * as history, and the player gets one free reroll: a choice they can act on. `retiredCards` stops it being granted twice.
 * With the reroll store full the grant waits as `rerollOwed` until one is spent, so it is never swallowed.
 */
function exchangeDormantCards(checkpoint: ProtocolCheckpoint): ProtocolCheckpoint {
  const dormant = checkpoint.build.stationCards?.filter(id => !isPayableStationCard(id)) ?? [];
  const fresh = !dormant.every(id => checkpoint.retiredCards?.includes(id));
  if (!fresh && !checkpoint.rerollOwed) return checkpoint;
  const { rerollOwed: _owed, ...marked }: ProtocolCheckpoint = fresh ? { ...checkpoint, retiredCards: dormant } : checkpoint;
  const tokens = marked.run.rerollTokens ?? 0;
  if (tokens < 3) {
    const rewarded: ProtocolCheckpoint = { ...marked, run: { ...marked.run, rerollTokens: tokens + 1 } };
    if (validCheckpoint(rewarded)) return rewarded;
  }
  const waiting: ProtocolCheckpoint = { ...marked, rerollOwed: true };
  return validCheckpoint(waiting) ? waiting : marked;
}

/**
 * Parse a bounded exact-schema save. Historical statistics may omit incoming
 * damage provenance; RunStats supplies empty defaults when restoring them.
 * Unresolved reward and route choices survive exactly as recorded.
 * Run validation checks the graph regenerated from the recorded seed.
 */
export function parseCheckpoint(serialized: unknown): ProtocolCheckpoint | null {
  if (typeof serialized !== 'string' || serialized.length > MAX_CHECKPOINT_LENGTH) return null;
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      record.difficulty = difficultyId(record.difficulty);
    }
    const checkpoint = normalizeCheckpoint(parsed);
    return validCheckpoint(checkpoint) ? exchangeDormantCards(checkpoint) : null;
  } catch {
    return null;
  }
}

/** Remove only this module's key; report disabled storage/removal failure. */
export function clearCheckpoint(storage: StorageLike | null | undefined): boolean {
  try {
    if (!storage) return false;
    storage.removeItem(CHECKPOINT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Store a validated boundary in one setItem call. Invalid or ordinary combat input never
 * overwrites a previous save. A validated dead/complete run clears the previous
 * checkpoint even when its terminal resource/build snapshot is not resumable.
 * 'unavailable' includes quota/security errors and failed terminal removal; the
 * host must honor that result rather than claiming a terminal save was cleared.
 */
export function saveCheckpoint(
  storage: StorageLike | null | undefined,
  checkpoint: unknown,
): SaveCheckpointResult {
  try {
    if (typeof checkpoint !== 'object' || checkpoint === null || !('run' in checkpoint) ||
      !validRun(checkpoint.run)) return { status: 'invalid' };
    if (checkpoint.run.phase === 'dead' || checkpoint.run.phase === 'complete') {
      return { status: clearCheckpoint(storage) ? 'cleared' : 'unavailable' };
    }
    if (checkpoint.run.phase === 'combat') return { status: 'skipped' };
    const serialized = serializeCheckpoint(checkpoint);
    if (serialized === null) return { status: 'invalid' };
    if (!storage) return { status: 'unavailable' };
    storage.setItem(CHECKPOINT_STORAGE_KEY, serialized);
    return { status: 'saved' };
  } catch {
    return { status: 'unavailable' };
  }
}

/** Missing, malformed, unsupported, and unreadable saves all load as null. */
export function loadCheckpoint(storage: StorageLike | null | undefined): ProtocolCheckpoint | null {
  try {
    return storage ? parseCheckpoint(storage.getItem(CHECKPOINT_STORAGE_KEY)) : null;
  } catch {
    return null;
  }
}
