import { isStationCardId, type StationCardId } from '../roguelike/stations';
import type { AbilityId, AbilitySlot } from './contract';
import { ABILITY_CATALOG } from './catalog';
import { MUTATION_CATALOG } from '../roguelike/mutationCatalog';
import type { MutationId } from '../roguelike/types';
import type { EnemyId } from '../enemies/types';
import {generateRun} from '../roguelike/run';
import type {RunState} from '../roguelike/types';

export type DamageSource = 'weapon' | 'ability' | 'status' | 'boon';
export type DamageCardKey = DamageSource | `ability:${AbilityId}` | `boon:${MutationId | StationCardId}` | 'status:burn' | 'status:cinder';
export type DamageByCard = Readonly<Partial<Record<DamageCardKey, number>>>;
/** Health and armor a card gave back: the contribution of a pick that deals no damage. */
export type SuitCardKey = `boon:${MutationId | StationCardId}`;
export type SuitByCard = Readonly<Partial<Record<SuitCardKey, number>>>;
/** What a credit did for the card it names: opened its tally for the room, added to it, or went elsewhere (a source fallback, nothing). */
export type CardCredit = 'first' | 'again' | false;
const CARD_LIMIT = 64;
const SUIT_CARDS: ReadonlySet<string> = new Set(['boon:phase-drain', 'boon:adrenaline-surge', 'boon:breach-harvest']);
/**
 * Cards with no damage attribution of their own. Utility effects can support damage,
 * but the attack or proc that actually deals it keeps the credit.
 */
const NO_DAMAGE_CARDS: ReadonlySet<string> = new Set([...SUIT_CARDS, 'boon:blitz-reset', 'boon:reserve-thruster',
  'boon:field-medic', 'boon:frost-armor', 'boon:leech-rounds', 'boon:emergency-plating', 'boon:slide-loader', 'boon:tactical-salvage', 'boon:drive-dynamo',
  'boon:combat-medic', 'boon:siphon-shells', 'boon:salvage-engine', 'boon:cold-snap', 'boon:permafrost', 'boon:rapid-cycle',
  'boon:gravity-anchor', 'boon:shock-absorber']);
/**
 * Cards whose damage travels as another source. Each is a hit that exists only because the card is fitted (a landing burst,
 * a second quake, a fissure, a detonation, a fire pool, a relayed spark), dealt through the ability it rides on: the ability keeps its total, the card gets the credit.
 */
const CARD_SOURCE: Readonly<Partial<Record<DamageCardKey, DamageSource>>> = Object.freeze({
  'boon:piercing-rounds': 'weapon',
  'boon:spreading-nova': 'ability', 'boon:forked-overload': 'ability', 'boon:pilgrim-pylon': 'ability', 'boon:live-wire': 'ability', 'boon:shard-harvest': 'ability', 'boon:impact-thruster': 'ability', 'boon:reinforced-bulwark': 'ability', 'boon:afterquake': 'ability',
  'boon:fault-line': 'ability', 'boon:ice-road': 'ability', 'boon:meltdown-core': 'ability',
  'boon:scorched-fan': 'ability', 'boon:ember-relay': 'ability',
});
/** The source total a card's damage is counted in. */
export const cardSource = (key: DamageCardKey): DamageSource => CARD_SOURCE[key] ?? key.split(':')[0] as DamageSource;
function validCard(key: string): key is DamageCardKey {
  return SOURCES.includes(key as DamageSource) || key === 'status:burn' || key === 'status:cinder' ||
    key.startsWith('ability:') && Object.hasOwn(ABILITY_CATALOG, key.slice(8)) ||
    key.startsWith('boon:') && (Object.hasOwn(MUTATION_CATALOG, key.slice(5)) || isStationCardId(key.slice(5)));
}
export type IncomingDamageSource = 'enemy-contact' | 'enemy-charge' | 'enemy-projectile' | 'acid-pool' | 'boss-attack' | 'self-blast' | 'scripted' | 'unknown';
export type IncomingDamageOrigin = Readonly<{source: IncomingDamageSource; enemyFamily?: EnemyId}>;
/** Actual armor/health lost, with the authoritative simulation clock and run-node id. */
export type IncomingDamageReceipt = IncomingDamageOrigin & Readonly<{amount: number; room: string; atMs: number}>;
type RoomLoss = Readonly<{total: number; leadingHit: IncomingDamageReceipt}>;
export type RunStatsSnapshot = Readonly<{
  kills: Readonly<{ total: number; byFamily: Readonly<Record<EnemyId, number>> }>;
  damageDealt: Readonly<Record<DamageSource, number>>;
  damageByCard?: DamageByCard;
  roomDamageByCard?: DamageByCard;
  suitByCard?: SuitByCard;
  roomSuitByCard?: SuitByCard;
  damageTaken: number;
  shotsFired: number;
  shotsHit: number;
  abilityUses: Readonly<Record<AbilitySlot, number>>;
  overdrivesUsed: number;
  highestMultiKill: number;
  roomTimeMs: Readonly<Record<string, number>>;
  creditsEarned: number;
  /** Absent only in historical saves/fixtures; runtime snapshots always supply these defaults. */
  lastDamage?: IncomingDamageReceipt | null;
  recentDamage?: readonly IncomingDamageReceipt[];
  selfBlastDamage?: number;
  costliestRoom?: RoomLoss;
}>;

/** Persistence limits bound counters, room maps, and the rolling kill queue. */
export const RUN_STATS_LIMITS = Object.freeze({ counter: 1_000_000_000, timeMs: 1_000_000_000_000, rooms: 20, multiKill: 4096 });
export const INCOMING_DAMAGE_WINDOW_MS = 5000;
export const INCOMING_DAMAGE_CAPACITY = 32;
const FAMILIES = ['crawler', 'brute', 'spitter', 'stalker', 'carrier', 'queen'] as const;
const INCOMING_SOURCES: readonly IncomingDamageSource[] = ['enemy-contact', 'enemy-charge', 'enemy-projectile', 'acid-pool', 'boss-attack', 'self-blast', 'scripted', 'unknown'];
const SOURCES = ['weapon', 'ability', 'status', 'boon'] as const;
const SLOTS = ['dash', 'tactical', 'power', 'overdrive'] as const;
const KEYS = ['kills', 'damageDealt', 'damageTaken', 'shotsFired', 'shotsHit', 'abilityUses', 'overdrivesUsed', 'highestMultiKill', 'roomTimeMs', 'creditsEarned'];
const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value: unknown, keys: readonly string[]): value is Record<string, unknown> => plain(value) && Reflect.ownKeys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const bounded = (value: unknown, max: number = RUN_STATS_LIMITS.counter, integer = false): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max && (!integer || Number.isSafeInteger(value));
const roomId = (value: string): boolean => value.length <= 128 && /^\d{1,10}:(?:v3-r(?:[0-9]|1[0-9])|v2-r(?:[0-9]|1[01])-(?:combat|elite|medical|armory|boss)|r[0-5]-(?:start|medical|armory|combat|safe|elite|boss))$/.test(value);
const counts = (value: unknown, keys: readonly string[], integer: boolean): value is Record<string, number> => exact(value, keys) && keys.every(key => bounded(value[key], RUN_STATS_LIMITS.counter, integer));

function validIncoming(value: unknown): value is IncomingDamageReceipt {
  if (!plain(value)) return false;
  const keys = ['source', 'amount', 'room', 'atMs', ...(Object.hasOwn(value, 'enemyFamily') ? ['enemyFamily'] : [])];
  return exact(value, keys) && INCOMING_SOURCES.includes(value.source as IncomingDamageSource) &&
    bounded(value.amount) && value.amount > 0 && typeof value.room === 'string' && roomId(value.room) &&
    bounded(value.atMs, RUN_STATS_LIMITS.timeMs * RUN_STATS_LIMITS.rooms) &&
    (!Object.hasOwn(value, 'enemyFamily') || FAMILIES.includes(value.enemyFamily as EnemyId));
}

/** Strict exact-schema validation; optional run context also checks timer membership and resume capacity. */
export function isValidRunStatsSnapshot(value: unknown, run?: RunState): value is RunStatsSnapshot {
  try {
    if(!plain(value))return false;
    const keys=[...KEYS,...['selfBlastDamage','costliestRoom','damageByCard','roomDamageByCard','suitByCard','roomSuitByCard'].filter(key=>Object.hasOwn(value,key))];
    if (!(exact(value, keys) || exact(value, [...keys, 'lastDamage', 'recentDamage'])) || !exact(value.kills, ['total', 'byFamily']) || !bounded(value.kills.total, RUN_STATS_LIMITS.counter, true) || !counts(value.kills.byFamily, FAMILIES, true) || Object.values(value.kills.byFamily).reduce((sum, n) => sum + n, 0) !== value.kills.total || !counts(value.damageDealt, SOURCES, false) || !counts(value.abilityUses, SLOTS, true)) return false;
    for (const field of ['damageByCard', 'roomDamageByCard', 'suitByCard', 'roomSuitByCard']) {
      if (!Object.hasOwn(value, field)) continue;
      const tally = value[field], suit = field.endsWith('SuitByCard') || field === 'suitByCard';
      if (!plain(tally)) return false;
      const entries = Reflect.ownKeys(tally);
      if (entries.length > CARD_LIMIT || !entries.every(key => typeof key === 'string' && (suit ? SUIT_CARDS.has(key) : validCard(key) && (!NO_DAMAGE_CARDS.has(key) || tally[key] === 0)) && bounded(tally[key]))) return false;
    }
    // A room's restore is part of the run's.
    const suitRun = (value.suitByCard ?? {}) as Record<string, number>, suitRoom = (value.roomSuitByCard ?? {}) as Record<string, number>;
    if (Object.keys(suitRoom).some(key => suitRoom[key] > (suitRun[key] ?? 0) + .01)) return false;
    // The credit maps are a breakdown of the totals: a card cannot have dealt more than its source did, nor more in one room than in the run.
    // A map may be short of its total (a run saved before the maps existed), never over it.
    const runCards = (value.damageByCard ?? {}) as Record<string, number>, roomCards = (value.roomDamageByCard ?? {}) as Record<string, number>;
    const slack = (total: number) => .01 + total * 1e-9;
    for (const source of SOURCES) {
      const named = (tally: Record<string, number>) => Object.keys(tally).reduce((sum, key) => cardSource(key as DamageCardKey) === source ? sum + tally[key] : sum, 0);
      const total = Number(value.damageDealt[source]);
      if (named(runCards) > total + slack(total) || named(roomCards) > named(runCards) + slack(total)) return false;
      // A full run map moves new card damage to the shared entry. Each room deficit spends part of that same bucket.
      const shared = Object.entries(roomCards).reduce((sum, [key, amount]) =>
        key !== source && cardSource(key as DamageCardKey) === source ? sum + Math.max(0, amount - (runCards[key] ?? 0)) : sum, roomCards[source] ?? 0);
      if (shared > (runCards[source] ?? 0) + slack(shared)) return false;
    }
    if (!['damageTaken', 'shotsFired', 'shotsHit', 'overdrivesUsed', 'creditsEarned'].every(key => bounded(value[key], RUN_STATS_LIMITS.counter, key !== 'damageTaken'))) return false;
    if (Object.hasOwn(value,'selfBlastDamage')&&!bounded(value.selfBlastDamage,Number(value.damageTaken)))return false;
    if (Number(value.shotsHit) > Number(value.shotsFired) || (value.kills.total > 0 && Number(value.highestMultiKill) < 1)) return false;
    if (Number(value.overdrivesUsed) !== value.abilityUses.overdrive || !bounded(value.highestMultiKill, RUN_STATS_LIMITS.multiKill, true) || Number(value.highestMultiKill) > value.kills.total) return false;
    if (!plain(value.roomTimeMs)) return false;
    const rooms = Reflect.ownKeys(value.roomTimeMs);
    if (rooms.length > RUN_STATS_LIMITS.rooms || !rooms.every(key => typeof key === 'string' && roomId(key) && bounded((value.roomTimeMs as Record<string, unknown>)[key], RUN_STATS_LIMITS.timeMs))) return false;
    if (Object.hasOwn(value, 'costliestRoom')) {
      const loss=value.costliestRoom;
      if(!exact(loss,['total','leadingHit'])||!validIncoming(loss.leadingHit)||
         !rooms.includes(loss.leadingHit.room)||!bounded(loss.total,Number(value.damageTaken))||
         Number(loss.total)<loss.leadingHit.amount||
         loss.leadingHit.atMs>Object.values(value.roomTimeMs as Record<string,number>).reduce((sum,n)=>sum+n,0)||
         (run&&!run.completedNodeIds.includes(loss.leadingHit.room)))return false;
    }
    if (Object.hasOwn(value, 'lastDamage')) {
      if (value.lastDamage !== null && !validIncoming(value.lastDamage)) return false;
      if (!Array.isArray(value.recentDamage) || value.recentDamage.length > INCOMING_DAMAGE_CAPACITY || !value.recentDamage.every(validIncoming)) return false;
      const recent = value.recentDamage as IncomingDamageReceipt[];
      const last = value.lastDamage as IncomingDamageReceipt | null;
      const elapsed = Object.values(value.roomTimeMs as Record<string, number>).reduce((sum, n) => sum + n, 0);
      const receipts = last ? [...recent, last] : recent;
      if ((!last && recent.length) || receipts.some(receipt => !rooms.includes(receipt.room) || receipt.atMs > elapsed || receipt.amount > Number(value.damageTaken))) return false;
      if (recent.some((receipt, index) => receipt.atMs < elapsed - INCOMING_DAMAGE_WINDOW_MS || index > 0 && receipt.atMs < recent[index - 1].atMs)) return false;
      if (last && recent.length) {
        const newest = recent[recent.length - 1];
        if (newest.source !== last.source || newest.enemyFamily !== last.enemyFamily || newest.room !== last.room || newest.amount !== last.amount || newest.atMs !== last.atMs) return false;
      }
    }
    if (run) {
      const graph = generateRun(run.seed, run.version, run.roomOrder);
      if (!graph.nodes.some(node => node.id === run.currentNodeId) || !rooms.every(id => graph.nodes.some(node => node.id === id))) return false;
      // Continue always enters the current node; a full map must already contain its timer.
      if (!Object.hasOwn(value.roomTimeMs, run.currentNodeId) && rooms.length === RUN_STATS_LIMITS.rooms) return false;
    }
    return true;
  } catch { return false; }
}

const zeroRecord = <K extends string>(keys: readonly K[]): Record<K, number> => Object.fromEntries(keys.map(key => [key, 0])) as Record<K, number>;
type MutableStats = {
  kills: { total: number; byFamily: Record<EnemyId, number> };
  damageDealt: Record<DamageSource, number>;
  damageByCard: Partial<Record<DamageCardKey, number>>;
  roomDamageByCard: Partial<Record<DamageCardKey, number>>;
  suitByCard: Partial<Record<SuitCardKey, number>>;
  roomSuitByCard: Partial<Record<SuitCardKey, number>>;
  damageTaken: number;
  shotsFired: number;
  shotsHit: number;
  abilityUses: Record<AbilitySlot, number>;
  overdrivesUsed: number;
  highestMultiKill: number;
  roomTimeMs: Record<string, number>;
  creditsEarned: number;
  selfBlastDamage?: number;
  costliestRoom?: RoomLoss;
  lastDamage: IncomingDamageReceipt | null;
  recentDamage: IncomingDamageReceipt[];
};
const empty = (): MutableStats => ({ kills: { total: 0, byFamily: zeroRecord(FAMILIES) }, damageDealt: zeroRecord(SOURCES), damageByCard: {}, roomDamageByCard: {}, suitByCard: {}, roomSuitByCard: {}, damageTaken: 0, shotsFired: 0, shotsHit: 0, abilityUses: zeroRecord(SLOTS), overdrivesUsed: 0, highestMultiKill: 0, roomTimeMs: {}, creditsEarned: 0, lastDamage: null, recentDamage: [] });
const clone = (s: RunStatsSnapshot): RunStatsSnapshot => Object.freeze({ ...s, ...(s.costliestRoom?{costliestRoom:Object.freeze({...s.costliestRoom,leadingHit:Object.freeze({...s.costliestRoom.leadingHit})})}:{}), kills: Object.freeze({ ...s.kills, byFamily: Object.freeze({ ...s.kills.byFamily }) }), damageDealt: Object.freeze({ ...s.damageDealt }), damageByCard: Object.freeze({ ...s.damageByCard }), roomDamageByCard: Object.freeze({ ...s.roomDamageByCard }), suitByCard: Object.freeze({ ...s.suitByCard }), roomSuitByCard: Object.freeze({ ...s.roomSuitByCard }), abilityUses: Object.freeze({ ...s.abilityUses }), roomTimeMs: Object.freeze({ ...s.roomTimeMs }), lastDamage: s.lastDamage ? Object.freeze({...s.lastDamage}) : null, recentDamage: Object.freeze((s.recentDamage ?? []).map(receipt => Object.freeze({...receipt}))) });
const increment = (current: number, amount: number, limit: number = RUN_STATS_LIMITS.counter): number => Math.min(limit, current + amount);

/** Authoritative receipts accumulate using simulation time only. Snapshots stay stable until a receipt changes state. */
export class RunStats {
  private value = empty();
  private cached: RunStatsSnapshot | null = null;
  private time = 0;
  private room: string | null = null;
  private kills = new Float64Array(RUN_STATS_LIMITS.multiKill);
  private killHead = 0;
  private killCount = 0;

  constructor(snapshot?: RunStatsSnapshot) { if (snapshot) this.reset(snapshot); }

  /** Restore a boundary snapshot (or start a run); transient multi-kill windows never cross rooms. */
  reset(snapshot?: RunStatsSnapshot): void {
    if (snapshot && !isValidRunStatsSnapshot(snapshot)) throw new Error('Invalid run statistics');
    this.value = snapshot ? { ...snapshot, kills: { ...snapshot.kills, byFamily: { ...snapshot.kills.byFamily } }, damageDealt: { ...snapshot.damageDealt }, damageByCard: { ...snapshot.damageByCard }, roomDamageByCard: { ...snapshot.roomDamageByCard }, suitByCard: { ...snapshot.suitByCard }, roomSuitByCard: { ...snapshot.roomSuitByCard }, abilityUses: { ...snapshot.abilityUses }, roomTimeMs: { ...snapshot.roomTimeMs }, lastDamage: snapshot.lastDamage ? {...snapshot.lastDamage} : null, recentDamage: (snapshot.recentDamage ?? []).map(receipt => ({...receipt})) } : empty();
    this.cached = null;
    this.time = Object.values(this.value.roomTimeMs).reduce((sum, n) => sum + n, 0);
    this.room = null;
    this.supportControlMs.clear();this.supportPayments.clear();this.supportSpeed.clear();
    this.killHead = this.killCount = 0;
  }

  get snapshot(): RunStatsSnapshot { return this.cached ??= clone(this.value); }
  /** Combat time spent in one room so far, without building a snapshot. */
  roomMs(id: string): number { return this.value.roomTimeMs[id] ?? 0; }

  /** Select a generated run-node id; at most twenty room timers are retained. */
  enterRoom(id: string, preserveCredit = false): void {
    if (!roomId(id)) throw new Error('Invalid statistics room id');
    if (this.room === id) return;
    if (!Object.hasOwn(this.value.roomTimeMs, id)) {
      if (Object.keys(this.value.roomTimeMs).length >= RUN_STATS_LIMITS.rooms) throw new Error('Too many statistics rooms');
      this.value.roomTimeMs[id] = 0;
      this.cached = null;
    }
    this.room = id;
    if (!preserveCredit) { this.value.roomDamageByCard = {}; this.value.roomSuitByCard = {}; }
    this.cached = null;
    this.killHead = this.killCount = 0;
  }

  /** Call only while simulation is playing; paused time must never be supplied. */
  update(ms: number, id?: string): void {
    if (!Number.isFinite(ms) || ms <= 0) return;
    if (id !== undefined) this.enterRoom(id);
    this.time += Math.min(ms, RUN_STATS_LIMITS.timeMs);
    this.prune();
    this.pruneIncoming();
    if (this.room) {
      const elapsed = increment(this.value.roomTimeMs[this.room], ms, RUN_STATS_LIMITS.timeMs);
      if (elapsed !== this.value.roomTimeMs[this.room]) {
        this.value.roomTimeMs[this.room] = elapsed;
        this.cached = null;
      }
    }
  }

  private prune(): void {
    while (this.killCount && this.kills[this.killHead] < this.time - 1000) {
      this.killHead = (this.killHead + 1) % RUN_STATS_LIMITS.multiKill;
      this.killCount--;
    }
  }

  private pruneIncoming(): void {
    let expired = 0;
    while (expired < this.value.recentDamage.length && this.value.recentDamage[expired].atMs < this.time - INCOMING_DAMAGE_WINDOW_MS) expired++;
    if (expired) {
      this.value.recentDamage.splice(0, expired);
      this.cached = null;
    }
  }

  /** Count each confirmed death once, including status/boon deaths. */
  recordKill(family: EnemyId): void {
    if (!FAMILIES.includes(family) || this.value.kills.total >= RUN_STATS_LIMITS.counter) return;
    this.prune();
    if (this.killCount === RUN_STATS_LIMITS.multiKill) {
      this.killHead = (this.killHead + 1) % RUN_STATS_LIMITS.multiKill;
      this.killCount--;
    }
    this.kills[(this.killHead + this.killCount++) % RUN_STATS_LIMITS.multiKill] = this.time;
    this.value.kills.total++;
    this.value.kills.byFamily[family]++;
    this.value.highestMultiKill = Math.max(this.value.highestMultiKill, this.killCount);
    this.cached = null;
  }

  /** Health and armor a card actually gave back, after caps and a full suit. `'first'` for the card's first this room, `'again'` after that. */
  recordRestore(card: MutationId, amount: number): CardCredit {
    const key: SuitCardKey = `boon:${card}`;
    if (!SUIT_CARDS.has(key) || !Number.isFinite(amount) || amount <= 0) return false;
    const opened = !(this.value.roomSuitByCard[key]! > 0);
    for (const tally of [this.value.suitByCard, this.value.roomSuitByCard]) {
      if (!Object.hasOwn(tally, key) && Object.keys(tally).length >= CARD_LIMIT) continue;
      tally[key] = increment(tally[key] ?? 0, amount);
    }
    this.cached = null;
    return this.value.roomSuitByCard[key]! > 0 ? (opened ? 'first' : 'again') : false;
  }

  /**
   * Actual health and armor removed, after defenses and clamping overkill.
   * `'first'` when this is the first damage the named card is credited with this room, `'again'` when the named card is credited after that.
   */
  recordDamage(source: DamageSource, amount: number, card?: DamageCardKey): CardCredit {
    if (!SOURCES.includes(source) || !Number.isFinite(amount) || amount <= 0) return false;
    let opened = false, named = false;
    const next = increment(this.value.damageDealt[source], amount);
    if (next !== this.value.damageDealt[source]) {
      const credited = next - this.value.damageDealt[source];
      this.value.damageDealt[source] = next;
      const key = card && card !== source && validCard(card) && !NO_DAMAGE_CARDS.has(card) && cardSource(card) === source ? card : source;
      for (const tally of [this.value.damageByCard, this.value.roomDamageByCard]) {
        let bucket = key;
        if (!Object.hasOwn(tally, bucket)) {
          // Leave space for every fallback. A save may already contain all 64 entries.
          const keys = Object.keys(tally) as DamageCardKey[];
          if (keys.length >= CARD_LIMIT - SOURCES.filter(fallback => !Object.hasOwn(tally, fallback)).length) bucket = source;
          if (!Object.hasOwn(tally, bucket) && keys.length >= CARD_LIMIT) {
            const previous = keys.find(k => k.startsWith(source + ':'));
            if (previous) { tally[bucket] = tally[previous]; delete tally[previous]; }
            else continue;
          }
        }
        if (tally === this.value.roomDamageByCard && bucket === card) { named = true; if (!(tally[bucket]! > 0)) opened = true; }
        tally[bucket] = increment(tally[bucket] ?? 0, credited);
      }
      this.cached = null;
    }
    return opened ? 'first' : named ? 'again' : false;
  }

  /** Opt-in play diagnostics. These do not enter checkpoint snapshots or drive gameplay. */
  readonly supportPayments = new Map<string,{firstMs:number;count:number}>();
  readonly supportSpeed = new Map<string,{distance:number;ms:number}>();
  recordSupportPayment(card: MutationId): boolean {
    if(!this.room)return false;
    const key=`${this.room}:boon:${card}`, previous=this.supportPayments.get(key);
    if(previous){previous.count++;return false;}
    this.supportPayments.set(key,{firstMs:this.roomMs(this.room),count:1});
    return true;
  }
  recordSupportSpeed(distance:number,ms:number){
    if(!this.room)return;
    const previous=this.supportSpeed.get(this.room)??{distance:0,ms:0};
    this.supportSpeed.set(this.room,{distance:previous.distance+distance,ms:previous.ms+ms});
  }
  readonly supportControlMs = new Map<string,number>();
  recordSupportControl(card: MutationId, ms: number) {
    if(ms>0){const key=`${this.room ?? ''}:boon:${card}`;this.supportControlMs.set(key,(this.supportControlMs.get(key)??0)+ms);}
  }

  recordDamageTaken(amount: number, origin: IncomingDamageOrigin = {source: 'unknown'}): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.add('damageTaken', amount);
    if(origin.source==='self-blast'){
      this.value.selfBlastDamage=increment(this.value.selfBlastDamage??0,amount);
      this.cached=null;
    }
    if (!this.room) return;
    this.pruneIncoming();
    const receipt: IncomingDamageReceipt = {
      source: INCOMING_SOURCES.includes(origin.source) ? origin.source : 'unknown',
      ...(origin.enemyFamily && FAMILIES.includes(origin.enemyFamily) ? {enemyFamily: origin.enemyFamily} : {}),
      // Match the persisted timer aggregation exactly. Summing fixed steps
      // across rooms in another order can otherwise put a receipt a fraction
      // of a microsecond beyond the serialized run clock.
      amount: Math.min(amount, RUN_STATS_LIMITS.counter), room: this.room,
      atMs: Object.values(this.value.roomTimeMs).reduce((sum, elapsed) => sum + elapsed, 0),
    };
    this.value.lastDamage = receipt;
    if (this.value.recentDamage.length === INCOMING_DAMAGE_CAPACITY) this.value.recentDamage.shift();
    this.value.recentDamage.push(receipt);
    this.cached = null;
  }
  recordRoomLoss(total:number, origin:IncomingDamageOrigin & {amount:number}):void {
    const last=this.value.lastDamage;
    if(!last||last.room!==this.room||total<=(this.value.costliestRoom?.total??0))return;
    const leadingHit={source:origin.source,...(origin.enemyFamily?{enemyFamily:origin.enemyFamily}:{}),
      amount:origin.amount,room:last.room,atMs:last.atMs};
    this.value.costliestRoom={total:Math.min(total,this.value.damageTaken),leadingHit};
    this.cached=null;
  }

  /** Count a fired shot (not pellets); hit receipts may arrive later through recordShotHit. */
  recordShot(hit = false): void { this.add('shotsFired', 1); if (hit) this.recordShotHit(); }
  /** Host deduplicates pellet and piercing hits per fired shot. */
  recordShotHit(): void { if (this.value.shotsHit < this.value.shotsFired) this.add('shotsHit', 1); }
  recordCredits(amount: number): void { if (Number.isSafeInteger(amount)) this.add('creditsEarned', amount); }

  /** Accepted activations only; denied inputs never count. */
  recordAbilityUse(slot: AbilitySlot): void {
    if (!SLOTS.includes(slot)) return;
    const next = increment(this.value.abilityUses[slot], 1);
    if (next === this.value.abilityUses[slot]) return;
    this.value.abilityUses[slot] = next;
    if (slot === 'overdrive') this.value.overdrivesUsed = next;
    this.cached = null;
  }

  private add(key: 'damageTaken' | 'shotsFired' | 'shotsHit' | 'creditsEarned', amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const next = increment(this.value[key], amount);
    if (next !== this.value[key]) {
      this.value[key] = next;
      this.cached = null;
    }
  }
}
