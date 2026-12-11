import {BOSS_BODIES,guardianRadius,guardianMeleeShape} from './bossDefinitions';
import type {EnemyRole} from '../waves/authoredEncounters';
import {ENEMY_ATTACK_SHAPES} from './attackShapes';
import {MELEE_ATTACKS, ELITE_MELEE_WINDUP_SCALE, ELITE_MELEE_RECOVERY_SCALE, MELEE_START_STAGGER_MS, calculateMeleeDamage, meleeStrikeContains, type MeleePhase, type MeleeStrikeShape} from './meleeAttacks';
import {
  MAX_ACTIVE_ENEMIES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { ENEMIES, enemyBodyRadius, STANDARD_ENEMY_IDS } from './catalog';
import { SpatialHash } from './SpatialHash';
import {Engagement, type AttackSlot, type EngagementState} from './Engagement';
import type { StandardEnemyId } from './types';
import {FODDER_HEALTH_SCALE,FODDER_MAX_HEALTH_SCALE,FODDER_DAMAGE_SCALE,FODDER_CREDIT_SCALE,FODDER_DROP_SCALE,SWARM_BERTH_CAPACITY,SWARM_MELEE_START_GAP_MS,SWARM_MELEE_FINISH_GAP_MS} from '../waves/swarmTuning';

const ELITE_MULTIPLIER = 2;
const BRUTE_ARMOR_RATIO = 0.5;
const BRUTE_KNOCKBACK_RESISTANCE = 0.2;
const CARRIER_CHILD_CAP = 3;
const DEFAULT_PLAYER_RADIUS = 16;
const NEAR_DECISION_INTERVAL_MS = 50;
const FAR_DECISION_INTERVAL_MS = 250;
const FAR_DECISION_DISTANCE = 800;
const MAX_MOVEMENT_DELTA_MS = 250;
const MAX_TIMER_DELTA_MS = 2_000;
const separationIterations=(alive:number)=>alive<30?6:alive<60?4:3;
const SEPARATION_SKIN = .5;
const SEPARATION_SLOP = .05;
const SPITTER_MIN_RANGE = 126;
const SPITTER_MAX_RANGE = 350;
const SPITTER_ATTACK_MIN_RANGE = 116;
const SPITTER_ATTACK_MAX_RANGE = 380;
const RANGED_WINDUP_MAX_DY = 144;
const STALKER_FLANK_DISTANCE = 180;
const STALKER_CAMOUFLAGED_MS = 2_000;
const STALKER_REVEALED_MS = 1_000;
const CAMOUFLAGED_ALPHA = 0.35;
const MAX_KNOCKBACK = 120;


export type EnemyRemovalReason = 'breach-departure' | 'brood-interrupted' | 'drill-reset' | 'fixture';

export type EnemyPlayerState = {
  readonly x: number;
  readonly y: number;
  readonly radius?: number;
  readonly angle?: number;
  readonly vx?:number;readonly vy?:number;
};

export type CollisionSteeringContext = Readonly<{
  enemyId: number;
  enemyType: StandardEnemyId;
  radius: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}>;

export type EnemySpawnOptions=Readonly<{closeIngress?:boolean;interceptOpening?:boolean;lessonDamageScale?:number;baitAim?:{x:number;y:number};recoveryFloorMs?:number;broodSupply?:boolean;broodDestination?:'relay'|'supply';openingVolley?:{x:number;y:number}|'lead-marine'|'lead-marine-wide';healthScale?:number;role?:EnemyRole;priority?:boolean;controlResistant?:boolean;beat?:number;lesson?:'crawler'|'brute'|'stalker';pod?:boolean;hatchMs?:number;podOrigin?:Readonly<{x:number;y:number}>;fodder?:boolean}>;

export type EnemySystemOptions = Readonly<{readySeed?:number;spitWindupMs?:number;slick?:(point:{x:number;y:number})=>boolean;openingWindup?:number;lateDifficulty?:boolean;difficulty?:()=>{rest:number;windups:number;lateRest?:number;lateWindups?:number;lateStagger?:number;lateMovement?:number};
  ordinaryIdleScale?:number;
  roomHealthMultiplier?:number;
  roomSpeedMultiplier?:number;
  balance?: {health:number;damage:number;speed:number;eliteHealth:number;eliteDamage:number;specials:boolean;chargeWindupMs?:number;chargeCooldownMs?:number;chargeInitialCooldownMs?:number;championHealth?:number;championDamage?:number};
  canSeePlayer?: (from:EnemyPlayerState,to:EnemyPlayerState)=>boolean;
  launched?: (id:number)=>boolean;
  immovables?: ()=>readonly {x:number;y:number;radius:number;health:number}[];
  wardenOpeningAim?: (enemy:EnemyPlayerState,player:EnemyPlayerState)=>{x:number;y:number}|undefined;
  crawlerBiteCap?:number;
  crawlerWallQueue?:boolean;
  canCommit?: (enemy: EnemyCommitment, player: EnemyPlayerState, others: Iterable<EnemyCommitment>, attack: 'melee'|'ranged'|'charge', attempting?:boolean)=>boolean;
  canAttack?: (from:EnemyPlayerState & {type:StandardEnemyId},to:EnemyPlayerState)=>boolean;
  route?: (enemy: EnemyPlayerState & {radius:number}, player:EnemyPlayerState) => EnemyPlayerState|null;
  chargeObstacle?: (enemyId:number, from: {x:number;y:number}, to: {x:number;y:number}, radius:number) => boolean;
  canMove?: (context: CollisionSteeringContext) => boolean;
}>;

export type ContactAttackEvent = Readonly<{
  type: 'contact-attack';
  attack?:'charge';
  chargeFootprint?: {x:number;y:number;angle:number;shape:MeleeStrikeShape};
  enemyId: number;
  enemyType: StandardEnemyId;
  damage: number;
}>;

export type HazardAttackEvent = Readonly<{
  type: 'hazard-attack';
  enemyId: number;
  enemyType: 'spitter';
  damage: number;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  spread?:number;
}>;

export type EnemyDeathEvent = Readonly<{fodder?:true;guardian?:'warden'|'matron';pod?:boolean;priority?:boolean;beat?:number;
  type: 'death';
  impulse?: Readonly<{x:number;y:number}>;
  enemyId: number;
  enemyType: StandardEnemyId;
  elite: boolean;
  x: number;
  y: number;
  reward: number;
  dropChance: number;
}>;

export type EnemySpawnRequestEvent = Readonly<{pod?:boolean;hatchMs?:number;beat?:number;
  type: 'spawn-request';
  sourceEnemyId: number;
  enemyType: 'crawler';
  x: number;
  y: number;
  elite: false;
  requestIndex: number;
}>;

export type MeleeWarningEvent = Readonly<{type:'melee-warning';enemyId:number;enemyType:StandardEnemyId;x:number;y:number;angle:number;shape:MeleeStrikeShape;durationMs:number}>;
export type MeleeStrikeEvent = Readonly<{type:'melee-strike';arrivalSwing?:true;enemyId:number;enemyType:StandardEnemyId;x:number;y:number;angle:number;shape:MeleeStrikeShape}>;

export type EnemyEvent =
  | Readonly<{type:"ready-shove";x:number;y:number}>
  | Readonly<{type:'melee-miss'|'recovery-stagger';enemyId:number;x:number;y:number}>
  | Readonly<{type:'arrival-wound'|'arrival-recovery';enemyId:number;enemyType:StandardEnemyId;x:number;y:number;damage:number}>
  | MeleeWarningEvent
  | MeleeStrikeEvent
  | ContactAttackEvent
  | HazardAttackEvent
  | EnemyDeathEvent
  | EnemySpawnRequestEvent
  | Readonly<{type:'attack-warning';enemyId:number;enemyType:StandardEnemyId;x:number;y:number;targetX:number;targetY:number;durationMs:number;spread?:number}>;

export type CamouflageState = 'camouflaged' | 'revealed' | 'none';

export type PodStage = 'sealed' | 'swelling' | 'opening';
type ReadyBehaviour = "skitter" | "pace" | "step" | "brace" | "relocate";

export type EnemySnapshot = Readonly<{fodder?:true;arrivalProtected?:true;arrivalBanked?:number;broodDestination?:'relay'|'supply';laneCutter?:boolean;readyBehaviour?:ReadyBehaviour;feintProgress?:number;wallStunAngle?:number;chargeWarningLength?:number;role?:EnemyRole;priority?:boolean;controlResistant?:boolean;beat?:number;pod?:boolean;podRemainingMs?:number;podStage?:PodStage;podProgress?:number;stunRemainingMs?:number;broodRemainingMs?:number;lesson?:'crawler'|'brute'|'stalker';
  id: number;
  type: StandardEnemyId;
  elite: boolean;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  targetX: number;
  targetY: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  radius: number;
  speed: number;
  contactDamage: number;
  meleeDamage: number;
  creditReward: number;
  dropChance: number;
  contactCooldownRemainingMs: number;
  rangedCooldownRemainingMs: number;
  decisionIntervalMs: number;
  decisionCooldownRemainingMs: number;
  decisionVersion: number;
  camouflageState: CamouflageState;
  camouflageRemainingMs: number;
  alpha: number;
  reservedChildren: number;
  attackSlot?: AttackSlot;
  engagement?: EngagementState;
  firingGoal?: {x:number;y:number;playerX:number;playerY:number};
  firingSearch?: {decision:number;playerX:number;playerY:number};
  baseSpeed:number;champion?:'warden'|'matron';
  windupMs:number;pendingAttack:'spit'|'charge'|null;lockX:number;lockY:number;specialCooldownMs:number;chargeMs:number;
  meleePhase:MeleePhase;meleeProgress:number;meleeAngle:number;meleeFacingLocked:boolean;
  exposedMs:number;meleeOrder?:number;meleeShape:MeleeStrikeShape;meleeOriginX:number;meleeOriginY:number;meleeRemainingMs:number;meleeDurationMs:number;
}>;

export const WARDEN_WALL_STUN_MS=1500;

export type EnemyCommitment = Pick<EnemySnapshot,'id'|'type'|'role'|'beat'|'meleePhase'|'meleeAngle'|'meleeOriginX'|'meleeOriginY'|'x'|'y'|'champion'|'stunRemainingMs'|'wallStunAngle'|'meleeShape'|'pendingAttack'|'chargeMs'>;

export type EnemySystemSnapshot = Readonly<{
  activeCount: number;
  reservedCount: number;
  enemies: readonly EnemySnapshot[];
}>;

export type SpawnResult =
  | Readonly<{ spawned: true; enemy: EnemySnapshot }>
  | Readonly<{
      spawned: false;
      reason: 'capacity' | 'invalid-position' | 'invalid-type';
    }>;

export type DamageResult = Readonly<{
  applied: boolean;
  absorbedByArmor: number;
  healthDamage: number;
  died: boolean;
  appliedKnockback: Readonly<{ x: number; y: number }>;
  events: readonly EnemyEvent[];
}>;

type EnemyState = {withdrawing?:true;withdrawalCancelled?:true;lessonDamageScale?:number;recoveryFloorMs?:number;broodDestination?:'relay'|'supply';arrivalDamage?:number;arrivalSwing?:true;arrivalLockLeadMs?:number;firstWardenCharge?:true;openingVolley?:{x:number;y:number}|'lead-marine'|'lead-marine-wide';openingSpitSpread?:number;wallStunAngle?:number;rushing?:boolean;role?:EnemyRole;priority:boolean;controlResistant:boolean;beat?:number;lesson?:'crawler'|'brute'|'stalker';pod:boolean;podRemainingMs:number;podDurationMs:number;podWarned:boolean;stunRemainingMs:number;broodRemainingMs:number;broodDamage:number;slowMultiplier:number;chargeHit:boolean;repositionRemainingMs:number;repositionX:number;repositionY:number;
  readyBehaviour?: ReadyBehaviour;
  windupOriginX?: number;
  windupOriginY?: number;
  commitmentDeniedAt?: number;
  feintMs?: number;
  braceMs?: number;
  blockedMs?: number; yieldMs?: number; yieldX?: number; yieldY?: number;
  stepStartX?: number; stepStartY?: number;
  id: number;
  type: StandardEnemyId;
  elite: boolean;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  targetX: number;
  targetY: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  radius: number;
  speed: number;
  contactDamage: number;
  fodder?: true;
  creditReward: number;
  dropChance: number;
  contactCooldownRemainingMs: number;
  rangedCooldownRemainingMs: number;
  decisionIntervalMs: number;
  decisionCooldownRemainingMs: number;
  decisionVersion: number;
  camouflageState: CamouflageState;
  camouflageRemainingMs: number;
  alpha: number;
  reservedChildren: number;
  attackSlot?: AttackSlot;
  engagement?: EngagementState;
  firingGoal?: {x:number;y:number;playerX:number;playerY:number};
  firingSearch?: {decision:number;playerX:number;playerY:number};
  baseSpeed:number;champion?:'warden'|'matron';
  windupMs:number;pendingAttack:'spit'|'charge'|null;lockX:number;lockY:number;specialCooldownMs:number;chargeMs:number;
  meleeConnected?:boolean; recoveryPunished?:boolean;
  meleePhase:MeleePhase;meleeProgress:number;meleeAngle:number;meleeFacingLocked:boolean;
  meleeShape:MeleeStrikeShape;meleeOriginX:number;meleeOriginY:number;meleeRemainingMs:number;meleeDurationMs:number;
};

type Vector = { x: number; y: number };

type SpatialEnemy = {
  readonly id: string;
  x: number;
  y: number;
  enemy: EnemyState;
  correctionX: number; correctionY: number; contacts: number;
};

const freezeEvent = <T extends EnemyEvent>(event: T): T => Object.freeze(event);

const freezeEvents = (events: EnemyEvent[]): readonly EnemyEvent[] =>
  Object.freeze(events.map((event) => freezeEvent(event)));

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value));

const normalized = (x: number, y: number): Vector => {
  const magnitude = Math.hypot(x, y);
  if (!Number.isFinite(magnitude) || magnitude === 0) return { x: 0, y: 0 };
  return { x: x / magnitude, y: y / magnitude };
};

const isStandardEnemyId = (value: unknown): value is StandardEnemyId =>
  typeof value === 'string' && STANDARD_ENEMY_IDS.includes(value as StandardEnemyId);

export class EnemySystem {
  readonly #enemies = new Map<number, EnemyState>();
  readonly #stalkerCorners = new WeakMap<EnemyState,{
    player: EnemyPlayerState; origin: EnemyPlayerState; decision: number;
    returns: number; leg?: EnemyPlayerState; rounding?: true;
    flank?: {last: EnemyPlayerState; previous: EnemyPlayerState};
  }>();
  readonly #spatialHash = new SpatialHash<SpatialEnemy>(96);
  readonly #spatialEnemies = new Map<number, SpatialEnemy>();
  readonly #listeners = new Set<(event: EnemyEvent) => void>();
  readonly #chargeObstacle?: EnemySystemOptions['chargeObstacle'];
  readonly #ordinaryIdleScale:number;
  readonly #canMove?: (context: CollisionSteeringContext) => boolean;
  readonly #wardenOpeningAim?: EnemySystemOptions['wardenOpeningAim'];
  readonly #crawlerBiteCap:number;
  readonly #crawlerWallQueue:boolean;
  readonly #canCommit?: EnemySystemOptions['canCommit'];
  readonly #route?: EnemySystemOptions['route'];
  readonly #roomHealthMultiplier:number;
  readonly #roomSpeedMultiplier:number;
  readonly #balance:NonNullable<EnemySystemOptions['balance']>;readonly #canAttack?:EnemySystemOptions['canAttack'];
  readonly #engagement = new Engagement();
  readonly #nearby: SpatialEnemy[] = [];
  readonly #canSeePlayer?: EnemySystemOptions['canSeePlayer'];
  readonly #launched?: EnemySystemOptions['launched'];
  readonly #immovables?: EnemySystemOptions['immovables'];
  #nextId = 1;
  #reservedCount = 0;
  readonly #spawnedIds = new Set<number>();
  readonly #retired = new Map<number, 'death' | EnemyRemovalReason>();
  #blockedRemovals = 0;
  #recoveredPositions = 0;
  #readyTimeMs=0;
  readonly #marineTrail:{x:number;y:number;time:number}[]=[];
  readonly #laneStalkers=new Map<number|undefined,number>();
  #feintsStarted=0;
  get feintsStarted(){return this.#feintsStarted;}
  #packFeintMs=1800;
  readonly #readySeed:number;
  #meleeStartGapMs=0;
  #meleeStrikeGapMs=0;
  #lateDifficulty=false;
  get #movement(){return this.#lateDifficulty?(this.#difficulty().lateMovement??1):1;}
  get #rest(){const d=this.#difficulty();return d.rest*(this.#lateDifficulty?(d.lateRest??1):1);}
  get #windups(){const d=this.#difficulty();return this.#lateDifficulty?(d.lateWindups??d.windups):d.windups;}
  #openingWindup=1;
  readonly #spitWindupMs:number;
  readonly #slick:EnemySystemOptions['slick'];
  readonly #slide=new Map<number,{x:number;y:number}>();
  #difficulty:()=>{rest:number;windups:number;lateRest?:number;lateWindups?:number;lateStagger?:number;lateMovement?:number}=()=>({rest:1,windups:2});
  #smallMeleeActive=0;
  #heavyMeleeActive=0;
  #solids:readonly {x:number;y:number;radius:number;health:number}[]=[];

  constructor(options: EnemySystemOptions = {}) {
    this.#spitWindupMs=options.spitWindupMs??500;this.#slick=options.slick;
    if(options.difficulty)this.#difficulty=options.difficulty;
    this.#openingWindup=options.openingWindup??1;
    this.#lateDifficulty=options.lateDifficulty??false;
    this.#canCommit=options.canCommit;
    this.#crawlerBiteCap=options.crawlerBiteCap??Infinity;
    this.#crawlerWallQueue=options.crawlerWallQueue??true;
    this.#ordinaryIdleScale=options.ordinaryIdleScale??1;
    this.#readySeed=options.readySeed??0;
    this.#wardenOpeningAim=options.wardenOpeningAim;
    this.#chargeObstacle=options.chargeObstacle;
    this.#canMove = options.canMove;
    this.#canSeePlayer=options.canSeePlayer;this.#launched=options.launched;this.#immovables=options.immovables;
    this.#roomHealthMultiplier=options.roomHealthMultiplier??1;
    this.#roomSpeedMultiplier=options.roomSpeedMultiplier??1;
    this.#route = options.route;this.#canAttack=options.canAttack;this.#balance=options.balance??{health:1,damage:1,speed:1,eliteHealth:2,eliteDamage:2,specials:false};
  }

  get activeCount(): number {
    return this.#enemies.size;
  }

  get reservedCount(): number {
    return this.#reservedCount;
  }

  get snapshot(): EnemySystemSnapshot {
    return this.getSystemSnapshot();
  }

  #cachedSnapshot:EnemySystemSnapshot|null=null;
  getSystemSnapshot(): EnemySystemSnapshot {
    if(this.#cachedSnapshot)return this.#cachedSnapshot;
    const enemies: EnemySnapshot[] = [];
    for (const enemy of this.#enemies.values()) enemies.push(this.#snapshotEnemy(enemy));
    return this.#cachedSnapshot=Object.freeze({
      activeCount: this.activeCount,
      reservedCount: this.reservedCount,
      enemies: Object.freeze(enemies),
    });
  }

  getSnapshot(id: number): EnemySnapshot | null {
    if (!Number.isSafeInteger(id)) return null;
    const enemy = this.#enemies.get(id);
    return enemy ? this.#snapshotEnemy(enemy) : null;
  }

  canMoveTo(id:number,x:number,y:number):boolean {
    const enemy=this.#enemies.get(id);
    return !!enemy&&!enemy.arrivalSwing&&this.#movementAllowed(enemy,x,y);
  }

  /** Swept movement for mutation impulses, using the same collision policy as AI. */
  moveBy(id:number,dx:number,dy:number,cancelAttack=true):{blocked:boolean} {
    const enemy=this.#enemies.get(id);
    if(!enemy||enemy.pod||enemy.arrivalSwing)return {blocked:false};
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return {blocked:true};
    this.#cachedSnapshot=null;
    const resist=enemy.champion?BRUTE_KNOCKBACK_RESISTANCE:1;
    dx*=resist;dy*=resist;
    if(cancelAttack&&(dx!==0||dy!==0))this.#cancelMelee(enemy);
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/8));
    if(steps>128)return {blocked:true};
    for(let i=0;i<steps;i++){
      const x=enemy.x+dx/steps,y=enemy.y+dy/steps;
      if(!this.#movementAllowed(enemy,x,y)){if(cancelAttack)this.#cancelDisplacedWindup(enemy);return {blocked:true};}
      enemy.x=x;enemy.y=y;
    }
    if(cancelAttack)this.#cancelDisplacedWindup(enemy);
    return {blocked:false};
  }

  setSlow(id:number,multiplier:number):void {
    this.#cachedSnapshot=null;
    const enemy=this.#enemies.get(id);
    if(enemy&&!enemy.arrivalSwing&&Number.isFinite(multiplier)){enemy.slowMultiplier=Math.max(0,Math.min(1,multiplier));enemy.speed=enemy.pod?0:enemy.baseSpeed*enemy.slowMultiplier;enemy.decisionCooldownRemainingMs=0;if(enemy.speed===0){enemy.velocityX=enemy.velocityY=0;this.#cancelMelee(enemy);if(enemy.broodRemainingMs>0){enemy.broodRemainingMs=0;enemy.specialCooldownMs=4000;}}}
  }

  spawn(type: StandardEnemyId, x: number, y: number, elite = false,options:EnemySpawnOptions={}): SpawnResult {
    this.#cachedSnapshot=null;
    if (!isStandardEnemyId(type)) {
      return Object.freeze({ spawned: false, reason: 'invalid-type' });
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return Object.freeze({ spawned: false, reason: 'invalid-position' });
    }
    if (this.activeCount + this.reservedCount >= MAX_ACTIVE_ENEMIES) {
      return Object.freeze({ spawned: false, reason: 'capacity' });
    }

    const definition = ENEMIES[type];
    const {shape} = MELEE_ATTACKS[type];
    const fodder = options.fodder === true && type === 'crawler';
    if (fodder) elite = false;
    const multiplier = elite === true ? this.#balance.eliteHealth : 1;
    const maxHealth = fodder
      ? Math.round(definition.maxHealth * this.#balance.health * this.#roomHealthMultiplier * FODDER_HEALTH_SCALE * Math.min(options.healthScale ?? 1, FODDER_MAX_HEALTH_SCALE / FODDER_HEALTH_SCALE))
      : definition.maxHealth * multiplier * (this.#balance.health*this.#roomHealthMultiplier) * (options.healthScale??1);
    const maxArmor = type === 'brute' ? maxHealth * BRUTE_ARMOR_RATIO : 0;
    const clampedX = clamp(x, 0, WORLD_WIDTH);
    const clampedY = clamp(y, 0, WORLD_HEIGHT);
    const availableReservations =
      MAX_ACTIVE_ENEMIES - (this.activeCount + this.reservedCount + 1);
    const reservedChildren =
      type === 'carrier' ? Math.min(CARRIER_CHILD_CAP, availableReservations) : 0;
    const state: EnemyState = {
      lessonDamageScale:options.lessonDamageScale,recoveryFloorMs:options.recoveryFloorMs,broodDestination:options.broodDestination,openingVolley:options.openingVolley,role:options.role,priority:options.priority??false,controlResistant:options.controlResistant??false,beat:options.beat,lesson:options.lesson,pod:options.pod??false,podRemainingMs:options.pod?options.hatchMs??2400:0,podDurationMs:options.pod?options.hatchMs??2400:0,podWarned:false,stunRemainingMs:0,broodRemainingMs:0,broodDamage:0,slowMultiplier:1,chargeHit:false,repositionRemainingMs:0,repositionX:clampedX,repositionY:clampedY,
      id: this.#nextId++,
      type,
      elite: elite === true,
      x: clampedX,
      y: clampedY,
      velocityX: 0,
      velocityY: 0,
      targetX: clampedX,
      targetY: clampedY,
      health: maxHealth,
      maxHealth,
      armor: maxArmor,
      maxArmor,
      radius: enemyBodyRadius(type, elite),
      speed: definition.speed*this.#balance.speed*this.#roomSpeedMultiplier,baseSpeed:definition.speed*this.#balance.speed*this.#roomSpeedMultiplier,
      windupMs:0,pendingAttack:null,lockX:0,lockY:0,specialCooldownMs:type==='brute'&&elite===true?(this.#balance.chargeInitialCooldownMs??1500):1500,chargeMs:0,
      meleePhase:'approach',meleeProgress:0,meleeAngle:0,meleeFacingLocked:false,meleeShape:shape,meleeOriginX:clampedX,meleeOriginY:clampedY,meleeRemainingMs:0,meleeDurationMs:0,
      contactDamage: definition.contactDamage * (elite?this.#balance.eliteDamage:1)*this.#balance.damage*(fodder?FODDER_DAMAGE_SCALE:1),
      creditReward: fodder ? Math.max(1, Math.round(definition.creditReward * FODDER_CREDIT_SCALE)) : Math.round(definition.creditReward * multiplier),
      dropChance: definition.dropChance * (fodder ? FODDER_DROP_SCALE : 1),
      fodder: fodder ? true : undefined,
      contactCooldownRemainingMs: 0,
      rangedCooldownRemainingMs: 0,
      decisionIntervalMs: NEAR_DECISION_INTERVAL_MS,
      decisionCooldownRemainingMs: 0,
      decisionVersion: 0,
      camouflageState: type === 'stalker' ? 'camouflaged' : 'none',
      camouflageRemainingMs: type === 'stalker' ? STALKER_CAMOUFLAGED_MS : 0,
      alpha: type === 'stalker' ? CAMOUFLAGED_ALPHA : 1,
      reservedChildren,
    };

    if(options.lesson==='crawler'){state.speed*=.55;state.baseSpeed=state.speed;}
    if(options.pod){state.health=state.maxHealth=30*this.#roomHealthMultiplier;state.speed=0;state.alpha=1;}
    this.#enemies.set(state.id, state);
    this.#spawnedIds.add(state.id);
    const spatialEnemy: SpatialEnemy = {
      id: String(state.id),
      x: state.x,
      y: state.y,
      enemy: state,correctionX:0,correctionY:0,contacts:0,
    };
    this.#spatialEnemies.set(state.id, spatialEnemy);
    this.#spatialHash.insert(spatialEnemy);
    this.#reservedCount += reservedChildren;
    return Object.freeze({ spawned: true, enemy: this.#snapshotEnemy(state) });
  }

  promote(id:number,kind:'warden'|'matron'){
    this.#cachedSnapshot=null;
   const e=this.#enemies.get(id);if(!e)return;
   // Promotion keeps the authored Warden opening after an ordinary elite received a longer initial delay.
   if(kind==='warden'&&this.#wardenOpeningAim){e.firstWardenCharge=true;e.specialCooldownMs=0;}
   else if(kind==='warden'&&e.type==='brute'&&e.elite&&this.#balance.chargeInitialCooldownMs!==undefined)e.specialCooldownMs=1500;
   if(kind==='matron'){this.#reservedCount-=e.reservedChildren;e.reservedChildren=0;}
   // I13 boss body tier: native contact and ordinary strike geometry match the authored rank.
   e.radius=guardianRadius(kind,e.radius);e.meleeShape=guardianMeleeShape(kind,MELEE_ATTACKS[e.type].shape);e.controlResistant=true;e.priority=true;e.champion=kind;e.health=e.maxHealth=(kind==='warden'?760:1150)*(this.#balance.championHealth??1)*this.#roomHealthMultiplier;e.armor=e.maxArmor=kind==='warden'?120:0;e.speed=e.baseSpeed=kind==='warden'?88:76;e.contactDamage=(kind==='warden'?28:24)*(this.#balance.championDamage??1);e.creditReward=kind==='warden'?100:150;
  }

  update(deltaMs: number, player: EnemyPlayerState): readonly EnemyEvent[] {
    this.#cachedSnapshot=null;
    if (!this.#validDelta(deltaMs) || !this.#validPlayer(player)) {
      return Object.freeze([]);
    }

    const timerDelta = Math.min(deltaMs, MAX_TIMER_DELTA_MS);
    const movementDelta = Math.min(deltaMs, MAX_MOVEMENT_DELTA_MS);
    const events: EnemyEvent[] = [];
    this.#readyTimeMs+=timerDelta;
    const trail=this.#marineTrail;
    if(!trail.length||this.#readyTimeMs-trail[trail.length-1].time>=50)
      trail.push({x:player.x,y:player.y,time:this.#readyTimeMs});
    while(trail.length>1&&trail[1].time<=this.#readyTimeMs-1000)trail.shift();
    this.#packFeintMs=Math.max(0,this.#packFeintMs-timerDelta);
    this.#meleeStartGapMs=Math.max(0,this.#meleeStartGapMs-timerDelta);
    this.#meleeStrikeGapMs=Math.max(0,this.#meleeStrikeGapMs-timerDelta);

    const combatants=Array.from(this.#enemies.values()).filter(enemy=>!enemy.withdrawing);
    this.#solids=this.#immovables?.()??[];
    this.#engagement.update(combatants,player,(e,x,y)=>this.#movementAllowed(e,x,y,x,y),(x,y)=>{const first=combatants[0];return !first||this.#movementAllowed(first,x,y,player.x,player.y,player.radius??16);},Math.min(SWARM_BERTH_CAPACITY,Math.max(3,this.#windups+2)));

    for (const enemy of combatants) {
      if(enemy.pod){
        if(!enemy.podWarned){enemy.podWarned=true;events.push(freezeEvent({type:'attack-warning',enemyId:enemy.id,enemyType:'crawler',x:enemy.x,y:enemy.y,targetX:enemy.x,targetY:enemy.y,durationMs:enemy.podRemainingMs}));}
        enemy.podRemainingMs=Math.max(0,enemy.podRemainingMs-timerDelta);
        if(enemy.podRemainingMs===0){enemy.pod=false;enemy.speed=enemy.baseSpeed*enemy.slowMultiplier;enemy.health=enemy.maxHealth=ENEMIES.crawler.maxHealth*(this.#balance.health*this.#roomHealthMultiplier);enemy.contactCooldownRemainingMs=450;}
        continue;
      }
      enemy.repositionRemainingMs=Math.max(0,enemy.repositionRemainingMs-timerDelta);
      enemy.stunRemainingMs=Math.max(0,enemy.stunRemainingMs-timerDelta);
      if(enemy.recoveryFloorMs&&enemy.meleePhase==='recovery'&&(enemy.speed===0||enemy.stunRemainingMs>0)){
        this.#advanceMelee(enemy,player,timerDelta,events);
        continue;
      }
      if(enemy.stunRemainingMs>0){enemy.velocityX=enemy.velocityY=0;continue;}
      if(enemy.champion==='matron'&&enemy.speed>0&&!this.#launched?.(enemy.id)){
        enemy.specialCooldownMs=Math.max(0,enemy.specialCooldownMs-timerDelta/this.#rest);
        if(enemy.broodRemainingMs>0){enemy.broodRemainingMs=Math.max(0,enemy.broodRemainingMs-timerDelta);if(enemy.broodRemainingMs===0){const hatchDistance=(BOSS_BODIES.matron.hatchRingMin+BOSS_BODIES.matron.hatchRingMax)/2;for(const side of [-1,1])events.push(freezeEvent({type:'spawn-request',sourceEnemyId:enemy.id,enemyType:'crawler',x:enemy.x+Math.cos(enemy.id*2.399+ (side<0?0:Math.PI))*hatchDistance,y:enemy.y+Math.sin(enemy.id*2.399+(side<0?0:Math.PI))*hatchDistance,elite:false,requestIndex:side<0?0:1,pod:true,hatchMs:2400,beat:enemy.beat}));enemy.specialCooldownMs=6000;}}
        else if(enemy.specialCooldownMs===0&&this.activeCount+this.reservedCount<MAX_ACTIVE_ENEMIES-2&&Math.hypot(player.x-enemy.x,player.y-enemy.y)<=340&&Math.abs(player.y-enemy.y)<=165){enemy.broodRemainingMs=1000;enemy.broodDamage=0;enemy.velocityX=enemy.velocityY=0;events.push(freezeEvent({type:'attack-warning',enemyId:enemy.id,enemyType:'carrier',x:enemy.x,y:enemy.y,targetX:enemy.x,targetY:enemy.y,durationMs:1000}));}
      }
      if(enemy.speed===0||this.#launched?.(enemy.id))this.#cancelMelee(enemy);
      if(enemy.meleePhase!=='approach'&&!enemy.attackSlot&&!enemy.arrivalSwing)this.#cancelMelee(enemy);

      // Control overlaps owed melee rest on the hostile clock; it does not add
      // another grace period after thaw. Legacy clocks remain suspended below.
      if(enemy.meleePhase==='approach')enemy.contactCooldownRemainingMs=Math.max(0,enemy.contactCooldownRemainingMs-timerDelta);
      if(enemy.speed===0||enemy.stunRemainingMs>0||enemy.pod||enemy.broodRemainingMs>0)continue;
      enemy.rangedCooldownRemainingMs = Math.max(
        0,
        enemy.rangedCooldownRemainingMs - timerDelta/this.#rest/(enemy.champion?1:this.#ordinaryIdleScale),
      );
      enemy.decisionCooldownRemainingMs = Math.max(
        0,
        enemy.decisionCooldownRemainingMs - timerDelta,
      );
      if(enemy.champion!=='matron')enemy.specialCooldownMs=Math.max(0,enemy.specialCooldownMs-timerDelta/this.#rest);enemy.chargeMs=Math.max(0,enemy.chargeMs-timerDelta);
      if(enemy.windupMs>0){enemy.windupMs=Math.max(0,enemy.windupMs-timerDelta);if(enemy.windupMs===0){
       if(enemy.pendingAttack==='spit'){events.push(freezeEvent({type:'hazard-attack',enemyId:enemy.id,enemyType:'spitter',damage:enemy.contactDamage,sourceX:enemy.x,sourceY:enemy.y,targetX:enemy.lockX,targetY:enemy.lockY,spread:enemy.openingSpitSpread}));enemy.openingSpitSpread=undefined;this.#beginReposition(enemy,player);}
       if(enemy.pendingAttack==='charge')enemy.chargeMs=ENEMY_ATTACK_SHAPES.chargeDurationMs;enemy.pendingAttack=null;enemy.decisionCooldownRemainingMs=0;
      }}
      this.#advanceCamouflage(enemy, timerDelta);
      this.#advanceMelee(enemy,player,timerDelta,events);
    }

    this.#smallMeleeActive=this.#heavyMeleeActive=0;
    for(const enemy of combatants)if(enemy.meleePhase==='windup'||enemy.meleePhase==='strike'){
      if(MELEE_ATTACKS[enemy.type].heavy)this.#heavyMeleeActive++;else this.#smallMeleeActive++;
    }
    for (const enemy of combatants) {
      if(enemy.speed===0||enemy.stunRemainingMs>0||enemy.pod||enemy.broodRemainingMs>0)continue;
      if (enemy.decisionCooldownRemainingMs === 0) {
        this.#decide(enemy, player);
      }
    }

    for(const enemy of combatants){
      enemy.feintMs=Math.max(0,(enemy.feintMs??0)-timerDelta);
      const ready=enemy.readyBehaviour;
      if(!ready||enemy.speed===0||enemy.stunRemainingMs>0||enemy.meleePhase!=='approach'||enemy.windupMs>0){
        enemy.feintMs=enemy.braceMs=0;
        continue;
      }
      const distance=Math.hypot(player.x-enemy.x,player.y-enemy.y);
      const reach=MELEE_ATTACKS[enemy.type].engageRange+(player.radius??DEFAULT_PLAYER_RADIUS);
      if(!this.#packFeintMs&&enemy.type!=='spitter'&&distance<reach+22){
        enemy.feintMs=250;
        this.#feintsStarted++;
        this.#packFeintMs=3600;
      }
      if(enemy.type!=='brute')continue;
      const inReach=distance<reach&&Math.hypot(player.vx??0,player.vy??0)<5&&distance>0;
      enemy.braceMs=inReach?(enemy.braceMs??0)+timerDelta:0;
      if(enemy.braceMs>=1100){
        enemy.braceMs=0;
        const shove=normalized(player.x-enemy.x,player.y-enemy.y);
        const distanceToMove=player.radius??DEFAULT_PLAYER_RADIUS;
        events.push(freezeEvent({type:'ready-shove',x:shove.x*distanceToMove,y:shove.y*distanceToMove}));
      }
    }

    const striker=combatants.find(enemy=>enemy.type==='crawler'&&
      (enemy.meleePhase==='windup'||enemy.meleePhase==='strike'));
    if(striker){
      const strikeSide=striker.meleeAngle+Math.PI;
      for(const enemy of combatants){
        if(enemy.type!=='crawler'||enemy.meleePhase!=='approach'||enemy.pod||
          enemy.stunRemainingMs>0||enemy.speed===0||this.#launched?.(enemy.id))continue;
        const dx=enemy.x-player.x,dy=enemy.y-player.y;
        const radius=Math.hypot(dx,dy);
        if(radius<1||radius>96)continue;
        const bearing=Math.atan2(dy,dx);
        const offset=Math.atan2(Math.sin(bearing-strikeSide),Math.cos(bearing-strikeSide));
        if(Math.abs(offset)*radius>=28.8)continue;
        const side=Math.abs(offset)<.05?(enemy.id%2?1:-1):Math.sign(offset);
        const speed=enemy.speed*this.#movement;
        const bootWidth=10;
        const probe=this.#crawlerWallQueue?bootWidth:speed*movementDelta/1000;
        const clearSide=[side,-side].find(turn=>
          this.#movementAllowed(enemy,enemy.x-dy/radius*probe*turn,enemy.y+dx/radius*probe*turn));
        if(clearSide!==undefined){
          enemy.velocityX=-dy/radius*speed*clearSide;
          enemy.velocityY=dx/radius*speed*clearSide;
        }else if(this.#crawlerWallQueue){
          // A queue jammed against solid geometry gives ground while the striker owns the lane.
          const step=Math.min(bootWidth,speed*movementDelta/1000);
          const retreat=this.#movementAllowed(enemy,enemy.x+dx/radius*step,enemy.y+dy/radius*step);
          enemy.velocityX=retreat?dx/radius*speed:0;
          enemy.velocityY=retreat?dy/radius*speed:0;
        }
      }
    }

    this.#rebuildSpatialHash();
    for (const enemy of combatants) {
      if(enemy.speed===0||enemy.stunRemainingMs>0||enemy.pod||enemy.broodRemainingMs>0)continue;
      enemy.stepStartX=enemy.x;enemy.stepStartY=enemy.y;
      enemy.yieldMs=Math.max(0,(enemy.yieldMs??0)-movementDelta);
      if(!this.#launched?.(enemy.id)){this.#holdReadyContact(enemy,player);this.#integrate(enemy,movementDelta,player,events);}
    }
    if(movementDelta>0){
      // I13: discover oversized boss neighbors once; ordinary-only queries retain their28-unit bound.
      let largestRadius=28;for(const enemy of this.#enemies.values())if(enemy.radius>largestRadius)largestRadius=enemy.radius;
      this.#resolveCrowd(largestRadius);this.#clearCongestion(movementDelta,largestRadius);
    }
    this.#sanitizePositions();
    const candidates=combatants.sort((a,b)=>
      Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)||a.id-b.id);
    for(const enemy of candidates){
      if(enemy.speed>0&&!enemy.pod&&enemy.stunRemainingMs===0&&enemy.broodRemainingMs===0)this.#collectAttacks(enemy, player, events);
    }

    const frozen = freezeEvents(events);
    this.#publish(frozen);
    return frozen;
  }

  applyDamage(
    id: number,
    amount: number,
    knockback?: Readonly<{ x: number; y: number }>,
    weaponHit=false,
    rigHit=false,
  ): DamageResult {
    this.#cachedSnapshot=null;
    const enemy = Number.isSafeInteger(id) ? this.#enemies.get(id) : undefined;
    if (!enemy || (enemy.arrivalSwing&&!weaponHit&&!rigHit) || !Number.isFinite(amount) || amount <= 0) {
      return this.#damageResult(false, 0, 0, false, { x: 0, y: 0 }, []);
    }

    const absorbedByArmor = Math.min(enemy.armor, amount);
    enemy.armor -= absorbedByArmor;
    const healthDamage = Math.min(enemy.health, amount - absorbedByArmor);
    if(enemy.arrivalSwing){
      const banked=Math.min(healthDamage,enemy.health-(enemy.arrivalDamage??0));
      enemy.arrivalDamage=(enemy.arrivalDamage??0)+banked;
      const events:EnemyEvent[]=banked>0?[freezeEvent({type:'arrival-wound',enemyId:id,enemyType:enemy.type,x:enemy.x,y:enemy.y,damage:banked})]:[];
      return this.#damageResult(true,absorbedByArmor,0,false,{x:0,y:0},events);
    }
    enemy.health -= healthDamage;
    if(enemy.broodRemainingMs>0){enemy.broodDamage+=healthDamage+absorbedByArmor;if(enemy.broodDamage>=20){enemy.broodRemainingMs=0;enemy.specialCooldownMs=4000;}}
    const died = enemy.health === 0;
    const punishableRecovery=weaponHit&&!enemy.champion&&enemy.meleePhase==='recovery'&&
      (enemy.type==='brute'||enemy.type==='carrier'||enemy.type==='stalker');
    // Weapon knockback can move the body without cancelling its punish window.
    const appliedKnockback=died?Object.freeze({x:0,y:0}):this.#applyKnockback(enemy,knockback,!punishableRecovery);
    const events:EnemyEvent[]=[];
    if(!died&&punishableRecovery&&!enemy.recoveryPunished){
      enemy.recoveryPunished=true;
      enemy.meleeRemainingMs+=350;
      enemy.meleeDurationMs+=350;
      events.push(freezeEvent({type:'recovery-stagger',enemyId:enemy.id,x:enemy.x,y:enemy.y}));
    }

    if (died) {
      events.push(
        freezeEvent({
          type: 'death',...(enemy.fodder?{fodder:true as const}:{}),guardian:enemy.champion,pod:enemy.pod,priority:enemy.priority,beat:enemy.beat,
          enemyId: enemy.id,
          enemyType: enemy.type,
          elite: enemy.elite,
          x: enemy.x,
          y: enemy.y,
          reward: enemy.creditReward,
          dropChance: enemy.dropChance,
          impulse: { x: Number.isFinite(knockback?.x) ? knockback!.x * 12 : 0, y: Number.isFinite(knockback?.y) ? knockback!.y * 12 : 0 },
        }),
      );
      if (enemy.type === 'carrier') {
        for (let index = 0; index < enemy.reservedChildren; index += 1) {
          const angle = (index * Math.PI * 2) / Math.max(1, enemy.reservedChildren);
          events.push(
            freezeEvent({
              type: 'spawn-request',
              sourceEnemyId: enemy.id,
              enemyType: 'crawler',
              x: clamp(enemy.x + Math.cos(angle) * enemy.radius, 0, WORLD_WIDTH),
              y: clamp(enemy.y + Math.sin(angle) * enemy.radius, 0, WORLD_HEIGHT),
              elite: false,
              requestIndex: index,
              beat: enemy.beat,
            }),
          );
        }
      }
      this.#reservedCount -= enemy.reservedChildren;
      this.#retired.set(enemy.id, 'death');
      this.#enemies.delete(enemy.id);
      const spatialEnemy = this.#spatialEnemies.get(enemy.id);
      if (spatialEnemy) this.#spatialHash.remove(spatialEnemy);
      this.#spatialEnemies.delete(enemy.id);
    }

    const result = this.#damageResult(
      true,
      absorbedByArmor,
      healthDamage,
      died,
      appliedKnockback,
      events,
    );
    this.#publish(result.events);
    return result;
  }

  beginRush(id:number,lockCombat=false):void {
    const enemy=this.#enemies.get(id);
    if(!enemy)return;
    if(lockCombat)enemy.withdrawalCancelled=true;
    if(!enemy.rushing){enemy.rushing=true;enemy.decisionCooldownRemainingMs=0;}
  }

  canWithdraw(id:number):boolean {
    const enemy=this.#enemies.get(id);
    return Boolean(enemy&&!enemy.arrivalSwing&&!enemy.withdrawalCancelled);
  }

  releaseStagger(id:number):void {
    const enemy=this.#enemies.get(id);
    if(!enemy)return;
    enemy.stunRemainingMs=0;
    enemy.decisionCooldownRemainingMs=0;
    this.#cachedSnapshot=null;
  }

  beginWithdrawal(id:number){
    const enemy=this.#enemies.get(id);
    if(!enemy||enemy.arrivalSwing||enemy.withdrawalCancelled)return false;
    enemy.withdrawing=true;
    enemy.rushing=false;
    enemy.recoveryFloorMs=undefined;
    this.#cancelMelee(enemy);
    enemy.velocityX=enemy.velocityY=enemy.stunRemainingMs=0;
    enemy.windupMs=enemy.chargeMs=enemy.broodRemainingMs=0;
    enemy.pendingAttack=null;
    enemy.attackSlot=enemy.readyBehaviour=undefined;
    this.#cachedSnapshot=null;
    return true;
  }

  cancelWithdrawal(id:number):boolean {
    const enemy=this.#enemies.get(id);
    if(!enemy||!enemy.withdrawing)return false;
    enemy.withdrawing=undefined;
    enemy.withdrawalCancelled=true;
    enemy.decisionCooldownRemainingMs=0;
    this.#cachedSnapshot=null;
    return true;
  }

  stagger(id:number,durationMs:number):void {
    const enemy=this.#enemies.get(id);
    if(!enemy||enemy.arrivalSwing)return;
    this.#cachedSnapshot=null;
    this.#cancelMelee(enemy);
    enemy.stunRemainingMs=Math.max(enemy.stunRemainingMs,durationMs);
    if(enemy.champion!=='warden')enemy.wallStunAngle=undefined;
    enemy.windupMs=enemy.chargeMs=enemy.broodRemainingMs=0;
    enemy.pendingAttack=null;
    enemy.openingSpitSpread=undefined;
  }

  releaseChildReservation(id: number): void {
    const enemy = this.#enemies.get(id);
    if (!enemy?.reservedChildren) return;
    this.#reservedCount -= enemy.reservedChildren;
    enemy.reservedChildren = 0;
    this.#cachedSnapshot = null;
  }

  remove(id: number, reason: EnemyRemovalReason = 'fixture'): boolean {
    this.#cachedSnapshot=null;
    if (!Number.isSafeInteger(id)) return false;
    const enemy = this.#enemies.get(id);
    if (!enemy) return false;
    if (reason === 'breach-departure' && !enemy.withdrawing) {
      this.#blockedRemovals++;
      return false;
    }
    if (reason === 'brood-interrupted' && !enemy.pod) {
      this.#blockedRemovals++;
      return false;
    }
    this.#retired.set(id, reason);
    this.#reservedCount -= enemy.reservedChildren;
    this.#enemies.delete(id);
    const spatialEnemy = this.#spatialEnemies.get(id);
    if (spatialEnemy) this.#spatialHash.remove(spatialEnemy);
    this.#spatialEnemies.delete(id);
    return true;
  }

  get safeguardDiagnostics() {
    const unaccountedIds: number[] = [];
    for (const id of this.#spawnedIds) {
      if (!this.#enemies.has(id) && !this.#retired.has(id)) unaccountedIds.push(id);
    }
    return Object.freeze({
      spawned: this.#spawnedIds.size,
      active: this.#enemies.size,
      retired: this.#retired.size,
      blockedRemovals: this.#blockedRemovals,
      recoveredPositions: this.#recoveredPositions,
      unaccountedIds: Object.freeze(unaccountedIds),
    });
  }

  #sanitizePositions(): void {
    for (const enemy of this.#enemies.values()) {
      if (!Number.isFinite(enemy.velocityX)) enemy.velocityX = 0;
      if (!Number.isFinite(enemy.velocityY)) enemy.velocityY = 0;
      if (Number.isFinite(enemy.x) && Number.isFinite(enemy.y)) continue;
      const fallbackX = Number.isFinite(enemy.stepStartX) ? enemy.stepStartX! : WORLD_WIDTH / 2;
      const fallbackY = Number.isFinite(enemy.stepStartY) ? enemy.stepStartY! : WORLD_HEIGHT / 2;
      enemy.x = clamp(fallbackX, enemy.radius, WORLD_WIDTH - enemy.radius);
      enemy.y = clamp(fallbackY, enemy.radius, WORLD_HEIGHT - enemy.radius);
      enemy.velocityX = enemy.velocityY = 0;
      this.#recoveredPositions++;
      this.#cachedSnapshot = null;
    }
  }

  reset(): void {
    this.#cachedSnapshot=null;
    this.#enemies.clear();
    this.#spatialHash.clear();
    this.#spatialEnemies.clear();
    this.#spawnedIds.clear();
    this.#retired.clear();
    this.#blockedRemovals = 0;
    this.#recoveredPositions = 0;
    this.#reservedCount = 0;
    this.#nextId = 1;this.#readyTimeMs=0;this.#marineTrail.length=0;this.#laneStalkers.clear();this.#feintsStarted=0;this.#packFeintMs=1800;this.#engagement.reset();this.#meleeStrikeGapMs=this.#meleeStartGapMs=this.#smallMeleeActive=this.#heavyMeleeActive=0;
  }

  subscribe(listener: (event: EnemyEvent) => void): () => void {
    this.#listeners.add(listener);
    let subscribed = true;
    return () => {
      if (!subscribed) return;
      subscribed = false;
      this.#listeners.delete(listener);
    };
  }

  #snapshotEnemy(enemy: EnemyState): EnemySnapshot {
    return Object.freeze({
      arrivalProtected:enemy.arrivalSwing,arrivalBanked:enemy.arrivalSwing?enemy.arrivalDamage:undefined,broodDestination:enemy.pod?enemy.broodDestination:undefined,role:enemy.role,priority:enemy.priority,controlResistant:enemy.controlResistant,beat:enemy.beat,pod:enemy.pod,podRemainingMs:enemy.podRemainingMs,...(enemy.pod?{podStage:enemy.podRemainingMs<=500?'opening' as const:enemy.podRemainingMs<=enemy.podDurationMs*.65?'swelling' as const:'sealed' as const,podProgress:enemy.podRemainingMs/enemy.podDurationMs}:{}),stunRemainingMs:enemy.stunRemainingMs,broodRemainingMs:enemy.broodRemainingMs,lesson:enemy.lesson,
      wallStunAngle:enemy.stunRemainingMs>0?enemy.wallStunAngle:undefined,
      fodder: enemy.fodder,
      id: enemy.id,
      type: enemy.type,
      elite: enemy.elite,
      x: enemy.x,
      y: enemy.y,
      velocityX: enemy.velocityX,
      velocityY: enemy.velocityY,
      targetX: enemy.targetX,
      targetY: enemy.targetY,
      health: enemy.health,
      maxHealth: enemy.maxHealth,
      armor: enemy.armor,
      maxArmor: enemy.maxArmor,
      radius: enemy.radius,
      speed: enemy.speed*this.#movement,
      laneCutter:enemy.readyBehaviour==='pace'&&this.#laneStalkers.get(enemy.beat)===enemy.id,
      readyBehaviour:enemy.meleePhase==='approach'&&!enemy.windupMs&&enemy.speed>0&&enemy.stunRemainingMs===0?enemy.readyBehaviour:undefined,
      feintProgress:enemy.feintMs&&enemy.meleePhase==='approach'&&!enemy.windupMs?1-enemy.feintMs/250:undefined,
      exposedMs:enemy.meleePhase==='recovery'?enemy.meleeRemainingMs:0,
      meleeOrder:enemy.meleePhase==='windup'?this.#windupOrder(enemy):undefined,
      meleePhase:enemy.meleePhase,meleeProgress:enemy.meleeProgress,meleeAngle:enemy.meleeAngle,meleeFacingLocked:enemy.meleeFacingLocked,meleeShape:enemy.meleeShape,meleeOriginX:enemy.meleeOriginX,meleeOriginY:enemy.meleeOriginY,meleeRemainingMs:enemy.meleeRemainingMs,meleeDurationMs:enemy.meleeDurationMs,
      // Pods and brood windups expose podRemainingMs and broodRemainingMs directly without faking spit attacks.
      baseSpeed:enemy.baseSpeed,champion:enemy.champion,windupMs:enemy.windupMs,pendingAttack:enemy.pendingAttack,lockX:enemy.lockX,lockY:enemy.lockY,specialCooldownMs:enemy.specialCooldownMs,chargeMs:enemy.chargeMs,...(enemy.pendingAttack==='charge'&&enemy.windupMs>0?{chargeWarningLength:ENEMY_ATTACK_SHAPES.chargeSpeed*ENEMY_ATTACK_SHAPES.chargeDurationMs/1000*this.#movement}:{}),
      contactDamage: enemy.contactDamage,
      meleeDamage: calculateMeleeDamage(enemy.type,enemy.elite||!!enemy.champion),
      creditReward: enemy.creditReward,
      dropChance: enemy.dropChance,
      contactCooldownRemainingMs: enemy.contactCooldownRemainingMs,
      rangedCooldownRemainingMs: enemy.rangedCooldownRemainingMs,
      decisionIntervalMs: enemy.decisionIntervalMs,
      decisionCooldownRemainingMs: enemy.decisionCooldownRemainingMs,
      decisionVersion: enemy.decisionVersion,
      camouflageState: enemy.camouflageState,
      camouflageRemainingMs: enemy.camouflageRemainingMs,
      alpha: enemy.alpha,
      reservedChildren: enemy.reservedChildren,
      attackSlot:enemy.attackSlot,engagement:enemy.engagement,
    });
  }

  #validDelta(deltaMs: number): boolean {
    return Number.isFinite(deltaMs) && deltaMs >= 0;
  }

  #validPlayer(player: EnemyPlayerState): boolean {
    return (
      player !== null &&
      typeof player === 'object' &&
      Number.isFinite(player.x) &&
      Number.isFinite(player.y) &&
      (player.radius === undefined ||
        (Number.isFinite(player.radius) && player.radius >= 0))
    );
  }

  #advanceCamouflage(enemy: EnemyState, deltaMs: number): void {
    if(enemy.lesson==='stalker'){enemy.camouflageState='revealed';enemy.alpha=1;return;}
    if (enemy.type !== 'stalker' || deltaMs === 0) return;
    let remainingDelta = deltaMs;
    while (remainingDelta >= enemy.camouflageRemainingMs) {
      remainingDelta -= enemy.camouflageRemainingMs;
      if (enemy.camouflageState === 'camouflaged') {
        enemy.camouflageState = 'revealed';
        enemy.camouflageRemainingMs = STALKER_REVEALED_MS;
        enemy.alpha = 1;
      } else {
        enemy.camouflageState = 'camouflaged';
        enemy.camouflageRemainingMs = STALKER_CAMOUFLAGED_MS;
        enemy.alpha = CAMOUFLAGED_ALPHA;
      }
    }
    enemy.camouflageRemainingMs -= remainingDelta;
  }

  #anyEarlierWindup(enemy:EnemyState){for(const other of this.#enemies.values())if(other.meleePhase==='windup'&&other.meleeRemainingMs<enemy.meleeRemainingMs)return true;return false;}
  #crawlerBiters(){let n=0;for(const other of this.#enemies.values())if(other.type==='crawler'&&(other.meleePhase==='windup'||other.meleePhase==='strike'))n++;return n;}
  #windupOrder(enemy:EnemyState){let n=1;for(const other of this.#enemies.values())if(other.meleePhase==='windup'&&(other.meleeRemainingMs<enemy.meleeRemainingMs||other.meleeRemainingMs===enemy.meleeRemainingMs&&other.id<enemy.id))n++;return n;}
  #permitsAttack(enemy:EnemyState,player:EnemyPlayerState,attack:'melee'|'ranged'|'charge',attempting=false){
    if(attack==='ranged'||attack==='charge'){
      for(const other of this.#enemies.values()){
        if(other.id!==enemy.id&&other.health>0&&other.windupMs>0&&(other.pendingAttack==='spit'||other.pendingAttack==='charge'))return false;
      }
    }
    if(this.#canCommit?.(enemy,player,this.#enemies.values(),attack,attempting)!==false)return true;
    enemy.commitmentDeniedAt??=this.#readyTimeMs;
    return (attack==='melee'||attack==='ranged')&&this.#readyTimeMs-enemy.commitmentDeniedAt>=(attack==='ranged'?3500:3000);
  }

  #decide(enemy: EnemyState, player: EnemyPlayerState): void {
    if(enemy.speed===0||enemy.stunRemainingMs>0||enemy.pod||enemy.broodRemainingMs>0||enemy.windupMs>0||enemy.meleePhase!=='approach'){enemy.velocityX=enemy.velocityY=0;return;}
    if(enemy.chargeMs>0){const d=normalized(enemy.lockX,enemy.lockY);enemy.velocityX=d.x*ENEMY_ATTACK_SHAPES.chargeSpeed*this.#movement;enemy.velocityY=d.y*ENEMY_ATTACK_SHAPES.chargeSpeed*this.#movement;return;}
    enemy.readyBehaviour=undefined;
    const distanceToPlayer = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    enemy.decisionIntervalMs =
      distanceToPlayer > FAR_DECISION_DISTANCE
        ? FAR_DECISION_INTERVAL_MS
        : NEAR_DECISION_INTERVAL_MS;
    enemy.decisionCooldownRemainingMs = enemy.decisionIntervalMs;
    enemy.decisionVersion += 1;

    let targetX = player.x;
    let targetY = player.y;
    let direction = normalized(player.x - enemy.x, player.y - enemy.y);

    if(enemy.rushing){
      this.#stalkerCorners.delete(enemy);
      const aim=this.#canAttack?.(enemy,player)===false?this.#route?.(enemy,player)??player:player;
      const heading=normalized(aim.x-enemy.x,aim.y-enemy.y);
      enemy.velocityX=heading.x*enemy.speed*1.6;
      enemy.velocityY=heading.y*enemy.speed*1.6;
      enemy.targetX=clamp(aim.x,0,WORLD_WIDTH);
      enemy.targetY=clamp(aim.y,0,WORLD_HEIGHT);
      return;
    }

    // Seek a clear shot before holding range or retreating.
    if (enemy.type === 'spitter' && this.#canAttack?.(enemy, player) !== false) {
      if (distanceToPlayer < SPITTER_MIN_RANGE) {
        direction = normalized(enemy.x - player.x, enemy.y - player.y);
        targetX = enemy.x + direction.x * SPITTER_MIN_RANGE;
        targetY = enemy.y + direction.y * SPITTER_MIN_RANGE;
      } else if (distanceToPlayer <= SPITTER_MAX_RANGE && Math.abs(player.y - enemy.y) <= RANGED_WINDUP_MAX_DY - 10) {
        direction = { x: 0, y: 0 };
        targetX = enemy.x;
        targetY = enemy.y;
        if (enemy.rangedCooldownRemainingMs > 180) {
          const primary = ((Math.floor(this.#readyTimeMs / 1100) + enemy.id) % 2) ? 1 : -1;
          const holdRange = Math.max(SPITTER_MIN_RANGE + 24, Math.min(SPITTER_MAX_RANGE - 24, distanceToPlayer));
          const baseBearing = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          for (const angleOffset of [primary * .26, -primary * .26, primary * .52, -primary * .52]) {
            const holdBearing = baseBearing + angleOffset;
            const candidateX = player.x + Math.cos(holdBearing) * holdRange;
            const candidateY = player.y + Math.sin(holdBearing) * holdRange;
            if (Math.abs(player.y - candidateY) <= RANGED_WINDUP_MAX_DY - 14 && this.#firingPositionLegal(enemy, {x: candidateX, y: candidateY})) {
              targetX = candidateX;
              targetY = candidateY;
              direction = normalized(targetX - enemy.x, targetY - enemy.y);
              break;
            }
          }
        }
      }
    } else if (enemy.type === 'stalker') {
      const toPlayer = normalized(player.x - enemy.x, player.y - enemy.y);
      const flankSide = enemy.id % 2 === 0 ? -1 : 1;
      targetX = player.x + Math.max(-100,Math.min(100,(player.vx??0)*.5)) - toPlayer.y * STALKER_FLANK_DISTANCE * flankSide;
      targetY = player.y + Math.max(-100,Math.min(100,(player.vy??0)*.5)) + toPlayer.x * STALKER_FLANK_DISTANCE * flankSide;
      direction = normalized(targetX - enemy.x, targetY - enemy.y);
    }

    if(enemy.type==='spitter'&&enemy.repositionRemainingMs>0){targetX=enemy.repositionX;targetY=enemy.repositionY;direction=normalized(targetX-enemy.x,targetY-enemy.y);}
    if(enemy.type==='crawler'&&enemy.role==='screen'&&distanceToPlayer>190){
      let covered:EnemyState|undefined;
      for(const other of this.#enemies.values())if(other.id!==enemy.id&&other.beat===enemy.beat&&(other.priority||other.role==='ranged')){if(other.priority){covered=other;break;}if(!covered||enemy.id%2===1)covered=other;}
      if(covered){const front=normalized(player.x-covered.x,player.y-covered.y),side=enemy.id%2?1:-1;targetX=covered.x+front.x*130-front.y*side*55;targetY=covered.y+front.y*130+front.x*side*55;direction=normalized(targetX-enemy.x,targetY-enemy.y);}
    }
    if(enemy.champion==='matron'){
      const away=normalized(enemy.x-player.x,enemy.y-player.y);
      if(distanceToPlayer<220){targetX=player.x+away.x*260;targetY=player.y+away.y*260;}
      else if(distanceToPlayer<340&&Math.abs(player.y-enemy.y)<=165){
        const side=((Math.floor(this.#readyTimeMs/1600)+enemy.id)%2)?1:-1;
        const bearing=Math.atan2(enemy.y-player.y,enemy.x-player.x)+side*.28;
        targetX=player.x+Math.cos(bearing)*255;targetY=player.y+Math.sin(bearing)*255;
      }
      direction=normalized(targetX-enemy.x,targetY-enemy.y);
    }
    if(enemy.role==='anchor'&&!enemy.priority){
      let leader:EnemyState|undefined;for(const other of this.#enemies.values())if(other.priority&&other.beat===enemy.beat&&other.id!==enemy.id){leader=other;break;}
      if(leader&&distanceToPlayer>170){const toward=normalized(player.x-leader.x,player.y-leader.y);targetX=leader.x+toward.x*100;targetY=leader.y+toward.y*100;direction=normalized(targetX-enemy.x,targetY-enemy.y);}
    }
    const engagementGoal=enemy.type==='spitter'||enemy.type==='stalker'&&distanceToPlayer>145||enemy.champion==='matron'||enemy.role==='anchor'&&distanceToPlayer>170||enemy.role==='screen'&&distanceToPlayer>190?undefined:this.#engagement.goal(enemy,player);
    if(engagementGoal){targetX=engagementGoal.x;targetY=engagementGoal.y;direction=normalized(targetX-enemy.x,targetY-enemy.y);}

    const attackKind=enemy.type==='spitter'?'ranged':'melee';
    const waiting=!enemy.champion&&!this.#permitsAttack(enemy,player,attackKind);
    const sight=(point:EnemyPlayerState)=>this.#canAttack?.({...point,type:enemy.type},player)!==false;
    const clear = sight(enemy);
    const cornerEligible = enemy.type==='stalker'&&!waiting&&this.#enemies.size===1;
    const stationary=(player.vx??0)===0&&(player.vy??0)===0;
    let corner = this.#stalkerCorners.get(enemy);
    if(corner&&(!cornerEligible||corner.flank&&!stationary||
      Math.hypot(player.x-corner.player.x,player.y-corner.player.y)>enemy.radius/2)){
      this.#stalkerCorners.delete(enemy);
      corner=undefined;
    }
    const followReadyLeg=(leg:EnemyPlayerState,speed:number)=>{
      enemy.targetX=leg.x;enemy.targetY=leg.y;
      const heading=normalized(leg.x-enemy.x,leg.y-enemy.y);
      enemy.velocityX=heading.x*enemy.speed*this.#movement*speed;
      enemy.velocityY=heading.y*enemy.speed*this.#movement*speed;
    };
    if(corner?.rounding){
      const prior=corner.leg;
      const destination=corner.flank&&enemy.attackSlot&&engagementGoal?engagementGoal:player;
      const leg=prior&&Math.hypot(prior.x-enemy.x,prior.y-enemy.y)>4&&this.#movementAllowed(enemy,prior.x,prior.y)
        ? prior
        : this.#movementAllowed(enemy,destination.x,destination.y) ? destination : this.#route?.(enemy,destination);
      if(leg&&Math.hypot(leg.x-enemy.x,leg.y-enemy.y)>1&&this.#movementAllowed(enemy,leg.x,leg.y)){
        corner.leg={x:leg.x,y:leg.y};
        followReadyLeg(leg,1);
        return;
      }
      this.#stalkerCorners.delete(enemy);
      corner=undefined;
    }
    if(!enemy.champion&&!clear||waiting){
      const radius=enemy.type==='spitter'?SPITTER_MIN_RANGE+enemy.radius:enemy.champion==='matron'?240:
        MELEE_ATTACKS[enemy.type].engageRange+enemy.radius+(player.radius??DEFAULT_PLAYER_RADIUS);
      const bearing=Math.atan2(enemy.y-player.y,enemy.x-player.x);
      let angle=bearing, readyRadius=radius, speed=1;
      if(waiting&&sight(enemy)&&distanceToPlayer<=radius+enemy.radius+30){
        const phase=this.#readyTimeMs+(Math.imul(this.#readySeed^enemy.id,0x9e3779b1)>>>0)%2400;
        const side=enemy.id%2?1:-1;
        if(enemy.type==='crawler'){
          enemy.readyBehaviour='skitter';
          angle+=side*(.22+.14*Math.sin(phase/120));
          readyRadius+=24*Math.sin(phase/155);
        }else if(enemy.type==='stalker'){
          enemy.readyBehaviour='pace';
          const past=this.#marineTrail[0];
          const dx=player.x-past.x,dy=player.y-past.y;
          if(!this.#laneStalkers.has(enemy.beat)&&Math.hypot(dx,dy)>30)this.#laneStalkers.set(enemy.beat,enemy.id);
          if(this.#laneStalkers.get(enemy.beat)===enemy.id&&Math.hypot(dx,dy)>30){
            const retreat=Math.atan2(dy,dx);
            angle+=Math.max(-.85,Math.min(.85,Math.atan2(Math.sin(retreat-bearing),Math.cos(retreat-bearing))));
            readyRadius=MELEE_ATTACKS.stalker.engageRange+(player.radius??DEFAULT_PLAYER_RADIUS)-8;
          }else angle+=.42*Math.sin(phase/420);
        }else if(enemy.type==='brute'){
          const braced=phase%1200>=480&&distanceToPlayer<=radius;
          enemy.readyBehaviour=braced?'brace':'step';
          angle+=side*(braced?.16:.28)*Math.sin(phase/280);
          speed=braced?.42:.76;
          readyRadius*=.85;
        }else if(enemy.type==='spitter'){
          enemy.readyBehaviour='relocate';
          angle+=side*.30;
        }else if(enemy.type==='carrier'){
          enemy.readyBehaviour='step';
          angle+=side*.32*Math.sin(phase/320);
          readyRadius*=.92;
        }
      }
      const ring=enemy.type==='spitter'&&enemy.repositionRemainingMs>0
        ? {x:enemy.repositionX,y:enemy.repositionY}
        : {x:player.x+Math.cos(angle)*readyRadius,y:player.y+Math.sin(angle)*readyRadius};
      const route=this.#readyRoute(enemy,player,ring,readyRadius,sight);
      if(route){
        if(cornerEligible){
          // Re-entering the obstructed branch near the same spot means the
          // ordinary flank is undoing the ready route at a point-sight edge.
          if(!corner||corner.flank||Math.hypot(enemy.x-corner.origin.x,enemy.y-corner.origin.y)>enemy.radius/2){
            corner={player:{x:player.x,y:player.y},origin:{x:enemy.x,y:enemy.y},decision:enemy.decisionVersion,returns:0};
            this.#stalkerCorners.set(enemy,corner);
          }else{
            if(enemy.decisionVersion===corner.decision+2)corner.returns++;
            else corner.returns=0;
            corner.decision=enemy.decisionVersion;
            if(corner.returns>=6&&this.#movementAllowed(enemy,route.x,route.y)){
              corner.leg=route;
              corner.rounding=true;
            }
          }
        }
        followReadyLeg(route,speed);
        return;
      }
    }

    const goalLegal=enemy.type!=='spitter'||this.#firingPositionLegal(enemy,{x:targetX,y:targetY});
    const keepFiringGoal=enemy.type==='spitter'&&enemy.firingGoal&&(distanceToPlayer<SPITTER_MIN_RANGE||distanceToPlayer>SPITTER_MAX_RANGE||Math.abs(player.y-enemy.y)>RANGED_WINDUP_MAX_DY-10||this.#canAttack?.(enemy,player)===false);
    // A clear direct sweep can reach a berth between grid centers.
    let route=engagementGoal&&this.#movementAllowed(enemy,targetX,targetY)?null:goalLegal&&!keepFiringGoal?this.#route?.(enemy,{x:targetX,y:targetY}):enemy;
    if(enemy.type==='spitter'&&(keepFiringGoal||!goalLegal||(route?.x===enemy.x&&route.y===enemy.y&&(targetX!==enemy.x||targetY!==enemy.y)))){
      const alternative=this.#alternateFiringPosition(enemy,player);
      if(alternative){targetX=alternative.goal.x;targetY=alternative.goal.y;direction=normalized(targetX-enemy.x,targetY-enemy.y);route=alternative.route;}
      else if(!sight(enemy)||distanceToPlayer>SPITTER_MAX_RANGE||Math.abs(player.y-enemy.y)>RANGED_WINDUP_MAX_DY-10||enemy.repositionRemainingMs>0){
        targetX=player.x;targetY=player.y;direction=normalized(targetX-enemy.x,targetY-enemy.y);route=this.#route?.(enemy,player);
      }else route=enemy;
    }
    // A Matron cannot occupy every marine-sized recess. Seek a reachable
    // visible holding point instead of pinning the route to that narrow goal.
    if(enemy.champion==='matron'&&(this.#canSeePlayer?this.#canSeePlayer(enemy,player):this.#canAttack?.(enemy,player))===false){
      const alternative=this.#alternateFiringPosition(enemy,player);
      if(alternative){targetX=alternative.goal.x;targetY=alternative.goal.y;direction=normalized(targetX-enemy.x,targetY-enemy.y);route=alternative.route;}
    }
    // Navigation returns the current position when a tactical goal has no route.
    // Retry the player goal, and fall back to direct obstacle sliding if needed.
    const intendedMove=Math.hypot(targetX-enemy.x,targetY-enemy.y)>4||!sight(enemy);
    if(intendedMove&&route&&Math.hypot(route.x-enemy.x,route.y-enemy.y)<1){
      targetX=player.x;targetY=player.y;
      direction=normalized(targetX-enemy.x,targetY-enemy.y);
      route=this.#route?.(enemy,player);
      if(route&&Math.hypot(route.x-enemy.x,route.y-enemy.y)<1)route=null;
    }
    if(route){targetX=route.x;targetY=route.y;direction=normalized(targetX-enemy.x,targetY-enemy.y);}

    if(cornerEligible&&clear&&(!corner||corner.flank||enemy.decisionVersion>corner.decision+2)&&
      stationary){
      const leg={x:targetX,y:targetY};
      const near=(a:EnemyPlayerState,b:EnemyPlayerState,distance:number)=>
        Math.hypot(a.x-b.x,a.y-b.y)<=distance;
      if(!corner?.flank||corner.decision!==enemy.decisionVersion-1||
        !near(enemy,corner.origin,enemy.radius/2)){
        this.#stalkerCorners.set(enemy,{
          player:{x:player.x,y:player.y},origin:{x:enemy.x,y:enemy.y},
          decision:enemy.decisionVersion,returns:0,flank:{last:leg,previous:leg},
        });
      }else{
        const {last,previous}=corner.flank;
        // A visible flank can toggle between two body-clear goals while its
        // origin barely moves. Commit one leg before asking navigation again.
        const reverses=(leg.x-enemy.x)*(last.x-enemy.x)+(leg.y-enemy.y)*(last.y-enemy.y)<0;
        corner.returns=reverses&&near(leg,previous,enemy.radius/4)?corner.returns+1:0;
        corner.flank={last:leg,previous:last};
        corner.decision=enemy.decisionVersion;
        if(corner.returns>=6&&this.#movementAllowed(enemy,leg.x,leg.y)){
          corner.leg=leg;
          corner.rounding=true;
        }
      }
    }else if(corner?.flank){
      this.#stalkerCorners.delete(enemy);
    }

    enemy.targetX = clamp(targetX, 0, WORLD_WIDTH);
    enemy.targetY = clamp(targetY, 0, WORLD_HEIGHT);
    const distance=Math.hypot(targetX-enemy.x,targetY-enemy.y);
    const speed=engagementGoal&&enemy.attackSlot&&distance<.01?0:enemy.speed*this.#movement;
    enemy.velocityX = direction.x * speed;
    enemy.velocityY = direction.y * speed;
  }

  #readyRoute(enemy:EnemyState,player:EnemyPlayerState,ring:EnemyPlayerState,radius:number,
    sight:(point:EnemyPlayerState)=>boolean):EnemyPlayerState|undefined {
    const reachable=(goal:EnemyPlayerState)=>{
      if(!sight(goal)||!this.#firingPositionLegal(enemy,goal))return undefined;
      if(this.#movementAllowed(enemy,goal.x,goal.y))return goal;
      const step=this.#route?.(enemy,goal);
      return step&&Math.hypot(step.x-enemy.x,step.y-enemy.y)>.5?step:undefined;
    };
    const direct=reachable(ring);
    if(direct)return direct;
    const outer=enemy.type==='spitter'?Math.min(Math.max(radius+50,132),RANGED_WINDUP_MAX_DY-10):Math.max(radius+90,210);
    const alternative=this.#alternateFiringPosition(enemy,player,[radius,Math.max(radius+enemy.radius*2,120),outer]);
    if(alternative)return alternative.route??alternative.goal;
    const currentBearing=Math.atan2(enemy.y-player.y,enemy.x-player.x);
    for(const turn of [enemy.id%2?.38:-.38,enemy.id%2?-.38:.38]){
      const stepGoal={x:player.x+Math.cos(currentBearing+turn)*radius,y:player.y+Math.sin(currentBearing+turn)*radius};
      if(this.#firingPositionLegal(enemy,stepGoal)&&this.#movementAllowed(enemy,stepGoal.x,stepGoal.y))return stepGoal;
    }
    // The player's cell is a useful last route even before a firing position opens.
    if(!sight(enemy)||Math.hypot(player.x-enemy.x,player.y-enemy.y)>radius+16){
      const advance=this.#route?.(enemy,player);
      if(advance&&Math.hypot(advance.x-enemy.x,advance.y-enemy.y)>.5)return advance;
    }
  }

  #beginReposition(enemy:EnemyState,player:EnemyPlayerState):void {
    const toward=normalized(player.x-enemy.x,player.y-enemy.y),side=enemy.id%2?1:-1;
    enemy.repositionRemainingMs=900;enemy.repositionX=clamp(enemy.x-toward.y*side*100,enemy.radius,WORLD_WIDTH-enemy.radius);enemy.repositionY=clamp(enemy.y+toward.x*side*100,enemy.radius,WORLD_HEIGHT-enemy.radius);enemy.decisionCooldownRemainingMs=0;
  }

  #firingPositionLegal(enemy:EnemyState,goal:EnemyPlayerState):boolean {
    if(goal.x<enemy.radius||goal.y<enemy.radius||goal.x>WORLD_WIDTH-enemy.radius||goal.y>WORLD_HEIGHT-enemy.radius)return false;
    return this.#movementAllowed(enemy,goal.x,goal.y,goal.x,goal.y);
  }

  #alternateFiringPosition(enemy:EnemyState,player:EnemyPlayerState,readyRadii?:number[]){
    const carrier=enemy.champion==='matron',minimum=readyRadii?0:carrier?140:SPITTER_MIN_RANGE,maximum=readyRadii?Infinity:carrier?260:SPITTER_MAX_RANGE;
    const usable=(goal:EnemyPlayerState)=>{
      const range=Math.hypot(goal.x-player.x,goal.y-player.y);
      if(range<minimum||range>maximum||(!carrier&&!readyRadii&&Math.abs(goal.y-player.y)>RANGED_WINDUP_MAX_DY-10)||!this.#firingPositionLegal(enemy,goal))return null;
      const visible=readyRadii?this.#canAttack?.({...goal,type:enemy.type},player):carrier?(this.#canSeePlayer?this.#canSeePlayer(goal,player):this.#canAttack?.({...goal,type:'carrier'},player)):this.#canAttack?.({...goal,type:'spitter'},player);
      if(visible===false)return null;
      const route=this.#route?.(enemy,goal);
      if(route?.x===enemy.x&&route.y===enemy.y)return null;
      return {goal,route};
    };
    const cached=enemy.firingGoal;
    if(cached&&Math.hypot(cached.playerX-player.x,cached.playerY-player.y)<32){const result=usable(cached);if(result)return result;}
    enemy.firingGoal=undefined;
    const failed=enemy.firingSearch;
    if(failed&&enemy.decisionVersion-failed.decision<5&&Math.hypot(failed.playerX-player.x,failed.playerY-player.y)<32)return null;
    const candidates:EnemyPlayerState[]=[];
    for(const radius of (readyRadii??(carrier?[170,220]:[130,230,320])))for(let i=0;i<16;i++){const angle=i*Math.PI/8;candidates.push({x:player.x+Math.cos(angle)*radius,y:player.y+Math.sin(angle)*radius});}
    candidates.sort((a,b)=>Math.hypot(a.x-enemy.x,a.y-enemy.y)-Math.hypot(b.x-enemy.x,b.y-enemy.y));
    for(const goal of candidates){const result=usable(goal);if(result){enemy.firingGoal={...goal,playerX:player.x,playerY:player.y};enemy.firingSearch=undefined;return result;}}
    enemy.firingSearch={decision:enemy.decisionVersion,playerX:player.x,playerY:player.y};
    return null;
  }

  /** Jacobi projections: all pair corrections read the same positions, then
   * apply together. Frozen bodies are anchors; launches retain swept contacts.
   * A small skin and dead band prevent contact/steering chatter. */
  #resolveCrowd(largestRadius:number): void {
    const solids=this.#solids;
    for(let iteration=0,iterations=separationIterations(this.#enemies.size);iteration<iterations;iteration++){
      this.#rebuildSpatialHash();
      let corrections=0;
      for(const entry of this.#spatialEnemies.values()){entry.correctionX=entry.correctionY=entry.contacts=0;}
      for(const a of this.#spatialEnemies.values()){
        const enemy=a.enemy;
        if(this.#launched?.(enemy.id))continue;
        this.#spatialHash.queryRadiusInto(enemy.x,enemy.y,enemy.radius+largestRadius+1,this.#nearby);
        for(const b of this.#nearby){
          const other=b.enemy;
          if(enemy.id>=other.id||this.#launched?.(other.id))continue;
          const dx=enemy.x-other.x,dy=enemy.y-other.y,d=Math.hypot(dx,dy);
          const overlap=enemy.radius+other.radius+SEPARATION_SKIN-d;
          if(overlap<=SEPARATION_SLOP)continue;
          const movableA=enemy.speed>0&&!this.#meleeAnchored(enemy),movableB=other.speed>0&&!this.#meleeAnchored(other);
          if(!movableA&&!movableB)continue;
          // ID-derived axis resolves exact coincident spawns without randomness.
          const angle=((enemy.id*73+other.id*37)%360)*Math.PI/180;
          const nx=d>1e-9?dx/d:Math.cos(angle),ny=d>1e-9?dy/d:Math.sin(angle);
          const correction=(overlap-SEPARATION_SLOP)*(movableA && movableB ? .5 : 1);
          if(movableA){a.correctionX+=nx*correction;a.correctionY+=ny*correction;a.contacts++;}
          if(movableB){b.correctionX-=nx*correction;b.correctionY-=ny*correction;b.contacts++;}
        }
        if(enemy.speed===0||this.#meleeAnchored(enemy))continue;
        for(const solid of solids){
          if(solid.health<=0)continue;
          const dx=enemy.x-solid.x,dy=enemy.y-solid.y,d=Math.hypot(dx,dy),overlap=enemy.radius+solid.radius+SEPARATION_SKIN-d;
          if(overlap<=SEPARATION_SLOP)continue;
          const angle=enemy.id*2.399963229728653;
          a.correctionX+=(d>1e-9?dx/d:Math.cos(angle))*(overlap-SEPARATION_SLOP);
          a.correctionY+=(d>1e-9?dy/d:Math.sin(angle))*(overlap-SEPARATION_SLOP);a.contacts++;
        }
      }
      for(const entry of this.#spatialEnemies.values()){
        if(!entry.contacts)continue;
        const enemy=entry.enemy,length=Math.hypot(entry.correctionX,entry.correctionY);
        if(length<.01)continue;
        const scale=Math.min(.9,8/length),dx=entry.correctionX*scale,dy=entry.correctionY*scale;
        if(this.#project(enemy,dx,dy)||this.#project(enemy,dx,0)||this.#project(enemy,0,dy))corrections++;
      }
      if(corrections===0)break;
    }
  }

  /** Only a stalled follower yields at a shared choke point. Stable numeric
   * priority breaks symmetric two-body jams without constant crowd jitter. */
  #clearCongestion(deltaMs:number,largestRadius:number):void {
    for(const enemy of this.#enemies.values()){
      if(enemy.speed===0||enemy.meleePhase!=='approach'||this.#launched?.(enemy.id)||(enemy.yieldMs??0)>0)continue;
      const stopped=Math.hypot(enemy.x-enemy.stepStartX!,enemy.y-enemy.stepStartY!)<.5;
      const trying=Math.hypot(enemy.velocityX,enemy.velocityY)>3&&Math.hypot(enemy.targetX-enemy.x,enemy.targetY-enemy.y)>8;
      enemy.blockedMs=stopped&&trying?(enemy.blockedMs??0)+deltaMs:0;
      if(enemy.blockedMs<600)continue;
      this.#spatialHash.queryRadiusInto(enemy.x,enemy.y,enemy.radius+largestRadius+12,this.#nearby);
      for(const entry of this.#nearby){const other=entry.enemy;
        if(other.id>=enemy.id||other.speed===0||Math.hypot(other.velocityX,other.velocityY)<3||Math.hypot(enemy.targetX-other.targetX,enemy.targetY-other.targetY)>64)continue;
        const distance=Math.hypot(enemy.x-other.x,enemy.y-other.y);
        if(distance>enemy.radius+other.radius+12||distance<1e-8)continue;
        enemy.yieldMs=800;enemy.yieldX=(enemy.x-other.x)/distance;enemy.yieldY=(enemy.y-other.y)/distance;enemy.blockedMs=0;break;
      }
    }
  }

  #project(enemy:EnemyState,dx:number,dy:number):boolean {
    if(this.#meleeAnchored(enemy)||dx===0&&dy===0)return false;
    const x=enemy.x+dx,y=enemy.y+dy;
    if(x<enemy.radius||y<enemy.radius||x>WORLD_WIDTH-enemy.radius||y>WORLD_HEIGHT-enemy.radius||!this.#movementAllowed(enemy,x,y))return false;
    enemy.x=x;enemy.y=y;return true;
  }

  #rebuildSpatialHash(): void {
    for (const enemy of this.#enemies.values()) {
      let spatialEnemy = this.#spatialEnemies.get(enemy.id);
      if (!spatialEnemy) {
        spatialEnemy = {
          id: String(enemy.id),
          x: enemy.x,
          y: enemy.y,
          enemy,correctionX:0,correctionY:0,contacts:0,
        };
        this.#spatialEnemies.set(enemy.id, spatialEnemy);
      } else {
        spatialEnemy.x = enemy.x;
        spatialEnemy.y = enemy.y;
      }
      this.#spatialHash.insert(spatialEnemy);
    }
  }

  #integrate(enemy: EnemyState, deltaMs: number,player:EnemyPlayerState,events:EnemyEvent[]): void {
    if(deltaMs===0||enemy.windupMs>0||enemy.meleePhase!=='approach')return;
    const distance=Math.hypot(enemy.targetX-enemy.x,enemy.targetY-enemy.y);
    const velocity=Math.hypot(enemy.velocityX,enemy.velocityY);
    const scale = Math.min(deltaMs / 1_000,enemy.chargeMs>0?Infinity:distance/(velocity||1));
    const yielding=(enemy.yieldMs??0)>0&&enemy.chargeMs===0;
    let movementX = yielding?enemy.yieldX!*enemy.speed*this.#movement*deltaMs/1000:enemy.velocityX * scale;
    let movementY = yielding?enemy.yieldY!*enemy.speed*this.#movement*deltaMs/1000:enemy.velocityY * scale;
    if(this.#slick?.(enemy)&&!enemy.chargeMs){
      const old=this.#slide.get(enemy.id);
      const keep=Math.exp(-deltaMs/155);
      movementX=old?old.x*keep*deltaMs+movementX*(1-keep):movementX;
      movementY=old?old.y*keep*deltaMs+movementY*(1-keep):movementY;
      this.#slide.set(enemy.id,{x:movementX/deltaMs,y:movementY/deltaMs});
    }else this.#slide.delete(enemy.id);
    if (movementX === 0 && movementY === 0) return;

    if(enemy.champion==='warden'&&enemy.chargeMs>0&&(
      this.#chargeObstacle?.(enemy.id,enemy,{x:enemy.x+movementX,y:enemy.y+movementY},enemy.radius)||
      !this.#movementAllowed(enemy,enemy.x+movementX,enemy.y+movementY))){enemy.wallStunAngle=Math.atan2(movementY,movementX);enemy.chargeMs=0;enemy.stunRemainingMs=WARDEN_WALL_STUN_MS;enemy.specialCooldownMs=5000;enemy.velocityX=enemy.velocityY=0;this.#cancelMelee(enemy);return;}
    const candidates = [
      { x: enemy.x + movementX, y: enemy.y + movementY },
      { x: enemy.x + movementX, y: enemy.y },
      { x: enemy.x, y: enemy.y + movementY },
      { x: enemy.x - movementY, y: enemy.y + movementX },
      { x: enemy.x + movementY, y: enemy.y - movementX },
    ];
    for (const candidate of candidates) {
      const toX = clamp(candidate.x, 0, WORLD_WIDTH);
      const toY = clamp(candidate.y, 0, WORLD_HEIGHT);
      if (!this.#movementAllowed(enemy, toX, toY)) continue;
      if(enemy.chargeMs>0&&!enemy.chargeHit){
        const dx=toX-enemy.x,dy=toY-enemy.y,den=dx*dx+dy*dy,t=den?clamp(((player.x-enemy.x)*dx+(player.y-enemy.y)*dy)/den,0,1):0;
        if(Math.hypot(enemy.x+dx*t-player.x,enemy.y+dy*t-player.y)<=enemy.radius+(player.radius??DEFAULT_PLAYER_RADIUS)){enemy.chargeHit=true;events.push(freezeEvent({type:'contact-attack',enemyId:enemy.id,enemyType:enemy.type,damage:enemy.contactDamage,attack:'charge',
          chargeFootprint:{x:enemy.x,y:enemy.y,angle:Math.atan2(dy,dx),shape:{kind:'line',range:Math.hypot(dx,dy),width:2*enemy.radius,halfAngle:0}}}));}
      }
      enemy.x = toX;
      enemy.y = toY;
      return;
    }
  }

  #movementAllowed(enemy: EnemyState, toX: number, toY: number, fromX=enemy.x, fromY=enemy.y, probeRadius=enemy.radius): boolean {
    if(!this.#launched?.(enemy.id))for(const solid of this.#solids){
      if(solid.health<=0)continue;
      const radius=probeRadius+solid.radius,before=Math.hypot(fromX-solid.x,fromY-solid.y),after=Math.hypot(toX-solid.x,toY-solid.y);
      if(before<radius){if(after<=before+1e-9)return false;continue;}
      const dx=toX-fromX,dy=toY-fromY,den=dx*dx+dy*dy;
      const t=den?clamp(((solid.x-fromX)*dx+(solid.y-fromY)*dy)/den,0,1):0;
      if(Math.hypot(fromX+dx*t-solid.x,fromY+dy*t-solid.y)<radius-1e-7)return false;
    }
    if (!this.#canMove) return true;
    const context: CollisionSteeringContext = Object.freeze({
      enemyId: enemy.id,
      enemyType: enemy.type,
      radius: probeRadius,
      fromX,
      fromY,
      toX,
      toY,
    });
    try {
      return this.#canMove(context) === true;
    } catch {
      return false;
    }
  }

  /** Do not route an already-touching eligible attacker away before collection. */
  #holdReadyContact(enemy:EnemyState,player:EnemyPlayerState):void {
    if(enemy.meleePhase!=='approach'||enemy.windupMs>0||enemy.chargeMs>0||!enemy.attackSlot||enemy.contactCooldownRemainingMs>0||this.#meleeStartGapMs>0)return;
    const profile=MELEE_ATTACKS[enemy.type];
    if(!this.#permitsAttack(enemy,player,'melee'))return;
    if((profile.heavy?this.#heavyMeleeActive>=1:this.#smallMeleeActive>=this.#windups)||Math.hypot(enemy.x-player.x,enemy.y-player.y)>enemy.radius+(player.radius??DEFAULT_PLAYER_RADIUS)+.5||this.#canAttack?.(enemy,player)===false)return;
    enemy.targetX=enemy.x;enemy.targetY=enemy.y;enemy.velocityX=enemy.velocityY=0;
    enemy.yieldMs=0;enemy.decisionCooldownRemainingMs=0;
  }

  #meleeAnchored(enemy:EnemyState):boolean {return enemy.meleePhase==='windup'||enemy.meleePhase==='strike'||enemy.windupMs>0;}

  #yieldMeleeBerth(enemy:EnemyState):void {
    enemy.attackSlot=undefined;
    enemy.engagement=enemy.type==='spitter'||enemy.champion==='matron'?'ranged':'waiting';
  }

  /** Control breaks an anticipated hit; thawing must earn a fresh warning. */
  extendWindup(id:number,ms:number){
    const enemy=this.#enemies.get(id);
    if(enemy?.meleePhase!=='windup')return;
    enemy.meleeRemainingMs+=ms;
    enemy.meleeDurationMs+=ms;
    this.#cachedSnapshot=null;
  }

  beginArrivalSwing(id:number,player:EnemyPlayerState,trackUntilLock=false):readonly EnemyEvent[]{
    const enemy=this.#enemies.get(id);
    if(!enemy||enemy.withdrawing||(enemy.type!=='brute'&&enemy.lesson!=='stalker'))return [];
    enemy.arrivalSwing=true;
    enemy.meleePhase='windup';
    enemy.meleeFacingLocked=!trackUntilLock;
    enemy.arrivalLockLeadMs=trackUntilLock?180:undefined;
    if(trackUntilLock)enemy.meleeShape={...enemy.meleeShape,range:110};
    enemy.meleeRemainingMs=enemy.meleeDurationMs=this.#meleeWindup(enemy);
    this.#aimMelee(enemy,player,true);
    enemy.attackSlot=Object.freeze({angle:enemy.meleeAngle+Math.PI,radius:enemy.radius+(player.radius??DEFAULT_PLAYER_RADIUS)});
    this.#cachedSnapshot=null;
    return [this.#meleeWarning(enemy)];
  }

  #meleeWindup(enemy:EnemyState){
    return MELEE_ATTACKS[enemy.type].windupMs*(enemy.elite?ELITE_MELEE_WINDUP_SCALE:1)*
      (enemy.lesson?1.65:enemy.id<=4?this.#openingWindup:1);
  }

  #meleeWarning(enemy:EnemyState):EnemyEvent{
    return freezeEvent({type:'melee-warning',enemyId:enemy.id,enemyType:enemy.type,
      x:enemy.meleeOriginX,y:enemy.meleeOriginY,angle:enemy.meleeAngle,
      shape:enemy.meleeShape,durationMs:enemy.meleeDurationMs});
  }

  #cancelMelee(enemy:EnemyState):void {
    if(enemy.meleePhase==='approach'||enemy.arrivalSwing||enemy.recoveryFloorMs&&enemy.meleePhase==='recovery')return;
    // Control releases the berth immediately. A resolved hit still owes its
    // remaining strike/recovery and full rest, without replaying that strike.
    const profile=MELEE_ATTACKS[enemy.type];
    const recovery=profile.recoveryMs*(enemy.elite?ELITE_MELEE_RECOVERY_SCALE:1)*this.#rest*(this.#canCommit&&!enemy.champion?.8:1);
    const stabilization=enemy.meleePhase==='windup'?120:enemy.meleeRemainingMs+
      (enemy.meleePhase==='strike'?recovery:0)+profile.cooldownMs;
    enemy.meleePhase='approach';enemy.meleeProgress=0;enemy.meleeRemainingMs=enemy.meleeDurationMs=0;enemy.meleeFacingLocked=false;
    enemy.contactCooldownRemainingMs=Math.max(enemy.contactCooldownRemainingMs,stabilization);
    enemy.decisionCooldownRemainingMs=0;
    this.#yieldMeleeBerth(enemy);
  }

  #aimMelee(enemy:EnemyState,player:{x:number;y:number},starting=false) {
    // Advance the footprint by the body clearance added to the authored strike.
    const advance=enemy.champion?0:enemy.radius-(enemy.type==='brute'?28:ENEMIES[enemy.type].radius);
    const x=starting?enemy.x:enemy.meleeOriginX-Math.cos(enemy.meleeAngle)*advance;
    const y=starting?enemy.y:enemy.meleeOriginY-Math.sin(enemy.meleeAngle)*advance;
    enemy.meleeAngle=Math.atan2(player.y-y,player.x-x);
    enemy.meleeOriginX=x+Math.cos(enemy.meleeAngle)*advance;
    enemy.meleeOriginY=y+Math.sin(enemy.meleeAngle)*advance;
  }

  #advanceMelee(enemy:EnemyState,player:EnemyPlayerState,deltaMs:number,events:EnemyEvent[]):void {
    if(enemy.meleePhase==='approach')return;
    const profile=MELEE_ATTACKS[enemy.type];
    if(enemy.meleePhase==='windup'&&!enemy.meleeFacingLocked){
      this.#aimMelee(enemy,player);
      if(enemy.meleeRemainingMs-deltaMs<=(enemy.arrivalLockLeadMs??profile.lockLeadMs)&&(enemy.arrivalSwing||!this.#anyEarlierWindup(enemy)))enemy.meleeFacingLocked=true;
    }
    let remaining=deltaMs;
    while(enemy.meleePhase!=='approach'){
      const step=Math.min(remaining,enemy.meleeRemainingMs);
      enemy.meleeRemainingMs=Math.max(0,enemy.meleeRemainingMs-step);remaining-=step;
      enemy.meleeProgress=enemy.meleeDurationMs?Math.min(1,1-enemy.meleeRemainingMs/enemy.meleeDurationMs):1;
      if(enemy.meleeRemainingMs>0)break;
      if(enemy.meleePhase==='windup'){
        if(this.#meleeStrikeGapMs>0&&!enemy.arrivalSwing){enemy.meleeRemainingMs=this.#meleeStrikeGapMs;break;}
        this.#meleeStrikeGapMs=SWARM_MELEE_FINISH_GAP_MS;
        enemy.meleePhase='strike';enemy.meleeProgress=0;enemy.meleeFacingLocked=true;
        enemy.meleeDurationMs=enemy.meleeRemainingMs=profile.strikeMs;
        events.push(freezeEvent({type:'melee-strike',arrivalSwing:enemy.arrivalSwing,enemyId:enemy.id,enemyType:enemy.type,x:enemy.meleeOriginX,y:enemy.meleeOriginY,angle:enemy.meleeAngle,shape:enemy.meleeShape}));
        enemy.meleeConnected=meleeStrikeContains(enemy.meleeShape,enemy.meleeOriginX,enemy.meleeOriginY,enemy.meleeAngle,player.x,player.y,player.radius??DEFAULT_PLAYER_RADIUS)&&this.#canAttack?.(enemy,player)!==false;
        if(enemy.meleeConnected){
          events.push(freezeEvent({type:'contact-attack',enemyId:enemy.id,enemyType:enemy.type,damage:calculateMeleeDamage(enemy.type,enemy.elite||!!enemy.champion)*(this.#canCommit&&!enemy.champion?1.26:1)*(enemy.lessonDamageScale??(enemy.lesson==='stalker'?.65:1))}));
        }
      }else if(enemy.meleePhase==='strike'){
        if(enemy.arrivalSwing)events.push(freezeEvent({type:'arrival-recovery',enemyId:enemy.id,enemyType:enemy.type,x:enemy.x,y:enemy.y,damage:enemy.arrivalDamage??0}));
        enemy.arrivalSwing=undefined;enemy.arrivalDamage=undefined;
        enemy.meleePhase='recovery';enemy.meleeProgress=0;
        enemy.meleeDurationMs=enemy.meleeRemainingMs=profile.recoveryMs*(enemy.elite?ELITE_MELEE_RECOVERY_SCALE:1)*this.#rest*(this.#canCommit&&!enemy.champion?.8:1);
        if(enemy.recoveryFloorMs){
          enemy.meleeDurationMs=enemy.meleeRemainingMs=Math.max(enemy.meleeRemainingMs,enemy.recoveryFloorMs);
        }
        enemy.recoveryPunished=false;
        if(!enemy.champion&&!enemy.meleeConnected){
          events.push(freezeEvent({type:'melee-miss',enemyId:enemy.id,x:enemy.x,y:enemy.y}));
          const minimum=enemy.type==='brute'||enemy.type==='carrier'?450:enemy.type==='stalker'?320:0;
          enemy.meleeDurationMs=enemy.meleeRemainingMs=Math.max(minimum,enemy.meleeRemainingMs);
        }
      }else{
        if(enemy.arrivalLockLeadMs!==undefined)enemy.meleeShape=profile.shape;
        enemy.arrivalLockLeadMs=undefined;
        enemy.recoveryFloorMs=undefined;
        enemy.meleePhase='approach';enemy.meleeProgress=0;enemy.meleeDurationMs=enemy.meleeRemainingMs=0;enemy.meleeFacingLocked=false;enemy.decisionCooldownRemainingMs=0;enemy.contactCooldownRemainingMs=profile.cooldownMs*this.#rest*(enemy.champion?1:this.#ordinaryIdleScale);
        this.#yieldMeleeBerth(enemy);
      }
      if(remaining<=0)break;
    }
  }

  #collectAttacks(
    enemy: EnemyState,
    player: EnemyPlayerState,
    events: EnemyEvent[],
  ): void {
    const distance = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    const playerRadius = player.radius ?? DEFAULT_PLAYER_RADIUS;
    if(enemy.windupMs>0||enemy.meleePhase!=='approach'||this.#meleeStartGapMs>0)return;
    if(enemy.openingVolley&&distance<=340&&Math.abs(player.y-enemy.y)<=(enemy.openingVolley==='lead-marine-wide'?130:RANGED_WINDUP_MAX_DY-10)){
      if(!this.#permitsAttack(enemy,player,'ranged'))return;
      const leading=typeof enemy.openingVolley==='string';
      let target=typeof enemy.openingVolley==='string'?player:enemy.openingVolley;
      enemy.openingSpitSpread=enemy.openingVolley==='lead-marine-wide'?.44:undefined;
      if(leading){
        const horizon=Math.min(enemy.openingSpitSpread?1.15:.8,
          this.#spitWindupMs/1000+distance/ENEMY_ATTACK_SHAPES.spitterProjectileSpeed);
        const vx=player.vx??0,vy=player.vy??0,pace=Math.min(1,220/(Math.hypot(vx,vy)||1));
        const lead={x:player.x+vx*horizon*pace,y:player.y+vy*horizon*pace};
        if(this.#canAttack?.(enemy,lead)!==false)target=lead;
      }
      enemy.openingVolley=undefined;
      this.#windUpSpit(enemy,target,events);
      return;
    }
    if(this.#balance.specials&&(enemy.champion==='warden'||enemy.role===undefined&&enemy.type==='brute'&&enemy.elite)&&enemy.specialCooldownMs===0&&distance>110&&distance<340&&Math.abs(player.y-enemy.y)<=144&&this.#canAttack?.(enemy,player)!==false){
     if(!this.#permitsAttack(enemy,player,'charge'))return;
     if(enemy.firstWardenCharge&&distance>240)return;
     const openingAim=enemy.firstWardenCharge?this.#wardenOpeningAim?.(enemy,player):undefined;
     if(enemy.firstWardenCharge&&!openingAim&&distance>200)return;
     const windup=enemy.champion==='warden'?850:this.#balance.chargeWindupMs??850,cooldown=enemy.champion==='warden'?4600:this.#balance.chargeCooldownMs??4600;
     const aim=openingAim??player;enemy.firstWardenCharge=undefined;enemy.commitmentDeniedAt=undefined;
    enemy.windupOriginX=enemy.x;enemy.windupOriginY=enemy.y;
    this.#meleeStartGapMs=SWARM_MELEE_START_GAP_MS;enemy.chargeHit=false;enemy.windupMs=windup;enemy.pendingAttack='charge';enemy.lockX=aim.x-enemy.x;enemy.lockY=aim.y-enemy.y;enemy.specialCooldownMs=cooldown;enemy.velocityX=enemy.velocityY=0;events.push(freezeEvent({type:'attack-warning',enemyId:enemy.id,enemyType:enemy.type,x:enemy.x,y:enemy.y,targetX:aim.x,targetY:aim.y,durationMs:windup}));return;
    }
    if(enemy.meleePhase!=='approach'||this.#launched?.(enemy.id))return;
    const melee=MELEE_ATTACKS[enemy.type];
    const pressureAvailable=melee.heavy?this.#heavyMeleeActive<1:this.#smallMeleeActive<this.#windups;
    const crawlerSlots=enemy.type!=='crawler'||this.#smallMeleeActive<this.#crawlerBiteCap||
      this.#crawlerBiters()<this.#crawlerBiteCap;
    const corner=this.#stalkerCorners.get(enemy);
    const contact=enemy.radius+playerRadius;
    if(corner?.rounding&&corner.flank&&!enemy.attackSlot&&this.#enemies.size===1&&
      (player.vx??0)===0&&(player.vy??0)===0&&
      Math.hypot(player.x-corner.player.x,player.y-corner.player.y)<=enemy.radius/2&&
      distance>0&&distance<=contact+2&&this.#canAttack?.(enemy,player)!==false){
      // A marine-sized recess can leave no legal exit ray at all. In that case
      // the default exit wedge must not exclude the only body-clear contact.
      const angle=Math.atan2(enemy.y-player.y,enemy.x-player.x);
      const radius=contact+.25;
      const berthX=player.x+Math.cos(angle)*radius,berthY=player.y+Math.sin(angle)*radius;
      if(this.#movementAllowed(enemy,berthX,berthY)&&!Array.from({length:16},(_,i)=>i).some(i=>{
        const ray=(player.angle??0)+i*Math.PI/8;
        return this.#movementAllowed(enemy,player.x+Math.cos(ray)*110,player.y+Math.sin(ray)*110,
          player.x,player.y,playerRadius);
      })){
        enemy.attackSlot=Object.freeze({angle,radius});
      }
    }
    if(distance<=melee.engageRange*(enemy.champion?BOSS_BODIES[enemy.champion].rankScale:1)+(enemy.champion?0:enemy.radius-ENEMIES[enemy.type].radius)+playerRadius&&enemy.attackSlot&&enemy.chargeMs===0&&enemy.contactCooldownRemainingMs===0&&this.#meleeStartGapMs===0&&pressureAvailable&&crawlerSlots&&this.#canAttack?.(enemy,player)!==false&&this.#permitsAttack(enemy,player,'melee',true)){
      enemy.commitmentDeniedAt=undefined;
      this.#stalkerCorners.delete(enemy);
      enemy.meleePhase='windup';enemy.meleeProgress=0;enemy.meleeFacingLocked=false;
      this.#aimMelee(enemy,player,true);
      enemy.meleeDurationMs=enemy.meleeRemainingMs=this.#meleeWindup(enemy);
      for(const other of this.#enemies.values())if(other!==enemy&&other.meleePhase==='windup')
        enemy.meleeRemainingMs=Math.max(enemy.meleeRemainingMs,other.meleeRemainingMs+SWARM_MELEE_FINISH_GAP_MS);
      enemy.meleeDurationMs=enemy.meleeRemainingMs;
      if(enemy.meleeDurationMs<=melee.lockLeadMs)enemy.meleeFacingLocked=true;
      enemy.contactCooldownRemainingMs=0;enemy.velocityX=enemy.velocityY=0;enemy.yieldMs=0;enemy.blockedMs=0;
      this.#meleeStartGapMs=SWARM_MELEE_START_GAP_MS;
      if(melee.heavy)this.#heavyMeleeActive++;else this.#smallMeleeActive++;
      events.push(this.#meleeWarning(enemy));
      return;
    }

    if (
      enemy.type === 'spitter' &&
      distance >= SPITTER_ATTACK_MIN_RANGE &&
      distance <= SPITTER_ATTACK_MAX_RANGE &&
      Math.abs(player.y - enemy.y) <= RANGED_WINDUP_MAX_DY &&
      enemy.rangedCooldownRemainingMs === 0 && this.#canAttack?.(enemy,player)!==false
    ) {
      if(!this.#permitsAttack(enemy,player,'ranged'))return;
      if(this.#balance.specials||this.#canCommit){this.#windUpSpit(enemy,player,events);return;}
      events.push(
        freezeEvent({
          type: 'hazard-attack',
          enemyId: enemy.id,
          enemyType: 'spitter',
          damage: enemy.contactDamage,
          sourceX: enemy.x,
          sourceY: enemy.y,
          targetX: player.x,
          targetY: player.y,
        }),
      );
      this.#beginReposition(enemy,player);enemy.rangedCooldownRemainingMs = ENEMIES.spitter.attackCooldownMs;
    }
  }

  startOpeningVolley(id:number,target:{x:number;y:number},player?:{x:number;y:number}):readonly EnemyEvent[] {
    const enemy=this.#enemies.get(id);
    if(!enemy||enemy.withdrawing||enemy.type!=='spitter'||enemy.pendingAttack)return [];
    let activeOther=false;for(const other of this.#enemies.values())if(other.id!==id&&other.health>0&&other.windupMs>0&&(other.pendingAttack==='spit'||other.pendingAttack==='charge')){activeOther=true;break;}
    if(activeOther||(player&&(Math.hypot(player.x-enemy.x,player.y-enemy.y)>340||Math.abs(player.y-enemy.y)>RANGED_WINDUP_MAX_DY-10))){
      enemy.openingVolley=target;
      return [];
    }
    const events:EnemyEvent[]=[];
    this.#windUpSpit(enemy,target,events);
    return events;
  }

  #windUpSpit(enemy:EnemyState,target:{x:number;y:number},events:EnemyEvent[]):void {
    enemy.commitmentDeniedAt=undefined;
    this.#meleeStartGapMs=SWARM_MELEE_START_GAP_MS;
    const durationMs=enemy.openingSpitSpread?850:this.#spitWindupMs;
    enemy.windupMs=durationMs;
    enemy.windupOriginX=enemy.x;enemy.windupOriginY=enemy.y;
    enemy.pendingAttack='spit';
    enemy.lockX=target.x;enemy.lockY=target.y;
    enemy.rangedCooldownRemainingMs=ENEMIES.spitter.attackCooldownMs+durationMs;
    enemy.velocityX=enemy.velocityY=0;
    events.push(freezeEvent({type:'attack-warning',enemyId:enemy.id,enemyType:enemy.type,
      x:enemy.x,y:enemy.y,targetX:target.x,targetY:target.y,durationMs,spread:enemy.openingSpitSpread}));
  }

  #cancelDisplacedWindup(enemy:EnemyState):void {
    if(enemy.windupMs<=0||enemy.champion)return;
    const ox=enemy.windupOriginX??enemy.x,oy=enemy.windupOriginY??enemy.y;
    if(Math.hypot(enemy.x-ox,enemy.y-oy)<18)return;
    enemy.windupMs=0;
    enemy.pendingAttack=null;
    enemy.openingSpitSpread=undefined;
    enemy.rangedCooldownRemainingMs=Math.min(enemy.rangedCooldownRemainingMs,650);
    enemy.specialCooldownMs=Math.min(enemy.specialCooldownMs,1200);
    enemy.decisionCooldownRemainingMs=0;
  }

  #applyKnockback(
    enemy: EnemyState,
    knockback: Readonly<{ x: number; y: number }>|undefined,
    cancelAttack:boolean,
  ): Readonly<{ x: number; y: number }> {
    if (
      enemy.pod || !knockback ||
      !Number.isFinite(knockback.x) ||
      !Number.isFinite(knockback.y)
    ) {
      return Object.freeze({ x: 0, y: 0 });
    }
    const magnitude = Math.hypot(knockback.x, knockback.y);
    if (magnitude === 0) return Object.freeze({ x: 0, y: 0 });
    if(cancelAttack)this.#cancelMelee(enemy);
    if(enemy.broodRemainingMs>0){enemy.broodRemainingMs=0;enemy.specialCooldownMs=4000;}
    const clampedMagnitude = Math.min(magnitude, MAX_KNOCKBACK);
    const resistance = enemy.type === 'brute' ? BRUTE_KNOCKBACK_RESISTANCE : 1;
    const appliedX = (knockback.x / magnitude) * clampedMagnitude * resistance;
    const appliedY = (knockback.y / magnitude) * clampedMagnitude * resistance;
    const previousX = enemy.x;
    const previousY = enemy.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(appliedX, appliedY) / 8));
    const stepX = appliedX / steps;
    const stepY = appliedY / steps;
    for (let i = 0; i < steps; i++) {
      const targetX = clamp(enemy.x + stepX, 0, WORLD_WIDTH);
      const targetY = clamp(enemy.y + stepY, 0, WORLD_HEIGHT);
      const candidates = [
        { x: targetX, y: targetY },
        { x: targetX, y: enemy.y },
        { x: enemy.x, y: targetY },
      ];
      let moved = false;
      for (const candidate of candidates) {
        if (
          (candidate.x === enemy.x && candidate.y === enemy.y) ||
          !this.#movementAllowed(enemy, candidate.x, candidate.y)
        ) {
          continue;
        }
        enemy.x = candidate.x;
        enemy.y = candidate.y;
        moved = true;
        break;
      }
      if (!moved) break;
    }
    if(cancelAttack)this.#cancelDisplacedWindup(enemy);
    return Object.freeze({ x: enemy.x - previousX, y: enemy.y - previousY });
  }

  #damageResult(
    applied: boolean,
    absorbedByArmor: number,
    healthDamage: number,
    died: boolean,
    appliedKnockback: Readonly<{ x: number; y: number }>,
    events: EnemyEvent[],
  ): DamageResult {
    this.#cachedSnapshot=null;
    return Object.freeze({
      applied,
      absorbedByArmor,
      healthDamage,
      died,
      appliedKnockback: Object.freeze({ ...appliedKnockback }),
      events: freezeEvents(events),
    });
  }

  #publish(events: readonly EnemyEvent[]): void {
    if (events.length === 0 || this.#listeners.size === 0) return;
    for (const event of events) {
      for (const listener of [...this.#listeners]) {
        try {
          listener(event);
        } catch {
          // Scene/HUD adapters cannot roll back deterministic simulation state.
        }
      }
    }
  }
}
