/**
 * Division Protocol — design contract for the boon system.
 *
 * The ship's surviving Divisions are the *sources* of every boon. Four core Divisions each own one
 * element and one status, and each can fill the marine's five input slots (weapon + four abilities)
 * with a Core boon. Everything else a Division offers builds on its Cores: amplifiers, ability
 * augments, Cross-links (two Divisions) and one Singular capstone. Logistics is the slotless support
 * source. Rarity and Overclock level scale a boon's numbers through one `potency` multiplier.
 *
 * This module is pure data and rules: no DOM, no renderer, no randomness. The draft engine lives in
 * `cacheDraft.ts`; scalable numbers live in `boonStats.ts`.
 */
import { STATIONS, STATION_IDS, STATION_CATALOG_EDITION, isStationId, stationsInEdition, type StationId, ICE_STITCH, SPOTTER_SIGHT, isCryoChillProducer, stationCard, isStationLinkId, stationLinks, type StationEdition, type StationLinkId, type LinkSourceId } from './stations';
import type { AbilityElement, AbilityId, AbilitySlot, RigId } from '../abilities/contract';
import { ABILITY_CATALOG, ABILITY_SLOTS, NEUTRAL_DASH, RIG_CATALOG, RIG_IDS } from '../abilities/catalog';
import { TRANSFORMATIVE_AUGMENT_IDS, type AugmentId } from '../abilities/augmentCatalog';
import { isScalableAbility } from '../abilities/abilityStats';
import { isScalableBoon } from './boonStats';
import { handlingOf } from './handlingVariants';
import { MUTATION_CATALOG } from './mutationCatalog';
import type { AbilityKit, BoonRank, BuildState, MutationId, RarityTier } from './types';

// ── Divisions ────────────────────────────────────────────────────────────────

/** Core Divisions reuse the rig ids so abilities, VFX and audio need no translation table. */
export type CoreDivisionId = RigId;
export type DivisionId = CoreDivisionId | 'logistics';
export const CORE_DIVISION_IDS: readonly CoreDivisionId[] = RIG_IDS;
export const DIVISION_IDS: readonly DivisionId[] = Object.freeze([...RIG_IDS, 'logistics'] as const);

export type DivisionLines = Readonly<{
  /** Opening a Cache from this Division. */
  greet: readonly string[];
  /** Opening a Cache below 35% health. */
  low: readonly string[];
  /** The Cache holds a Cross-link or Singular. */
  synergy: readonly string[];
  /** Guardian Cache after an elite room. */
  guardian: readonly string[];
}>;

export type DivisionDefinition = Readonly<{
  id: DivisionId;
  /** Full name for headers: "Cryogenics Lab". */
  name: string;
  /** One word for chips and tiles: "Cryogenics". */
  short: string;
  element: AbilityElement | 'support';
  /** Art-bible colour (docs/nextgen/00-VISION.md §3). Hostile red-orange and acid green stay reserved. */
  color: string;
  /** The status this Division owns, as shown on cards. */
  status: string;
  /** Two or three words: the fantasy. */
  fantasy: string;
  /** Who speaks on the comms panel when a Cache opens. */
  speaker: string;
  speakerRole: string;
  /** Weapon-slot Core boon. Logistics owns no slots. */
  weaponCore?: MutationId;
  /** Bonus granted while the marine holds RESONANCE_THRESHOLD boons from this Division. */
  resonance: string;
  lines: DivisionLines;
}>;

const division = (definition: DivisionDefinition): DivisionDefinition => Object.freeze(definition);

export const DIVISIONS: Readonly<Record<DivisionId, DivisionDefinition>> = Object.freeze({
  breacher: division({
    id: 'breacher', name: 'Ordnance Division', short: 'Ordnance', element: 'kinetic', color: '#ffb454',
    status: 'Launch · Wall Slam', fantasy: 'Walls are weapons',
    speaker: 'Chief Okoro', speakerRole: 'Master-at-arms',
    weaponCore: 'breacher',
    resonance: 'Projectile damage +12%',
    lines: {
      greet: [
        'Armoury’s still standing, marine. Take what hits hardest.',
        'The hull is two metres of plate. Introduce them to it.',
        'Ordnance never asks nicely. Neither should you.',
        'Pick a tool. I’ll hear which one from three decks away.',
      ],
      low: ['You’re leaking. Hit them first and it stops mattering.', 'Bleeding’s allowed. Losing isn’t.'],
      synergy: ['Two departments, one bang. I approve.', 'Now that is how you sign for equipment.'],
      guardian: ['That was a big one. Here’s something bigger.', 'Earned the good locker. Don’t scratch it.'],
    },
  }),
  cryo: division({
    id: 'cryo', name: 'Cryogenics Lab', short: 'Cryogenics', element: 'cryo', color: '#7fd6ff',
    status: 'Chill · Freeze · Shatter', fantasy: 'Control, then execute',
    speaker: 'Dr. Lindqvist', speakerRole: 'Cryogenics lead',
    weaponCore: 'cryogenic',
    resonance: 'Chill lasts +0.5 s, slows +5%',
    lines: {
      greet: [
        'Temperature is dropping, marine. Use it.',
        'Everything alive slows down eventually. We merely schedule it.',
        'The lab is sealed, but the coolant still answers to me.',
        'Hold still long enough and anything becomes a specimen.',
      ],
      low: ['Your vitals are ugly. Slow the room before it finishes the job.', 'Cold buys time. You need time.'],
      synergy: ['Two reagents, one elegant reaction.', 'A cross-discipline result. Publish it on their carapaces.'],
      guardian: ['A remarkable specimen. You may keep the instruments.', 'That sample was priceless. So is this.'],
    },
  }),
  pyro: division({
    id: 'pyro', name: 'Thermal Engineering', short: 'Thermal', element: 'pyro', color: '#ff7a2e',
    status: 'Burn · Cinder', fantasy: 'Own the ground',
    speaker: 'Engineer Reyes', speakerRole: 'Thermal systems',
    weaponCore: 'incendiary',
    resonance: 'Burn damage +20%',
    lines: {
      greet: [
        'Reactor’s venting anyway. Somebody should enjoy it!',
        'Good news: everything on this deck is flammable.',
        'I’ve been told to stop saying “burn it all”. So: burn most of it.',
        'Heat goes where you point it. Mostly.',
      ],
      low: ['You look cooked. Wrong way round — fix that.', 'Stand behind the fire, not in front of it!'],
      synergy: ['Ohh, mixing departments. That’s how the good accidents happen.', 'Two systems, one beautiful overload.'],
      guardian: ['You melted that thing? Take the experimental shelf.', 'That one deserved the hot stuff.'],
    },
  }),
  arc: division({
    id: 'arc', name: 'Power Grid', short: 'Power Grid', element: 'arc', color: '#b79cff',
    status: 'Shock · Lightning Rod', fantasy: 'Tempo and chains',
    speaker: 'RELAY', speakerRole: 'Grid maintenance intelligence',
    weaponCore: 'arc-filament',
    resonance: 'Overdrive charges 15% faster',
    lines: {
      greet: [
        'Grid online. Routing surplus to one (1) marine.',
        'Detected: hostile conductors. Recommended: current.',
        'Load balancing complete. You are the load.',
        'Circuit open. Close it through something that bites.',
      ],
      low: ['Operator integrity low. Recommend faster violence.', 'Warning: marine below rated tolerance.'],
      synergy: ['Cross-department coupling detected. Efficiency: excellent.', 'Two buses bridged. Stand clear.'],
      guardian: ['Large conductor neutralised. Releasing restricted hardware.', 'Breaker reset. Premium allocation granted.'],
    },
  }),
  logistics: division({
    id: 'logistics', name: 'Logistics', short: 'Logistics', element: 'support', color: '#e8fbff',
    status: 'Armour · Tempo', fantasy: 'Outlast the swarm',
    speaker: 'Quartermaster Hale', speakerRole: 'Stores and medbay',
    resonance: '+6 armour each room, wider pickup magnet',
    lines: {
      greet: [
        'Sign here. Or don’t — nobody’s left to audit me.',
        'Requisition approved. Try to bring some of it back.',
        'I count every round on this ship. Make these count.',
        'Medbay’s self-service now. Mind the stains.',
      ],
      low: ['You’re one bad corridor from a toe tag. Take the plating.', 'I’m not filling out the form for you. Patch up.'],
      synergy: ['Efficient. I like efficient.', 'Now you’re getting value out of my shelves.'],
      guardian: ['You dropped something that size? Top shelf, then.', 'For that, you get the stock I hide from officers.'],
    },
  }),
});

// ── Slots ────────────────────────────────────────────────────────────────────

/** Five inputs a Core boon can own. `weapon` is the trigger; the rest are ability slots. */
export type BoonSlot = 'weapon' | AbilitySlot;
export const BOON_SLOTS: readonly BoonSlot[] = Object.freeze(['weapon', ...ABILITY_SLOTS] as const);
/** Key label per slot, for cards and the HUD. */
export const SLOT_KEYS: Readonly<Record<BoonSlot, string>> = Object.freeze({ weapon: 'LMB', dash: 'SHIFT', tactical: 'Q', power: 'F', overdrive: 'V' });
/** "an Ordnance Core", "a Thermal Core". */
export const withArticle = (name: string): string => `${/^[AEIOU]/i.test(name) ? 'an' : 'a'} ${name}`;
export const SLOT_NAMES: Readonly<Record<BoonSlot, string>> = Object.freeze({ weapon: 'Weapon', dash: 'Dash', tactical: 'Tactical', power: 'Power', overdrive: 'Overdrive' });

export const WEAPON_CORES: readonly MutationId[] = Object.freeze(CORE_DIVISION_IDS.map((id) => DIVISIONS[id].weaponCore!));

/** Offer / rank key of an equipped ability. Mutations use their own id as the key. */
export const abilityKey = (id: AbilityId): string => `ability:${id}`;
export const abilityOfKey = (key: string): AbilityId | undefined => {
  const id = key.startsWith('ability:') ? key.slice(8) : '';
  return Object.hasOwn(ABILITY_CATALOG, id) ? id as AbilityId : undefined;
};

// ── Boon classification ──────────────────────────────────────────────────────

/**
 * core       owns a slot (weapon infusion; abilities are Cores too but live in the kit, not here)
 * amplifier  passive that builds on its Division's status
 * augment    changes how one equipped ability behaves
 * support    Logistics: sustain and tempo, no Division status
 * crosslink  needs a Core and a second boon from each of two Divisions
 * singular   one capstone per Division; needs five of its boons including two Cores
 */
export type BoonClass = 'core' | 'amplifier' | 'augment' | 'support' | 'crosslink' | 'singular';
export type BoonMeta = Readonly<{
  division: DivisionId;
  class: BoonClass;
  slot: BoonSlot | 'passive';
  /** Cross-links: the second Division. */
  resonant?: true;
  logisticsFollowup?: true;
  partner?: DivisionId;
  /**
   * Offered only while the build holds at least one of these keys: `ability:<id>` (equipped),
   * a MutationId (owned) or `slot:<AbilitySlot>` (slot filled by any non-neutral ability).
   */
  needs?: readonly string[];
  status?: StatusRequirements;
}>;

const core = (division: CoreDivisionId): BoonMeta => ({ division, class: 'core', slot: 'weapon' });
const amp = (division: CoreDivisionId, status?: StatusRequirements, needs?: readonly string[]): BoonMeta => ({ division, class: 'amplifier', slot: 'passive', status, needs });
const aug = (division: DivisionId, slot: AbilitySlot, ...needs: string[]): BoonMeta => ({ division, class: division === 'logistics' ? 'support' : 'augment', slot, needs });
const support = (): BoonMeta => ({ division: 'logistics', class: 'support', slot: 'passive' });
const link = (division: CoreDivisionId, partner: DivisionId, status: StatusRequirements, resonant?: true): BoonMeta => ({ division, partner, class: 'crosslink', slot: 'passive', status, resonant });
const singular = (division: CoreDivisionId, status: StatusRequirements): BoonMeta => ({ division, class: 'singular', slot: 'passive', status });

/** Every live boon. Retired boons fall back to `boonMeta()`'s family default. */
export const BOON_META: Readonly<Partial<Record<MutationId, BoonMeta>>> = Object.freeze({
  // Ordnance
  breacher: core('breacher'),
  'chain-reaction': amp('breacher', [['launch']]), 'seismic-impact': amp('breacher', [['launch']]), 'bull-rush': amp('breacher'),
  'ricochet-rounds': amp('breacher'), 'implosion-grenade': amp('breacher'),
  'siege-plow': aug('breacher', 'power', 'ability:bulwark'), 'fault-line': aug('breacher', 'tactical', 'ability:seismic-slam'),
  afterquake: aug('breacher', 'tactical', 'ability:seismic-slam'), 'reinforced-bulwark': aug('breacher', 'power', 'ability:bulwark'),
  // Cryogenics
  cryogenic: core('cryo'),
  shattershot: amp('cryo', [['chill']]), 'ice-lance': amp('cryo', [['chill']]), 'glacial-wake': amp('cryo'),
  'shard-harvest': aug('cryo', 'tactical', 'ability:cryo-nova', 'ability:whiteout', 'cryogenic'), 'ice-road': aug('cryo', 'power', 'ability:glacier'),
  'spreading-nova': aug('cryo', 'tactical', 'ability:cryo-nova'), 'twin-glacier': aug('cryo', 'power', 'ability:glacier'),
  // Thermal
  incendiary: core('pyro'),
  scavenger: amp('pyro', [['burn']]), combustion: amp('pyro', [['burn']]), 'volatile-remains': amp('pyro'), fragmentation: amp('pyro'),
  'ember-relay': aug('pyro', 'power', 'ability:napalm-charge', 'ability:afterburn', 'ability:meltdown'), 'meltdown-core': aug('pyro', 'overdrive', 'ability:meltdown'),
  'scorched-fan': aug('pyro', 'tactical', 'ability:flashfire'), 'napalm-triplet': aug('pyro', 'power', 'ability:napalm-charge'),
  // Power Grid
  'arc-filament': core('arc'),
  'ball-lightning': amp('arc', [['shock']], ['arc-filament']), aftershock: amp('arc'), crossfire: amp('arc'),
  'pilgrim-pylon': aug('arc', 'power', 'ability:tesla-pylon'), 'live-wire': aug('arc', 'tactical', 'ability:overload'),
  'forked-overload': aug('arc', 'tactical', 'ability:overload'), 'twin-pylon': aug('arc', 'power', 'ability:tesla-pylon'),
  // Logistics
  'breach-harvest': support(), 'phase-drain': support(), 'adrenaline-surge': support(), 'shock-absorber': support(), 'piercing-rounds': support(),
  'reserve-thruster': aug('logistics', 'dash'), 'impact-thruster': aug('logistics', 'dash'),
  'blitz-reset': aug('logistics', 'tactical', 'slot:tactical'), 'gravity-anchor': aug('logistics', 'power', 'slot:power'),
  // Cross-links
  'flashover': link('cryo', 'pyro', [['freeze'], ['burn']], true), // Shattershot alone cannot fire it: only a frozen enemy's death does.
  'cold-circuit': link('cryo', 'arc', [['chill'], ['shock']], true),
  'avalanche': link('cryo', 'breacher', [['chill'], ['launch']], true),
  'live-fuse': link('pyro', 'arc', [['burn'], ['shock']], true),
  'comet-trail': link('pyro', 'breacher', [['burn'], ['launch']], true),
  'icebreaker': link('cryo', 'logistics', [['chill']]),
  'backdraft': link('pyro', 'logistics', [['burn']]),
  'return-stroke': { ...link('arc', 'logistics', [['shock']]), logisticsFollowup:true },
  'deck-vise': { ...link('breacher', 'logistics', [['launch']]), logisticsFollowup:true, needs:['slot:power'] },
  'frost-pocket': { ...link('cryo', 'logistics', [['chill']]), logisticsFollowup:true },
  'flash-vent': { ...link('pyro', 'logistics', [['burn']]), logisticsFollowup:true },
  'jumper-cable': link('arc', 'logistics', [['shock']]),
  'body-check': link('breacher', 'logistics', [['launch']]),
  'short-circuit': link('arc', 'breacher', [['launch']], true),
  'thermal-shock': link('cryo', 'pyro', [['chill'], ['burn']]), superconductor: link('cryo', 'arc', [['chill'], ['shock']]), 'brittle-impact': link('cryo', 'breacher', [['chill'], ['launch']]),
  'plasma-arc': link('pyro', 'arc', [['burn'], ['shock']]), 'meteor-slam': link('pyro', 'breacher', [['burn'], ['launch']]), 'ground-fault': link('arc', 'breacher', [['launch']]),
  // Singulars
  'demolition-protocol': singular('breacher', [['launch']]), 'zero-kelvin': singular('cryo', [['freeze', 'shatter']]), firestorm: singular('pyro', [['burn']]), 'storm-network': singular('arc', [['shock']]),
});

const FAMILY_DIVISION = { Kinetic: 'breacher', Cryo: 'cryo', Reactor: 'pyro', Recovery: 'logistics' } as const;
/** Classification of any boon, including retired ones still held by old saves. */
export function boonMeta(id: MutationId): BoonMeta {
  const known = BOON_META[id];
  if (known) return known;
  const definition = MUTATION_CATALOG[id];
  return { division: definition.rig ?? FAMILY_DIVISION[definition.family], class: definition.abilityOnly ? 'augment' : 'amplifier', slot: 'passive' };
}
export const isLiveBoon = (id: MutationId): boolean => Object.hasOwn(BOON_META, id) && !MUTATION_CATALOG[id].retired;
export const LIVE_BOON_IDS: readonly MutationId[] = Object.freeze((Object.keys(BOON_META) as MutationId[]).filter(isLiveBoon));
export const crosslinkDivisions = (id: MutationId): readonly [CoreDivisionId, DivisionId] | undefined => {
  const meta = BOON_META[id];
  return meta?.class === 'crosslink' && meta.partner ? [meta.division as CoreDivisionId, meta.partner] : undefined;
};
/** Source pairs include stations without widening Division membership. */
export function crosslinkSources(id: MutationId | StationLinkId): readonly [LinkSourceId, LinkSourceId] | undefined {
  if(!isStationLinkId(id))return crosslinkDivisions(id);
  const card=stationCard(id);
  return card?.kind==='station-link'?card.definition.sources:undefined;
}

export const CROSSLINK_IDS: readonly MutationId[] = Object.freeze(LIVE_BOON_IDS.filter((id) => BOON_META[id]!.class === 'crosslink'));
export const SINGULAR_IDS: readonly MutationId[] = Object.freeze(LIVE_BOON_IDS.filter((id) => BOON_META[id]!.class === 'singular'));

// ── Kit ──────────────────────────────────────────────────────────────────────

const STARTING_KIT: AbilityKit = Object.freeze({ dash: NEUTRAL_DASH });
/** Abilities per slot. A legacy `rig` build expands to that rig's full kit; a bare build starts with the neutral dash. */
export function kitOf(build: BuildState): AbilityKit {
  if (build.kit) return build.kit;
  return build.rig ? RIG_CATALOG[build.rig].abilities : STARTING_KIT;
}
export const isNeutralAbility = (id: AbilityId | undefined): boolean => !!id && ABILITY_CATALOG[id].neutral === true;
/** A Division ability a Cache can deal, as opposed to the neutral dash every marine starts with. */
export const isDraftableAbility = (id: unknown): id is AbilityId => typeof id === 'string' && Object.hasOwn(ABILITY_CATALOG, id) && ABILITY_CATALOG[id as AbilityId].neutral !== true;
/** Division that owns an equipped ability; neutral kit pieces belong to none. */
export const abilityDivision = (id: AbilityId): CoreDivisionId | undefined => isNeutralAbility(id) ? undefined : ABILITY_CATALOG[id].rig;
/** Equipped non-neutral abilities. */
export function equippedAbilities(build: BuildState): readonly AbilityId[] {
  const kit = kitOf(build);
  return ABILITY_SLOTS.map((slot) => kit[slot]).filter((id): id is AbilityId => !!id && !isNeutralAbility(id));
}
export const ownedWeaponCore = (build: BuildState): MutationId | undefined => WEAPON_CORES.find((id) => build.mutations.includes(id));

/** True when the build holds this key: an owned boon, an equipped ability, or `slot:<slot>` filled by a Division ability. */
export function holdsKey(build: BuildState, key: string): boolean {
  if (key.startsWith('slot:')) {
    const held = kitOf(build)[key.slice(5) as AbilitySlot];
    return !!held && !isNeutralAbility(held);
  }
  const ability = abilityOfKey(key);
  if (ability) return Object.values(kitOf(build)).includes(ability);
  return build.mutations.includes(key as MutationId);
}

/** A Core is a weapon infusion or an equipped ability of that Division. */
export function ownsCore(build: BuildState, division: CoreDivisionId): boolean {
  return build.mutations.includes(DIVISIONS[division].weaponCore!) || equippedAbilities(build).some((id) => ABILITY_CATALOG[id].rig === division);
}
export const coreDivisions = (build: BuildState): readonly CoreDivisionId[] => CORE_DIVISION_IDS.filter((id) => ownsCore(build, id));
/** Cores held from one Division: its weapon infusion plus its equipped abilities. */
export const coreCount = (build: BuildState, division: CoreDivisionId): number =>
  Number(build.mutations.includes(DIVISIONS[division].weaponCore!)) + equippedAbilities(build).filter((id) => ABILITY_CATALOG[id].rig === division).length;

/** Boons and abilities held from one Division. Cross-links count for both of their Divisions. */
export function divisionCount(build: BuildState, division: DivisionId): number {
  let count = division === 'logistics' ? 0 : equippedAbilities(build).filter((id) => ABILITY_CATALOG[id].rig === division).length;
  for (const id of build.mutations) {
    const meta = boonMeta(id);
    if (meta.division === division || meta.partner === division) count += 1;
  }
  return count;
}
/** First depth (zero-based) whose Cache can be taken as a hazard Cache. Shared by the draft tuning and save validation. */
export const HAZARD_MIN_DEPTH = 3;
export const RESONANCE_THRESHOLD = 3;
/** Resonant Cross-links unlock in sector 8. */
export const RESONANT_CROSSLINK_MIN_DEPTH = 7;
export const LOGISTICS_FOLLOWUP_MIN_DEPTH = 7;
export const crosslinkMinDepth = (meta: BoonMeta) => meta.logisticsFollowup ? LOGISTICS_FOLLOWUP_MIN_DEPTH : meta.resonant ? RESONANT_CROSSLINK_MIN_DEPTH : CROSSLINK_MIN_DEPTH;
export const CROSSLINK_MIN_DEPTH = 4;
/** A Cross-link needs a Core plus one more boon (this many in total) from each of its two Divisions. */
export const CROSSLINK_THRESHOLD = 2;
/** One Logistics card is enough: at two, 8 offers reached 30 bot runs and the dash maneuvers arrived at sector 14 or later. */
export const LOGISTICS_LINK_THRESHOLD = 1;
export const logisticsCardCount = (build: BuildState): number => build.mutations.filter(id => isLiveBoon(id) && boonMeta(id).division === 'logistics').length;
/** A Singular needs this many boons from its Division, at least SINGULAR_CORES of them Cores. */
export const SINGULAR_THRESHOLD = 5;
export const SINGULAR_CORES = 2;
/** Division set bonus (replaces the old family sets). */
export const resonant = (build: BuildState, division: DivisionId): boolean => divisionCount(build, division) >= RESONANCE_THRESHOLD;

/**
 * One Division for consumers that can only show a single identity (marine armour accent, backpack,
 * portrait). Abilities weigh 2, the weapon Core 1; ties go to the later slot (overdrive first).
 */
export function dominantDivision(build: BuildState): CoreDivisionId | null {
  const kit = kitOf(build);
  const score = new Map<CoreDivisionId, number>();
  const add = (id: CoreDivisionId, amount: number) => score.set(id, (score.get(id) ?? 0) + amount);
  for (const ability of equippedAbilities(build)) add(ABILITY_CATALOG[ability].rig, 2);
  const weapon = ownedWeaponCore(build);
  if (weapon) add(boonMeta(weapon).division as CoreDivisionId, 1);
  let best: CoreDivisionId | null = null, bestScore = 0;
  const order = [...ABILITY_SLOTS].reverse().map((slot) => kit[slot]).filter((id): id is AbilityId => !!id && !isNeutralAbility(id)).map((id) => ABILITY_CATALOG[id].rig);
  for (const id of [...order, ...CORE_DIVISION_IDS]) {
    const value = score.get(id) ?? 0;
    if (value > bestScore) { best = id; bestScore = value; }
  }
  return best;
}

// ── Requirements ─────────────────────────────────────────────────────────────

/** Any Core from the Division stands in for its weapon Core as a status source. Lightning Rod bolts have no stand-in. */
const CORE_STAND_IN: Readonly<Partial<Record<MutationId, CoreDivisionId>>> = Object.freeze({ incendiary: 'pyro', cryogenic: 'cryo', breacher: 'breacher' });
export function prerequisiteSatisfied(id: MutationId, build: BuildState): boolean {
  if (build.mutations.includes(id)) return true;
  const division = CORE_STAND_IN[id];
  return !!division && ownsCore(build, division);
}

type CoreStatus = 'launch' | 'chill' | 'freeze' | 'shatter' | 'burn' | 'shock';
/** Every group is required, with any one status within a group sufficient. */
type StatusRequirements = readonly (readonly CoreStatus[])[];
const DIVISION_STATUS:Readonly<Record<CoreDivisionId,CoreStatus>>={breacher:'launch',cryo:'chill',pyro:'burn',arc:'shock'};

export const STATUS_SOURCES:Readonly<Partial<Record<AbilityId | MutationId,readonly CoreStatus[]>>> = {
  ram:['launch','shock'], 'seismic-slam':['launch'], bulwark:['launch'], railbreaker:['launch'],
  'frost-trail':['chill'], 'cryo-nova':['chill','freeze'], glacier:['chill'], whiteout:['chill','freeze'],
  afterburn:['burn'], flashfire:['shock','launch'], 'napalm-charge':['burn'], meltdown:['burn'],
  'static-step':['shock'], overload:['shock'], 'tesla-pylon':['shock'],
  breacher:['launch'], cryogenic:['chill','freeze'], incendiary:['burn'], 'arc-filament':['shock'],
  'siege-plow':['launch'], 'scorched-fan':['burn'], 'fault-line':['shock'], 'live-wire':['shock'],
  afterquake:['launch'], 'reinforced-bulwark':['launch'], 'spreading-nova':['launch'], 'impact-thruster':['launch'],
  'gravity-anchor':['launch','shock'], 'forked-overload':['launch'], 'shard-harvest':['chill'], 'ice-road':['chill'], 'ember-relay':['burn'],
  shattershot:['shatter'], 'ice-lance':['chill'], scavenger:['burn'], combustion:['launch'],
  'ball-lightning':['launch','shock'], aftershock:['launch'], fragmentation:['launch'], 'volatile-remains':['launch'],
  'bull-rush':['launch'], 'shock-absorber':['launch','chill','freeze'],
  'flashover': ['burn'],
  'cold-circuit': ['freeze'],
  'avalanche': ['chill'],
  'live-fuse': ['burn'],
  'comet-trail': ['burn'],
  'short-circuit': ['shock'],
  'thermal-shock':['shatter','launch'], superconductor:['chill'], 'plasma-arc':['burn'],
  'brittle-impact':['shatter','freeze'], 'meteor-slam':['burn'], 'ground-fault':['shock'],
  'demolition-protocol':['launch'], 'zero-kelvin':['freeze'], firestorm:['burn'], 'storm-network':['shock'],
  // The dash maneuvers: Icebreaker freezes a chilled enemy and shatters a frozen one; Backdraft's blast ignites and launches the pack.
  'return-stroke':['shock'], 'frost-pocket':['freeze'], 'flash-vent':['burn'], icebreaker:['freeze','shatter'], backdraft:['burn','launch'], 'jumper-cable':['shock'], 'body-check':['launch'],
};

export function canApply(build:BuildState,status:CoreStatus,excluding?:MutationId):boolean {
  const available=new Set<CoreStatus>();
  for(const id of equippedAbilities(build)){
    if(id==='glacier'&&holdsKey(build,'ice-road'))continue;
    for(const entry of STATUS_SOURCES[id]??[])available.add(entry);
  }
  let changed=true;
  while(changed&&!available.has(status)){
    changed=false;
    for(const id of build.mutations){
      if(id===excluding||!STATUS_SOURCES[id]||inertWith(build,id))continue;
      const meta=boonMeta(id);
      if(meta.needs?.length&&!meta.needs.some(key=>holdsKey(build,key)))continue;
      if(meta.status?.some(group=>!group.some(entry=>available.has(entry))))continue;
      if(id==='shard-harvest'&&!available.has('freeze'))continue;
      for(const entry of STATUS_SOURCES[id]??[])if(!available.has(entry)){available.add(entry);changed=true;}
    }
  }
  return available.has(status);
}

export const appliesStatus=(build:BuildState,division:DivisionId):boolean=>division!=='logistics'&&canApply(build,DIVISION_STATUS[division]);

// These are runtime replacements, separate from legacy mutually exclusive augment pairs.
const TRANSFORMATIVE_EFFECTS: Readonly<Partial<Record<AugmentId, Readonly<{ inert: readonly MutationId[]; ability?: AbilityId }>>>> = Object.freeze({
  'siege-plow': { inert: [] }, 'fault-line': { inert: [] },
  'shard-harvest': { inert: [] }, 'ice-road': { inert: [], ability: 'glacier' },
  'ember-relay': { inert: [] }, 'meltdown-core': { inert: [] },
  'pilgrim-pylon': { inert: [] }, 'live-wire': { inert: ['forked-overload'], ability: 'overload' },
});
export const inertWith = (build: BuildState, id: MutationId): MutationId | undefined =>
  TRANSFORMATIVE_AUGMENT_IDS.find(augment => build.mutations.includes(augment) && TRANSFORMATIVE_EFFECTS[augment]?.inert.includes(id));
export const abilityInert = (build: BuildState, ability: AbilityId): boolean =>
  TRANSFORMATIVE_AUGMENT_IDS.some(augment => build.mutations.includes(augment) && TRANSFORMATIVE_EFFECTS[augment]?.ability === ability);

/** An independently fitted Cryogenics producer, not chill from another link. */
export function cryogenicsChillProvider(build: BuildState): string | undefined {
  const ability = equippedAbilities(build).find(id =>
    isCryoChillProducer(id) && ABILITY_CATALOG[id].rig === 'cryo' && !abilityInert(build, id) && STATUS_SOURCES[id]?.includes('chill'));
  if (ability) return ABILITY_CATALOG[ability].name;
  for (const id of build.mutations) {
    const meta = boonMeta(id);
    if (!isCryoChillProducer(id) || meta.division !== 'cryo' || meta.class === 'crosslink' || meta.class === 'singular' ||
        !STATUS_SOURCES[id]?.includes('chill') || inertWith(build, id) ||
        (id === 'shard-harvest' && !canApply(build, 'freeze', id)) || unmetRequirement(id, build)) continue;
    return MUTATION_CATALOG[id].name;
  }
}

export function iceStitchChecklist(build: BuildState, depth: number, tools: readonly string[]) {
  const provider = cryogenicsChillProvider(build);
  return [
    { met: tools.includes(SPOTTER_SIGHT.id), label: 'Spotter Sight', missing: 'Needs Spotter Sight' },
    { met: !!provider, label: provider ? `Cryogenics chill from ${provider}` : 'Cryogenics chill', missing: 'Needs a Cryogenics chill producer' },
    { met: depth >= ICE_STITCH.minDepth, label: `Sector ${ICE_STITCH.minDepth + 1}`, missing: `Needs sector ${ICE_STITCH.minDepth + 1}` },
  ] as const;
}

/** Why a boon cannot be offered yet, phrased for a card ("Needs …"); undefined when it can. */
export function unmetRequirement(id: MutationId, build: BuildState, depth?: number): string | undefined {
  const definition = MUTATION_CATALOG[id], meta = boonMeta(id);
  const replacement = inertWith(build, id);
  if (replacement) return `Replaced by ${MUTATION_CATALOG[replacement].name}`;
  const replaced = TRANSFORMATIVE_EFFECTS[id as AugmentId]?.inert.find(augment => build.mutations.includes(augment));
  if (replaced) return `Would replace ${MUTATION_CATALOG[replaced].name}`;
  const missingStatus = () => {
    const group = meta.status?.find(group => !group.some(status => canApply(build, status, id)));
    return group && `Needs a way to ${group.join(' or ')} enemies`;
  };
  if (meta.class === 'amplifier' && meta.division !== 'logistics') {
    const division = meta.division, name = DIVISIONS[division].short;
    if (!ownsCore(build, division)) return `Needs ${withArticle(name)} Core`;
    const missing = missingStatus();
    if (missing) return missing;
  }
  if (meta.class === 'crosslink' && meta.partner) {
    if(meta.logisticsFollowup){
      const division=meta.division as CoreDivisionId, name=DIVISIONS[division].short;
      if(!ownsCore(build,division))return `Needs ${withArticle(name)} Core`;
      if(!resonant(build,division))return `Needs ${name} Resonance (${divisionCount(build,division)}/${RESONANCE_THRESHOLD} ${name} boons)`;
      if(logisticsCardCount(build)<LOGISTICS_LINK_THRESHOLD)return 'Needs a Logistics card';
      const slot=meta.needs?.find(key=>!holdsKey(build,key));
      if(slot?.startsWith('slot:'))return `Needs ${withArticle(SLOT_NAMES[slot.slice(5) as AbilitySlot])} ability`;
      return missingStatus() ?? (depth!==undefined&&depth<crosslinkMinDepth(meta)?`Needs sector ${crosslinkMinDepth(meta)+1}`:undefined);
    }
    for (const division of [meta.division as CoreDivisionId, meta.partner]) {
      if (division === 'logistics') {
        const held = logisticsCardCount(build);
        if (held < LOGISTICS_LINK_THRESHOLD) return LOGISTICS_LINK_THRESHOLD === 1 ? 'Needs a Logistics card' : `Needs ${LOGISTICS_LINK_THRESHOLD} Logistics cards (${held}/${LOGISTICS_LINK_THRESHOLD})`;
        if (depth !== undefined && depth < CROSSLINK_MIN_DEPTH) return `Needs sector ${CROSSLINK_MIN_DEPTH + 1}`;
        continue;
      }
      if (!ownsCore(build, division)) return `Needs ${withArticle(DIVISIONS[division].short)} Core`;
      const held = divisionCount(build, division);
      if (held < CROSSLINK_THRESHOLD) return `Needs ${CROSSLINK_THRESHOLD} ${DIVISIONS[division].short} boons (${held}/${CROSSLINK_THRESHOLD})`;
    }
    if (meta.resonant) for (const division of [meta.division, meta.partner]) {
      if (!resonant(build, division)) return `Needs ${DIVISIONS[division].short} Resonance (${divisionCount(build, division)}/${RESONANCE_THRESHOLD} ${DIVISIONS[division].short} boons)`;
    }
    return missingStatus();
  }
  if (meta.class === 'singular') {
    const division = meta.division as CoreDivisionId, cores = coreCount(build, division), held = divisionCount(build, division);
    if (cores < SINGULAR_CORES) return `Needs ${SINGULAR_CORES} ${DIVISIONS[division].short} Cores (${cores}/${SINGULAR_CORES})`;
    if (held < SINGULAR_THRESHOLD) return `Needs ${SINGULAR_THRESHOLD} ${DIVISIONS[division].short} boons (${held}/${SINGULAR_THRESHOLD})`;
    return missingStatus();
  }
  if (meta.needs?.length && !meta.needs.some((key) => holdsKey(build, key))) {
    const first = meta.needs[0], ability = abilityOfKey(first);
    return ability ? `Needs ${ABILITY_CATALOG[ability].name} equipped` : first.startsWith('slot:') ? `Needs ${withArticle(SLOT_NAMES[first.slice(5) as AbilitySlot])} ability` : `Needs ${MUTATION_CATALOG[first as MutationId].name}`;
  }
  const missing = (definition.requires ?? []).find((required) => !prerequisiteSatisfied(required, build));
  if (missing) return `Needs ${MUTATION_CATALOG[missing].name}`;
  if (definition.requiresAny?.length && !definition.requiresAny.some((required) => prerequisiteSatisfied(required, build))) {
    const live = definition.requiresAny.find(isLiveBoon) ?? definition.requiresAny[0];
    return `Needs ${MUTATION_CATALOG[live].name}`;
  }
  return undefined;
}
export const requirementsMet = (id: MutationId, build: BuildState, depth?: number): boolean => unmetRequirement(id, build, depth) === undefined;

/** Owned boons that would stop working if this Core left the build; a Core with dependants is never offered for replacement. */
export function dependantsOf(build: BuildState, coreKey: string): readonly MutationId[] {
  const ability = abilityOfKey(coreKey);
  const without: BuildState = ability
    ? { ...build, rig: undefined, kit: Object.fromEntries(Object.entries(kitOf(build)).filter(([, id]) => id !== ability)) }
    : { ...build, mutations: build.mutations.filter((id) => id !== coreKey) };
  return without.mutations.filter((id) => !requirementsMet(id, without));
}

// ── Rarity, level, potency ───────────────────────────────────────────────────

export type RarityDefinition = Readonly<{ tier: RarityTier; id: 'standard' | 'enhanced' | 'prototype' | 'experimental'; name: string; multiplier: number; color: string }>;
/** Rarity is rolled per offer and multiplies the boon's scalable numbers. Gold stays reserved for the top tier. */
export const RARITIES: readonly RarityDefinition[] = Object.freeze([
  { tier: 0, id: 'standard', name: 'Standard', multiplier: 1, color: '#9aa6b2' },
  { tier: 1, id: 'enhanced', name: 'Enhanced', multiplier: 1.3, color: '#e8fbff' },
  { tier: 2, id: 'prototype', name: 'Prototype', multiplier: 1.6, color: '#e08bff' },
  { tier: 3, id: 'experimental', name: 'Experimental', multiplier: 2, color: '#ffd27a' },
] as const);
/** Overclock levels add to the rarity multiplier with shrinking gains: +35%, +25%, +20%. */
export const LEVEL_BONUS: readonly number[] = Object.freeze([0, 0.35, 0.6, 0.8]);
export const MAX_LEVEL = LEVEL_BONUS.length;

const STANDARD_RANK: BoonRank = Object.freeze({ tier: 0, level: 1 });
export const rankOf = (build: BuildState, key: string): BoonRank => (build.ranks && Object.hasOwn(build.ranks, key) ? build.ranks[key] : STANDARD_RANK);
export const potencyOfRank = (rank: BoonRank): number => RARITIES[rank.tier].multiplier + LEVEL_BONUS[Math.max(1, Math.min(MAX_LEVEL, rank.level)) - 1];

const potencyCache = new WeakMap<BuildState, Map<string, number>>();
/**
 * Multiplier (≥ 1) for a boon's or ability's scalable numbers. Builds are immutable snapshots, so the
 * result is cached per build object: safe to call from per-hit and per-frame paths.
 */
export function potency(build: BuildState, key: string): number {
  if (!build.ranks || !Object.hasOwn(build.ranks, key)) return 1;
  const ability = abilityOfKey(key);
  if (!(ability ? isScalableAbility(ability) : isScalableBoon(key as MutationId))) return 1;
  let cache = potencyCache.get(build);
  if (!cache) {
    if (!Object.isFrozen(build) || !Object.isFrozen(build.ranks) || !Object.values(build.ranks).every(Object.isFrozen)) return potencyOfRank(rankOf(build, key));
    potencyCache.set(build, cache = new Map());
  }
  let value = cache.get(key);
  if (value === undefined) cache.set(key, value = potencyOfRank(rankOf(build, key)));
  return value;
}
export const abilityPotency = (build: BuildState, ability: AbilityId): number => potency(build, abilityKey(ability));

/** Returns a build whose `ranks` holds this rank; Standard level 1 is stored as absence. */
export function withRank(build: BuildState, key: string, rank: BoonRank | undefined): BuildState {
  const ranks: Record<string, BoonRank> = { ...build.ranks };
  if (!rank || (rank.tier === 0 && rank.level <= 1)) delete ranks[key];
  else ranks[key] = Object.freeze({ tier: rank.tier, level: rank.level });
  const { ranks: _previous, ...rest } = build;
  return Object.keys(ranks).length ? { ...rest, ranks: Object.freeze(ranks) } : rest;
}

// ── Reward sources ───────────────────────────────────────────────────────────

/** What a draft room pays out: a Division Cache, a Logistics drop, or an Overclock Module. */
export type RewardSourceId = DivisionId | 'overclock' | StationId;
export const REWARD_SOURCE_IDS: readonly RewardSourceId[] = Object.freeze([...DIVISION_IDS, 'overclock', ...STATION_IDS] as const);
export type RewardSourceDefinition = Readonly<{ id: RewardSourceId; name: string; summary: string; color: string }>;
export function rewardSource(id: RewardSourceId): RewardSourceDefinition {
  if (id === 'overclock') return { id, name: 'Overclock Module', summary: 'Level up one boon you already hold.', color: '#ffd27a' };
  if (isStationId(id)) {
    const station = STATIONS[id];
    return { id, name: station.name + ' Cache', summary: `A named ${station.name} card and two shared choices.`, color: station.color };
  }
  const definition = DIVISIONS[id];
  return id === 'logistics'
    ? { id, name: 'Logistics Drop', summary: 'Armour, sustain and tempo upgrades.', color: definition.color }
    : { id, name: `${definition.short} Cache`, summary: `${definition.status}. ${definition.fantasy}.`, color: definition.color };
}

export const isTransformativeAugment = (id: MutationId): boolean => (TRANSFORMATIVE_AUGMENT_IDS as readonly string[]).includes(id);

export function stationLinkChecklist(id: StationLinkId, build: BuildState, depth: number, tools: readonly string[] = build.stationCards ?? []) {
  if (id === ICE_STITCH.id) return iceStitchChecklist(build, depth, tools);
  const card = stationCard(id);
  if (card?.kind !== 'station-link') return [];
  const definition = card.definition;
  const items = definition.requiresAll.flatMap(requirement => {
    const prerequisite = requirement.kind === 'card' || requirement.kind === 'form' ? unmetRequirement(requirement.id, build) : undefined;
    let label: string, met: boolean;
    if (requirement.kind === 'tool') {
      label = stationCard(requirement.id)!.definition.name;
      met = tools.includes(requirement.id);
    } else if (requirement.kind === 'slot') {
      label = 'Power equipped';
      met = equippedPower(build);
    } else if (requirement.kind === 'card') {
      label = MUTATION_CATALOG[requirement.id].name;
      met = build.mutations.includes(requirement.id) && !unmetRequirement(requirement.id, build);
    } else if (requirement.kind === 'form') {
      label = requirement.id === 'ricochet-rounds' ? 'Bank Shot fitted with Wall Bank' : 'Ball Lightning fitted with Dash Relay';
      met = build.mutations.includes(requirement.id) && handlingOf(build, requirement.id) === requirement.form &&
        !unmetRequirement(requirement.id, build);
    } else {
      label = DIVISIONS[requirement.division].short + ' ' + requirement.status;
      const ability = equippedAbilities(build).find(key => ABILITY_CATALOG[key].rig === requirement.division &&
        STATUS_SOURCES[key]?.includes(requirement.status) && !abilityInert(build, key));
      const mutation = build.mutations.find(key => {
        const meta = boonMeta(key);
        return meta.division === requirement.division && meta.class !== 'singular' && meta.class !== 'crosslink' &&
          STATUS_SOURCES[key]?.includes(requirement.status) && !inertWith(build, key) && !unmetRequirement(key, build);
      });
      const provider = ability ? ABILITY_CATALOG[ability].name : mutation ? MUTATION_CATALOG[mutation].name : undefined;
      met = !!provider;
      if (provider) label += ' from ' + provider;
    }
    return [...(prerequisite ? [{met: false, label: prerequisite, missing: prerequisite}] : []), { met, label, missing: 'Needs ' + label }];
  });
  return [...items, { met: depth >= definition.minDepth, label: `Sector ${definition.minDepth + 1}`,
    missing: `Needs sector ${definition.minDepth + 1}` }];
}

export function readyStationLinks(build: BuildState, depth: number, edition: StationEdition) {
  return stationLinks(edition).filter(link => !build.stationCards?.includes(link.id) &&
    stationLinkChecklist(link.id, build, depth).every(item => item.met));
}

/** Cycle stock by sector in the new edition without changing an older receipt. */
export function rotateStationLinks<T extends {id: StationLinkId}>(links: readonly T[], depth: number, edition: StationEdition, pin?: StationLinkId): T | undefined {
  if (edition < 6 || !links.length) return links[0];
  return links.find(link => link.id === pin) ?? links[depth % links.length];
}

const equippedPower = (build: BuildState) => {
  const power = kitOf(build).power;
  return !!power && !isNeutralAbility(power) && !abilityInert(build, power);
};

const STATION_TOOL_READY = {
  gunnery: (build: BuildState) => !!build.kit,
  'flight-deck': (build: BuildState) => {
    const dash = kitOf(build).dash;
    return !!dash && !abilityInert(build, dash);
  },
  fieldworks: equippedPower,
} satisfies Record<StationId,(build:BuildState)=>boolean>;

export const stationToolReady = (id: StationId, build: BuildState) => STATION_TOOL_READY[id](build);

export function stationStock(id: StationId, build: BuildState, depth: number, edition: StationEdition = STATION_CATALOG_EDITION, pin?: StationLinkId) {
  if (!stationsInEdition(edition).includes(id)) return undefined;
  const station = STATIONS[id];
  const cards = build.stationCards ?? [];
  // Protocol kits always carry the pistol and replenishable rifle. Current magazines are not a credential.
  if (!build.kit || depth < station.minimumDepth || !stationToolReady(id, build)) return undefined;
  if (!cards.includes(station.tool)) return stationCard(station.tool)?.kind === 'station-tool' ? station.tool : undefined;
  return rotateStationLinks(readyStationLinks(build, depth, edition).filter(link => link.sources.includes(id)), depth, edition, pin)?.id;
}

export function stationSignalText(id: StationId, build: BuildState, depth: number, pin?: StationLinkId) {
  const stock = stationStock(id, build, depth, STATION_CATALOG_EDITION, pin);
  const card = stock && stationCard(stock);
  return card ? `${STATIONS[id].name} · ${card.definition.name}${card.kind === 'station-link' ? ' ready' : ''}` : undefined;
}
