import type { AugmentId } from '../abilities/augmentCatalog';
import type { AbilityEvent } from '../abilities/contract';

export const RIG_DRILL_PROMPTS: Partial<Record<AugmentId, string>> = {
  'siege-plow': 'F · Set Bulwark ahead of the targets and let it advance into them',
  'fault-line': 'Q · Aim through the targets and keep them in the fissure',
  'shard-harvest': 'Q · Freeze a target, then shoot it to send shards into its neighbor',
  'ice-road': 'F · Lay Glacier through a target to chill it along the runway',
  'ember-relay': 'F · Put one target at the edge of Napalm and let the fire spread',
  'meltdown-core': 'V · Stay in range through the fuse and detonate near the targets',
  'pilgrim-pylon': 'F · Move and re-angle until the pylon link touches a target',
  'live-wire': 'Q · Tether one target, then step sideways to sweep the other',
};

/**
 * An augment that works on more than one thing: what the drill can be done with, best first, as the `needs` key of the
 * kit ability or weapon Core, and the line shown for it. The Overdrive comes last because its meter has to be lent.
 */
const DRILL_OPTIONS: Partial<Record<AugmentId, readonly (readonly [key: string, prompt: string])[]>> = {
  'shard-harvest': [
    ['ability:cryo-nova', RIG_DRILL_PROMPTS['shard-harvest']!],
    ['cryogenic', 'LMB · Freeze a target with Cryogenic rounds, then keep shooting it to send shards into its neighbor'],
    ['ability:whiteout', 'V · Freeze a target with Whiteout, then shoot it to send shards into its neighbor'],
  ],
  'ember-relay': [
    ['ability:napalm-charge', RIG_DRILL_PROMPTS['ember-relay']!],
    ['ability:afterburn', 'SHIFT · Dash past one target with Afterburn and let the fire spread from its trail'],
    ['ability:meltdown', 'V · Keep one target inside Meltdown and let the fire spread'],
  ],
};
/** Drills that need the Overdrive: the game lends a full meter for them and takes it back afterwards. */
const OVERDRIVE_KEYS: readonly string[] = ['ability:meltdown', 'ability:whiteout'];
/**
 * The drill for what the build holds (`held`: its kit abilities and weapon Core as `needs` keys), so the line never names
 * a key whose ability it lacks. `overdrive` says the drill cannot be done without a charged meter; `key` is the one thing
 * the drill practises when the augment works on several, so nothing else the player has running is cleaned up after it.
 */
export function rigDrillPlan(augment: AugmentId, held: readonly string[]): { prompt: string; overdrive: boolean; key?: string } {
  const option = DRILL_OPTIONS[augment]?.find(([key]) => held.includes(key));
  return option ? { key: option[0], prompt: option[1], overdrive: OVERDRIVE_KEYS.includes(option[0]) } : { prompt: RIG_DRILL_PROMPTS[augment] ?? '', overdrive: augment === 'meltdown-core' };
}

export function demonstratedAugment(augment: AugmentId, event: AbilityEvent, targets: readonly number[]): boolean {
  if (!event.targetIds?.some(id => targets.includes(id))) return false;
  switch (augment) {
    case 'siege-plow': return event.ability==='bulwark'&&event.phase==='impact'&&event.entityId!==undefined;
    case 'fault-line': return event.ability==='seismic-slam'&&event.phase==='tick';
    case 'shard-harvest': return event.ability==='cryo-nova'&&event.phase==='burst';
    case 'ice-road': return event.ability==='frost-trail'&&event.phase==='tick'&&event.width===100;
    case 'ember-relay': return event.ability==='flashfire'&&event.phase==='impact'&&event.radius===24;
    case 'meltdown-core': return event.ability==='meltdown'&&event.phase==='burst';
    case 'pilgrim-pylon': return event.ability==='tesla-pylon'&&event.phase==='link'&&event.width!==undefined;
    case 'live-wire': return event.ability==='overload'&&event.phase==='link'&&event.entityId!==undefined&&event.targetIds.length>1;
    default: return false;
  }
}
