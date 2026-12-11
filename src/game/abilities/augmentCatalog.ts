import type {RigId} from './contract';
import type { MutationDefinition } from '../roguelike/mutationCatalog';

/** Stable checkpoint IDs for Combat Rig augments. */
export type AugmentId =
  | 'reserve-thruster'
  | 'tactical-salvage'
  | 'drive-dynamo'
  | 'slide-loader'
  | 'impact-thruster'
  | 'blitz-reset'
  | 'gravity-anchor'
  | 'afterquake'
  | 'reinforced-bulwark'
  | 'spreading-nova'
  | 'twin-glacier'
  | 'scorched-fan'
  | 'napalm-triplet'
  | 'forked-overload'
  | 'twin-pylon'
  | 'siege-plow' | 'fault-line' | 'shard-harvest' | 'ice-road'
  | 'ember-relay' | 'meltdown-core' | 'pilgrim-pylon' | 'live-wire';


export const TRANSFORMATIVE_AUGMENT_PAIRS: Readonly<Record<RigId, readonly [AugmentId, AugmentId]>> = Object.freeze({
  breacher: ['siege-plow', 'fault-line'], cryo: ['shard-harvest', 'ice-road'],
  pyro: ['ember-relay', 'meltdown-core'], arc: ['pilgrim-pylon', 'live-wire'],
});
export const TRANSFORMATIVE_AUGMENT_IDS: readonly AugmentId[] = Object.freeze(Object.values(TRANSFORMATIVE_AUGMENT_PAIRS).flat());
export function conflictingAugment(id: string): AugmentId | undefined {
  for (const pair of Object.values(TRANSFORMATIVE_AUGMENT_PAIRS)) if (pair.includes(id as AugmentId)) return pair[0] === id ? pair[1] : pair[0];
  return undefined;
}

const augment = (definition: MutationDefinition): MutationDefinition => Object.freeze(definition);

/** Ability-only boons enter drafts only when the caller supplies an active rig. */
export const AUGMENT_BOONS: Readonly<Record<AugmentId, MutationDefinition>> = Object.freeze({
  "siege-plow": augment({"id": "siege-plow", "rig": "breacher", "family": "Kinetic", "abilityOnly": true, "name": "Siege Plow", "rarity": "rare", "whatChanges": "Bulwark advances and pushes a lane open.", "description": "Bulwark advances at 90 units/s, stopping at architecture. Every 0.5 seconds its face launches touching enemies forward.", "tradeoff": "Bulwark no longer holds a fixed position."}),
  "fault-line": augment({"id": "fault-line", "rig": "breacher", "family": "Kinetic", "abilityOnly": true, "name": "Fault Line", "rarity": "rare", "whatChanges": "Slam leaves a lasting stagger fissure.", "description": "Slam leaves a 320-unit fissure along your aim for 3 seconds. Every 0.5 seconds its 70-unit lane deals 8 damage and 200 ms shock.", "tradeoff": ""}),
  "shard-harvest": augment({"id": "shard-harvest", "rig": "cryo", "family": "Cryo", "abilityOnly": true, "name": "Shard Harvest", "rarity": "rare", "whatChanges": "Frozen kills fire shards at nearby enemies.", "description": "Killing a frozen enemy hits the three nearest visible enemies within 220 units for 50 damage and one chill each.", "tradeoff": ""}),
  "ice-road": augment({"id": "ice-road", "rig": "cryo", "family": "Cryo", "abilityOnly": true, "name": "Ice Road", "rarity": "rare", "whatChanges": "Glacier becomes a traversable ice runway.", "description": "Glacier makes a 280-unit ice strip along your aim for 5 seconds. Its 100-unit lane applies two chill stacks per pulse and deals 9 damage per pulse to enemies that are already chilled. Your movement speed is multiplied by 1.6 while on it.", "tradeoff": "Replaces Glacier’s wall and shatter."}),
  "ember-relay": augment({"id": "ember-relay", "rig": "pyro", "family": "Reactor", "abilityOnly": true, "name": "Ember Relay", "rarity": "rare", "whatChanges": "Fire zones relay ignition beyond their edges.", "description": "Every 0.5 seconds each fire zone relays sparks from occupants to the nearest visible non-burning enemies within 120 units, up to four sparks. Each deals 12 damage and ignites for 2 burn damage per tick.", "tradeoff": ""}),
  "meltdown-core": augment({"id": "meltdown-core", "rig": "pyro", "family": "Reactor", "abilityOnly": true, "name": "Meltdown Core", "rarity": "rare", "whatChanges": "Meltdown becomes a short fuse and detonation.", "description": "Meltdown lasts 2 seconds, then detonates around you for 240 damage and ignition in a 260-unit radius. Movement, damage resistance and shot ignition bonuses last only during the fuse. Detonation grants 0.6 seconds of escape protection.", "tradeoff": "Replaces Meltdown’s sustained aura with a short fuse."}),
  "pilgrim-pylon": augment({"id": "pilgrim-pylon", "rig": "arc", "family": "Reactor", "abilityOnly": true, "name": "Pilgrim Pylon", "rarity": "rare", "whatChanges": "Tesla Pylons follow behind the marine.", "description": "Pylons follow a point 100 units behind your aim at up to 180 units/s. Their ordinary arcs and marine links remain active.", "tradeoff": ""}),
  "live-wire": augment({"id": "live-wire", "rig": "arc", "family": "Reactor", "abilityOnly": true, "name": "Live Wire", "rarity": "rare", "whatChanges": "Overload binds one target with a live tether.", "description": "Overload replaces its chain with a 4-second marine-to-enemy tether. Every 0.25 seconds enemies intersecting the 28-unit-wide wire take 12 damage and 120 ms shock.", "tradeoff": "Replaces Overload’s chain lightning."}),
  'reserve-thruster': augment({
    id: 'reserve-thruster', family: 'Kinetic', abilityOnly: true,
    name: 'Reserve Thruster', rarity: 'common',
    whatChanges: 'Store an extra dash charge.',
    description: '+1 dash charge. Charges recharge independently.',
    tradeoff: '',
  }),
  'tactical-salvage': augment({
    id: 'tactical-salvage', family: 'Recovery', abilityOnly: true, retired: true,
    name: 'Tactical Salvage', rarity: 'common',
    whatChanges: 'Kills recharge your tactical ability.',
    description: 'Every kill refunds 0.35 seconds of your tactical ability cooldown.',
    tradeoff: '',
  }),
  'drive-dynamo': augment({
    id: 'drive-dynamo', family: 'Reactor', abilityOnly: true, retired: true,
    name: 'Drive Dynamo', rarity: 'common',
    whatChanges: 'Damage and kills charge Overdrive faster.',
    description: 'Damage and kills generate 30% more Overdrive charge.',
    tradeoff: '',
  }),
  'slide-loader': augment({
    id: 'slide-loader', family: 'Reactor', abilityOnly: true, retired: true,
    name: 'Slide Loader', rarity: 'common',
    whatChanges: 'Dashing reloads your equipped weapon.',
    description: 'Starting a dash instantly reloads the equipped weapon from its normal ammunition reserve.',
    tradeoff: '',
  }),
  'impact-thruster': augment({
    id: 'impact-thruster', family: 'Kinetic', abilityOnly: true,
    name: 'Crash Landing', rarity: 'common',
    whatChanges: 'Ending a dash blasts and launches nearby enemies.',
    description: 'Arriving from a dash unleashes a 135-unit shockwave that deals 32 damage and launches nearby enemies outward.',
    tradeoff: '',
  }),
  'blitz-reset': augment({
    id: 'blitz-reset', family: 'Reactor', abilityOnly: true,
    name: 'Blitz Reset', rarity: 'rare',
    whatChanges: 'Tactical casts refund a dash charge and surge your speed.',
    description: 'Activating your tactical ability refunds one dash charge and grants 40% extra movement speed for 1.8 seconds.',
    tradeoff: '',
  }),
  'gravity-anchor': augment({
    id: 'gravity-anchor', family: 'Kinetic', abilityOnly: true,
    name: 'Gravity Anchor', rarity: 'rare',
    whatChanges: 'Deploying your Power ability pulls nearby enemies into it.',
    description: 'Placing your Power ability pulls visible enemies within 190 units toward the deployment point and staggers them for 0.35 seconds.',
    tradeoff: '',
  }),
  afterquake: augment({
    id: 'afterquake', rig: 'breacher', family: 'Kinetic', abilityOnly: true,
    name: 'Afterquake', rarity: 'rare',
    whatChanges: 'Slam echoes with another launching shockwave.',
    description: 'Seismic Slam repeats at its impact point 0.45 seconds later, dealing 45 damage within 230 units and launching enemies a second time.',
    tradeoff: '',
  }),
  'reinforced-bulwark': augment({
    id: 'reinforced-bulwark', rig: 'breacher', family: 'Kinetic', abilityOnly: true,
    name: 'Shock Bulwark', rarity: 'common',
    whatChanges: 'Bulwark blasts attackers and supercharges shots fired through it.',
    description: 'Shots fired through Bulwark deal 35% extra damage and launch hit enemies backward. Enemies striking or crushed into Bulwark trigger a 28-damage shockwave.',
    tradeoff: '',
  }),
  'spreading-nova': augment({
    id: 'spreading-nova', rig: 'cryo', family: 'Cryo', abilityOnly: true,
    name: 'Vortex Nova', rarity: 'rare',
    whatChanges: 'Cryo Nova pulls packs inward and expands on chilled crowds.',
    description: 'Cryo Nova pulls enemies within at least 260 units inward before freezing chilled targets, and gains 20 radius per chilled enemy up to 100 extra radius.',
    tradeoff: '',
  }),
  'twin-glacier': augment({
    id: 'twin-glacier', rig: 'cryo', family: 'Cryo', abilityOnly: true,
    name: 'Twin Glacier', rarity: 'common',
    whatChanges: 'Glacier raises parallel ice walls.',
    description: 'Glacier raises two parallel ice walls, 40 units ahead of and behind the placement point along your aim.',
    tradeoff: '',
  }),
  'scorched-fan': augment({
    id: 'scorched-fan', rig: 'pyro', family: 'Reactor', abilityOnly: true,
    name: 'Scorched Fan', rarity: 'common',
    whatChanges: 'Flashfire leaves a burning pool.',
    description: 'Flashfire leaves a burning pool 180 units along your aim, with 120 radius for 2.5 seconds. The pool deals 4 damage per pulse and ignites enemies for 2 burn damage per tick.',
    tradeoff: '',
  }),
  'napalm-triplet': augment({
    id: 'napalm-triplet', rig: 'pyro', family: 'Reactor', abilityOnly: true,
    name: 'Napalm Triplet', rarity: 'rare',
    whatChanges: 'Napalm Charge scatters fire pools.',
    description: 'Napalm Charge creates three pools of 80 radius: at the cursor and 100 units to either side of your aim.',
    tradeoff: 'Replaces the single wide fire pool with smaller pools.',
  }),
  'forked-overload': augment({
    id: 'forked-overload', rig: 'arc', family: 'Reactor', abilityOnly: true,
    name: 'Magnetic Overload', rarity: 'common',
    whatChanges: 'Overload chains deeper and pulls packs onto the primary target.',
    description: 'Overload chains through two additional enemies for up to eight targets and yanks chained enemies toward the first target hit.',
    tradeoff: '',
  }),
  'twin-pylon': augment({
    id: 'twin-pylon', rig: 'arc', family: 'Reactor', abilityOnly: true,
    name: 'Twin Pylon', rarity: 'rare',
    whatChanges: 'Deploy linked Tesla Pylons.',
    description: 'Tesla Pylon deploys two pylons, 50 units to either side of the cursor across your aim.',
    tradeoff: '',
  }),
});

export const AUGMENT_IDS: readonly AugmentId[] = Object.freeze(Object.keys(AUGMENT_BOONS) as AugmentId[]);
export const AUGMENT_UPGRADE_RULES: Readonly<Partial<Record<AugmentId,string>>> = Object.freeze({'siege-plow':'Plow advances faster.','fault-line':'Fissure lasts longer.','shard-harvest':'Frozen kills can hit more targets.','ice-road':'Ice roads last longer.','ember-relay':'Relay sparks reach farther.','meltdown-core':'Detonation deals more damage.','pilgrim-pylon':'Following pylons travel faster.','live-wire':'Tether lasts longer.'});
/** What each workshop upgrade does to one stat row. AbilitySystem applies the same numbers; cards read this so they quote what the game does. */
export const AUGMENT_UPGRADE_EFFECTS: Readonly<Partial<Record<AugmentId,Readonly<{key:string;multiply?:number;set?:number}>>>> = Object.freeze({'siege-plow':{key:'speed',set:120},'fault-line':{key:'duration',multiply:1.5},'shard-harvest':{key:'targets',set:5},'ice-road':{key:'duration',multiply:1.6},'ember-relay':{key:'radius',set:180},'meltdown-core':{key:'area',multiply:4/3},'pilgrim-pylon':{key:'speed',set:260},'live-wire':{key:'duration',multiply:1.5}});
