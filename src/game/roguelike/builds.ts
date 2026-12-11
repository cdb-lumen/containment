import { isStationCardId, stationCard } from './stations';
import { boonStat } from './boonStats';
import {handlingOf,parseHandlingVariants} from './handlingVariants';
import {AUGMENT_IDS,AUGMENT_UPGRADE_RULES,TRANSFORMATIVE_AUGMENT_PAIRS,conflictingAugment} from '../abilities/augmentCatalog';
import type { BuildState, MutationId } from './types';
import { MUTATION_CATALOG, MUTATION_IDS, type MutationDefinition } from './mutationCatalog';
import {BOON_PATHS,activePaths,prerequisitesMet} from './boonPaths';
import { ABILITY_CATALOG, ABILITY_SLOTS, NEUTRAL_DASH, RIG_CATALOG } from '../abilities/catalog';
import type { AbilitySlot, RigId } from '../abilities/contract';
import { stationToolReady, stationLinkChecklist, MAX_LEVEL, WEAPON_CORES, boonMeta, isNeutralAbility, abilityOfKey, kitOf, resonant } from './divisions';

/** Base wall-slam rule, owned by no boon: damage is `ratio`% of the impact speed up to `cap`, then a stagger. Quoted on the Seismic Slam and Ram cards. */
export const WALL_SLAM = Object.freeze({ cap: 30, ratio: 8, staggerMs: 300 });

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown, min = 0, max = 1_000_000): value is number => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integer = (value: unknown, min = 0, max = 1_000_000): value is number => finite(value, min, max) && Number.isInteger(value);
const id = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 128;
const ownedId = (value: unknown): value is MutationId => typeof value === 'string' && Object.hasOwn(MUTATION_CATALOG, value);
const dense = (value: readonly unknown[]): boolean => {
  for (let index = 0; index < value.length; index++) if (!Object.hasOwn(value, index)) return false;
  return true;
};

/** Frozen builds that already passed validation; the encounter resolver re-checks its build on every event. */
const validatedBuilds = new WeakSet<object>();
const plain = (value: unknown): value is Record<string, unknown> => record(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
function validKit(value: unknown): boolean {
  if (!plain(value) || !Object.hasOwn(value, 'dash')) return false;
  return Object.keys(value).every(slot => (ABILITY_SLOTS as readonly string[]).includes(slot) && typeof value[slot] === 'string' && Object.hasOwn(ABILITY_CATALOG, value[slot] as string) && ABILITY_CATALOG[value[slot] as keyof typeof ABILITY_CATALOG].slot === slot as AbilitySlot);
}
/** Ranks may only name boons the build owns and abilities it has equipped. */
function validRanks(value: unknown, build: BuildState): boolean {
  if (!plain(value)) return false;
  const keys = Object.keys(value);
  if (keys.length > 64) return false;
  const equipped = Object.values(kitOf(build));
  return keys.every(key => {
    const rank = value[key], ability = abilityOfKey(key);
    if (!(ability ? equipped.includes(ability) : build.mutations.includes(key as MutationId))) return false;
    if (!plain(rank) || Object.keys(rank).length !== 2 || !integer(rank.tier, 0, 3) || !integer(rank.level, 1, MAX_LEVEL)) return false;
    if (!build.kit) return true;
    if (ability) return !isNeutralAbility(ability);
    const kind = boonMeta(key as MutationId).class;
    return kind !== 'crosslink' && kind !== 'singular' || rank.tier === 0 && rank.level === 1;
  });
}
export function isValidBuildState(value: unknown): value is BuildState {
  if (typeof value === 'object' && value !== null && validatedBuilds.has(value)) return true;
  const valid = record(value) && Object.hasOwn(value,'mutations') && Object.keys(value).every(key=>['mutations','rig','augmentUpgrades','kit','ranks','handlingVariants','stationCards'].includes(key)) && (!Object.hasOwn(value,'rig') || typeof value.rig==='string' && Object.hasOwn(RIG_CATALOG,value.rig)) && Array.isArray(value.mutations) && value.mutations.length <= MUTATION_IDS.length && dense(value.mutations) && value.mutations.every(ownedId) && new Set(value.mutations).size === value.mutations.length && Object.values(TRANSFORMATIVE_AUGMENT_PAIRS).every(pair=>!pair.every(id=>(value.mutations as unknown[]).includes(id))) && (value.augmentUpgrades===undefined || Array.isArray(value.augmentUpgrades)&&dense(value.augmentUpgrades)&&new Set(value.augmentUpgrades).size===value.augmentUpgrades.length&&value.augmentUpgrades.every(id=>typeof id==='string'&&Object.hasOwn(AUGMENT_UPGRADE_RULES,id)&&(value.mutations as unknown[]).includes(id)))
    // A build is either a legacy rig preset or a Division Protocol kit, never both.
    && (!Object.hasOwn(value,'kit') || !Object.hasOwn(value,'rig') && validKit(value.kit) && WEAPON_CORES.filter(id=>(value.mutations as MutationId[]).includes(id)).length<=1)
    && (!Object.hasOwn(value,'ranks') || validRanks(value.ranks, value as unknown as BuildState))
    // A chosen handling form names an owned Amplifier and is 'a' or 'b'; a missing entry runs the original rule.
    && (!Object.hasOwn(value,'handlingVariants') || Array.isArray(value.mutations) && parseHandlingVariants(value.handlingVariants, value.mutations as string[]) !== null);
  if (valid && Object.hasOwn(value, 'stationCards')) {
    const cards = value.stationCards;
    if (!Array.isArray(cards) || !value.kit || !dense(cards) || !cards.length ||
        !cards.every(isStationCardId) || new Set(cards).size !== cards.length ||
        cards.some((id, index) => {
          const card = stationCard(id);
          if (card?.kind === 'station-tool') return !stationToolReady(card.definition.source, value as unknown as BuildState);
          return card?.kind === 'station-link' && stationLinkChecklist(card.definition.id, value as unknown as BuildState,
            Infinity, cards.slice(0, index)).some(item => !item.met);
        })) return false;
  }
  if (valid && (!value.stationCards || Object.isFrozen(value.stationCards)) && Object.isFrozen(value) && Object.isFrozen(value.mutations) && (!value.kit || Object.isFrozen(value.kit)) && (!value.ranks || Object.isFrozen(value.ranks) && Object.values(value.ranks).every(Object.isFrozen)) && (!value.augmentUpgrades || Object.isFrozen(value.augmentUpgrades)) && (!value.handlingVariants || Object.isFrozen(value.handlingVariants))) validatedBuilds.add(value);
  return valid;
}
/** No rig: a Division Protocol build that starts with only the neutral dash. A rig is the legacy full-kit preset. */
export const createBuild = (rig?:RigId): BuildState => rig===undefined?{mutations:[],kit:Object.freeze({dash:NEUTRAL_DASH})}:{mutations:[],rig};

export function addMutation(build: BuildState, mutation: MutationId): BuildState {
  if (!isValidBuildState(build) || !ownedId(mutation) || build.mutations.includes(mutation) || !!conflictingAugment(mutation as typeof AUGMENT_IDS[number])&&build.mutations.includes(conflictingAugment(mutation as typeof AUGMENT_IDS[number])!) || !prerequisitesMet(MUTATION_CATALOG[mutation], build)) throw new Error('Invalid or already owned mutation');
  return { ...build, mutations: [...build.mutations, mutation] };
}

export function upgradeBuildAugment(build:BuildState,augment:typeof AUGMENT_IDS[number]):BuildState{
 if(!Object.hasOwn(AUGMENT_UPGRADE_RULES,augment)||!isValidBuildState(build)||!build.mutations.includes(augment)||build.augmentUpgrades?.includes(augment))throw new Error('Augment cannot be upgraded');
 return {...build,augmentUpgrades:[...(build.augmentUpgrades??[]),augment]};
}

/** Seeded, build-aware sampling without replacement. Rerolls prefer unseen cards. */
export function draftMutationOffers(seed:number,build:BuildState,rare=false,exclude:readonly MutationId[]=[],depth=0,rig?:RigId):readonly MutationDefinition[]{
 if(!integer(seed,0,0xffffffff)||!isValidBuildState(build)||typeof rare!=='boolean'||rig!==undefined&&!Object.hasOwn(RIG_CATALOG,rig))throw new Error('Invalid mutation draft');
 let state=seed>>>0;const next=()=>{state=(state+0x6d2b79f5)>>>0;let x=Math.imul(state^(state>>>15),1|state);x^=x+Math.imul(x^(x>>>7),61|x);return((x^(x>>>14))>>>0)/4294967296;};
 let pool=MUTATION_IDS.filter(id=>{const m=MUTATION_CATALOG[id];return !m.retired&&!build.mutations.includes(id)&&!(conflictingAugment(id as typeof AUGMENT_IDS[number])&&build.mutations.includes(conflictingAugment(id as typeof AUGMENT_IDS[number])!))&&prerequisitesMet(m,build)&&(!m.abilityOnly||rig!==undefined)&&(!m.rig||m.rig===rig);});
 const paths=activePaths(rig===undefined?build:{...build,rig}),result:MutationDefinition[]=[];
 const pick=(candidates:MutationId[])=>{
  const fresh=candidates.filter(id=>!exclude.includes(id));if(fresh.length)candidates=fresh;
  let total=0;const weights=candidates.map(id=>{const m=MUTATION_CATALOG[id];
   const connected=paths.some(p=>(p.boons as readonly string[]).includes(id));
   const weight=(m.rarity==='rare'?.35+Math.max(0,Math.min(11,Number.isFinite(depth)?depth:0))*.045:1)*(connected?1.55:1)*(m.abilityOnly&&!result.some(x=>x.abilityOnly)?1.4:1)*(result.some(x=>x.family===m.family)?.65:1);
   total+=weight;return weight;
  });
  let roll=next()*total,index=0;for(;index<weights.length-1&&roll>=weights[index];index++)roll-=weights[index];
  const chosen=candidates[index];if(chosen){result.push(MUTATION_CATALOG[chosen]);pool=pool.filter(id=>id!==chosen);}
 };
 if(rig&&depth>=1&&depth<=2){
  const pair=TRANSFORMATIVE_AUGMENT_PAIRS[rig];
  if(!pair.some(id=>build.mutations.includes(id))){
   const orderedPair=next()<.5?[...pair]:[...pair].reverse();
   for(const id of orderedPair){if(pool.includes(id)){result.push(MUTATION_CATALOG[id]);pool=pool.filter(candidate=>candidate!==id);}}
   if(result.length){while(result.length<3&&pool.length)pick(pool);return Object.freeze(result);}
  }
 }
 const starters=()=>pool.filter(id=>BOON_PATHS.some(p=>p.starter===id&&(!build.mutations.length||!paths.includes(p))));
 if(!build.mutations.length&&!rare){
  // Four paths, three choices. Lead with the active rig's starter when available.
  const rigStarter=rig?BOON_PATHS.find(p=>p.rig===rig)?.starter:undefined;
  if(rigStarter&&starters().includes(rigStarter)&&!exclude.includes(rigStarter)){result.push(MUTATION_CATALOG[rigStarter]);pool=pool.filter(id=>id!==rigStarter);}
  while(result.length<3&&starters().length)pick(starters());
 }else{
  const continuations=pool.filter(id=>paths.some(p=>(p.continuations as readonly string[]).includes(id)));
  const rareContinuations=continuations.filter(id=>MUTATION_CATALOG[id].rarity==='rare');
  if(continuations.length)pick(rare&&rareContinuations.length?rareContinuations:continuations);
  if(starters().length)pick(starters());
  if(rare&&!result.some(m=>m.rarity==='rare')){const rares=pool.filter(id=>MUTATION_CATALOG[id].rarity==='rare');if(rares.length)pick(rares);}
 }
 while(result.length<3&&pool.length)pick(pool);
 return Object.freeze(result);
}

export const familyCount=(build:BuildState,family:string)=>build.mutations.filter(id=>MUTATION_CATALOG[id].family===family).length;
/** Division Resonance (three boons from one Division) replaced the family sets; the four bonuses keep their old keys. */
const computeFamilyBonuses=(build:BuildState)=>({kinetic:resonant(build,'breacher'),cryo:resonant(build,'cryo'),reactor:resonant(build,'arc'),thermal:resonant(build,'pyro'),recovery:resonant(build,'logistics')});

export type BuildWeapon = 'pistol' | 'rifle' | 'shotgun' | 'plasma' | 'rocket';
const weapons: readonly BuildWeapon[] = ['pistol', 'rifle', 'shotgun', 'plasma', 'rocket'];
const isWeapon = (value: unknown): value is BuildWeapon => typeof value === 'string' && weapons.includes(value as BuildWeapon);

/** Host applies these multipliers once when computing base combat values. */
const familyBonusCache = new WeakMap<BuildState, ReturnType<typeof computeFamilyBonuses>>();
export function familyBonuses(build:BuildState) {
  if (!Object.isFrozen(build)) return computeFamilyBonuses(build);
  const cached = familyBonusCache.get(build);
  if (cached) return cached;
  const bonuses = Object.freeze(computeFamilyBonuses(build));
  familyBonusCache.set(build, bonuses);
  return bonuses;
}

export function deriveBuildStats(build: BuildState, weapon: BuildWeapon) {
  if (!isValidBuildState(build) || !isWeapon(weapon)) throw new Error('Invalid build stats input');
  const has = (mutation: MutationId) => build.mutations.includes(mutation);
  const family=familyBonuses(build);
  return {
    penetrationBonus:has('piercing-rounds')&&!handlingOf(build,'piercing-rounds')&&['pistol','rifle','plasma'].includes(weapon)?boonStat(build,'piercing-rounds','targets'):0,
    projectileDamageMultiplier: family.kinetic?1.12:1,
    shotIntervalMultiplier: 1,
    reloadDurationMultiplier: 1,
    incomingDamageMultiplier: 1,
  } as const;
}

export const BUILD_LIMITS = Object.freeze({ maxDepth: 3, maxEventsPerChain: 32, maxEncounterEvents: 6144, maxAreaTargets: 6 });
export type BuildCause = Readonly<{ chainId: string; depth: number }>;
export type ResourceSnapshot = Readonly<{
  weapon: BuildWeapon; health: number; maxHealth: number; armor: number; maxArmor: number;
  magazine: number; capacity: number; reserve: number; maxReserve: number;
}>;
type EventEnvelope = Readonly<{ id: string; cause: BuildCause }>;
export type BuildEvent = EventEnvelope & (
  | Readonly<{ type: 'shot'; weapon: BuildWeapon; magazineBefore: number }>
  | Readonly<{ type: 'hit'; weapon: BuildWeapon; targetId: string; direction: Readonly<{ x: number; y: number }>; chilledStacks: number; focusBreak?: true }>
  | Readonly<{ type: 'wall-hit'; targetId: string; impulse: number; normal?: Readonly<{x:number;y:number}> }>
  | Readonly<{ type: 'body-collision'; targetId: string; impulse: number; direction: Readonly<{ x: number; y: number }> }>
  | Readonly<{ type: 'kill'; targetId: string; source: 'direct' | 'secondary'; resources: ResourceSnapshot }>
  | Readonly<{ type: 'reload'; weapon: BuildWeapon; roundsLoaded: number }>
  | Readonly<{ type: 'pickup'; kind: 'ammo' | 'other'; resources: ResourceSnapshot }>
  | Readonly<{ type: 'heal'; amount: number; resources: ResourceSnapshot }>
);

type CommandBody =
  | Readonly<{ type: 'shot-bonus'; damageMultiplier: number }>
  | Readonly<{ type: 'impulse'; targetId: string; x: number; y: number }>
  | Readonly<{ type: 'damage'; targetId: string; amount: number; source: 'secondary'; visual?: 'shatter' | 'wall-slam' }>
  | Readonly<{ type: 'explosion'; centerTargetId: string; damage: number; radius: number; maxTargets: number; source: 'secondary'; visual?: 'shatter' | 'wall-slam' }>
  | Readonly<{ type: 'chill'; targetId: string; stacks: number; durationMs: number; slowFraction: number }>
  | Readonly<{ type: 'resources'; weapon: BuildWeapon; healthDelta: number; armorDelta: number; magazineDelta: number; reserveDelta: number }>;
export type BuildCommand = CommandBody & Readonly<{ id: string; cause: BuildCause; creditBoon?: MutationId; pilotLight?: true }>;
export type BuildResolutionState = Readonly<{
  seenEventIds: readonly string[];
  chains: readonly Readonly<{ id: string; events: number }>[];
  hotWeapons: readonly BuildWeapon[];
}>;
export type BuildResolution = Readonly<{
  state: BuildResolutionState; commands: readonly BuildCommand[];
  rejected?: 'invalid-build' | 'invalid-state' | 'invalid-event' | 'duplicate' | 'depth-limit' | 'chain-limit' | 'encounter-limit';
}>;
export const createBuildResolutionState = (): BuildResolutionState => ({ seenEventIds: [], chains: [], hotWeapons: [] });

function validResources(value: unknown): value is ResourceSnapshot {
  if (!record(value) || !isWeapon(value.weapon)) return false;
  if (!finite(value.maxHealth, 1, 10000) || !finite(value.health, 0, value.maxHealth) || !finite(value.maxArmor, 0, 10000) || !finite(value.armor, 0, value.maxArmor)) return false;
  if (!integer(value.capacity, 1, 10000) || !integer(value.magazine, 0, value.capacity) || !integer(value.maxReserve, 0, 100000)) return false;
  return value.weapon === 'pistol' && value.reserve === -1 || integer(value.reserve, 0, value.maxReserve);
}
function validDirection(value: unknown): boolean {
  return record(value) && finite(value.x, -10000, 10000) && finite(value.y, -10000, 10000);
}
export function isValidBuildEvent(value: unknown): value is BuildEvent {
  if (!record(value) || !id(value.id) || !record(value.cause) || !id(value.cause.chainId) || !integer(value.cause.depth, 0, 1000)) return false;
  switch (value.type) {
    case 'shot': return isWeapon(value.weapon) && integer(value.magazineBefore, 1, 10000);
    case 'hit': return isWeapon(value.weapon) && id(value.targetId) && validDirection(value.direction) && integer(value.chilledStacks, 0, 3) && (value.focusBreak === undefined || value.focusBreak === true);
    case 'wall-hit': return id(value.targetId) && finite(value.impulse, 0, 10000) && (value.normal === undefined || validDirection(value.normal));
    case 'body-collision': return id(value.targetId) && finite(value.impulse, 0, 10000) && validDirection(value.direction);
    case 'kill': return id(value.targetId) && (value.source === 'direct' || value.source === 'secondary') && validResources(value.resources);
    case 'reload': return isWeapon(value.weapon) && integer(value.roundsLoaded, 0, 10000);
    case 'pickup': return (value.kind === 'ammo' || value.kind === 'other') && validResources(value.resources);
    case 'heal': return finite(value.amount, 0, 10000) && validResources(value.resources);
    default: return false;
  }
}
export function isValidBuildResolutionState(value: unknown): value is BuildResolutionState {
  if (!record(value) || !Array.isArray(value.seenEventIds) || value.seenEventIds.length > BUILD_LIMITS.maxEncounterEvents || !dense(value.seenEventIds) || !value.seenEventIds.every(id) || new Set(value.seenEventIds).size !== value.seenEventIds.length) return false;
  if (!Array.isArray(value.chains) || value.chains.length > BUILD_LIMITS.maxEncounterEvents || !dense(value.chains) || !value.chains.every((chain: unknown) => record(chain) && id(chain.id) && integer(chain.events, 1, BUILD_LIMITS.maxEventsPerChain))) return false;
  if (new Set(value.chains.map((chain) => chain.id)).size !== value.chains.length || value.chains.reduce((sum, chain) => sum + chain.events, 0) !== value.seenEventIds.length) return false;
  return Array.isArray(value.hotWeapons) && value.hotWeapons.length <= weapons.length && dense(value.hotWeapons) && value.hotWeapons.every(isWeapon) && new Set(value.hotWeapons).size === value.hotWeapons.length;
}

/**
 * Pure encounter reducer. Snapshot resources are AFTER the host's base event.
 * `shot` runs before projectile construction; magazineBefore is pre-consumption.
 * Hit is one aggregate hit per shot/target (not one event per shotgun pellet).
 * Commands execute in array order. Host applies their IDs at most once, honors
 * maxTargets, and preserves cause when reporting resulting collision/kill events.
 * Secondary damage never emits `hit` and uses source:'secondary' for kills.
 * All children retain chainId and use command.cause.depth, never reset depth.
 * Terminal resource/chill/shot-bonus commands MUST NOT feed events back.
 * Keep this state until all encounter effects finish; never evict dedupe entries.
 */
export function resolveBuildEvent(build: BuildState, state: BuildResolutionState, event: BuildEvent): BuildResolution {
  const reject = (rejected: NonNullable<BuildResolution['rejected']>): BuildResolution => ({ state, commands: [], rejected });
  if (!isValidBuildState(build)) return reject('invalid-build');
  if (!isValidBuildResolutionState(state)) return reject('invalid-state');
  if (!isValidBuildEvent(event)) return reject('invalid-event');
  if (state.seenEventIds.includes(event.id)) return reject('duplicate');
  if (event.cause.depth > BUILD_LIMITS.maxDepth) return reject('depth-limit');
  if (state.seenEventIds.length >= BUILD_LIMITS.maxEncounterEvents) return reject('encounter-limit');
  const chain = state.chains.find((candidate) => candidate.id === event.cause.chainId);
  if (chain && chain.events >= BUILD_LIMITS.maxEventsPerChain) return reject('chain-limit');
  const chains = chain ? state.chains.map((candidate) => candidate === chain ? { ...candidate, events: candidate.events + 1 } : candidate) : [...state.chains, { id: event.cause.chainId, events: 1 }];
  const {commands,hotWeapons}=resolveCommands(build,state.hotWeapons,event);
  return { state: { seenEventIds: [...state.seenEventIds, event.id], chains, hotWeapons }, commands };
}

/** Shared effects keep the validating pure reducer and the live event ledger identical. */
function resolveCommands(build:BuildState,primedWeapons:readonly BuildWeapon[],event:BuildEvent){
  const v = (id:MutationId,key:string) => boonStat(build,id,key);
  let hotWeapons = [...primedWeapons];
  const commands: BuildCommand[] = [];
  const has = (mutation: MutationId) => build.mutations.includes(mutation);
  const canChain = event.cause.depth < BUILD_LIMITS.maxDepth;
  const emit = (body: CommandBody, creditBoon?: MutationId) => commands.push({ ...body, ...(creditBoon ? {creditBoon} : {}), id: `${event.id}:${commands.length}`, cause: { chainId: event.cause.chainId, depth: event.cause.depth + 1 } });
  const impulse = (targetId: string, direction: Readonly<{ x: number; y: number }>, power: number) => {
    const length = Math.hypot(direction.x, direction.y);
    if (length > 0 && power > 0) emit({ type: 'impulse', targetId, x: direction.x / length * power, y: direction.y / length * power });
  };
  const resource = (_snapshot: ResourceSnapshot, _healthDelta = 0, _armorDelta = 0, _magazineDelta = 0, _reserveDelta = 0) => {};
  switch (event.type) {
    case 'shot': {
      hotWeapons = hotWeapons.filter((weapon) => weapon !== event.weapon);
      break;
    }
    case 'reload':
      break;
    case 'hit': {
      if (canChain && event.weapon === 'shotgun' && has('breacher')) impulse(event.targetId, event.direction, v('breacher','shotgun'));
      const shattered = canChain && has('shattershot') && !handlingOf(build,'shattershot') && event.chilledStacks >= 3;
      if (shattered) {
        emit({ type: 'chill', targetId: event.targetId, stacks: 0, durationMs: 0, slowFraction: 0 });
        emit({ type: 'damage', targetId: event.targetId, amount: v('shattershot','direct'), source: 'secondary', visual: 'shatter' }, 'shattershot');
        emit({ type: 'explosion', centerTargetId: event.targetId, damage: v('shattershot','area'), radius: v('shattershot','radius'), maxTargets: v('shattershot','targets'), source: 'secondary', visual: 'shatter' }, 'shattershot');
      } else if (has('cryogenic') && !(handlingOf(build,'shattershot')==='a' && event.focusBreak)) {
        const stacks = Math.min(v('cryogenic','stacks'), event.chilledStacks + 1);
        emit({ type: 'chill', targetId: event.targetId, stacks, durationMs: v('cryogenic','duration')+(familyBonuses(build).cryo?500:0), slowFraction: stacks * v('cryogenic','slow')/100+(familyBonuses(build).cryo?.05:0) });
      }
      break;
    }
    case 'wall-hit':
      // Native wall slam: every launched body that reaches a wall is hurt, and MutationRuntime staggers it. Ordnance boons build on this.
      if (canChain && event.impulse > 0) emit({ type: 'damage', targetId: event.targetId, amount: Math.min(WALL_SLAM.cap, event.impulse * WALL_SLAM.ratio/100), source: 'secondary', visual: 'wall-slam' });
      if(canChain&&has('seismic-impact')&&!handlingOf(build,'seismic-impact')&&event.impulse>0)emit({type:'explosion',centerTargetId:event.targetId,damage:v('seismic-impact','area'),radius:v('seismic-impact','radius'),maxTargets:v('seismic-impact','targets'),source:'secondary',visual:'wall-slam'}, 'seismic-impact');
      if (canChain && has('breacher') && event.impulse > 0) emit({ type: 'damage', targetId: event.targetId, amount: Math.min(v('breacher','cap'), event.impulse * v('breacher','ratio')/100), source: 'secondary', visual: 'wall-slam' }, 'breacher');
      break;
    case 'body-collision':
      if (canChain && has('chain-reaction') && !handlingOf(build,'chain-reaction') && event.impulse > 0) {
        emit({ type: 'damage', targetId: event.targetId, amount: Math.min(v('chain-reaction','cap'), event.impulse * v('chain-reaction','ratio')/100), source: 'secondary' }, 'chain-reaction');
        impulse(event.targetId, event.direction, Math.min(v('chain-reaction','forceCap'), event.impulse) * v('chain-reaction','transfer')/100);
      }
      break;
    case 'kill': {
      if (canChain && has('volatile-remains') && !handlingOf(build,'volatile-remains')) emit({ type: 'explosion', centerTargetId: event.targetId, damage: v('volatile-remains','area'), radius: v('volatile-remains','radius'), maxTargets: v('volatile-remains','targets'), source: 'secondary' }, 'volatile-remains');
      break;
    }
    case 'pickup':
      break;
    case 'heal':
      void resource;
      break;
  }
  return {commands,hotWeapons};
}

/** Owns live encounter history. Never copies or revalidates the growing history on a hit. */
export class BuildEventResolver {
  private seen=new Set<string>();
  private chains=new Map<string,number>();
  private hot:BuildWeapon[]=[];
  isPrimed(weapon:BuildWeapon){return this.hot.includes(weapon);}
  reset(){this.seen.clear();this.chains.clear();this.hot=[];}
  get snapshot():BuildResolutionState{return {seenEventIds:[...this.seen],chains:[...this.chains].map(([id,events])=>({id,events})),hotWeapons:[...this.hot]};}
  resolve(build:BuildState,event:BuildEvent):Omit<BuildResolution,'state'>{
    const reject=(rejected:NonNullable<BuildResolution['rejected']>)=>({commands:[],rejected});
    if(!isValidBuildState(build))return reject('invalid-build');
    if(!isValidBuildEvent(event))return reject('invalid-event');
    if(this.seen.has(event.id))return reject('duplicate');
    if(event.cause.depth>BUILD_LIMITS.maxDepth)return reject('depth-limit');
    if(this.seen.size>=BUILD_LIMITS.maxEncounterEvents)return reject('encounter-limit');
    const count=this.chains.get(event.cause.chainId)??0;
    if(count>=BUILD_LIMITS.maxEventsPerChain)return reject('chain-limit');
    const result=resolveCommands(build,this.hot,event);
    this.seen.add(event.id);this.chains.set(event.cause.chainId,count+1);this.hot=result.hotWeapons;
    return {commands:result.commands};
  }
}
