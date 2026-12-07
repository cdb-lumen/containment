import type {AugmentId} from './augmentCatalog';
import { sweptCircle } from '../combat/enemyContact';
import { sweptLinkContact } from './linkGeometry';
import { ABILITY_CATALOG, ABILITY_SLOTS, RIG_CATALOG, DASH_DURATION_MS, DASH_INVULNERABLE_MS, PYRO_DASH_INVULNERABLE_MS } from './catalog';
import type { AbilitiesSnapshot, AbilityDefinition, AbilityEvent, AbilityId, AbilitySlot, AbilityZoneSnapshot, DeployableSnapshot, RigId } from './contract';
import type { MutationId } from '../roguelike/types';
import type { MutationTarget } from '../roguelike/MutationRuntime';

const TIMER_EPSILON = 1e-7;
const countdown = (remaining: number, ms: number): number => remaining - ms <= TIMER_EPSILON ? 0 : remaining - ms;

/** Coordinates in deterministic world units. */
export type AbilityPoint = Readonly<{ x: number; y: number }>;
function wallClearance(d: DeployableSnapshot, point: AbilityPoint): number {
  const c = Math.cos(d.angle), s = Math.sin(d.angle), x = point.x - d.x, y = point.y - d.y;
  const dx = Math.abs(x * c + y * s) - d.thickness / 2, dy = Math.abs(-x * s + y * c) - d.length / 2;
  return Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy));
}
export function deployableContact(d: DeployableSnapshot, from: AbilityPoint, to: AbilityPoint, radius: number): number | null {
  if (d.kind === 'pylon') return sweptCircle(from, to, d, d.radius + radius);
  // Exact swept circle against an oriented wall: flat faces plus four rounded corners.
  const c = Math.cos(d.angle), s = Math.sin(d.angle);
  const a = { x: (from.x - d.x) * c + (from.y - d.y) * s, y: -(from.x - d.x) * s + (from.y - d.y) * c };
  const b = { x: (to.x - d.x) * c + (to.y - d.y) * s, y: -(to.x - d.x) * s + (to.y - d.y) * c };
  const hx = d.thickness / 2, hy = d.length / 2;
  if (Math.hypot(Math.max(0, Math.abs(a.x) - hx), Math.max(0, Math.abs(a.y) - hy)) <= radius) return 0;
  let first = Infinity;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const side of [-1, 1]) {
    if (dx) { const t = (side * (hx + radius) - a.x) / dx; if (t >= 0 && t <= 1 && Math.abs(a.y + dy * t) <= hy) first = Math.min(first, t); }
    if (dy) { const t = (side * (hy + radius) - a.y) / dy; if (t >= 0 && t <= 1 && Math.abs(a.x + dx * t) <= hx) first = Math.min(first, t); }
    for (const vertical of [-1, 1]) { const t = sweptCircle(a, b, { x: side * hx, y: vertical * hy }, radius); if (t !== null) first = Math.min(first, t); }
  }
  return first === Infinity ? null : first;
}

/** Simulation adapters: world collision and all damage/status reactions remain authoritative in the host. */
export interface AbilityHost {
  enabled?: () => boolean;
  upgraded?: (id: AugmentId) => boolean;
  roomDepth: () => number;
  /** Accepted Overdrives allowed between room resets; omitted hosts remain unlimited. */
  overdriveRoomLimit?: () => number;
  /** Immutable world-geometry identity/revision for placement-cache invalidation. */
  placementRevision?: () => unknown;
  /** Advance shared friendly status/launch clocks to the next ability event boundary. */
  advance?: (ms: number) => void;
  player: () => AbilityPoint & { angle: number; radius: number; vx: number; vy: number };
  targets: () => readonly MutationTarget[];
  visible: (from: AbilityPoint, to: AbilityPoint) => boolean;
  traverse: (from: AbilityPoint, to: AbilityPoint, radius: number) => boolean;
  dashDistanceScale?: (point:AbilityPoint)=>number;
  chainThrough?: (from:AbilityPoint,to:AbilityPoint)=>boolean;
  movePlayer: (dx: number, dy: number) => boolean;
  damage: (target: MutationTarget, amount: number) => boolean;
  statuses: (id: number) => { chilled: boolean; frozen: boolean; burning?: boolean; shocked?: boolean };
  consumeBurn: (id: number) => void;
  impede: (target: MutationTarget) => void;
  status: (target: MutationTarget, kind: 'chill' | 'freeze' | 'burn' | 'shock', amount: number) => void;
  launch: (target: MutationTarget, x: number, y: number) => void;
  arc: (origin: MutationTarget, targets: readonly MutationTarget[]) => void;
  has: (id: MutationId) => boolean;
  reload: () => void;
  emit: (event: AbilityEvent, x: number, y: number) => void;
}
type SlotState = { cooldowns: number[]; cast: number; active: number };
type Placement = PowerPlacement;
type Cast = { id: AbilityId; x: number; y: number; angle: number; target: AbilityPoint; remaining: number; placements?: readonly Placement[]; radius?: number; ground?: AbilityPoint };
type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type Zone = Mutable<AbilityZoneSnapshot> & { tick: number; pulses: number; damage: number; purpose?: 'fissure' | 'ice-road' | 'core' };
type Deployable = Mutable<DeployableSnapshot> & { tick: number; assault: number; linkCooldowns: Map<number, number> };
/** Hard caps on persistent entities and per-effect target fanout. */
export const ABILITY_LIMITS = Object.freeze({ zones: 24, deployables: 8, targets: 64 });

/** Distance to a finite segment; shared by actual strip/beam/link and blocker collision tests. */
export function segmentDistance(p: AbilityPoint, a: AbilityPoint, b: AbilityPoint): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Deterministic placement output shared by simulation, HUD preview and bot aiming. */
export type PowerPlacement = Readonly<{
  x: number;
  y: number;
  /** Zone or catalog radius (120 / 80 for napalm-charge, 220 for tesla-pylon). */
  radius?: number;
  /** Fitted construct collision/preview radius (for tesla-pylon, up to 18). */
  bodyRadius?: number;
  /** Fitted wall length (for bulwark / glacier, up to catalog length). */
  length?: number;
  /** Clipped strip endpoints (for glacier with ice-road). */
  start?: AbilityPoint;
  end?: AbilityPoint;
}>;

export type PowerPlacementAugments = Readonly<{
  iceRoad?: boolean;
  twinGlacier?: boolean;
  twinPylon?: boolean;
  napalmTriplet?: boolean;
}>;

export type TraverseQuery = (from: AbilityPoint, to: AbilityPoint, radius: number) => boolean;

function effectiveClearance(point: AbilityPoint, desiredRadius: number, traverse: TraverseQuery): number {
  if (traverse(point, point, desiredRadius)) return desiredRadius;
  if (!traverse(point, point, 0)) return -1;
  let lo = 0, hi = desiredRadius;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) * 0.5;
    if (traverse(point, point, mid)) lo = mid;
    else hi = mid;
  }
  return lo > 0.2 ? lo - 0.1 : 0;
}

function clipSegment(from: AbilityPoint, to: AbilityPoint, desiredRadius: number, traverse: TraverseQuery): AbilityPoint {
  const r = effectiveClearance(from, desiredRadius, traverse);
  if (r < 0) return { x: from.x, y: from.y };
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy);
  if (dist <= 1e-6) return { x: from.x, y: from.y };
  if (traverse(from, to, r)) return { x: to.x, y: to.y };
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) * 0.5;
    if (traverse(from, { x: from.x + dx * mid, y: from.y + dy * mid }, r)) lo = mid;
    else hi = mid;
  }
  const safeT = Math.max(0, dist * lo - 0.25) / dist;
  const candidate = { x: from.x + dx * safeT, y: from.y + dy * safeT };
  return traverse(from, candidate, r) ? candidate : { x: from.x, y: from.y };
}

function settleClearance(
  tip: AbilityPoint,
  backFrom: AbilityPoint,
  desiredRadius: number,
  pathRadius: number,
  traverse: TraverseQuery,
): { point: AbilityPoint; clearance: number } {
  if (desiredRadius <= pathRadius || traverse(tip, tip, desiredRadius)) {
    return { point: tip, clearance: desiredRadius };
  }
  const bx = backFrom.x - tip.x, by = backFrom.y - tip.y, dist = Math.hypot(bx, by);
  if (dist > 1e-6) {
    const maxStep = Math.min(dist, desiredRadius + 8);
    let foundT = 0;
    for (let i = 1; i <= 4; i++) {
      const t = (maxStep * (i / 4)) / dist;
      const probe = { x: tip.x + bx * t, y: tip.y + by * t };
      if (traverse(probe, probe, desiredRadius)) { foundT = t; break; }
    }
    if (!foundT && traverse(backFrom, backFrom, desiredRadius)) foundT = 1;
    if (foundT > 0) {
      let lo = 0, hi = foundT;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) * 0.5;
        const probe = { x: tip.x + bx * mid, y: tip.y + by * mid };
        if (traverse(probe, probe, desiredRadius)) hi = mid;
        else lo = mid;
      }
      const safeT = Math.min(1, hi + 0.25 / dist);
      const safePoint = { x: tip.x + bx * safeT, y: tip.y + by * safeT };
      if (traverse(safePoint, safePoint, desiredRadius)) return { point: safePoint, clearance: desiredRadius };
      const exactPoint = { x: tip.x + bx * hi, y: tip.y + by * hi };
      if (traverse(exactPoint, exactPoint, desiredRadius)) return { point: exactPoint, clearance: desiredRadius };
    }
  }
  const tipClear = Math.max(0, effectiveClearance(tip, desiredRadius, traverse));
  const backClear = Math.max(0, effectiveClearance(backFrom, desiredRadius, traverse));
  return backClear > tipClear
    ? { point: { x: backFrom.x, y: backFrom.y }, clearance: backClear }
    : { point: tip, clearance: tipClear };
}

function fitSpanAlong(
  anchor: AbilityPoint,
  dx: number,
  dy: number,
  halfSpan: number,
  maxSpan: number,
  clearance: number,
  traverse: TraverseQuery,
) {
  const negEnd = clipSegment(anchor, { x: anchor.x - dx * maxSpan, y: anchor.y - dy * maxSpan }, clearance, traverse);
  const posEnd = clipSegment(anchor, { x: anchor.x + dx * maxSpan, y: anchor.y + dy * maxSpan }, clearance, traverse);
  const availNeg = Math.hypot(negEnd.x - anchor.x, negEnd.y - anchor.y);
  const availPos = Math.hypot(posEnd.x - anchor.x, posEnd.y - anchor.y);
  let neg = Math.min(halfSpan, availNeg), pos = Math.min(halfSpan, availPos);
  const rem = maxSpan - (neg + pos);
  if (rem > 0) {
    if (neg < halfSpan && availPos > pos) pos += Math.min(rem, availPos - pos);
    else if (pos < halfSpan && availNeg > neg) neg += Math.min(rem, availNeg - neg);
  }
  const shift = (pos - neg) * 0.5;
  return {
    negEnd: { x: anchor.x - dx * neg, y: anchor.y - dy * neg },
    posEnd: { x: anchor.x + dx * pos, y: anchor.y + dy * pos },
    center: { x: anchor.x + dx * shift, y: anchor.y + dy * shift },
    span: neg + pos,
  };
}

/** Plan `power` (`F`) placements clipped and fitted into all obstacle-free space around the aim. */
export function planPowerPlacements(
  id: AbilityId,
  origin: AbilityPoint,
  angle: number,
  aimPoint: AbilityPoint | null,
  augments: PowerPlacementAugments,
  traverse: TraverseQuery,
): PowerPlacement[] {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y) || !Number.isFinite(angle) || !traverse(origin, origin, 0)) {
    return [];
  }
  const d = ABILITY_CATALOG[id];
  if (!d || d.slot !== 'power') return [];
  const fx = Math.cos(angle), fy = Math.sin(angle), ux = -fy, uy = fx;
  let baseTarget: AbilityPoint;
  if (d.targeting === 'point') {
    const desired = aimPoint && Number.isFinite(aimPoint.x) && Number.isFinite(aimPoint.y)
      ? aimPoint
      : { x: origin.x + fx * d.range, y: origin.y + fy * d.range };
    const dx = desired.x - origin.x, dy = desired.y - origin.y;
    const scale = Math.min(1, d.range / (Math.hypot(dx, dy) || 1));
    baseTarget = { x: origin.x + dx * scale, y: origin.y + dy * scale };
  } else {
    baseTarget = { x: origin.x + fx * d.range, y: origin.y + fy * d.range };
  }
  const clippedCenter = clipSegment(origin, baseTarget, 4, traverse);
  const glacier = id === 'glacier', pylon = id === 'tesla-pylon';
  const triplet = id === 'napalm-charge' && !!augments.napalmTriplet;
  const road = glacier && !!augments.iceRoad;
  const offsets = glacier && augments.twinGlacier ? (road ? [-60, 60] : [-40, 40])
    : pylon && augments.twinPylon ? [-50, 50]
    : triplet ? [-100, 0, 100]
    : [0];
  const originPathClearance = Math.max(0, effectiveClearance(origin, 4, traverse));
  const result: PowerPlacement[] = [];
  for (const offset of offsets) {
    const along = glacier && !road ? offset : 0;
    const lateral = glacier && !road ? 0 : offset;
    const desired = { x: baseTarget.x + fx * along + ux * lateral, y: baseTarget.y + fy * along + uy * lateral };
    let tip: AbilityPoint, backFrom: AbilityPoint;
    if (offset === 0) {
      tip = clippedCenter;
      backFrom = origin;
    } else if (traverse(origin, desired, originPathClearance)) {
      tip = desired;
      backFrom = origin;
    } else {
      const viaOrigin = clipSegment(origin, desired, 4, traverse);
      const centerOffset = { x: clippedCenter.x + fx * along + ux * lateral, y: clippedCenter.y + fy * along + uy * lateral };
      const viaCenter = clipSegment(clippedCenter, centerOffset, 4, traverse);
      const distOrigin = Math.hypot(viaOrigin.x - desired.x, viaOrigin.y - desired.y);
      const distCenter = Math.hypot(viaCenter.x - desired.x, viaCenter.y - desired.y);
      if (distCenter < distOrigin) {
        tip = viaCenter;
        backFrom = clippedCenter;
      } else {
        tip = viaOrigin;
        backFrom = origin;
      }
    }
    let candidate: PowerPlacement;
    if (road) {
      const r = Math.max(0, effectiveClearance(tip, 4, traverse));
      const fullStart = { x: tip.x - fx * 140, y: tip.y - fy * 140 };
      const fullEnd = { x: tip.x + fx * 140, y: tip.y + fy * 140 };
      if (r === 4 && traverse(fullStart, fullEnd, 50)) {
        candidate = { x: tip.x, y: tip.y, start: fullStart, end: fullEnd };
      } else {
        const span = fitSpanAlong(tip, fx, fy, 140, 280, r, traverse);
        candidate = { x: span.center.x, y: span.center.y, start: span.negEnd, end: span.posEnd };
      }
    } else if (d.shape.kind === 'wall') {
      const maxLength = d.shape.length, thickness = d.shape.thickness;
      const halfLen = maxLength * 0.5, halfThick = thickness * 0.5;
      const { point: anchor, clearance: r } = settleClearance(tip, backFrom, halfThick, 4, traverse);
      const fullA = { x: anchor.x - ux * halfLen, y: anchor.y - uy * halfLen };
      const fullB = { x: anchor.x + ux * halfLen, y: anchor.y + uy * halfLen };
      if (r === halfThick && traverse(fullA, fullB, halfThick)) {
        candidate = { x: anchor.x, y: anchor.y, length: maxLength };
      } else {
        const span = fitSpanAlong(anchor, ux, uy, halfLen, maxLength, r, traverse);
        const minLen = Math.max(12, Math.min(thickness, r * 1.2));
        const fittedLength = Math.min(maxLength, Math.max(minLen, span.span));
        candidate = { x: span.center.x, y: span.center.y, length: fittedLength };
      }
    } else if (pylon) {
      const { point: anchor, clearance } = settleClearance(tip, backFrom, 18, 4, traverse);
      candidate = { x: anchor.x, y: anchor.y, radius: 220, bodyRadius: Math.max(6, Math.min(18, clearance || 18)) };
    } else {
      candidate = { x: tip.x, y: tip.y, radius: triplet ? 80 : 120 };
    }
    if (offsets.length > 1 && result.some(existing => Math.hypot(existing.x - candidate.x, existing.y - candidate.y) < 16)) {
      continue;
    }
    result.push(candidate);
  }
  return result;
}

/** Deterministic Combat Rig state. Timers use simulation milliseconds, never render time. */
export class AbilitySystem {
  private rig: RigId | null = null;
  private states = Object.fromEntries(ABILITY_SLOTS.map(s => [s, { cooldowns: [], cast: 0, active: 0 }])) as unknown as Record<AbilitySlot, SlotState>;
  private charge = 0;
  private overdriveUses = 0;
  private immune = 0;
  private dash: { x: number; y: number; angle: number; remaining: number; hit: Set<number>; start: AbilityPoint } | null = null;
  private casts: Cast[] = [];
  private zones: Zone[] = [];
  private deployables: Deployable[] = [];
  private tethers: Array<{id:number;targetId:number;remaining:number;tick:number}> = [];
  private shardDepth = 0;
  private serial = 0;
  private killDepth = 0;
  private afterquakes: Array<Cast & { delay: number }> = [];
  private cached: AbilitiesSnapshot | null = null;
  private cachedEnabled = true;
  private aimPoint: AbilityPoint | null = null;
  private movement = { x: 0, y: 0 };
  private previousTargets = new Map<number, { x: number; y: number }>();
  private currentTargetIds = new Set<number>();
  private previousMarine = { x: 0, y: 0 };
  private hasPreviousMarine = false;
  private cachedLinkX = 0;
  private cachedLinkY = 0;
  private placementCache: { rig: RigId; x: number; y: number; revision: unknown; result: boolean } | null = null;
  constructor(private host: AbilityHost) {}

  /** Select a rig and reset transient state. Charge is explicitly restored by the run host. */
  setRig(rig: RigId, charge = 0): void {
    this.rig = rig;
    this.charge = Number.isFinite(charge) ? Math.max(0, Math.min(1, charge)) : 0;
    this.resetRoom();
  }
  /** Clear casts, zones and deployables at a boundary; preserve the run's Overdrive meter. */
  resetRoom(): void {
    this.casts.length = this.zones.length = this.deployables.length = this.afterquakes.length = 0;
    this.tethers.length = 0; this.shardDepth = 0;
    this.dash = null; this.immune = 0; this.aimPoint = null; this.movement.x = this.movement.y = 0;
    this.overdriveUses = 0;
    this.previousTargets.clear(); this.currentTargetIds.clear(); this.hasPreviousMarine = false; this.placementCache = null;
    for (const state of Object.values(this.states)) { state.cooldowns.length = 0; state.cast = state.active = 0; }
    this.cached = null;
  }
  /** Feed normal movement intent and the cursor world position before an edge-triggered press. */
  setIntent(x: number, y: number, point: AbilityPoint | null): void {
    this.movement.x = Number.isFinite(x) ? x : 0; this.movement.y = Number.isFinite(y) ? y : 0;
    this.aimPoint = point && Number.isFinite(point.x) && Number.isFinite(point.y) ? { ...point } : null;
  }
  get invulnerable(): boolean { return this.immune > 0; }
  get dashing(): boolean { return this.dash !== null; }
  get hostileTimeScale(): number { return this.active('overclock') ? .3 : 1; }
  /** Hostile simulation time for the next friendly step, including a partial Overclock expiry. */
  hostileDelta(ms: number): number { return Number.isFinite(ms) && ms > 0 ? ms - (this.overclocked ? Math.min(ms, this.states.overdrive.active) * .7 : 0) : 0; }
  get moveSpeedMultiplier(): number {
    const p=this.host.player();
    const riding=this.zones.some(z=>z.purpose==='ice-road' && segmentDistance(p,z,{x:z.x2,y:z.y2})<=z.width/2 && this.host.visible(this.closestOnStrip(p,z),p));
    return (this.active('meltdown')?1.4:1)*(riding?1.6:1);
  }
  private upgraded(id: AugmentId): boolean {return this.host.upgraded?.(id) === true;}
  private zoneSlot(zone: Zone): AbilitySlot {return zone.purpose==='ice-road'?'power':ABILITY_CATALOG[zone.ability].slot;}

  get overclocked(): boolean { return this.active('overclock'); }
  get incomingDamageMultiplier(): number { return this.active('meltdown') ? .6 : 1; }
  get ignitingShots(): boolean { return this.active('meltdown'); }
  private active(id: AbilityId): boolean { return !!this.rig && RIG_CATALOG[this.rig].abilities.overdrive === id && this.states.overdrive.active > 0; }
  private get overdriveRoomLimited(): boolean { return this.overdriveUses >= (this.host.overdriveRoomLimit?.() ?? Infinity); }
  private definition(slot: AbilitySlot) { return ABILITY_CATALOG[RIG_CATALOG[this.rig!].abilities[slot]]; }
  private maxCharges(slot: AbilitySlot): number { return this.definition(slot).charges + (slot === 'dash' && this.host.has('reserve-thruster' as MutationId) ? 1 : 0); }
  private event(id: AbilityId, phase: AbilityEvent['phase'], p: AbilityPoint, extra: Partial<AbilityEvent> = {}): void {
    // Subscribers may synchronously inspect the snapshot during an emitted phase.
    if (phase !== 'denied') this.cached = null;
    const d = ABILITY_CATALOG[id], s = d.shape;
    this.host.emit({ ability: id, slot: d.slot, rig: d.rig, element: d.element, phase,
      ...(s.kind === 'circle' ? { radius: s.radius } : s.kind === 'cone' ? { length: s.range, arcRadians: s.arcRadians } : s.kind === 'line' || s.kind === 'wall' ? { length: s.length, width: s.kind === 'wall' ? s.thickness : s.width } : s.kind === 'dash' ? { length: s.distance, width: s.width } : s.kind === 'chain' ? { length: s.range, hopRange: s.hopRange, maxTargets: s.maxTargets + (this.host.has('forked-overload') ? 2 : 0) } : {}), ...extra }, p.x, p.y);
  }

  /** Attempt an ability; rejected presses emit a denial without consuming a charge. */
  use(slot: AbilitySlot, enabled = true): boolean {
    if (!this.rig) { this.event(RIG_CATALOG.breacher.abilities[slot], 'denied', this.host.player(), { denial: 'no-rig' }); return false; }
    const d = this.definition(slot), p = this.host.player(), state = this.states[slot];
    enabled = enabled && this.host.enabled?.() !== false;
    const glacierWalls = d.id === 'glacier' ? this.deployables.filter(entity => entity.kind === 'ice-wall') : [];
    if (enabled && glacierWalls.length && !this.casts.length && !this.dash) {
      for (const wall of glacierWalls) this.removeDeployable(wall, true);
      return true;
    }
    const denial = !enabled || (slot === 'overdrive' && this.overdriveRoomLimited) || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.angle) ? 'blocked' : this.casts.length || this.dash ? 'casting' : slot === 'overdrive' ? this.charge < 1 || state.active > 0 ? 'no-charge' : null : state.cooldowns.length >= this.maxCharges(slot) ? 'cooldown' : null;
    if (denial) { this.event(d.id, 'denied', p, { denial }); return false; }
    let angle = p.angle;
    if (slot === 'dash') { const m = this.movement; if (m.x || m.y) angle = Math.atan2(m.y, m.x); }
    const target = this.targetFor(d, p, angle);
    const cast: Cast = { id: d.id, x: p.x, y: p.y, angle, target, remaining: d.castMs };
    if (d.id === 'cryo-nova') cast.radius = 210 + (this.host.has('spreading-nova') ? Math.min(100, this.nearby(cast, 210).filter(t => this.host.statuses(t.id).chilled).length * 20) : 0);
    if (d.id === 'flashfire' && this.host.has('scorched-fan')) {
      const point = { x: cast.x + Math.cos(angle) * 180, y: cast.y + Math.sin(angle) * 180 };
      if (this.host.visible(cast, point)) cast.ground = point;
    }
    if (slot === 'power') {
      this.placementCache = null;
      cast.placements = this.planPlacements(cast);
      if (!cast.placements.length) { this.event(d.id, 'denied', p, { denial: 'blocked' }); return false; }
    }
    if (slot === 'overdrive') { this.charge = 0; this.overdriveUses++; } else state.cooldowns.push(d.cooldownMs);
    this.cached = null;
    if (d.castMs) { state.cast = d.castMs; this.casts.push(cast); }
    for (const preview of cast.placements ?? [target]) this.event(d.id, 'cast', p, {
      angle, targetX: preview.x, targetY: preview.y, durationMs: d.castMs,
      ...(cast.radius === undefined ? {} : { radius: cast.radius }),
      ...('radius' in preview && preview.radius !== undefined ? { radius: preview.radius } : {}),
      ...('length' in preview && preview.length !== undefined ? { length: preview.length } : {}),
    });
    if (cast.ground) this.event(cast.id, 'cast', p, { targetX: cast.ground.x, targetY: cast.ground.y, radius: 120, length: undefined, arcRadians: undefined, durationMs: d.castMs });
    if (!d.castMs) this.resolve(cast);
    return true;
  }

  /** Damage/kill receipts charge once per accepted receipt; filling emits exactly one event. */
  addCharge(damage: number, kills = 0): void {
    if (!this.rig || !Number.isFinite(damage) || !Number.isFinite(kills) || damage < 0 || kills < 0) return;
    const before = this.charge;
    const earlyGain = this.host.roomDepth() < 4 ? 2.4 : 1;
    const next = this.charge + earlyGain * (damage / 12000 + kills * .0125) * (this.host.has('drive-dynamo' as MutationId) ? 1.3 : 1);
    this.charge = next >= 1 - TIMER_EPSILON ? 1 : next;
    if (before !== this.charge) this.cached = null;
    if (before < 1 && this.charge === 1 && !this.overdriveRoomLimited) this.event(this.definition('overdrive').id, 'overdrive-ready', this.host.player());
  }

  private laneEnd(origin:AbilityPoint,angle:number,length:number):AbilityPoint {
    let lo=0,hi=length;for(let i=0;i<12;i++){const m=(lo+hi)/2,p={x:origin.x+Math.cos(angle)*m,y:origin.y+Math.sin(angle)*m};if(this.host.traverse(origin,p,4)&&this.host.visible(origin,p))lo=m;else hi=m;}
    return{x:origin.x+Math.cos(angle)*lo,y:origin.y+Math.sin(angle)*lo};
  }
  private moveConstruct(d:Deployable,to:AbilityPoint):void {
    if(d.kind==='pylon'){if(this.host.traverse(d,to,d.radius)){d.x=to.x;d.y=to.y;}return;}
    const steps=Math.ceil(d.length/16);for(let i=0;i<=steps;i++){const offset=-d.length/2+d.length*i/steps,dx=-Math.sin(d.angle)*offset,dy=Math.cos(d.angle)*offset;if(!this.host.traverse({x:d.x+dx,y:d.y+dy},{x:to.x+dx,y:to.y+dy},d.thickness/2))return;}
    d.x=to.x;d.y=to.y;
  }
  private relayEmbers(occupants:readonly number[]):void {
    const struck=new Set<number>();let count=0;
    for(const id of occupants){const origin=this.host.targets().find(t=>t.id===id&&t.health>0);if(!origin)continue;
      const target=this.nearby(origin,this.upgraded('ember-relay')?180:120).find(t=>t.id!==id&&!struck.has(t.id)&&!this.host.statuses(t.id).burning);
      if(!target)continue;struck.add(target.id);this.hit(target,12,'burn');this.event('flashfire','impact',target,{radius:24,length:undefined,arcRadians:undefined,targetIds:[target.id],transformation:'ember-relay'});if(++count>=4)break;
    }
  }
  private stepTethers(ms:number):void {
    for(let i=this.tethers.length-1;i>=0;i--){const tether=this.tethers[i],p=this.host.player(),targets=this.host.targets();
      let target=targets.find(t=>t.id===tether.targetId&&t.health>0);
      if(!target){target=targets.filter(t=>t.health>0&&Math.hypot(t.x-p.x,t.y-p.y)<=520&&this.host.visible(p,t)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)||a.id-b.id)[0];if(target){tether.targetId=target.id;this.cached=null;}}
      if(!target||Math.hypot(target.x-p.x,target.y-p.y)>520||!this.host.visible(p,target)){this.tethers.splice(i,1);continue;}
      tether.remaining=countdown(tether.remaining,ms);tether.tick-=ms;
      if(tether.tick<=TIMER_EPSILON){tether.tick+=250;const ids:number[]=[];
        for(const victim of this.host.targets().slice(0,ABILITY_LIMITS.targets))if(victim.health>0&&segmentDistance(victim,p,target)<=14+victim.radius&&this.host.visible(p,victim)){this.hit(victim,12,'shock',120);ids.push(victim.id);}
        this.event('overload','link',p,{entityId:tether.id,targetX:target.x,targetY:target.y,width:28,durationMs:250,targetIds:ids});
      }
      if(!tether.remaining)this.tethers.splice(i,1);
    }
  }

  private nearby(point: AbilityPoint, radius: number): MutationTarget[] {
    return this.host.targets().filter(t => t.health > 0 && Math.hypot(t.x - point.x, t.y - point.y) <= radius + t.radius && this.host.visible(point, t))
      .sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y) || a.id - b.id).slice(0, ABILITY_LIMITS.targets);
  }
  private hit(t: MutationTarget, damage: number, kind?: 'chill' | 'freeze' | 'burn' | 'shock', amount = 1): void {
    // Status is applied before damage so a lethal ability still participates in frozen/burning kill reactions.
    if (kind) this.host.status(t, kind, amount);
    this.host.damage(t, damage);
  }
  private radial(cast: Cast, radius: number, damage: number, kind?: 'chill' | 'burn', launch = 0): number[] {
    const ids: number[] = [];
    for (const t of this.nearby(cast, radius)) {
      if (launch) { const a = Math.atan2(t.y - cast.y, t.x - cast.x); this.host.launch(t, Math.cos(a) * launch, Math.sin(a) * launch); }
      this.hit(t, damage, kind, kind === 'chill' ? 2 : 1); ids.push(t.id);
    }
    return ids;
  }
  private addZone(id: AbilityId, p: AbilityPoint, radius: number, duration: number, damage: number, attached = false, end?: AbilityPoint, width = 0, purpose?: Zone['purpose']): void {
    if (this.zones.length >= ABILITY_LIMITS.zones) { const old = this.zones.shift()!; this.event(old.ability, 'end', old, { entityId: old.id }); }
    const d = ABILITY_CATALOG[id];
    const zone: Zone = { id: ++this.serial, ability: id, element: d.element, shape: end ? 'strip' : 'circle', x: p.x, y: p.y, x2: end?.x ?? p.x, y2: end?.y ?? p.y, width, radius, attached, remainingMs: duration, durationMs: duration, tick: 250, pulses: 0, damage, ...(purpose?{purpose}:{}) };
    this.zones.push(zone);
    this.states[this.zoneSlot(zone)].active = Math.max(this.states[this.zoneSlot(zone)].active, duration);
    this.event(id, 'tick', p, { entityId: zone.id, radius, targetX: zone.x2, targetY: zone.y2, width, durationMs: duration, ...(end ? { length: Math.hypot(end.x - p.x, end.y - p.y) } : id === 'flashfire' ? { length: undefined, arcRadians: undefined } : {}) });
  }
  private targetFor(d: AbilityDefinition, p: AbilityPoint, angle: number): AbilityPoint {
    const range = d.shape.kind === 'dash' ? d.shape.distance : d.range;
    const desired = this.aimPoint ?? { x: p.x + Math.cos(angle) * range, y: p.y + Math.sin(angle) * range };
    const distance = Math.hypot(desired.x - p.x, desired.y - p.y), scale = Math.min(1, d.range / (distance || 1));
    return d.targeting === 'point' ? { x: p.x + (desired.x - p.x) * scale, y: p.y + (desired.y - p.y) * scale }
      : { x: p.x + Math.cos(angle) * range, y: p.y + Math.sin(angle) * range };
  }
  private powerPlacementAvailable(): boolean {
    const p = this.host.player(), rig = this.rig!;
    const revision = this.host.placementRevision?.(), cached = this.placementCache;
    if (cached && cached.rig === rig && cached.x === p.x && cached.y === p.y && cached.revision === revision) return cached.result;
    const result = this.host.traverse(p, p, 0);
    this.placementCache = { rig, x: p.x, y: p.y, revision, result };
    return result;
  }
  private planPlacements(cast: Cast): Placement[] {
    return planPowerPlacements(
      cast.id,
      cast,
      cast.angle,
      cast.target,
      {
        iceRoad: this.host.has('ice-road'),
        twinGlacier: this.host.has('twin-glacier'),
        twinPylon: this.host.has('twin-pylon'),
        napalmTriplet: this.host.has('napalm-triplet'),
      },
      (from, to, radius) => this.host.traverse(from, to, radius),
    );
  }
  private deploy(cast: Cast, p: Placement): void {
    const d = ABILITY_CATALOG[cast.id], wall = d.shape.kind === 'wall' ? d.shape : null;
    if (this.deployables.length >= ABILITY_LIMITS.deployables) this.removeDeployable(this.deployables[0]);
    const reinforced = cast.id === 'bulwark' && this.host.has('reinforced-bulwark' as MutationId);
    const duration = d.durationMs + (reinforced ? 2000 : 0), health = (cast.id === 'glacier' ? 160 : cast.id === 'bulwark' ? 240 : 100) * (reinforced ? 2 : 1);
    const length = wall ? (p.length ?? wall.length) : 0;
    const entity: Deployable = { id: ++this.serial, ability: cast.id, element: d.element, kind: cast.id === 'glacier' ? 'ice-wall' : cast.id === 'bulwark' ? 'barrier' : 'pylon', x: p.x, y: p.y, angle: cast.angle, length, thickness: wall?.thickness ?? 0, radius: cast.id === 'tesla-pylon' ? (p.bodyRadius ?? 18) : 0, remainingMs: duration, durationMs: duration, health, maxHealth: health, tick: 500, assault: 250, linkCooldowns: new Map() };
    this.deployables.push(entity); this.states[d.slot].active = Math.max(this.states[d.slot].active, duration);
    this.event(cast.id, 'tick', p, { entityId: entity.id, durationMs: duration, angle: cast.angle, ...(wall ? { length } : {}) });
  }
  private wallDistance(target: MutationTarget, dx: number, dy: number): number {
    const maximum = 1600; // Beyond the longest authored room dimension; bounded binary search.
    if (this.host.traverse(target, { x: target.x + dx * maximum, y: target.y + dy * maximum }, target.radius)) return maximum;
    let clear = 0, blocked = maximum;
    for (let i = 0; i < 12; i++) {
      const middle = (clear + blocked) / 2;
      if (this.host.traverse(target, { x: target.x + dx * middle, y: target.y + dy * middle }, target.radius)) clear = middle;
      else blocked = middle;
    }
    return clear;
  }
  private resolve(cast: Cast): void {
    const d = ABILITY_CATALOG[cast.id];
    let ids: number[] = [];
    if (d.slot === 'dash') {
      const distance = (d.shape.kind==='dash'?d.shape.distance:150)*(this.host.dashDistanceScale?.(cast)??1);
      this.dash = { x: Math.cos(cast.angle) * distance, y: Math.sin(cast.angle) * distance, angle: cast.angle, remaining: DASH_DURATION_MS, hit: new Set(), start: { x: cast.x, y: cast.y } };
      this.immune = Math.max(this.immune,cast.id==='afterburn'?PYRO_DASH_INVULNERABLE_MS:DASH_INVULNERABLE_MS);
      if (this.host.has('slide-loader' as MutationId)) this.host.reload();
      this.event(cast.id, 'dash-start', cast, { angle: cast.angle, targetX: cast.x + this.dash.x, targetY: cast.y + this.dash.y, durationMs: DASH_DURATION_MS });
    } else switch (cast.id) {
      case 'seismic-slam':
        ids = this.radial(cast, 230, 90, undefined, 700);
        if(this.host.has('fault-line')) {const end=this.laneEnd(cast,cast.angle,320);this.addZone(cast.id,cast,0,this.upgraded('fault-line')?4500:3000,8,false,end,70,'fissure');}

        if (this.host.has('afterquake' as MutationId) && this.afterquakes.length < 4) { this.afterquakes.push({ ...cast, delay: 450 }); this.event(cast.id, 'cast', cast, { durationMs: 450 }); }
        break;
      case 'cryo-nova': {
        const radius = cast.radius ?? 210;
        for (const t of this.nearby(cast, radius)) { const chilled = this.host.statuses(t.id).chilled; this.host.status(t, 'chill', 2); if (chilled) this.host.status(t, 'freeze', 1500); this.hit(t, 30); ids.push(t.id); }
        this.event(cast.id, 'impact', cast, { radius, targetIds: ids }); return;
      }
      case 'flashfire': {
        for (const target of this.nearby(cast, 300)) {
          const angle = Math.atan2(target.y - cast.y, target.x - cast.x);
          const offset = angle - cast.angle;
          if (Math.abs(Math.atan2(Math.sin(offset), Math.cos(offset))) > 1.22 / 2) continue;
          if (this.host.statuses(target.id).burning) {
            this.host.consumeBurn(target.id);
            this.hit(target, 95, 'shock', 600);
            this.event(cast.id, 'burst', target, { radius: 42, length: undefined, arcRadians: undefined, targetIds: [target.id] });
          } else {
            this.host.launch(target, Math.cos(angle) * 290, Math.sin(angle) * 290);
            this.hit(target, 18, 'shock', 300);
            ids.push(target.id);
          }
        }
        if (cast.ground) {
          this.addZone(cast.id, cast.ground, 120, 2500, 4);
          this.event(cast.id, 'impact', cast, { targetX: cast.ground.x, targetY: cast.ground.y, radius: 120, length: undefined, arcRadians: undefined, durationMs: 2500 });
        }
        break;
      }
      case 'overload':
        if(this.host.has('live-wire')) {
          const cursor=this.aimPoint??{x:cast.x+Math.cos(cast.angle)*520,y:cast.y+Math.sin(cast.angle)*520};
          const target=this.nearby(cast,520).sort((a,b)=>Math.hypot(a.x-cursor.x,a.y-cursor.y)-Math.hypot(b.x-cursor.x,b.y-cursor.y)||a.id-b.id)[0];
          if(target){if(this.tethers.length>=4)this.tethers.shift();this.tethers.push({id:++this.serial,targetId:target.id,remaining:this.upgraded('live-wire')?6000:4000,tick:250});ids=[target.id];this.event('overload','link',cast,{targetX:target.x,targetY:target.y,targetIds:ids,width:28,durationMs:250});}
        } else ids = this.chain(cast, 60, this.host.has('forked-overload') ? 8 : 6);
        break;
      case 'bulwark': case 'glacier': case 'tesla-pylon': {
        for (const p of cast.placements ?? this.planPlacements(cast)) {
          if(cast.id==='glacier'&&this.host.has('ice-road')){
            const start = p.start ?? {x:p.x-Math.cos(cast.angle)*140,y:p.y-Math.sin(cast.angle)*140};
            const end = p.end ?? {x:p.x+Math.cos(cast.angle)*140,y:p.y+Math.sin(cast.angle)*140};
            this.addZone('frost-trail',start,0,this.upgraded('ice-road')?8000:5000,0,false,end,100,'ice-road');
            continue;
          }
          this.deploy(cast, p);
          this.event(cast.id, 'impact', cast, { angle: cast.angle, targetX: p.x, targetY: p.y, ...(p.radius === undefined ? {} : { radius: p.radius }), ...(p.length === undefined ? {} : { length: p.length }), durationMs: d.durationMs });
        }
        return;
      }
      case 'napalm-charge': {
        for (const p of cast.placements ?? this.planPlacements(cast)) {
          this.addZone(cast.id, p, p.radius ?? 120, d.durationMs, 6.5);
          this.event(cast.id, 'impact', cast, { targetX: p.x, targetY: p.y, radius: p.radius ?? 120, durationMs: d.durationMs });
        }
        return;
      }
      case 'railbreaker': {
        const end = { x: cast.x + Math.cos(cast.angle) * 900, y: cast.y + Math.sin(cast.angle) * 900 };
        for (const t of this.host.targets().slice(0, ABILITY_LIMITS.targets)) {
          if (segmentDistance(t, cast, end) > 22 + t.radius || !this.host.visible(cast, t)) continue;
          const px = -Math.sin(cast.angle), py = Math.cos(cast.angle), positive = this.wallDistance(t, px, py), negative = this.wallDistance(t, -px, -py);
          const side = Math.abs(positive - negative) < .5 ? ((t.x - cast.x) * px + (t.y - cast.y) * py < 0 ? -1 : 1) : positive < negative ? 1 : -1;
          this.host.launch(t, px * 4800 * side, py * 4800 * side); this.hit(t, 420); ids.push(t.id);
        }
        this.event(cast.id, 'link', cast, { angle: cast.angle, targetX: end.x, targetY: end.y, targetIds: ids }); break;
      }
      case 'whiteout': this.addZone(cast.id, cast, 300, 8000, 4, true); break;
      case 'meltdown': this.addZone(cast.id, cast, 130, this.host.has('meltdown-core')?2000:8000, 4, true, undefined, 0, this.host.has('meltdown-core')?'core':undefined); break;
      case 'overclock': this.states.overdrive.active = 6000; break;
    }
    this.event(cast.id, 'impact', cast, { angle: cast.angle, targetX: cast.target.x, targetY: cast.target.y, targetIds: ids, durationMs: cast.id==='meltdown'&&this.host.has('meltdown-core')?2000:d.durationMs });
  }
  private chain(cast: Cast, damage: number, cap: number): number[] {
    const targets = this.nearby(cast, 520), aim = { x: cast.x + Math.cos(cast.angle) * 520, y: cast.y + Math.sin(cast.angle) * 520 };
    // Aim selects the closest target to the cursor, or the forward ray endpoint when using keyboard aim.
    const cursor = this.aimPoint ?? aim;
    targets.sort((a, b) => Math.hypot(a.x - cursor.x, a.y - cursor.y) - Math.hypot(b.x - cursor.x, b.y - cursor.y) || a.id - b.id);
    const ids: number[] = []; let origin: AbilityPoint = cast, target = targets[0];
    let extra=0;
    while (target && ids.length < cap+extra) {
      const n = damage * .85 ** ids.length;
      const before = this.host.statuses(target.id);
      ids.push(target.id);
      const candidates=this.nearby(target,this.host.chainThrough?.(target,target)?320:200).filter(t=>!ids.includes(t.id));
      const link=candidates.find(t=>this.host.chainThrough?.(target,t));
      if(link)extra=2;
      const next=link??candidates.find(t=>Math.hypot(t.x-target.x,t.y-target.y)<=200);
      if (next && ids.length < cap+extra) this.host.arc(target, [next]);
      this.hit(target, n, 'shock', before.chilled ? 550 : 350);
      this.event(cast.id, 'link', origin, { targetX: target.x, targetY: target.y, targetIds: [target.id] });
      origin = target; target = next!;
    }
    return ids;
  }
  private stepDash(ms: number): void {
    if (!this.dash || !this.rig) return;
    const dash = this.dash, before = { ...this.host.player() }, step = Math.min(ms, dash.remaining);
    const blocked = this.host.movePlayer(dash.x * step / DASH_DURATION_MS, dash.y * step / DASH_DURATION_MS);
    const p = this.host.player(), id = this.definition('dash').id;
    if (id === 'ram') for (const t of this.host.targets().slice(0, ABILITY_LIMITS.targets)) {
      if (dash.hit.has(t.id) || segmentDistance(t, before, p) > 22 + t.radius || !this.host.visible(p, t)) continue;
      dash.hit.add(t.id); const side = (t.x - p.x) * -Math.sin(dash.angle) + (t.y - p.y) * Math.cos(dash.angle) < 0 ? -1 : 1;
      const dx = -Math.sin(dash.angle) * side, dy = Math.cos(dash.angle) * side;
      const shove = { x: t.x + dx * 90, y: t.y + dy * 90 };
      const crush = this.deployables.some(wall => wall.kind === 'barrier' && wall.health > 0 && this.touches(wall, t, shove, t.radius));
      if (!crush) this.host.launch(t, dx * 350, dy * 350);
      this.hit(t, crush ? 68 : 18, 'shock', crush ? 450 : 180);
      if (crush) this.event(id, 'burst', t, { radius: 32, targetIds: [t.id] });
    }
    dash.remaining = countdown(dash.remaining, step);
    if (dash.remaining <= 0 || blocked) {
      this.dash = null;
      if (id === 'frost-trail' || id === 'afterburn') this.addZone(id, dash.start, 0, 2500, 0, false, p, 44);
      if (id === 'static-step') {
        let origin: AbilityPoint = p;
        const struck = new Set<number>();
        for (let hop = 0; hop < 3; hop++) {
          const target = this.nearby(origin, 160).find(enemy => !struck.has(enemy.id));
          if (!target) break;
          struck.add(target.id);
          this.host.status(target, 'shock', 750);
          this.event(id, 'link', origin, { targetX: target.x, targetY: target.y, targetIds: [target.id] });
          origin = target;
        }
      }
      this.event(id, 'dash-end', dash.start, { targetX: p.x, targetY: p.y, angle: dash.angle, targetIds: [...dash.hit] });
    }
  }
  private stepZones(ms: number, existingThrough: number): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zone = this.zones[i];
      if (zone.id > existingThrough) continue; // A dash trail begins at this step’s arrival, not its start.
      const live = Math.min(ms, zone.remainingMs);
      if (zone.attached) { const p = this.host.player(); zone.x = p.x; zone.y = p.y; }
      zone.tick -= live; zone.remainingMs = countdown(zone.remainingMs, ms);
      if (zone.tick <= TIMER_EPSILON) {
        zone.tick += 250; zone.pulses++;
        const ids: number[] = [];
        for (const t of this.host.targets().slice(0, ABILITY_LIMITS.targets)) {
          const inside = zone.shape === 'circle' ? Math.hypot(t.x - zone.x, t.y - zone.y) <= zone.radius + t.radius : segmentDistance(t, zone, { x: zone.x2, y: zone.y2 }) <= zone.width / 2 + t.radius;
          const origin = zone.shape === 'strip' ? this.closestOnStrip(t, zone) : zone;
          if (!inside || !this.host.visible(origin, t)) continue;
          if(zone.purpose==='fissure') {if(zone.pulses%2===0){this.host.status(t,'shock',200);this.host.damage(t,zone.damage);}ids.push(t.id);continue;}
          if (zone.ability === 'frost-trail' || zone.ability === 'whiteout') this.host.status(t, 'chill', 1); else this.host.status(t, 'burn', 1);
          if (zone.ability === 'afterburn') this.host.impede(t);
          if (zone.ability === 'whiteout' && zone.pulses % 8 === 0) this.host.status(t, 'freeze', 1000);
          if (zone.damage) this.host.damage(t, zone.damage);
          ids.push(t.id);
        }
        if(zone.purpose==='fissure'&&zone.pulses%2===0){for(const f of [.125,.5,.875])this.event('seismic-slam','burst',{x:zone.x+(zone.x2-zone.x)*f,y:zone.y+(zone.y2-zone.y)*f},{radius:35,targetIds:[]});}
        if(zone.element==='pyro'&&zone.pulses%2===0&&this.host.has('ember-relay'))this.relayEmbers(ids);
        this.event(zone.ability, 'tick', zone, { entityId: zone.id, radius: zone.radius, targetIds: ids, targetX: zone.x2, targetY: zone.y2, width: zone.width, ...(zone.shape === 'strip' ? { length: Math.hypot(zone.x2-zone.x,zone.y2-zone.y) } : zone.ability === 'flashfire' ? { length: undefined, arcRadians: undefined } : {}) });
      }
      if (zone.remainingMs <= 0) { this.zones.splice(i, 1); if(zone.purpose==='core'){this.immune=Math.max(this.immune,600);const ids=this.radial({id:'meltdown',x:zone.x,y:zone.y,angle:0,target:zone,remaining:0},260,this.upgraded('meltdown-core')?320:240,'burn');this.event('meltdown','burst',zone,{radius:260,targetIds:ids});} this.event(zone.ability, 'end', zone, { entityId: zone.id }); }
    }
  }
  private closestOnStrip(t: AbilityPoint, zone: Zone): AbilityPoint {
    const dx = zone.x2 - zone.x, dy = zone.y2 - zone.y, f = Math.max(0, Math.min(1, ((t.x - zone.x) * dx + (t.y - zone.y) * dy) / (dx * dx + dy * dy || 1)));
    return { x: zone.x + f * dx, y: zone.y + f * dy };
  }
  private stepDeployables(ms: number, hostileScale: number): void {
    if (!this.deployables.length) return;
    const targets = this.host.targets(), p = this.host.player();
    this.currentTargetIds.clear();
    for (let i = 0; i < Math.min(targets.length, ABILITY_LIMITS.targets); i++) if (targets[i].health > 0) this.currentTargetIds.add(targets[i].id);
    for (let entityIndex = this.deployables.length - 1; entityIndex >= 0; entityIndex--) {
      const d = this.deployables[entityIndex];
      if(d.kind==='barrier'&&this.host.has('siege-plow')) this.moveConstruct(d,{x:d.x+Math.cos(d.angle)*(this.upgraded('siege-plow')?120:90)*ms/1000,y:d.y+Math.sin(d.angle)*(this.upgraded('siege-plow')?120:90)*ms/1000});
      const priorX=d.x,priorY=d.y;
      if(d.kind==='pylon'&&this.host.has('pilgrim-pylon')){
        const goal={x:p.x-Math.cos(p.angle)*100,y:p.y-Math.sin(p.angle)*100},distance=Math.hypot(goal.x-d.x,goal.y-d.y),f=Math.min(1,(this.upgraded('pilgrim-pylon')?260:180)*ms/1000/(distance||1));
        this.moveConstruct(d,{x:d.x+(goal.x-d.x)*f,y:d.y+(goal.y-d.y)*f});
      }

      const live = Math.min(ms, d.remainingMs); d.remainingMs = countdown(d.remainingMs, ms); d.tick -= live; d.assault -= live * hostileScale;
      if (d.assault <= TIMER_EPSILON) {
        d.assault += 250;
        for (const t of this.host.targets().slice(0, ABILITY_LIMITS.targets)) if (!this.host.statuses(t.id).frozen && !this.host.statuses(t.id).shocked && this.touches(d, t, t, t.radius + 20) && this.host.visible(d, t)) d.health -= 20;
      }
      if(d.kind==='barrier'&&this.host.has('siege-plow')&&d.tick<=TIMER_EPSILON){d.tick+=500;for(const t of this.nearby(d,d.length/2+50))if(this.touches(d,t,t,t.radius+20)){this.host.launch(t,Math.cos(d.angle)*420,Math.sin(d.angle)*420);this.event('bulwark','impact',d,{entityId:d.id,targetIds:[t.id],angle:d.angle,transformation:'siege-plow'});}}
      if (d.kind === 'pylon' && d.health > 0) {
        const pulse = d.tick <= TIMER_EPSILON;
        if (pulse) {
          d.tick += 500;
          for (const t of this.nearby(d, 220).slice(0, 1)) { this.host.arc({ id: 0, x: d.x, y: d.y, radius: 0, health: 1 }, [t]); this.hit(t, 26, 'shock', 120); this.event(d.ability, 'link', d, { entityId: d.id, targetX: t.x, targetY: t.y, targetIds: [t.id] }); }
        }
        for (const [id, remaining] of d.linkCooldowns) {
          const next = countdown(remaining, live);
          if (!next || !this.currentTargetIds.has(id)) d.linkCooldowns.delete(id);
          else d.linkCooldowns.set(id, next);
        }
        if (this.linkActive(d, p)) {
          const ids: number[] = [];
          for (let i = 0; i < Math.min(targets.length, ABILITY_LIMITS.targets); i++) {
            const t = targets[i];
            if (t.health <= 0 || d.linkCooldowns.has(t.id) || !this.host.visible(d, t)) continue;
            const previous = this.previousTargets.get(t.id) ?? t;
            // A previously disconnected rope cannot sweep across the room on reconnection.
            const fromMarine = this.hasPreviousMarine && this.linkActive(d, this.previousMarine) ? this.previousMarine : p;
            if (!sweptLinkContact(previous, t, d, fromMarine, p, 14)) continue;
            d.linkCooldowns.set(t.id, 500); this.hit(t, 12, 'shock', 120); ids.push(t.id);
          }
          if (ids.length || pulse) this.event(d.ability, 'link', d, { entityId: d.id, targetX: p.x, targetY: p.y, width: 28, targetIds: ids, transformation: ids.length&&(d.x!==priorX||d.y!==priorY)?'pilgrim-pylon':undefined });
        }
        if (pulse) this.event(d.ability, 'tick', d, { entityId: d.id });
      }
      if (d.health <= 0 || d.remainingMs <= 0) this.removeDeployable(d);
    }
  }
  private hasPylon(): boolean { for (const d of this.deployables) if (d.kind === 'pylon') return true; return false; }
  private linkActive(d: Deployable, p: AbilityPoint): boolean {
    return d.kind === 'pylon' && d.health > 0 && Math.hypot(p.x - d.x, p.y - d.y) <= 280 && this.host.visible(p, d);
  }
  recoverDashCharge(){
    const cooldowns=this.states.dash.cooldowns;
    if(cooldowns.length<this.maxCharges('dash'))return false;
    cooldowns.splice(cooldowns.indexOf(Math.min(...cooldowns)),1);
    this.event(this.definition('dash').id,'ready',this.host.player());
    return true;
  }

  /** Reuse bounded motion records; no target object or internal cooldown map escapes in snapshots. */
  private rememberLinkMotion(): void {
    if (!this.hasPylon()) {
      this.previousTargets.clear(); this.hasPreviousMarine = false; return;
    }
    const targets = this.host.targets();
    this.currentTargetIds.clear();
    for (let i = 0; i < Math.min(targets.length, ABILITY_LIMITS.targets); i++) {
      const t = targets[i]; if (t.health <= 0) continue;
      this.currentTargetIds.add(t.id);
      const record = this.previousTargets.get(t.id);
      if (record) { record.x = t.x; record.y = t.y; }
      else this.previousTargets.set(t.id, { x: t.x, y: t.y });
    }
    for (const id of this.previousTargets.keys()) if (!this.currentTargetIds.has(id)) this.previousTargets.delete(id);
    const p = this.host.player(); this.previousMarine.x = p.x; this.previousMarine.y = p.y; this.hasPreviousMarine = true;
  }
  private touches(d: Deployable, from: AbilityPoint, to: AbilityPoint, radius: number): boolean { return deployableContact(d, from, to, radius) !== null; }
  /** Hostile movement only: the marine and friendly projectiles never collide with rig walls. */
  blocksMovement(from: AbilityPoint, to: AbilityPoint, radius: number): boolean {
    return this.deployables.some(d => {
      if (d.kind === 'pylon' || d.health <= 0) return false;
      if (this.touches(d, from, from, radius)) return wallClearance(d, to) <= wallClearance(d, from) + 1e-6;
      return this.touches(d, from, to, radius);
    });
  }
  /** Intercept a hostile swept projectile and damage its first blocking wall. */
  interceptProjectile(from: AbilityPoint, to: AbilityPoint, radius: number, damage: number): boolean {
    let wall: Deployable | undefined, first = Infinity;
    for (const d of this.deployables) { if (d.kind === 'pylon' || d.health <= 0) continue; const entry = deployableContact(d, from, to, radius); if (entry !== null && entry < first) { first = entry; wall = d; } }
    if (!wall) return false;
    wall.health -= Number.isFinite(damage) ? Math.max(0, damage) : 0; this.cached = null;
    if (wall.health <= 0) this.removeDeployable(wall);
    return true;
  }
  private removeDeployable(d: Deployable, deliberate = false): void {
    const i = this.deployables.indexOf(d); if (i < 0) return;
    this.deployables.splice(i, 1); this.cached = null;
    const slot = ABILITY_CATALOG[d.ability].slot;
    this.states[slot].active = Math.max(0, ...this.deployables.filter(x => ABILITY_CATALOG[x.ability].slot === slot).map(x => x.remainingMs), ...this.zones.filter(x => this.zoneSlot(x) === slot).map(x => x.remainingMs));
    if (d.kind === 'ice-wall') {
      const ids = this.radial({ id: d.ability, x: d.x, y: d.y, angle: d.angle, target: d, remaining: 0 }, 150, deliberate ? 100 : 45, 'chill');
      this.event(d.ability, 'burst', d, { entityId: d.id, radius: 150, targetIds: ids, deliberate });
    }
    this.event(d.ability, 'end', d, { entityId: d.id });
  }
  /** Bounded kill payoffs run before MutationRuntime clears the victim's shared statuses. */
  onKill(target: MutationTarget, wasFrozen = this.host.statuses(target.id).frozen): void {
    if (this.rig && this.host.has('tactical-salvage' as MutationId)) {
      this.cached = null;
      const state = this.states.tactical; for (let i = state.cooldowns.length - 1; i >= 0; i--) { state.cooldowns[i] = Math.max(0, state.cooldowns[i] - 350); if (!state.cooldowns[i]) { state.cooldowns.splice(i, 1); this.event(this.definition('tactical').id, 'ready', this.host.player()); } }
    }
    if(wasFrozen&&this.host.has('shard-harvest')&&!this.shardDepth){
      this.shardDepth++;
      try{const ids:number[]=[];for(const victim of this.nearby(target,220).filter(t=>t.id!==target.id).slice(0,this.upgraded('shard-harvest')?5:3)){this.hit(victim,35,'chill');ids.push(victim.id);}this.event('cryo-nova','burst',target,{radius:220,targetIds:ids,transformation:ids.length?'shard-harvest':undefined});}finally{this.shardDepth--;}
    }
    if (this.killDepth >= 3) return;
    const p = this.host.player(), whiteout = this.active('whiteout') && wasFrozen && Math.hypot(target.x - p.x, target.y - p.y) <= 300 && this.host.visible(p, target);
    const meltdown = this.active('meltdown');
    if (!whiteout && !meltdown) return;
    this.killDepth++;
    try { const id = whiteout ? 'whiteout' : 'meltdown', ids = this.radial({ id, x: target.x, y: target.y, angle: 0, target, remaining: 0 }, whiteout ? 100 : 85, whiteout ? 40 : 20, meltdown ? 'burn' : 'chill'); this.event(id, 'burst', target, { radius: whiteout ? 100 : 85, targetIds: ids }); }
    finally { this.killDepth--; }
    this.cached = null;
  }
  /** Advance all friendly timers at normal speed. */
  update(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0 || !this.rig) return;
    let remaining = Math.min(ms, 100);
    // Resolve wind-ups and dash arrivals at their exact simulation boundary, then
    // carry the rest of this call into newly created entities and delayed effects.
    while (remaining > TIMER_EPSILON) {
      let step = remaining;
      for (const cast of this.casts) if (cast.remaining > TIMER_EPSILON) step = Math.min(step, cast.remaining);
      for (const quake of this.afterquakes) if (quake.delay > TIMER_EPSILON) step = Math.min(step, quake.delay);
      if (this.dash) step = Math.min(step, this.dash.remaining);
      if (this.overclocked) step = Math.min(step, this.states.overdrive.active);
      for(const tether of this.tethers)step=Math.min(step,tether.tick,tether.remaining);
      for (const zone of this.zones) step = Math.min(step, zone.tick, zone.remainingMs);
      for (const entity of this.deployables) step = Math.min(step, entity.remainingMs, entity.assault / this.hostileTimeScale, entity.kind === 'pylon'||entity.kind==='barrier'&&this.host.has('siege-plow') ? entity.tick : remaining);
      this.advanceStep(step);
      remaining = countdown(remaining, step);
    }
  }
  private advanceStep(ms: number): void {
    this.host.advance?.(ms);
    if (!this.immune && !this.dash && !this.casts.length && !this.zones.length && !this.deployables.length && !this.afterquakes.length && !this.tethers.length && ABILITY_SLOTS.every(slot => !this.states[slot].cooldowns.length && !this.states[slot].active)) return;
    const hostileScale = this.hostileDelta(ms) / ms;
    this.placementCache = null;
    this.cached = null;
    this.immune = countdown(this.immune, ms);
    for (const slot of ABILITY_SLOTS) {
      const state = this.states[slot];
      for (let i = state.cooldowns.length - 1; i >= 0; i--) {
        state.cooldowns[i] = countdown(state.cooldowns[i], ms);
        if (state.cooldowns[i] <= 0) { state.cooldowns.splice(i, 1); this.event(this.definition(slot).id, 'ready', this.host.player()); }
      }
      state.cast = countdown(state.cast, ms);
    }
    const existingThrough = this.serial;
    this.stepDash(ms);
    this.stepZones(ms, existingThrough);
    this.stepDeployables(ms, hostileScale);
    this.stepTethers(ms);
    // Final zone pulses (and synchronous kill reactions) still belong to the buff.
    for (const slot of ABILITY_SLOTS) {
      const state = this.states[slot], wasActive = state.active > 0;
      state.active = countdown(state.active, ms);
      if (wasActive && !state.active && this.definition(slot).id === 'overclock') this.event('overclock', 'end', this.host.player());
    }
    for (let i = this.afterquakes.length - 1; i >= 0; i--) { const cast = this.afterquakes[i]; cast.delay = countdown(cast.delay, ms); if (cast.delay <= 0) { this.afterquakes.splice(i, 1); const ids = this.radial(cast, 230, 35, undefined, 350); this.event(cast.id, 'impact', cast, { targetIds: ids }); } }
    for (let i = this.casts.length - 1; i >= 0; i--) {
      const cast = this.casts[i]; cast.remaining = countdown(cast.remaining, ms);
      if (cast.remaining <= 0) { this.casts.splice(i, 1); this.resolve(cast); }
    }
    // Derive lingering slot time after every entity has advanced (including twin constructs).
    for (const slot of ABILITY_SLOTS) {
      if (this.definition(slot).id === 'overclock') continue;
      let active = 0;
      for (const zone of this.zones) if (this.zoneSlot(zone) === slot) active = Math.max(active, zone.remainingMs);
      for (const entity of this.deployables) if (ABILITY_CATALOG[entity.ability].slot === slot) active = Math.max(active, entity.remainingMs);
      if(slot==='tactical')for(const tether of this.tethers)active=Math.max(active,tether.remaining);
      this.states[slot].active = active;
    }
    this.rememberLinkMotion();
    this.cached = null; // Discard any intermediate snapshot retained by a synchronous subscriber.
  }

  /** Stable immutable presentation snapshot until simulation state changes. */
  get snapshot(): AbilitiesSnapshot {
    const p = this.host.player();
    const enabled = this.host.enabled?.() !== false && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.angle);
    const roomLimited = this.overdriveRoomLimited;
    const shatterReady = this.deployables.some(entity => entity.kind === 'ice-wall');
    const powerReady = !!this.rig && enabled && !this.casts.length && !this.dash && (shatterReady || this.states.power.cooldowns.length < this.maxCharges('power') && this.powerPlacementAvailable());
    if (this.cached && this.cachedEnabled === enabled && !!this.cached.overdrive.roomLimited === roomLimited && (!this.hasPylon() || (this.cachedLinkX === p.x && this.cachedLinkY === p.y)) && (!this.rig || (this.cached.slots?.dash.maxCharges === this.maxCharges('dash') && this.cached.slots?.power.ready === powerReady))) return this.cached;
    this.cachedEnabled = enabled;
    this.cachedLinkX = p.x; this.cachedLinkY = p.y;
    const slots = this.rig ? Object.fromEntries(ABILITY_SLOTS.map(slot => {
      const d = this.definition(slot), state = this.states[slot], charges = slot === 'overdrive' ? +(this.charge >= 1) : Math.max(0, this.maxCharges(slot) - state.cooldowns.length);
      return [slot, Object.freeze({ slot, id: d.id, ready: enabled && !this.casts.length && !this.dash && (charges > 0 || slot === 'power' && shatterReady) && (slot !== 'overdrive' || (!state.active && !roomLimited)) && (slot !== 'power' || powerReady), charges, maxCharges: this.maxCharges(slot), cooldownRemainingMs: state.cooldowns.length ? Math.min(...state.cooldowns) : 0, cooldownMs: d.cooldownMs, castRemainingMs: state.cast, activeRemainingMs: state.active, activeMs: Math.max(d.id==='meltdown'&&this.host.has('meltdown-core')?2000:d.id==='overload'&&this.host.has('live-wire')?(this.upgraded('live-wire')?6000:4000):d.durationMs, ...this.deployables.filter(e => ABILITY_CATALOG[e.ability].slot === slot).map(e => e.durationMs), ...this.zones.filter(e => this.zoneSlot(e) === slot).map(e => e.durationMs)) })];
    })) as AbilitiesSnapshot['slots'] : null;
    return this.cached = Object.freeze({ rig: this.rig, slots: slots && Object.freeze(slots), overdrive: Object.freeze({ charge: this.charge, ready: this.charge >= 1 && !roomLimited, active: this.states.overdrive.active > 0, activeRemainingMs: this.states.overdrive.active, ...(roomLimited ? {roomLimited: true} : {}) }), invulnerable: this.invulnerable, dashing: this.dashing, hostileTimeScale: this.hostileTimeScale,
      deployables: Object.freeze(this.deployables.map(d => { const { tick, assault, linkCooldowns, ...entity } = d; return Object.freeze(entity); })),
      zones: Object.freeze(this.zones.map(z => { const { tick, pulses, damage, purpose, ...zone } = z; return Object.freeze(zone); })),
      links: Object.freeze([...this.deployables.filter(d => this.linkActive(d, p)).map(d => Object.freeze({ id: d.id, ability: 'tesla-pylon' as const, element: 'arc' as const, x: d.x, y: d.y, targetX: p.x, targetY: p.y, width: 28 })), ...this.tethers.flatMap(tether=>{const target=this.host.targets().find(t=>t.id===tether.targetId&&t.health>0);return target&&Math.hypot(target.x-p.x,target.y-p.y)<=520&&this.host.visible(p,target)?[Object.freeze({id:tether.id,ability:'overload' as const,element:'arc' as const,x:p.x,y:p.y,targetX:target.x,targetY:target.y,width:28})]:[];})]) });
  }
}
