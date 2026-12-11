import type { StationReceipt } from './GunneryRuntime';
import type { MutationTarget, MutationRuntime } from '../MutationRuntime';
import type { BoonEffect } from '../ElementalRuntime';
import type { StationCardId, StationId } from '../stations';
import type { Point } from '../types';

type Segment = { from: Point; to: Point };
export type StationEvent = Readonly<{ now: number } & (
  | { kind: 'power-expired'; actor: number; at: Point }
  | { kind: 'dash-relay'; at: Point; action: string }
  | { kind: 'dash-start' | 'power-placed' | 'post-expired'; at: Point }
  | ({ kind: 'dash-path' | 'dash-land' | 'foot-path' } & Segment)
  | { kind: 'launch'; actor: number; at: Point; direction: Point; speed: number; redirected: boolean; action: string; producer?: string }
  | { kind: 'launch-end'; actor: number; action: string }
  | ({ kind: 'launch-path'; actor: number; action: string; anchor?: Point; producer?: string } & Segment)
  | { kind: 'status'; actor: number; status: 'chill' | 'freeze' | 'burn' | 'shock' | 'slow'; producer?: string; amount: number }
  | { kind: 'direct-hit'; actor: number; origin: Point; from: Point; at: Point; root: object; damage: number; lethal: boolean }
  | { kind: 'kill'; actor: number; at: Point }
)>;
export type StationInput = StationEvent extends infer E ? E extends StationEvent ? Omit<E, 'now'> : never : never;

export type StationSite = Readonly<{
  serial: number;
  at: Readonly<Point>;
  until: number;
  landing?: Readonly<Point>;
}>;

export interface StationHandler {
  site(): StationSite | undefined;
  reset(): void;
  accept(event: StationEvent, host: StationHost): void;
  advance(now: number, host: StationHost): void;
}

export interface StationHost {
  owns(card: StationCardId): boolean;
  site(station: Exclude<StationId,'gunnery'>): StationSite | undefined;
  mark(now: number): number | undefined;
  targets(): readonly MutationTarget[];
  visible(from: Point, to: Point): boolean;
  statuses(id: number): ReturnType<MutationRuntime['statuses']>;
  cryoWitness(id: number, horizon?: number): boolean;
  /** Read-only: where a body is heading, `ms` from now. Cues only; nothing settles against it. */
  position(target: MutationTarget, ms: number): MutationTarget;
  canDeckStagger(target: MutationTarget, duration: number): boolean;
  deckStagger(target: MutationTarget, duration: number): boolean;
  deckFreeze(target: MutationTarget, duration: number): boolean;
  deckPaid(card: 'return-pad'|'cold-crossing', at: Point, outcome: string, recipients: readonly number[], frozen: number): void;
  strike(card: StationCardId, target: MutationTarget, damage: number): {damage: number; died: boolean};
  stagger(target: MutationTarget, duration: number): boolean;
  launch(target: MutationTarget, velocity: Point): boolean;
  effect(kind: BoonEffect, from: Point, to?: Point, radius?: number, durationMs?: number): void;
  settled(receipt: StationReceipt): void;
}
