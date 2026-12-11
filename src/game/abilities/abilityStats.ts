/** Ability card numbers and the simulation's potency-scaled base values. */
import type { AbilityId } from './contract';
import { ABILITY_CATALOG, DASH_DURATION_MS, DASH_INVULNERABLE_MS, PYRO_DASH_INVULNERABLE_MS, RIG_BURN_DAMAGE } from './catalog';
import { scaleStat, stat, type StatDef, type StatUnit } from '../roguelike/boonStats';

const fixed = (key: string, label: string, base: number, unit: StatUnit) => stat(key, label, base, unit, false);
const damage = (key: string, label: string, base: number) => stat(key, label, base, 'dmg');
const burn = [damage('burn', 'burn damage per tick', RIG_BURN_DAMAGE), fixed('burn-interval', 'burn tick interval', 250, 'ms'), fixed('burn-duration', 'burn duration', 1500, 'ms')];
const timing = (id: AbilityId, durationScales = false): StatDef[] => {
  const d = ABILITY_CATALOG[id], shape = d.shape, rows: StatDef[] = [];
  if (d.slot !== 'overdrive') rows.push(fixed('charges', 'charges', d.charges, 'count'), fixed('cooldown', d.slot === 'dash' ? 'recharge time' : 'cooldown', d.cooldownMs, 'ms'));
  else rows.push(fixed('charges', 'charges', d.charges, 'count'));
  if (d.castMs) rows.push(fixed('cast', 'wind up time', d.castMs, 'ms'));
  if (d.durationMs) rows.push(stat('duration', 'duration', d.durationMs, 'ms', durationScales));
  if (d.range) rows.push(fixed('placement', 'placement range', d.range, 'units'));
  if (shape.kind === 'dash') rows.push(fixed('distance', 'dash distance', shape.distance, 'units'), fixed('dash-time', 'dash time', DASH_DURATION_MS, 'ms'), fixed('invulnerable', 'invulnerability', id === 'afterburn' ? PYRO_DASH_INVULNERABLE_MS : DASH_INVULNERABLE_MS, 'ms'));
  if (shape.kind === 'circle' && shape.radius) rows.push(fixed('radius', 'radius', shape.radius, 'units'));
  if (shape.kind === 'cone' || shape.kind === 'chain') rows.push(fixed('range', 'range', shape.range, 'units'));
  if (shape.kind === 'wall' || shape.kind === 'line') rows.push(fixed('length', 'length', shape.length, 'units'), fixed('width', 'thickness', shape.kind === 'wall' ? shape.thickness : shape.width, 'units'));
  if (shape.kind === 'chain') rows.push(fixed('hop', 'hop range', shape.hopRange, 'units'), fixed('targets', 'target cap', shape.maxTargets, 'count'));
  return rows;
};

const cardPriority = (row: StatDef): number => row.scales ? 0 : row.key === 'cooldown' ? 1
  : ['radius', 'range', 'length', 'distance', 'burst-radius', 'link-range', 'placement'].indexOf(row.key) >= 0 ? 2 : 3;

const BASE_STATS: Readonly<Record<AbilityId, readonly StatDef[]>> = Object.freeze({
  evade: timing('evade'),
  ram: [...timing('ram'), damage('hit', 'shove damage', 28), damage('crush', 'crush damage', 68), fixed('shove', 'crush reach', 90, 'units'), fixed('stagger', 'stagger duration', 400, 'ms'), fixed('crush-stagger', 'crush stagger', 450, 'ms')],
  'seismic-slam': [...timing('seismic-slam'), damage('hit', 'shockwave damage', 90)],
  bulwark: [...timing('bulwark'), damage('eruption', 'eruption damage', 65), stat('health', 'barrier health', 240, 'health')],
  railbreaker: [...timing('railbreaker'), damage('hit', 'beam damage', 420)],
  'frost-trail': [...timing('frost-trail', true), fixed('width', 'trail width', 44, 'units'), fixed('pulse', 'chill interval', 250, 'ms'), fixed('stacks', 'chill stacks per pulse', 2, 'count')],
  'cryo-nova': [...timing('cryo-nova'), damage('hit', 'nova damage', 45), damage('chilled-hit', 'damage if already chilled', 100), fixed('chill', 'chill stacks', 2, 'count'), fixed('flash', 'flash freeze', 600, 'ms'), fixed('freeze', 'freeze on chilled', 2400, 'ms')],
  glacier: [...timing('glacier'), damage('manual', 'manual shatter damage', 100), damage('passive', 'passive shatter damage', 45), damage('chilled-bonus', 'bonus damage to chilled', 60), fixed('health', 'wall health', 160, 'health'), fixed('burst-radius', 'shatter radius', 150, 'units')],
  whiteout: [...timing('whiteout'), damage('pulse', 'pulse damage', 6), fixed('interval', 'pulse interval', 250, 'ms'), fixed('freeze-interval', 'freeze interval', 1500, 'ms'), fixed('freeze', 'freeze duration', 1200, 'ms'), damage('burst', 'shatter damage', 85), fixed('burst-radius', 'shatter radius', 100, 'units')],
  afterburn: [...timing('afterburn'), ...burn, fixed('width', 'trail width', 44, 'units'), fixed('slow', 'movement slow', 45, 'pct'), fixed('slow-time', 'contact slow duration', 650, 'ms')],
  flashfire: [...timing('flashfire'), damage('detonation', 'detonation damage', 95), damage('shove', 'shove damage', 18), fixed('stagger', 'detonation stagger', 600, 'ms'), fixed('shove-stagger', 'shove stagger', 300, 'ms')],
  'napalm-charge': [...timing('napalm-charge'), ...burn, damage('pulse', 'pool damage per pulse', 6.5), fixed('interval', 'pulse interval', 250, 'ms')],
  meltdown: [...timing('meltdown'), ...burn, damage('pulse', 'aura damage per pulse', 4), fixed('interval', 'pulse interval', 250, 'ms'), damage('burst', 'kill burst damage', 20), fixed('burst-radius', 'kill burst radius', 85, 'units'), fixed('speed', 'bonus move speed', 40, 'pct'), fixed('resistance', 'damage reduction', 40, 'pct')],
  'static-step': [...timing('static-step'), stat('stun', 'stun duration', 750, 'ms', true, 1400), fixed('stunRecovery', 'stun recovery', 1200, 'ms'), fixed('hop', 'hop range', 160, 'units'), fixed('targets', 'target cap', 3, 'count')],
  overload: [...timing('overload'), damage('hit', 'initial chain damage', 60), fixed('falloff', 'damage loss per jump', 15, 'pct'), fixed('stun', 'stun duration', 350, 'ms'), fixed('chilled-stun', 'stun on chilled targets', 550, 'ms')],
  'tesla-pylon': [...timing('tesla-pylon'), damage('zap', 'zap damage', 26), damage('link', 'link damage', 12), fixed('pulse', 'zap interval', 500, 'ms'), fixed('targets', 'zap target cap', 1, 'count'), fixed('link-range', 'link range', 280, 'units'), fixed('link-cooldown', 'repeat hit interval', 500, 'ms'), fixed('health', 'pylon health', 100, 'health')],
  overclock: [...timing('overclock', true), fixed('hostile-speed', 'enemy speed', 30, 'pct')],
});

export const ABILITY_STATS = Object.freeze(Object.fromEntries(
  Object.entries(BASE_STATS).map(([id, rows]) => [id, Object.freeze([...rows].sort((a, b) => cardPriority(a) - cardPriority(b)))]),
)) as Readonly<Record<AbilityId, readonly StatDef[]>>;

export function abilityStat(id: AbilityId, key: string, potency = 1): number {
  const definition = ABILITY_STATS[id].find(entry => entry.key === key);
  if (!definition) throw new Error(`Unknown ability stat ${id}.${key}`);
  return scaleStat(definition, potency);
}
export const isScalableAbility = (id: AbilityId): boolean => ABILITY_STATS[id].some(entry => entry.scales);
