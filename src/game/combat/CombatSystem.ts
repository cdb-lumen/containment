import { STATION_LINKS, isStationCardId } from '../roguelike/stations';
import {handlingOf, handlingNumber} from '../roguelike/handlingVariants';
import { boonStat } from '../roguelike/boonStats';
import { WEAPONS } from './catalog';
import type { WeaponId } from './types';
import { createBuild, BuildEventResolver, deriveBuildStats, isValidBuildState, type BuildEvent, type BuildResolution, type ResourceSnapshot } from '../roguelike/builds';
import { potency } from '../roguelike/divisions';
import { STATION_CAPSTONE_IDS, isValidRunResources, type CapstoneId, type ProtocolTriggers } from '../roguelike/checkpoints';
import type { BuildState, RunResources } from '../roguelike/types';

const WEAPON_IDS = Object.freeze(Object.keys(WEAPONS) as WeaponId[]);
const PLASMA_HEAT_LIMIT = 7;
const ROCKET_CARRY_LIMIT = 3;
const INITIAL_WEAPON: WeaponId = 'pistol';
const INITIAL_GRENADES = 3;
const MAX_GRENADES = 6;
const GRENADE_COOLDOWN_MS = 1_200;
const INITIAL_MEDKITS = 2;
const MEDKIT_HEALING = 50;
const INITIAL_HEALTH = 100;
const INITIAL_ARMOR = 50;
const INITIAL_MAX_ARMOR = 100;

export type CombatModifiers = Readonly<{
  damageMultiplier: number;
  penetrationBonus: number;
  spreadMultiplier: number;
  reloadMultiplier: number;
  magazineMultiplier: number;
  maxArmorBonus: number;
}>;

export const DEFAULT_COMBAT_MODIFIERS: CombatModifiers = Object.freeze({
  damageMultiplier: 1,
  penetrationBonus: 0,
  spreadMultiplier: 1,
  reloadMultiplier: 1,
  magazineMultiplier: 1,
  maxArmorBonus: 0,
});

const MODIFIER_BOUNDS = Object.freeze({
  damageMultiplier: Object.freeze([0.1, 10] as const),
  penetrationBonus: Object.freeze([0, 100] as const),
  spreadMultiplier: Object.freeze([0.05, 10] as const),
  reloadMultiplier: Object.freeze([0.05, 10] as const),
  magazineMultiplier: Object.freeze([0.1, 10] as const),
  maxArmorBonus: Object.freeze([0, 1_000] as const),
});

export type ProjectileRequest = Readonly<{
  weaponId: WeaponId;
  /** Shared across pellets so mutations resolve once per shot/target. */
  mutationShotId?: string;
  primed?:boolean;
  bullRush?: boolean;
  bullRushBonus?: number;
  precision?: boolean;
  damage: number;
  speed: number;
  radius: number;
  angle: number;
  penetration: number;
  splashRadius: number;
  knockback: number;
}>;

export type GrenadeThrowRequest = Readonly<{
  angle: number;
  damage: number;
  splashRadius: number;
  knockback: number;
  speed: number;
}>;

export type DamageResult = Readonly<{
  absorbedByArmor: number;
  healthDamage: number;
  died: boolean;
}>;

export type ProjectileHitResult = Readonly<{
  applied: boolean;
  remainingPenetration: number;
  exhausted: boolean;
}>;

export type CombatSnapshot = Readonly<{
  weaponId: WeaponId;
  swapRemainingMs: number;
  heatFraction: number;
  magazine: number;
  magazineCapacity: number;
  reserve: number;
  reloading: boolean;
  reloadDurationMs: number;
  reloadRemainingMs: number;
  fireCooldownRemainingMs: number;
  /** Current weapon's additional full-cone width before spread modifiers. */
  bloomRadians: number;
  grenades: number;
  grenadeCooldownRemainingMs: number;
  medkits: number;
  health: number;
  armor: number;
  maxArmor: number;
  dead: boolean;
  credits: number;
  wave: number;
  objective: string | null;
}>;

export type CombatListener = (snapshot: CombatSnapshot) => void;
export type ProjectileTargetId = string | number;

type WeaponAmmoState = {
  magazine: number;
  capacity: number;
  reserve: number;
  cooldownRemainingMs: number;
  bloomRadians: number;
  shotSequence: number;
  heat: number;
  reloadRemainingMs?: number;
  reloadDurationMs?: number;
};

const noDamage = (): DamageResult =>
  Object.freeze({ absorbedByArmor: 0, healthDamage: 0, died: false });

const hitResult = (
  applied: boolean,
  remainingPenetration: number,
): ProjectileHitResult =>
  Object.freeze({
    applied,
    remainingPenetration,
    exhausted: remainingPenetration === 0,
  });

const isWeaponId = (value: unknown): value is WeaponId =>
  typeof value === 'string' && Object.hasOwn(WEAPONS, value);

const isBounded = (value: number, minimum: number, maximum: number): boolean =>
  Number.isFinite(value) && value >= minimum && value <= maximum;

const isValidModifiers = (modifiers: CombatModifiers): boolean =>
  isBounded(modifiers.damageMultiplier, ...MODIFIER_BOUNDS.damageMultiplier) &&
  Number.isInteger(modifiers.penetrationBonus) &&
  isBounded(modifiers.penetrationBonus, ...MODIFIER_BOUNDS.penetrationBonus) &&
  isBounded(modifiers.spreadMultiplier, ...MODIFIER_BOUNDS.spreadMultiplier) &&
  isBounded(modifiers.reloadMultiplier, ...MODIFIER_BOUNDS.reloadMultiplier) &&
  isBounded(modifiers.magazineMultiplier, ...MODIFIER_BOUNDS.magazineMultiplier) &&
  Number.isInteger(modifiers.maxArmorBonus) &&
  isBounded(modifiers.maxArmorBonus, ...MODIFIER_BOUNDS.maxArmorBonus);

const magazineCapacity = (weaponId: WeaponId, multiplier: number): number =>
  Math.min(weaponId === 'rocket' ? ROCKET_CARRY_LIMIT : Infinity, Math.ceil(WEAPONS[weaponId].magazine * multiplier));

const positiveInteger = (amount: number): number => {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const integer = Math.floor(amount);
  return Number.isSafeInteger(integer) && integer > 0 ? integer : 0;
};

const createAmmoState = (): Record<WeaponId, WeaponAmmoState> =>
  Object.fromEntries(
    WEAPON_IDS.map((weaponId) => [
      weaponId,
      {
        magazine: WEAPONS[weaponId].magazine,
        capacity: WEAPONS[weaponId].magazine,
        reserve: WEAPONS[weaponId].reserve,
        cooldownRemainingMs: 0,
        bloomRadians: 0,
        shotSequence: 0,
        heat: 0,
      },
    ]),
  ) as Record<WeaponId, WeaponAmmoState>;

/**
 * Calculates linear splash falloff. Invalid, negative, or out-of-range input
 * cannot produce damage.
 */
export const calculateSplashDamage = (
  baseDamage: number,
  distance: number,
  radius: number,
): number => {
  if (
    !Number.isFinite(baseDamage) ||
    !Number.isFinite(distance) ||
    !Number.isFinite(radius) ||
    baseDamage < 0 ||
    distance < 0 ||
    radius <= 0 ||
    distance >= radius
  ) {
    return 0;
  }

  return Math.max(0, baseDamage * (1 - distance / radius));
};

/** Tracks unique targets for one projectile without engine object coupling. */
export class ProjectileHitTracker {
  readonly #hitTargets = new Set<ProjectileTargetId>();
  #remainingPenetration: number;

  constructor(penetration: number) {
    this.#remainingPenetration =
      Number.isFinite(penetration) && penetration > 0
        ? Math.floor(penetration)
        : 0;
  }

  hasHit(targetId: ProjectileTargetId): boolean { return this.#hitTargets.has(targetId); }

  get remainingPenetration(): number {
    return this.#remainingPenetration;
  }

  extend() { this.#remainingPenetration += 1; }
  retract() { this.#remainingPenetration = Math.max(0, this.#remainingPenetration - 1); }

  hit(targetId: ProjectileTargetId): ProjectileHitResult {
    if (
      this.#remainingPenetration === 0 ||
      this.#hitTargets.has(targetId)
    ) {
      return hitResult(false, this.#remainingPenetration);
    }

    this.#hitTargets.add(targetId);
    this.#remainingPenetration -= 1;
    return hitResult(true, this.#remainingPenetration);
  }
}

/** Framework-free, deterministic state owner for player combat. */
/** Presentation-only: which branch of a two-outcome capstone fired. */
export type ProtocolNote = 'frozen' | 'shattered' | 'resisted';
export class CombatSystem {
  #weaponId: WeaponId = INITIAL_WEAPON;
  #ammo = createAmmoState();
  #reloading = false;
  #swapRemainingMs = 0;
  #pistolReadyMs = 0;
  #overclock = false;
  #reloadDurationMs = 0;
  #reloadRemainingMs = 0;
  #grenades = INITIAL_GRENADES;
  #grenadeCooldownRemainingMs = 0;
  #medkits = INITIAL_MEDKITS;
  #health = INITIAL_HEALTH;
  #armor = INITIAL_ARMOR;
  #modifiers = DEFAULT_COMBAT_MODIFIERS;
  #dead = false;
  #credits = 0;
  #wave = 0;
  #objective: string | null = null;
  readonly #listeners = new Set<CombatListener>();
  #supplyClock=0;
  #healListener:(()=>void)|null=null;
  onHealing(listener:(()=>void)|null){this.#healListener=listener;}
  hasMutation(id:import('../roguelike/types').MutationId){return this.#build.mutations.includes(id);}
  replenishReserves(){for(const [id,amount]of Object.entries({rifle:80,shotgun:21,plasma:37})){const key=id as WeaponId;this.#ammo[key].reserve=Math.max(amount,this.#ammo[key].reserve);}this.#rocketPackRemaining=1;this.#addRockets(1);this.#supplyClock=0;this.#supplyTicks={rifle:0,shotgun:0,plasma:0};this.#emit();}
  regenerateReserves(deltaMs:number){
    if(this.#dead||!Number.isFinite(deltaMs)||deltaMs<=0)return;
    this.#supplyClock+=deltaMs;
    const ticks=Math.min(5,Math.floor(this.#supplyClock/1000));
    if(!ticks)return;
    this.#supplyClock-=ticks*1000;
    // Whole-second periods retain fractional rates without fractional ammo or drift.
    for(const [id,rounds,period,cap]of [['rifle',2,1,80],['shotgun',1,3,21],['plasma',1,2,26]] as const){
      const ammo=this.#ammo[id];
      if(ammo.reserve>=cap)continue;
      this.#supplyTicks[id]+=ticks;
      const gain=Math.floor(this.#supplyTicks[id]/period)*rounds;
      this.#supplyTicks[id]%=period;
      ammo.reserve=Math.min(cap,ammo.reserve+gain);
    }
    this.#emit();
  }
  #supplyTicks={rifle:0,shotgun:0,plasma:0};
  #rocketPackRemaining = 1;

  #addRockets(amount: number): number {
    const rocket = this.#ammo.rocket;
    const added = Math.min(amount, Math.max(0, ROCKET_CARRY_LIMIT - rocket.magazine - rocket.reserve));
    rocket.reserve += added;
    return added;
  }

  grantRouteAmmo(weapon: 'plasma'|'rocket', rounds: number) {
    if(weapon==='rocket')this.#addRockets(rounds);
    else this.#ammo.plasma.reserve=Math.min(100_000,this.#ammo.plasma.reserve+rounds);
    this.#emit();
  }

  collectAmmoPack(field = true) {
    for (const [id, rounds] of [['rifle',20],['shotgun',4],['plasma',8]] as const)
      this.#ammo[id].reserve = Math.min(100_000, this.#ammo[id].reserve + rounds);
    if (field && this.#rocketPackRemaining && this.#addRockets(1)) this.#rocketPackRemaining--;
    const id = this.nextMutationEventId('ammo-pack');
    this.resolveMutationEvent({id, cause:{chainId:id,depth:0}, type:'pickup', kind:'ammo', resources:this.mutationResources()});
    this.#emit();
  }

  refillShopAmmo() {
    for (let pack = 0; pack < 4; pack++) this.collectAmmoPack(false);
    this.#addRockets(2);
    this.#emit();
  }
  #build: BuildState = createBuild();
  #mutationState = new BuildEventResolver();
  #mutationSequence = 0;
  #bullRushRemainingMs = 0;

  #bullRushAngle = 0;
  landBullRush(point: {x:number;y:number}, start: {x:number;y:number}): void {
    const form = handlingOf(this.#build,'bull-rush');
    if (!form || !this.hasMutation('bull-rush') || this.#dead) return;
    const dx = point.x-start.x, dy = point.y-start.y;
    if (Math.hypot(dx,dy) < handlingNumber(this.#build,'bull-rush','travel')!) return;
    this.#bullRushAngle = Math.atan2(dy,dx) + (form === 'b' ? Math.PI : 0);
    this.#bullRushRemainingMs = handlingNumber(this.#build,'bull-rush','window')!;
  }

  armBullRush(durationMs = boonStat(this.#build,'bull-rush','window')): void {
    if (!handlingOf(this.#build,'bull-rush') && !this.#dead && this.hasMutation('bull-rush') && Number.isFinite(durationMs) && durationMs > 0) {
      this.#bullRushRemainingMs = Math.max(this.#bullRushRemainingMs, durationMs);
    }
  }

  setBuild(build: BuildState): boolean {
    if (!isValidBuildState(build)) return false;
    // One frozen snapshot: kit, ranks and upgrades travel with the build, and per-hit validation and potency lookups can cache on it.
    this.#build = Object.freeze({ ...build, mutations: Object.freeze([...build.mutations]),
      ...(build.stationCards ? {stationCards: Object.freeze([...build.stationCards])} : {}),
      ...(build.handlingVariants ? { handlingVariants: Object.freeze({...build.handlingVariants}) } : {}),
      ...(build.augmentUpgrades ? { augmentUpgrades: Object.freeze([...build.augmentUpgrades]) } : {}),
      ...(build.handlingVariants ? { handlingVariants: Object.freeze({...build.handlingVariants}) } : {}),
      ...(build.kit ? { kit: Object.freeze({ ...build.kit }) } : {}),
      ...(build.ranks ? { ranks: Object.freeze(Object.fromEntries(Object.entries(build.ranks).map(([key, rank]) => [key, Object.freeze({ ...rank })]))) } : {}) });
    this.#emit();
    return true;
  }

  /** The frozen build snapshot; identity changes only when setBuild is called. */
  get build(): BuildState { return this.#build; }
  /** Rarity × Overclock multiplier for an owned boon (`MutationId`) or equipped ability (`ability:<id>`). */
  potency(key: string): number { return potency(this.#build, key); }

  nextMutationEventId(prefix = 'event'): string {
    return `${prefix.slice(0, 32)}-${this.#mutationSequence++}`;
  }

  constructor(private readonly onProtocolTrigger?: (id: CapstoneId, first: boolean, point: {x:number;y:number}, note?: ProtocolNote, angle?: number, outcome?: string) => void) {}

  #protocolTriggers: Partial<Record<CapstoneId, number>> = {
    'return-pad':0,'cold-crossing':0,
    'bank-warrant':0,'pilot-light':0,'switchyard':0,'return-round':0,'ice-stitch':0,'return-stroke':0,'deck-vise':0,'frost-pocket':0,'flash-vent':0,'icebreaker':0,'backdraft':0,'jumper-cable':0,'body-check':0,'flashover':0,'cold-circuit':0,'avalanche':0,'live-fuse':0,'comet-trail':0,'short-circuit':0,
    'thermal-shock':0,superconductor:0,'brittle-impact':0,'plasma-arc':0,'meteor-slam':0,
    'ground-fault':0,'demolition-protocol':0,'zero-kelvin':0,firestorm:0,'storm-network':0,
  };

  get protocolTriggers(): ProtocolTriggers {
    const counts: Partial<Record<CapstoneId, number>> = {...this.#protocolTriggers};
    for (const link of STATION_LINKS) if (!this.build.stationCards?.includes(link.id)) delete counts[link.id];
    if(!this.build.stationCards?.includes('return-pad'))delete counts['return-pad'];
    return Object.freeze(counts) as ProtocolTriggers;
  }

  /** `note` names which of a capstone's outcomes happened, so its mark never announces one the enemy did not suffer. */
  recordProtocolTrigger(id: CapstoneId, point: {x:number;y:number}, note?: ProtocolNote, angle?: number, outcome?: string): void {
    // Only an owned capstone counts: a save refuses a trigger count for a card the build does not hold.
    if (isStationCardId(id) ? !this.build.stationCards?.includes(id) : !this.hasMutation(id)) return;
    const previous = this.#protocolTriggers[id] ?? 0;
    this.#protocolTriggers[id] = previous + 1;
    const first = previous === 0;
    this.onProtocolTrigger?.(id,first,point,note,Number.isFinite(angle)?angle:undefined,outcome);
  }

  restoreProtocolTriggers(counts?: Partial<ProtocolTriggers>): void {
    for (const id of STATION_CAPSTONE_IDS) this.#protocolTriggers[id] = counts?.[id] ?? 0;
  }

  resetMutationEncounter(): void {
    this.#mutationState.reset();
    for (const ammo of Object.values(this.#ammo)) {
      ammo.bloomRadians = 0;
      ammo.shotSequence = 0;
      ammo.heat = 0;
    }
    this.#bullRushRemainingMs = 0;
    this.#bullRushAngle = 0;
    this.#swapRemainingMs = this.#pistolReadyMs = 0;
    // Keep IDs monotonic: in-flight requests from an old encounter cannot alias.
  }

  mutationResources(weapon: WeaponId = this.#weaponId): ResourceSnapshot {
    const ammo = this.#ammo[weapon];
    return { weapon, health: this.#health, maxHealth: INITIAL_HEALTH, armor: this.#armor,
      maxArmor: this.#maxArmor, magazine: ammo.magazine, capacity: ammo.capacity,
      reserve: ammo.reserve === Infinity ? -1 : ammo.reserve, maxReserve: weapon === 'rocket' ? ROCKET_CARRY_LIMIT - ammo.magazine : 100_000 };
  }

  resolveMutationEvent(event: BuildEvent): Omit<BuildResolution, 'state'> {
    const result = this.#mutationState.resolve(this.#build, event);
    let changed = false;
    for (const command of result.commands) {
      if (command.type !== 'resources' || this.#dead) continue;
      const ammo = this.#ammo[command.weapon];
      const beforeHealth=this.#health;this.#health = Math.max(1, Math.min(INITIAL_HEALTH, this.#health + command.healthDelta));if(this.#health>beforeHealth)this.#healListener?.();
      this.#armor = Math.max(0, Math.min(this.#maxArmor, this.#armor + command.armorDelta));
      ammo.magazine = Math.max(0, Math.min(ammo.capacity, ammo.magazine + command.magazineDelta));
      if (ammo.reserve !== Infinity) ammo.reserve = Math.max(0, Math.min(command.weapon === 'rocket' ? ROCKET_CARRY_LIMIT - ammo.magazine : 100_000, ammo.reserve + command.reserveDelta));
      changed = true;
    }
    if (changed) this.#emit();
    return result;
  }

  getRunResources(): RunResources {
    return { health: this.#health, armor: this.#armor, credits: this.#credits, grenades: this.#grenades,
      medkits: this.#medkits, weapon: this.#weaponId,
      ammo: Object.fromEntries(WEAPON_IDS.map((weapon) => [weapon, {
        magazine: this.#ammo[weapon].magazine,
        reserve: this.#ammo[weapon].reserve === Infinity ? -1 : this.#ammo[weapon].reserve,
      }])) as RunResources['ammo'] };
  }

  /** Atomic restoration: restore upgrade modifiers first if capacities were upgraded. */
  restoreRunResources(value: unknown): boolean {
    if (!isValidRunResources(value) || value.health > INITIAL_HEALTH || value.armor > this.#maxArmor ||
      value.grenades > MAX_GRENADES || WEAPON_IDS.some((weapon) => value.ammo[weapon].magazine > this.#ammo[weapon].capacity)) return false;
    this.#supplyClock=0;this.#supplyTicks={rifle:0,shotgun:0,plasma:0};
    this.#health = value.health;
    this.#armor = value.armor;
    this.#credits = value.credits;
    this.#grenades = value.grenades;
    this.#medkits = value.medkits;
    this.#weaponId = value.weapon;
    for (const weapon of WEAPON_IDS) {
      this.#ammo[weapon].magazine = value.ammo[weapon].magazine;
      this.#ammo[weapon].reserve = value.ammo[weapon].reserve === -1 ? Infinity : value.ammo[weapon].reserve;
      if (weapon === 'rocket') this.#ammo[weapon].reserve = Math.min(this.#ammo[weapon].reserve, Math.max(0, ROCKET_CARRY_LIMIT - this.#ammo[weapon].magazine));
      this.#ammo[weapon].cooldownRemainingMs = 0;
      delete this.#ammo[weapon].reloadRemainingMs;
      delete this.#ammo[weapon].reloadDurationMs;
    }
    this.#dead = value.health === 0;
    this.#grenadeCooldownRemainingMs = 0;
    this.#cancelReload();
    this.resetMutationEncounter();
    this.#emit();
    return true;
  }

  get snapshot(): CombatSnapshot {
    return this.getSnapshot();
  }

  isWeaponReloading(weapon: WeaponId): boolean {
    return weapon === this.#weaponId ? this.#reloading : this.#ammo[weapon].reloadRemainingMs !== undefined;
  }

  get modifiers(): CombatModifiers {
    return this.#modifiers;
  }

  getSnapshot(): CombatSnapshot {
    const ammo = this.#ammo[this.#weaponId];
    return Object.freeze({
      weaponId: this.#weaponId,
      swapRemainingMs: this.#swapRemainingMs,
      heatFraction: this.#weaponId==='plasma' ? ammo.heat / PLASMA_HEAT_LIMIT : 0,
      magazine: ammo.magazine,
      magazineCapacity: ammo.capacity,
      reserve: ammo.reserve,
      reloading: this.#reloading,
      reloadDurationMs: this.#reloadDurationMs,
      reloadRemainingMs: this.#reloadRemainingMs,
      fireCooldownRemainingMs: ammo.cooldownRemainingMs,
      bloomRadians: ammo.bloomRadians,
      grenades: this.#grenades,
      grenadeCooldownRemainingMs: this.#grenadeCooldownRemainingMs,
      medkits: this.#medkits,
      health: this.#health,
      armor: this.#armor,
      maxArmor: this.#maxArmor,
      dead: this.#dead,
      credits: this.#credits,
      wave: this.#wave,
      objective: this.#objective,
    });
  }

  subscribe(listener: CombatListener): () => void {
    this.#listeners.add(listener);
    let subscribed = true;
    return () => {
      if (!subscribed) return;
      subscribed = false;
      this.#listeners.delete(listener);
    };
  }

  setModifiers(modifiers: Partial<CombatModifiers>): boolean {
    if (
      typeof modifiers !== 'object' ||
      modifiers === null ||
      Array.isArray(modifiers)
    ) {
      return false;
    }

    const next: CombatModifiers = {
      damageMultiplier: Object.hasOwn(modifiers, 'damageMultiplier')
        ? modifiers.damageMultiplier!
        : this.#modifiers.damageMultiplier,
      penetrationBonus: Object.hasOwn(modifiers, 'penetrationBonus')
        ? modifiers.penetrationBonus!
        : this.#modifiers.penetrationBonus,
      spreadMultiplier: Object.hasOwn(modifiers, 'spreadMultiplier')
        ? modifiers.spreadMultiplier!
        : this.#modifiers.spreadMultiplier,
      reloadMultiplier: Object.hasOwn(modifiers, 'reloadMultiplier')
        ? modifiers.reloadMultiplier!
        : this.#modifiers.reloadMultiplier,
      magazineMultiplier: Object.hasOwn(modifiers, 'magazineMultiplier')
        ? modifiers.magazineMultiplier!
        : this.#modifiers.magazineMultiplier,
      maxArmorBonus: Object.hasOwn(modifiers, 'maxArmorBonus')
        ? modifiers.maxArmorBonus!
        : this.#modifiers.maxArmorBonus,
    };
    if (!isValidModifiers(next)) return false;

    const keys = Object.keys(DEFAULT_COMBAT_MODIFIERS) as (keyof CombatModifiers)[];
    if (keys.every((key) => next[key] === this.#modifiers[key])) return true;

    for (const weaponId of WEAPON_IDS) {
      const ammo = this.#ammo[weaponId];
      const nextCapacity = magazineCapacity(weaponId, next.magazineMultiplier);
      const gainedCapacity = Math.max(0, nextCapacity - ammo.capacity);
      ammo.magazine =
        gainedCapacity > 0
          ? Math.min(nextCapacity, ammo.magazine + gainedCapacity)
          : Math.min(nextCapacity, ammo.magazine);
      ammo.capacity = nextCapacity;
      if (weaponId === 'rocket') ammo.reserve = Math.min(ammo.reserve, ROCKET_CARRY_LIMIT - ammo.magazine);
    }

    const previousMaxArmor = this.#maxArmor;
    const nextMaxArmor = INITIAL_MAX_ARMOR + next.maxArmorBonus;
    this.#armor =
      nextMaxArmor > previousMaxArmor
        ? Math.min(nextMaxArmor, this.#armor + nextMaxArmor - previousMaxArmor)
        : Math.min(nextMaxArmor, this.#armor);
    this.#modifiers = Object.freeze(next);
    this.#emit();
    return true;
  }

  update(deltaMs: number, triggerHeld = false): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) return;

    let changed = this.#swapRemainingMs > 0;
    this.#swapRemainingMs = Math.max(0, this.#swapRemainingMs - deltaMs);
    this.#pistolReadyMs = Math.max(0, this.#pistolReadyMs - deltaMs);
    this.#bullRushRemainingMs = Math.max(0, this.#bullRushRemainingMs - deltaMs);
    for (const weaponId of WEAPON_IDS) {
      const ammo = this.#ammo[weaponId];
      if (weaponId !== this.#weaponId && ammo.reloadRemainingMs !== undefined) {
        ammo.reloadRemainingMs = Math.max(0, ammo.reloadRemainingMs - deltaMs);
        if (!ammo.reloadRemainingMs) {
          delete ammo.reloadRemainingMs;
          delete ammo.reloadDurationMs;
          this.#completeReload(weaponId);
          changed = true;
        }
      }
      if (weaponId === 'plasma' && ammo.heat > 0 && deltaMs > 0 && (!triggerHeld || this.#weaponId !== 'plasma')) {
        ammo.heat = Math.max(0, ammo.heat - 2.5 * deltaMs / 1000);
        changed = true;
      }
      if (ammo.bloomRadians > 0 && deltaMs > 0 &&
        (!triggerHeld || weaponId !== this.#weaponId || this.#reloading)) {
        const weapon = WEAPONS[weaponId];
        ammo.bloomRadians = Math.max(0, ammo.bloomRadians - weapon.maxBloomRadians * deltaMs / weapon.bloomRecoveryMs);
        if (ammo.bloomRadians < 1e-12) ammo.bloomRadians = 0;
        changed = true;
      }
      if (ammo.cooldownRemainingMs > 0 && deltaMs > 0) {
        ammo.cooldownRemainingMs = Math.max(
          0,
          ammo.cooldownRemainingMs - deltaMs,
        );
        changed = true;
      }
    }

    if (this.#grenadeCooldownRemainingMs > 0 && deltaMs > 0) {
      this.#grenadeCooldownRemainingMs = Math.max(
        0,
        this.#grenadeCooldownRemainingMs - deltaMs,
      );
      changed = true;
    }

    if (this.#reloading && deltaMs > 0) {
      this.#reloadRemainingMs = Math.max(0, this.#reloadRemainingMs - deltaMs);
      changed = true;
      if (this.#reloadRemainingMs === 0) this.#completeReload();
    }

    if (changed) this.#emit();
  }

  /** Geometry of the next discharge, without spending ammo or advancing its spread sequence. */
  /** Unprimed direct damage, without consuming the next shot or its bonuses. */
  get baseProjectileDamage() {
    return WEAPONS[this.#weaponId].damage * this.#modifiers.damageMultiplier * deriveBuildStats(this.#build, this.#weaponId).projectileDamageMultiplier;
  }

  shotPaths(aimAngle: number) {
    const weapon = WEAPONS[this.#weaponId], ammo = this.#ammo[this.#weaponId];
    const spreadRadians = (weapon.spreadRadians + ammo.bloomRadians) * this.#modifiers.spreadMultiplier;
    // Independent per-weapon low-discrepancy sequence: no global RNG or boon-event coupling.
    const sample = ((ammo.shotSequence + 1) * 0.618033988749895) % 1 * 2 - 1;
    const stats = deriveBuildStats(this.#build, this.#weaponId);
    return Array.from({ length: weapon.pellets }, (_, index) => {
      const gap = weapon.pellets > 1 ? spreadRadians / (weapon.pellets - 1) : 0;
      const fanOffset = -spreadRadians / 2 + gap * index;
      // Mirror a small inner-pellet shift; fixed edges and bounded gaps keep close shots reliable.
      const inner = index > 0 && index < weapon.pellets - 1;
      const spreadOffset = weapon.pellets === 1
        ? sample * spreadRadians / 2
        : fanOffset + (inner ? Math.sign(fanOffset) * sample * gap * 0.1 : 0);
      return {
        speed: weapon.projectileSpeed, radius: weapon.projectileRadius, angle: aimAngle + spreadOffset,
        penetration: weapon.penetration + this.#modifiers.penetrationBonus + stats.penetrationBonus,
        splashRadius: weapon.splashRadius,
      };
    });
  }

  get canDischarge(): boolean {
    const ammo = this.#ammo[this.#weaponId];
    return !this.#dead && !this.#reloading && this.#swapRemainingMs <= 0 &&
      ammo.cooldownRemainingMs <= 0 && (ammo.magazine > 0 || this.#overclock && this.#weaponId !== 'rocket');
  }

  get pistolPrecisionReady(): boolean {
    return this.#weaponId === 'pistol' && !this.#pistolReadyMs;
  }

  fire(aimAngle: number): readonly ProjectileRequest[] {
    if (!Number.isFinite(aimAngle) || !this.canDischarge) return Object.freeze([]);
    const ammo = this.#ammo[this.#weaponId];
    const usesAmmo = !this.#overclock || this.#weaponId === 'rocket';

    const weapon = WEAPONS[this.#weaponId];
    const precision = this.#weaponId === 'pistol' && !this.#pistolReadyMs;
    if (this.#weaponId === 'pistol') this.#pistolReadyMs = 650;
    const paths = this.shotPaths(aimAngle);
    const stats = deriveBuildStats(this.#build, this.#weaponId);
    const mutationShotId = this.nextMutationEventId('shot');
    const rushForm = handlingOf(this.#build,'bull-rush');
    const rushArmed = this.hasMutation('bull-rush') && this.#bullRushRemainingMs > 0;
    const bullRush = rushArmed && (!rushForm || Math.cos(aimAngle-this.#bullRushAngle) >= Math.cos(handlingNumber(this.#build,'bull-rush','halfAngle')!*Math.PI/180));
    if (rushArmed) this.#bullRushRemainingMs = 0;
    const rushBonus = bullRush ? (rushForm ? handlingNumber(this.#build,'bull-rush','bonus')!*this.potency('bull-rush') : boonStat(this.#build,'bull-rush','bonus')/100) : 0;
    const resolution = this.resolveMutationEvent({ id: mutationShotId, cause: { chainId: mutationShotId, depth: 0 },
      type: 'shot', weapon: this.#weaponId, magazineBefore: Math.max(1,ammo.magazine) });
    const reloadBonus = resolution.commands.reduce((factor, command) => command.type === 'shot-bonus' ? factor * command.damageMultiplier : factor, 1);
    const shotBonus = reloadBonus * (1 + rushBonus);
    const primed = shotBonus > 1;
    if(usesAmmo) {
      ammo.magazine -= 1;
      if (this.#weaponId === 'plasma') ammo.heat = Math.min(PLASMA_HEAT_LIMIT, ammo.heat + 1);
    }
    ammo.cooldownRemainingMs = 1_000 / weapon.roundsPerSecond * stats.shotIntervalMultiplier / (this.#overclock?1.5:1);
    ammo.bloomRadians = Math.min(weapon.maxBloomRadians, ammo.bloomRadians + weapon.bloomPerShotRadians);
    ammo.shotSequence = (ammo.shotSequence + 1) >>> 0;

    const requests = paths.map(path => {
      return Object.freeze({
        weaponId: this.#weaponId,
        mutationShotId,precision,...(primed?{primed:true}:{}),...(bullRush?{bullRush:true,...(rushForm?{bullRushBonus:rushBonus}:{})}:{}),
        damage: weapon.damage * this.#modifiers.damageMultiplier * stats.projectileDamageMultiplier * shotBonus,
        ...path,
        knockback: weapon.knockback,
      });
    });

    if (this.#weaponId === 'plasma' && ammo.heat >= PLASMA_HEAT_LIMIT) this.startReload();
    else this.#emit();
    return Object.freeze(requests);
  }

  /** Called by the play loop, so empty magazines reload even after Fire lifts. */
  reloadIfEmpty(): boolean {
    return this.#ammo[this.#weaponId].magazine === 0 && this.startReload();
  }

  startReload(): boolean {
    if(this.#overclock)return this.instantReload();
    const ammo = this.#ammo[this.#weaponId];
    const weapon = WEAPONS[this.#weaponId];
    const hot = this.#weaponId === 'plasma' && ammo.heat > 0;
    if (this.#dead || this.#reloading || (!hot && (ammo.magazine >= ammo.capacity || ammo.reserve <= 0))) {
      return false;
    }

    this.#reloading = true;
    this.#reloadDurationMs = weapon.reloadMs * this.#modifiers.reloadMultiplier * deriveBuildStats(this.#build, this.#weaponId).reloadDurationMultiplier;
    this.#reloadRemainingMs = this.#reloadDurationMs;
    this.#emit();
    return true;
  }

  /** Reload immediately using ordinary reserve transfer and reload boon events. */
  instantReload(): boolean {
    const ammo=this.#ammo[this.#weaponId];
    const hot = this.#weaponId === 'plasma' && ammo.heat > 0;
    if (this.#dead || (!hot && (ammo.magazine>=ammo.capacity || ammo.reserve<=0))) return false;
    this.#completeReload();
    this.#emit();
    return true;
  }

  /** Overclock changes shot cadence, leaving marine and grenade clocks at normal speed. */
  setOverclock(active:boolean):void {
    if(active===this.#overclock)return;
    this.#overclock=active;
    for(const ammo of Object.values(this.#ammo))ammo.cooldownRemainingMs*=active?1/1.5:1.5;
    if(active){this.instantReload();this.#cancelReload();}
    this.#emit();
  }

  #weaponSwapRevision = 0;
  get weaponSwapRevision(){return this.#weaponSwapRevision;}

  switchWeapon(weaponId: WeaponId): boolean {
    if (!isWeaponId(weaponId) || weaponId === this.#weaponId) return false;

    const previous = this.#ammo[this.#weaponId];
    if (this.#reloading && (weaponId === 'pistol' || (this.#weaponId !== 'rifle' && this.#weaponId !== 'shotgun'))) {
      previous.reloadRemainingMs = this.#reloadRemainingMs;
      previous.reloadDurationMs = this.#reloadDurationMs;
    }
    this.#cancelReload();
    const baselinePair = (this.#weaponId === 'rifle' || this.#weaponId === 'shotgun') &&
      (weaponId === 'rifle' || weaponId === 'shotgun');
    this.#weaponId = weaponId;
    this.#weaponSwapRevision++;
    this.#swapRemainingMs = baselinePair ? 0 : weaponId === 'pistol' ? 90 : 150;
    const next = this.#ammo[weaponId];
    if (next.reloadRemainingMs !== undefined) {
      this.#reloading = true;
      this.#reloadRemainingMs = next.reloadRemainingMs;
      this.#reloadDurationMs = next.reloadDurationMs!;
      delete next.reloadRemainingMs;
      delete next.reloadDurationMs;
    }
    if(this.#overclock)this.instantReload();
    this.#emit();
    return true;
  }

  throwGrenade(aimAngle: number): GrenadeThrowRequest | null {
    if (
      !Number.isFinite(aimAngle) ||
      this.#dead ||
      this.#grenades === 0 ||
      this.#grenadeCooldownRemainingMs > 0
    ) {
      return null;
    }

    this.#grenades -= 1;
    this.#grenadeCooldownRemainingMs = GRENADE_COOLDOWN_MS;
    const request = Object.freeze({
      angle: aimAngle,
      damage: 100,
      splashRadius: 120,
      knockback: 80,
      speed: 420,
    });
    this.#emit();
    return request;
  }

  applyDamage(amount: number, maximum = Infinity): DamageResult {
    if (!Number.isFinite(amount) || amount <= 0 || Number.isNaN(maximum) || maximum <= 0 || this.#dead) return noDamage();

    amount = Math.min(maximum, amount * deriveBuildStats(this.#build, this.#weaponId).incomingDamageMultiplier);
    const absorbedByArmor = Math.min(this.#armor, amount);
    this.#armor = Math.max(0, this.#armor - absorbedByArmor);
    const healthDamage = Math.min(this.#health, amount - absorbedByArmor);
    this.#health = Math.max(0, this.#health - healthDamage);
    const died = this.#health === 0;
    if (died) {
      this.#dead = true;
      this.#cancelReload();
    }

    const result = Object.freeze({ absorbedByArmor, healthDamage, died });
    this.#emit();
    return result;
  }

  consumeMedkit(): boolean {
    if (
      this.#dead ||
      this.#medkits === 0 ||
      this.#health >= INITIAL_HEALTH
    ) {
      return false;
    }

    this.#medkits -= 1;
    this.#health = Math.min(INITIAL_HEALTH, this.#health + MEDKIT_HEALING);
    this.#mutationHeal(MEDKIT_HEALING);
    this.#emit();
    return true;
  }

  get hasMissingHealth(){return this.#health<INITIAL_HEALTH;}

  restoreHealth(amount: number, effectiveCap = Infinity): number {
    const reward = positiveInteger(Math.round(amount));
    if (this.#dead || reward === 0 || !(effectiveCap > 0)) return 0;

    const restored = Math.min(reward, INITIAL_HEALTH - this.#health, effectiveCap);
    this.#health += restored;if(restored>0)this.#healListener?.();
    this.#mutationHeal(effectiveCap === Infinity ? reward : restored);
    this.#emit();
    return restored;
  }

  restoreSuit(amount: number): number {
    const reward = positiveInteger(Math.round(amount));
    if (this.#dead || reward === 0) return 0;
    const health = Math.min(reward, INITIAL_HEALTH - this.#health);
    const armor = Math.min(reward - health, this.#maxArmor - this.#armor);
    this.#health += health;
    this.#armor += armor;
    if (health > 0) this.#healListener?.();
    this.#emit();
    return Math.min(reward, health + armor);
  }

  restoreArmor(amount: number, effectiveCap = Infinity): number {
    const reward = positiveInteger(Math.round(amount));
    if (this.#dead || reward === 0 || !(effectiveCap > 0) || this.#armor >= this.#maxArmor) return 0;

    const restored = Math.min(reward, this.#maxArmor - this.#armor, effectiveCap);
    this.#armor += restored;
    this.#emit();
    return restored;
  }

  addReserveAmmo(amount: number): number {
    const reward = positiveInteger(amount);
    const ammo = this.#ammo[this.#weaponId];
    if (
      this.#dead ||
      reward === 0 ||
      (ammo.reserve !== Infinity && !Number.isSafeInteger(ammo.reserve + reward))
    ) {
      return 0;
    }

    const added = this.#weaponId === 'rocket' ? this.#addRockets(reward)
      : ammo.reserve === Infinity ? 0 : Math.min(reward, 100_000 - ammo.reserve);
    if (this.#weaponId !== 'rocket' && ammo.reserve !== Infinity) ammo.reserve += added;
    const id = this.nextMutationEventId('pickup');
    this.resolveMutationEvent({ id, cause: { chainId: id, depth: 0 }, type: 'pickup', kind: 'ammo', resources: this.mutationResources() });
    this.#emit();
    return added;
  }

  addGrenades(amount: number): number {
    const reward = positiveInteger(amount);
    if (this.#dead || reward === 0 || this.#grenades >= MAX_GRENADES) return 0;

    const added = Math.min(reward, MAX_GRENADES - this.#grenades);
    this.#grenades += added;
    this.#emit();
    return added;
  }

  setCredits(credits: number): boolean {
    const nextCredits = Math.floor(credits);
    if (credits < 0 || !Number.isSafeInteger(nextCredits)) return false;
    if (nextCredits !== this.#credits) {
      this.#credits = nextCredits;
      this.#emit();
    }
    return true;
  }

  setWave(wave: number): boolean {
    const nextWave = Math.floor(wave);
    if (wave < 0 || !Number.isSafeInteger(nextWave)) return false;
    if (nextWave !== this.#wave) {
      this.#wave = nextWave;
      this.#emit();
    }
    return true;
  }

  setObjective(objective: string | null): boolean {
    if (objective !== null && typeof objective !== 'string') return false;
    const nextObjective = objective?.trim() || null;
    if (nextObjective !== this.#objective) {
      this.#objective = nextObjective;
      this.#emit();
    }
    return true;
  }

  reset(): void {
    this.restoreProtocolTriggers();
    this.#overclock=false;
    this.#supplyClock=0;this.#supplyTicks={rifle:0,shotgun:0,plasma:0};
    this.#weaponId = INITIAL_WEAPON;
    this.#ammo = createAmmoState();
    this.#rocketPackRemaining = 1;
    this.#reloading = false;
    this.#reloadDurationMs = 0;
    this.#reloadRemainingMs = 0;
    this.#grenades = INITIAL_GRENADES;
    this.#grenadeCooldownRemainingMs = 0;
    this.#medkits = INITIAL_MEDKITS;
    this.#health = INITIAL_HEALTH;
    this.#armor = INITIAL_ARMOR;
    this.#modifiers = DEFAULT_COMBAT_MODIFIERS;
    this.#dead = false;
    this.#credits = 0;
    this.#wave = 0;
    this.#objective = null;
    this.#build = createBuild();
    this.resetMutationEncounter();
    this.#emit();
  }

  get #maxArmor(): number {
    return INITIAL_MAX_ARMOR + this.#modifiers.maxArmorBonus;
  }

  #completeReload(weapon = this.#weaponId): void {
    const ammo = this.#ammo[weapon];
    const missingRounds = ammo.capacity - ammo.magazine;
    const transferred =
      ammo.reserve === Number.POSITIVE_INFINITY
        ? missingRounds
        : Math.min(missingRounds, ammo.reserve);
    ammo.magazine += transferred;
    ammo.heat = 0;
    if (ammo.reserve !== Number.POSITIVE_INFINITY) ammo.reserve -= transferred;
    const id = this.nextMutationEventId('reload');
    this.resolveMutationEvent({ id, cause: { chainId: id, depth: 0 }, type: 'reload', weapon, roundsLoaded: transferred });
    if (weapon === this.#weaponId) this.#cancelReload();
  }

  #mutationHeal(amount: number): void {
    const id = this.nextMutationEventId('heal');
    this.resolveMutationEvent({ id, cause: { chainId: id, depth: 0 }, type: 'heal', amount, resources: this.mutationResources() });
  }

  #cancelReload(): void {
    this.#reloading = false;
    this.#reloadDurationMs = 0;
    this.#reloadRemainingMs = 0;
  }

  #emit(): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener(this.getSnapshot());
      } catch {
        // A display adapter cannot be allowed to interrupt combat state changes.
      }
    }
  }
}
