/**
 * Scalable numbers for boons and abilities — the single source for both the simulation and the cards.
 *
 * Every live boon lists the numbers a player would care about. A stat with `scales: true` is multiplied
 * by the boon's potency (rarity multiplier plus Overclock bonus, see divisions.ts); the rest stay fixed.
 *
 * Rules for choosing what scales:
 *  - scale damage, healing/armour amounts, effect durations and *bonus* percentages;
 *  - for a multiplier such as "×1.4 damage" store the bonus part (40, unit `pct`) and apply `1 + value/100`;
 *  - never scale cooldowns, target caps, chain depth, pool/mine counts or radii that protect the frame budget.
 *
 * The runtime reads values through `statValue(id, key, potency)`; cards read `statLines(stats, potency)`.
 * Ability numbers live next to the abilities in `../abilities/abilityStats.ts` and use the same format.
 */
import { potency } from './divisions';
import type { BuildState, MutationId } from './types';

export type StatUnit = 'dmg' | 'ms' | 'pct' | 'units' | 'units/s' | 'armor' | 'health' | 'x' | 'count';
export type StatDef = Readonly<{
  /** Stable lookup key used by the runtime, e.g. `direct`, `area`, `duration`. */
  key: string;
  /** Card label, lower case: "shatter damage". */
  label: string;
  base: number;
  unit: StatUnit;
  /** Multiplied by potency. Omit for fixed facts shown for context. */
  scales?: true;
  /** Upper bound after scaling, for values that must stay sane (slow %, per-room caps). */
  max?: number;
}>;

// Ability stat tables can initialize before this module through divisions.
export function stat(key: string, label: string, base: number, unit: StatUnit, scales = true, max?: number): StatDef {
  return Object.freeze({ key, label, base, unit, ...(scales ? { scales: true as const } : {}), ...(max === undefined ? {} : { max }) });
}

/**
 * One entry per live boon (see BOON_META in divisions.ts).
 */
export const BOON_STATS: Readonly<Partial<Record<MutationId, readonly StatDef[]>>> = Object.freeze({
  'breacher': [stat('cap', 'damage cap', 42, 'dmg'), stat('ratio', 'impact damage rate', 14, 'pct'), stat('stagger', 'stagger duration', 350, 'ms'), stat('range', 'range', 144, 'units', false), stat('shotgun', 'launch force', 240, 'units', false), stat('shove', 'shove force', 185, 'units', false)],
  'chain-reaction': [stat('cap', 'damage cap', 24, 'dmg'), stat('ratio', 'impact damage rate', 8, 'pct'), stat('depth', 'chain depth', 3, 'count', false), stat('forceCap', 'impact force cap', 270, 'units', false), stat('transfer', 'force transferred', 55, 'pct', false)],
  'seismic-impact': [stat('area', 'area damage', 28, 'dmg'), stat('radius', 'radius', 110, 'units', false), stat('targets', 'target cap', 4, 'count', false)],
  'bull-rush': [stat('bonus', 'shot damage', 40, 'pct'), stat('window', 'shot window', 2500, 'ms', false)],
  'ricochet-rounds': [stat('direct', 'direct damage', 20, 'dmg'), stat('cooldown', 'cooldown', 700, 'ms', false), stat('radius', 'radius', 220, 'units', false), stat('targets', 'target cap', 1, 'count', false)],
  'implosion-grenade': [stat('radius', 'radius', 180, 'units', false), stat('bonus', 'blast radius', 25, 'pct', false), stat('kills', 'kills per refund', 3, 'count', false), stat('refunds', 'grenade refund cap', 2, 'count', false)],
  'cryogenic': [stat('duration', 'chill duration', 2500, 'ms'), stat('freeze', 'freeze duration', 1000, 'ms'), stat('stacks', 'hits to freeze', 3, 'count', false), stat('slow', 'slow per stack', 15, 'pct', false), stat('cooldown', 'refreeze delay', 2000, 'ms', false)],
  'shattershot': [stat('direct', 'direct damage', 46, 'dmg'), stat('area', 'area damage', 36, 'dmg'), stat('radius', 'radius', 80, 'units', false), stat('targets', 'target cap', 6, 'count', false)],
  'ice-lance': [stat('direct', 'direct damage', 22, 'dmg'), stat('duration', 'duration', 2500, 'ms'), stat('cooldown', 'cooldown', 800, 'ms', false), stat('length', 'length', 180, 'units', false), stat('width', 'width', 28, 'units', false), stat('targets', 'target cap', 2, 'count', false)],
  'glacial-wake': [stat('duration', 'duration', 3000, 'ms'), stat('slow', 'movement slow', 40, 'pct', true, 79), stat('radius', 'radius', 85, 'units', false), stat('count', 'patch cap', 4, 'count', false)],
  'incendiary': [stat('tick', 'tick damage', 4, 'dmg'), stat('duration', 'burn duration', 1500, 'ms'), stat('poolTick', 'pool tick damage', 4, 'dmg'), stat('poolDuration', 'pool duration', 2500, 'ms'), stat('poolRadius', 'pool radius', 75, 'units', false), stat('interval', 'burn tick interval', 250, 'ms', false), stat('poolCount', 'pool count', 4, 'count', false), stat('poolInterval', 'pool tick interval', 500, 'ms', false)],
  'scavenger': [stat('tick', 'tick damage', 4, 'dmg'), stat('duration', 'burn duration', 1500, 'ms'), stat('radius', 'radius', 110, 'units', false), stat('contact', 'contact range', 70, 'units', false), stat('targets', 'target cap', 3, 'count', false), stat('interval', 'ticks per spread', 2, 'count', false)],
  'combustion': [stat('area', 'area damage', 34, 'dmg'), stat('cooldown', 'cooldown', 1000, 'ms', false), stat('radius', 'radius', 95, 'units', false), stat('range', 'range', 160, 'units', false), stat('targets', 'target cap', 4, 'count', false)],
  'volatile-remains': [stat('area', 'area damage', 24, 'dmg'), stat('radius', 'radius', 85, 'units', false), stat('targets', 'target cap', 6, 'count', false)],
  'fragmentation': [stat('area', 'area damage', 26, 'dmg'), stat('radius', 'radius', 165, 'units', false), stat('targets', 'target cap', 4, 'count', false)],
  'arc-filament': [stat('direct', 'direct damage', 12, 'dmg'), stat('bolt', 'bolt damage', 22, 'dmg'), stat('shock', 'shock duration', 220, 'ms'), stat('duration', 'duration', 3500, 'ms'), stat('cooldown', 'cooldown', 450, 'ms', false), stat('width', 'width', 22, 'units', false), stat('targets', 'target cap', 4, 'count', false)],
  'ball-lightning': [stat('area', 'area damage', 44, 'dmg'), stat('direct', 'direct damage', 10, 'dmg'), stat('shock', 'shock duration', 150, 'ms'), stat('duration', 'duration', 3000, 'ms'), stat('radius', 'radius', 115, 'units', false), stat('zapRadius', 'zap radius', 75, 'units', false), stat('targets', 'target cap', 5, 'count', false), stat('interval', 'zap interval', 750, 'ms', false), stat('count', 'orb cap', 2, 'count', false), stat('bolts', 'bolts per pulse', 2, 'count', false)],
  'aftershock': [stat('area', 'area damage', 42, 'dmg'), stat('duration', 'duration', 4000, 'ms'), stat('radius', 'radius', 105, 'units', false), stat('arm', 'arming delay', 400, 'ms', false), stat('trigger', 'trigger radius', 75, 'units', false), stat('count', 'mine cap', 3, 'count', false), stat('targets', 'target cap', 5, 'count', false)],
  'crossfire': [stat('direct', 'direct damage', 30, 'dmg'), stat('duration', 'duration', 500, 'ms'), stat('cooldown', 'cooldown', 1000, 'ms', false)],
  'breach-harvest': [stat('armor', 'armor restored', 4, 'armor'), stat('health', 'health restored', 3, 'health'), stat('range', 'range', 144, 'units', false), stat('cap', 'recovery cap per room', 24, 'count', false)],
  'phase-drain': [stat('armor', 'armor restored', 5, 'armor'), stat('slow', 'movement slow', 40, 'pct', true, 79), stat('duration', 'duration', 2000, 'ms'), stat('cap', 'armor cap per room', 25, 'armor', false)],
  'adrenaline-surge': [stat('armor', 'armor restored', 6, 'armor'), stat('bonus', 'movement speed', 35, 'pct'), stat('duration', 'duration', 2500, 'ms'), stat('cooldown', 'cooldown', 3500, 'ms', false), stat('range', 'range', 160, 'units', false)],
  'shock-absorber': [stat('freeze', 'freeze duration', 500, 'ms'), stat('duration', 'duration', 2500, 'ms'), stat('cooldown', 'cooldown', 5000, 'ms', false), stat('radius', 'radius', 165, 'units', false), stat('threshold', 'armor threshold', 15, 'armor', false), stat('targets', 'target cap', 4, 'count', false)],
  'piercing-rounds': [stat('bonus', 'pierce damage', 35, 'pct'), stat('targets', 'target cap', 1, 'count', false)],
  'siege-plow': [stat('speed', 'barrier speed', 90, 'units/s', false), stat('interval', 'push interval', 500, 'ms', false)],
  'fault-line': [stat('duration', 'duration', 3000, 'ms'), stat('tick', 'tick damage', 8, 'dmg'), stat('shock', 'shock duration', 200, 'ms'), stat('length', 'length', 320, 'units', false), stat('width', 'width', 70, 'units', false), stat('interval', 'damage tick interval', 500, 'ms', false)],
  'shard-harvest': [stat('direct', 'direct damage', 50, 'dmg'), stat('radius', 'radius', 220, 'units', false), stat('targets', 'target cap', 3, 'count', false), stat('stacks', 'chill stacks', 1, 'count', false)],
  'ice-road': [stat('pulse', 'pulse damage to chilled', 9, 'dmg'), stat('interval', 'pulse interval', 250, 'ms', false), stat('stacks', 'chill stacks per pulse', 2, 'count', false), stat('duration', 'duration', 5000, 'ms'), stat('bonus', 'movement speed', 60, 'pct', true, 100), stat('length', 'length', 280, 'units', false), stat('width', 'width', 100, 'units', false)],
  'ember-relay': [stat('direct', 'direct damage', 12, 'dmg'), stat('burn', 'burn damage per tick', 2, 'dmg'), stat('radius', 'radius', 120, 'units', false), stat('interval', 'relay interval', 500, 'ms', false), stat('targets', 'target cap', 4, 'count', false)],
  'meltdown-core': [stat('duration', 'duration', 2000, 'ms'), stat('area', 'area damage', 240, 'dmg'), stat('protection', 'protection duration', 600, 'ms'), stat('radius', 'radius', 260, 'units', false)],
  'pilgrim-pylon': [stat('speed', 'pylon speed', 180, 'units/s', false), stat('offset', 'follow distance', 100, 'units', false)],
  'live-wire': [stat('duration', 'duration', 4000, 'ms'), stat('tick', 'tick damage', 12, 'dmg'), stat('shock', 'shock duration', 120, 'ms'), stat('range', 'range', 520, 'units', false), stat('interval', 'damage tick interval', 250, 'ms', false), stat('width', 'width', 28, 'units', false)],
  'afterquake': [stat('area', 'area damage', 45, 'dmg'), stat('radius', 'radius', 230, 'units', false), stat('delay', 'delay', 450, 'ms', false)],
  'reinforced-bulwark': [stat('bonus', 'shot damage', 35, 'pct'), stat('area', 'area damage', 28, 'dmg')],
  'spreading-nova': [stat('pullRadius', 'pull radius', 260, 'units', false), stat('perTarget', 'extra radius per target', 20, 'units', false), stat('cap', 'most extra radius', 100, 'units', false)],
  'twin-glacier': [stat('offset', 'wall spacing', 40, 'units', false), stat('count', 'wall count', 2, 'count', false)],
  'scorched-fan': [stat('duration', 'duration', 2500, 'ms'), stat('pulse', 'pool damage per pulse', 4, 'dmg'), stat('burn', 'burn damage per tick', 2, 'dmg'), stat('radius', 'radius', 120, 'units', false), stat('offset', 'pool distance', 180, 'units', false), stat('interval', 'pool pulse interval', 250, 'ms', false), stat('burnInterval', 'burn tick interval', 250, 'ms', false), stat('burnDuration', 'burn duration', 1500, 'ms', false)],
  'napalm-triplet': [stat('radius', 'radius', 80, 'units', false), stat('count', 'pool count', 3, 'count', false), stat('offset', 'pool spacing', 100, 'units', false)],
  'forked-overload': [stat('extra', 'extra chain targets', 2, 'count', false), stat('targets', 'target cap', 8, 'count', false)],
  'twin-pylon': [stat('offset', 'each pylon from aim point', 50, 'units', false), stat('count', 'pylon count', 2, 'count', false)],
  'reserve-thruster': [stat('charges', 'extra dash charge', 1, 'count', false)],
  'impact-thruster': [stat('area', 'area damage', 32, 'dmg'), stat('radius', 'radius', 135, 'units', false)],
  'blitz-reset': [stat('bonus', 'movement speed', 40, 'pct', true, 100), stat('duration', 'duration', 1800, 'ms'), stat('charges', 'charges', 1, 'count', false)],
  'gravity-anchor': [stat('shock', 'shock duration', 350, 'ms'), stat('radius', 'radius', 190, 'units', false)],
  'thermal-shock': [stat('cooldown', 'cooldown', 1200, 'ms', false), stat('radius', 'radius', 100, 'units', false), stat('area', 'area damage', 40, 'dmg', false), stat('targets', 'target cap', 5, 'count', false)],
  'flashover': [stat('cooldown', 'cooldown', 600, 'ms', false), stat('radius', 'radius', 110, 'units', false), stat('area', 'area damage', 22, 'dmg', false), stat('targets', 'target cap', 4, 'count', false)],
  'cold-circuit': [stat('cooldown', 'cooldown', 2500, 'ms', false), stat('freeze', 'freeze duration', 1200, 'ms', false), stat('direct', 'direct damage', 20, 'dmg', false)],
  'avalanche': [stat('cooldown', 'cooldown', 700, 'ms', false), stat('length', 'wave length', 260, 'units', false), stat('width', 'wave width', 92, 'units', false), stat('direct', 'direct damage', 34, 'dmg', false), stat('chill', 'chill stacks', 2, 'count', false), stat('targets', 'target cap', 5, 'count', false)],
  'live-fuse': [stat('cooldown', 'cooldown', 700, 'ms', false), stat('radius', 'radius', 220, 'units', false), stat('area', 'area damage', 16, 'dmg', false), stat('targets', 'target cap', 4, 'count', false)],
  'comet-trail': [stat('cooldown', 'cooldown', 900, 'ms', false), stat('spacing', 'pool spacing', 80, 'units', false), stat('count', 'pool cap', 6, 'count', false), stat('pools', 'pools per trail', 3, 'count', false)],
  'icebreaker': [stat('direct', 'direct damage', 70, 'dmg', false), stat('freeze', 'freeze duration', 1200, 'ms', false), stat('cooldown', 'cooldown per enemy', 1500, 'ms', false)],
  'backdraft': [stat('direct', 'direct damage', 40, 'dmg', false), stat('area', 'area damage', 24, 'dmg', false), stat('radius', 'radius', 110, 'units', false), stat('targets', 'target cap', 4, 'count', false), stat('push', 'knock-back speed', 150, 'units/s', false), stat('cooldown', 'cooldown per enemy', 1500, 'ms', false)],
  'return-stroke': [stat('direct', 'direct damage', 40, 'dmg', false), stat('seed', 'shocked enemy range', 95, 'units', false), stat('travel', 'minimum dash travel', 60, 'units', false), stat('withdrawal', 'minimum withdrawal', 40, 'units', false), stat('length', 'bolt length', 460, 'units', false), stat('width', 'bolt width', 64, 'units', false), stat('targets', 'target cap', 3, 'count', false), stat('shock', 'shock duration', 650, 'ms', false), stat('cooldown', 'bolt cooldown', 2500, 'ms', false), stat('lock', 'cooldown per enemy', 2500, 'ms', false)],
  'deck-vise': [stat('direct', 'direct damage', 48, 'dmg', false), stat('radius', 'radius', 160, 'units', false), stat('shortlist', 'enemies considered', 12, 'count', false), stat('stagger', 'stagger duration', 700, 'ms', false), stat('heavy', 'heavy stagger', 350, 'ms', false), stat('cooldown', 'vise cooldown', 3000, 'ms', false), stat('lock', 'cooldown per enemy', 4000, 'ms', false)],
  'frost-pocket': [stat('direct', 'direct damage', 22, 'dmg', false), stat('radius', 'radius', 105, 'units', false), stat('travel', 'minimum dash travel', 24, 'units', false), stat('freeze', 'freeze duration', 1000, 'ms', false), stat('stagger', 'heavy stagger', 350, 'ms', false), stat('targets', 'target cap', 2, 'count', false), stat('cooldown', 'burst cooldown', 1500, 'ms', false), stat('lock', 'cooldown per enemy', 3000, 'ms', false)],
  'flash-vent': [stat('direct', 'direct damage', 36, 'dmg', false), stat('area', 'secondary damage', 26, 'dmg', false), stat('length', 'ignition reach', 240, 'units', false), stat('width', 'ignition line width', 48, 'units', false), stat('tailLength', 'secondary reach', 180, 'units', false), stat('tailWidth', 'secondary line width', 72, 'units', false), stat('targets', 'target cap', 2, 'count', false), stat('tick', 'burn damage per tick', 4, 'dmg', false), stat('burn', 'burn duration', 1000, 'ms', false), stat('cooldown', 'burst cooldown', 3000, 'ms', false), stat('lock', 'cooldown per enemy', 3000, 'ms', false)],
  'jumper-cable': [stat('direct', 'direct damage', 28, 'dmg', false), stat('radius', 'radius', 170, 'units', false), stat('shock', 'shock duration', 800, 'ms', false), stat('targets', 'target cap', 3, 'count', false), stat('cooldown', 'cooldown per enemy', 1500, 'ms', false)],
  'body-check': [stat('direct', 'direct damage', 20, 'dmg', false), stat('launch', 'launch speed', 350, 'units/s', false), stat('cooldown', 'cooldown per enemy', 1500, 'ms', false)],
  'short-circuit': [stat('cooldown', 'cooldown', 500, 'ms', false), stat('radius', 'radius', 90, 'units', false), stat('direct', 'direct damage', 24, 'dmg', false), stat('shock', 'shock duration', 800, 'ms', false), stat('targets', 'target cap', 3, 'count', false)],
  'superconductor': [stat('chill', 'chill stacks', 1, 'count', false), stat('cooldown', 'cooldown', 900, 'ms', false), stat('radius', 'radius', 170, 'units', false), stat('direct', 'direct damage', 18, 'dmg', false), stat('targets', 'target cap', 3, 'count', false)],
  'brittle-impact': [stat('radius', 'radius', 90, 'units', false), stat('area', 'area damage', 38, 'dmg', false), stat('freeze', 'freeze duration', 600, 'ms', false)],
  'plasma-arc': [stat('cooldown', 'cooldown', 800, 'ms', false), stat('radius', 'radius', 100, 'units', false), stat('area', 'area damage', 30, 'dmg', false), stat('targets', 'target cap', 4, 'count', false)],
  'meteor-slam': [stat('radius', 'radius', 100, 'units', false), stat('area', 'area damage', 36, 'dmg', false), stat('count', 'meteor cap', 4, 'count', false)],
  'ground-fault': [stat('cooldown', 'cooldown', 500, 'ms', false), stat('radius', 'radius', 190, 'units', false), stat('direct', 'direct damage', 26, 'dmg', false), stat('shock', 'shock duration', 300, 'ms', false), stat('targets', 'target cap', 3, 'count', false)],
  'demolition-protocol': [stat('radius', 'radius', 115, 'units', false), stat('area', 'area damage', 40, 'dmg', false), stat('delay', 'delay', 500, 'ms', false), stat('count', 'blast cap', 3, 'count', false)],
  'zero-kelvin': [stat('cooldown', 'cooldown', 2000, 'ms', false), stat('radius', 'radius', 150, 'units', false), stat('freeze', 'freeze duration', 900, 'ms', false)],
  'firestorm': [stat('radius', 'radius', 90, 'units', false), stat('area', 'area damage', 40, 'dmg', false), stat('ticks', 'burn ticks per pillar', 6, 'count', false), stat('count', 'pool cap', 4, 'count', false)],
  'storm-network': [stat('cooldown', 'cooldown', 600, 'ms', false), stat('radius', 'radius', 180, 'units', false), stat('direct', 'direct damage', 14, 'dmg', false), stat('jumps', 'chain jumps', 3, 'count', false)],
});

export function statDef(id: MutationId, key: string): StatDef {
  const found = BOON_STATS[id]?.find((entry) => entry.key === key);
  if (!found) throw new Error(`Unknown boon stat ${id}.${key}`);
  return found;
}
/** Value of one stat at a given potency. */
export function scaleStat(definition: StatDef, potency: number): number {
  const raw = definition.scales ? definition.base * potency : definition.base;
  const value = definition.max === undefined ? raw : Math.min(definition.max, raw);
  return definition.unit === 'health' || definition.unit === 'armor' ? Math.round(value) : value;
}
/** With Ice Road fitted, Twin Glacier lays its two runways side by side, this far to either side of the aim line. */
export const TWIN_RUNWAY_OFFSET = 60;
export const statValue = (id: MutationId, key: string, potency: number): number => scaleStat(statDef(id, key), potency);
const buildStats = new WeakMap<BuildState, Map<string, number>>();
/** Resolve each number once for the frozen combat snapshot. Mutable callers always read current ranks. */
export function boonStat(build: BuildState, id: MutationId, key: string): number {
  if (!Object.isFrozen(build)) return statValue(id, key, potency(build, id));
  let stats = buildStats.get(build);
  if (!stats) { stats = new Map(); buildStats.set(build, stats); }
  const statKey = `${id}:${key}`;
  const cached = stats.get(statKey);
  if (cached !== undefined) return cached;
  const value = statValue(id, key, potency(build, id));
  stats.set(statKey, value);
  return value;
}
/** A boon with no scalable stat is always Standard and cannot be Overclocked. */
export const isScalableBoon = (id: MutationId): boolean => !!BOON_STATS[id]?.some((entry) => entry.scales);

export type StatLine = Readonly<{ key: string; label: string; value: number; base: number; unit: StatUnit; scaled: boolean }>;
/** Card rows: the value at this potency next to the Standard value, so rarity reads as a concrete gain. */
export function statLines(stats: readonly StatDef[] | undefined, potency: number): readonly StatLine[] {
  return (stats ?? []).map((entry) => ({ key: entry.key, label: entry.label, base: entry.base, unit: entry.unit, value: scaleStat(entry, potency), scaled: !!entry.scales && scaleStat(entry, potency) !== entry.base }));
}
