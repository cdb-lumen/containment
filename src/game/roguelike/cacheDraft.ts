import { isPayableStationCard, isStationId, stationsInEdition, STATION_CATALOG_EDITION, STATION_LINKS, STATIONS, stationCard, stationForLink, stationLinks, linkPartner, followUpKey, parseFollowUpKey, type StationEdition, type StationCardId, type StationId, type StationLinkId, type FollowUpStage, type FollowUpLedger } from './stations';
/**
 * Division Protocol draft engine: what a Cache, Logistics drop or Overclock Module offers.
 *
 * Pure and seeded. The same (seed, build, context) always yields the same three cards, so a reload
 * or a reroll replay can never change an offer. Design rules, in priority order:
 *  1. Fill the kit first — a Core for an empty slot leads the Cache while slots are empty.
 *  2. Surface the chase — an eligible Cross-link or Singular appears most of the time.
 *  3. Keep choices real — normally two Cores at most, always at most one replacement.
 *  4. Rarity is rolled per card and scales its numbers; bad luck raises the odds (pity).
 */
import type { AbilityId, RigId } from '../abilities/contract';
import { ABILITY_CATALOG, ABILITY_SLOTS, RIG_CATALOG } from '../abilities/catalog';
import { conflictingAugment, TRANSFORMATIVE_AUGMENT_IDS, TRANSFORMATIVE_AUGMENT_PAIRS, type AugmentId } from '../abilities/augmentCatalog';
import { MUTATION_CATALOG } from './mutationCatalog';
import { ABILITY_STATS, isScalableAbility } from '../abilities/abilityStats';
import { BOON_STATS, isScalableBoon, scaleStat } from './boonStats';
import {AMPLIFIER_IDS,HANDLING_IDS,isAmplifierId,isHandlingId,isSupportFormId,isHandlingForm,withHandling,withoutHandling,projectHandlingStats,type ModuleDecision,type ModuleHandling} from './handlingVariants';
import { addMutation, isValidBuildState } from './builds';
import {
  stationStock, rotateStationLinks, readyStationLinks, stationLinkChecklist, BOON_META, CORE_DIVISION_IDS, DIVISIONS, LIVE_BOON_IDS, MAX_LEVEL, CROSSLINK_MIN_DEPTH, crosslinkMinDepth, RESONANCE_THRESHOLD, SLOT_NAMES,
  abilityInert, abilityKey, abilityOfKey, boonMeta, divisionCount, resonant, equippedAbilities, isNeutralAbility, isTransformativeAugment,
  canApply, HAZARD_MIN_DEPTH, kitOf, ownedWeaponCore, ownsCore, potencyOfRank, rankOf, requirementsMet, unmetRequirement, WEAPON_CORES, withRank,
  type BoonClass, type BoonSlot, type CoreDivisionId, type DivisionId, type RewardSourceId,
} from './divisions';
import type { BuildState, HazardKind, MutationId, RarityTier } from './types';

export type DraftOffer = Readonly<{
  /** Stable id for DOM hooks and claims: a MutationId, `ability:<id>` or `overclock:<key>`. */
  key: string;
  kind: 'boon' | 'ability' | 'overclock' | 'station';
  station?: StationCardId;
  class: BoonClass | 'overclock';
  division: DivisionId;
  /** Cross-links: the second Division. */
  partner?: DivisionId;
  slot: BoonSlot | 'passive';
  /** Rolled rarity. Capstones and unscalable boons are always 0. Overclock offers carry the boon's current tier. */
  tier: RarityTier;
  /** This spread was generated after the Support handling cutover. */
  supportForms?: true;
  plainModule?: true;
  /** This card was inserted as the last fallback of the late move hold. */
  handlingHold?: true;
  mutation?: MutationId;
  ability?: AbilityId;
  /** Key of the owned Core this offer swaps out. */
  replaces?: string;
  /** Overclock: the key being levelled and the level it reaches. */
  target?: string;
  level?: number;
}>;
type OfferBase = Omit<DraftOffer, 'tier'>;
type Candidate = { offer: OfferBase; weight: number };

export type RewardCatalog = 'current' | 'historical';

export type CacheContext = Readonly<{
  seed: number;
  depth: number;
  stationEdition?: StationEdition;
  recipePin?: import('./stations').StationLinkId;
  stationKey?: StationCardId;
  /** The signal promised the card that supplies this link's missing part. */
  part?: import('./stations').StationLinkId;
  source: RewardSourceId;
  /** Pity counter from RunState.luck. */
  luck?: number;
  /** Keys shown by earlier rolls of this draft; rerolls prefer unseen cards. */
  exclude?: readonly string[];
  catalog?: RewardCatalog;
  /** Guardian Cache after an elite room: the best card is at least Prototype and a capstone always shows when eligible. */
  elite?: boolean;
  /** The second Cache of an Install bonus. After a late Core swap it leads with an augment for the new Core. */
  bonus?: boolean;
  reward?: HazardKind;
  /** Replay the pre-hold spread only to recover an already selected card from an older checkpoint. */
  legacyLateSpread?: boolean;
  handlingLateSpread?: boolean;
  /** Phase-two revision of the handling late-spread rule. */
  moduleLateSpread?: boolean;
  supportForms?: boolean;
  broodCatalog?: RewardCatalog;
}>;

/** Tunable draft weights and odds. Change numbers here, then re-measure with `npm run playtest:sim`. */
export const DRAFT_TUNING = Object.freeze({
  /** Hazard signal: enemies in that room hit this much harder; its Cache's scalable cards arrive this many tiers higher. */
  hazard: Object.freeze({minDepth:HAZARD_MIN_DEPTH,incomingDamage:1.35,rechargeRate:.6,enemyHealth:1.3,enemySpeed:1.25,lockMs:30000,swiftHeal:30,weaponDamage:.55,misfireCredits:90,tierBonus:1}),
  emptyCore: 9, emptyWeaponCore: 6, neutralDashCore: 5, replaceCore: 1.1,
  amplifier: 4, advancedAmplifierBase: 2.2, advancedAmplifierPerDepth: 0.22,
  augment: 4.5, transformativeAugment: 6, support: 4, crosslink: 8, singular: 7,
  /** Chance that an eligible capstone leads a Division Cache, and the first depth it can appear at. Guardian Caches always show one. */
  crosslinkChance: 0.42, crosslinkMinDepth: CROSSLINK_MIN_DEPTH, singularChance: 0.3, singularMinDepth: 8,
  maxCoresPerCache: 2, overclockMinDepth: 4,
  /** From this depth a Core swap also pays the Install bonus, so a finished kit can still learn a new button. */
  refitMinDepth: 10,
  /** From the refit depth, the chance that an ordinary Division Cache holds its last card for an augment of an equipped ability that has none. */
  lateAugmentChance: 0.6,
  /** From this depth (sector 14) every Cache prefers a card that changes play or a Module that levels one. */
  lateMoveMinDepth: 13,
  /** A Division signal promises at least this many cards from that Division. */
  signalMinCards: 2,
  /** Rarity thresholds at depth 0 with no luck, plus growth per depth and per luck point. */
  experimental: 0.01, experimentalPerDepth: 0.003, experimentalPerLuck: 0.004,
  prototype: 0.07, prototypePerDepth: 0.007, prototypePerLuck: 0.035,
  enhanced: 0.24, enhancedPerDepth: 0.012, enhancedPerLuck: 0.02,
  maxLuck: 8,
  signalDivision: 10, signalOwnedCore: 5, signalPerEmptyCore: 2, signalCapstone: 4, signalLogistics: 5, signalOverclock: 7,
  overclockCore: 3, overclockOther: 2,
});

// ── Seeded helpers ───────────────────────────────────────────────────────────

const uint = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function mix(seed: number, salt: number): number {
  let hash = (seed ^ salt) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35) >>> 0;
  return (hash ^ (hash >>> 16)) >>> 0;
}
function weighted<T extends { weight: number }>(items: readonly T[], random: () => number): T | undefined {
  let total = 0;
  for (const item of items) total += item.weight;
  if (!items.length || total <= 0) return items[0];
  let roll = random() * total, index = 0;
  for (; index < items.length - 1 && roll >= items[index].weight; index += 1) roll -= items[index].weight;
  return items[index];
}

// ── Candidates ───────────────────────────────────────────────────────────────

const boonOffer = (id: MutationId): OfferBase => {
  const meta = BOON_META[id] ?? boonMeta(id);
  return { key: id, kind: 'boon', class: meta.class, division: meta.division, ...(meta.partner ? { partner: meta.partner } : {}), slot: meta.slot, mutation: id };
};
const abilityOffer = (id: AbilityId): OfferBase => {
  const definition = ABILITY_CATALOG[id];
  return { key: abilityKey(id), kind: 'ability', class: 'core', division: definition.rig, slot: definition.slot, ability: id };
};

function boonWeight(id: MutationId, depth: number): number {
  const tuning = DRAFT_TUNING, meta = BOON_META[id]!;
  switch (meta.class) {
    case 'crosslink': return tuning.crosslink;
    case 'singular': return tuning.singular;
    case 'augment': return isTransformativeAugment(id) ? tuning.transformativeAugment : tuning.augment;
    case 'support': return tuning.support;
    default: return MUTATION_CATALOG[id].rarity === 'rare' ? tuning.advancedAmplifierBase + Math.max(0, Math.min(12, depth)) * tuning.advancedAmplifierPerDepth : tuning.amplifier;
  }
}
function available(build: BuildState, id: MutationId): boolean {
  if (build.mutations.includes(id)) return false;
  const rival = conflictingAugment(id);
  return !(rival && build.mutations.includes(rival)) && requirementsMet(id, build);
}

/** Check surviving boons against the completed replacement, without counting themselves. */
export function swapBreaks(build: BuildState, next: BuildState): readonly (MutationId | StationCardId)[] {
  const without = (state: BuildState, id: MutationId): BuildState => withoutHandling({ ...state, mutations: state.mutations.filter((held) => held !== id) }, id);
  const broken: (MutationId | StationCardId)[] = build.mutations.filter((id) => next.mutations.includes(id) && !unmetRequirement(id, without(build, id)) && !!unmetRequirement(id, without(next, id)));
  for(const link of STATION_LINKS) if(build.stationCards?.includes(link.id) &&
    stationLinkChecklist(link.id,next,Infinity).some(row=>!row.met))broken.push(link.id);
  return broken;
}

function installAbility(build: BuildState, ability: AbilityId): BuildState {
  const kit = kitOf(build), slot = ABILITY_CATALOG[ability].slot, held = kit[slot];
  const { rig: _legacyRig, ...rest } = build;
  const next = { ...rest, kit: Object.freeze({ ...kit, [slot]: ability }) };
  return held ? withRank(next, abilityKey(held), undefined) : next;
}

function replaceWeapon(build: BuildState, held: string, weapon: MutationId): BuildState {
  return withRank(withoutHandling({ ...build, mutations: [...build.mutations.filter((id) => id !== held), weapon] }, held), held, undefined);
}

const trulyEmpty = (build: BuildState, offer: OfferBase): boolean => offer.class === 'core' &&
  (offer.ability ? !kitOf(build)[ABILITY_CATALOG[offer.ability].slot] : !ownedWeaponCore(build));
const hasEmptySlot = (build: BuildState): boolean => !ownedWeaponCore(build) || ABILITY_SLOTS.some((slot) => !kitOf(build)[slot]);
const coreCountIn = (picked: readonly OfferBase[]): number => picked.filter((offer) => offer.class === 'core').length;

/** Cores this Division can still place: empty slots first, then swaps for Cores nothing depends on. */
function coreCandidates(build: BuildState, division: CoreDivisionId): Candidate[] {
  const tuning = DRAFT_TUNING, kit = kitOf(build), out: Candidate[] = [];
  const weapon = DIVISIONS[division].weaponCore!;
  if (available(build, weapon)) {
    const held = ownedWeaponCore(build);
    if (!held) out.push({ offer: boonOffer(weapon), weight: tuning.emptyWeaponCore });
    else if (!swapBreaks(build, replaceWeapon(build, held, weapon)).length) out.push({ offer: { ...boonOffer(weapon), replaces: held }, weight: tuning.replaceCore });
  }
  for (const slot of ABILITY_SLOTS) {
    const ability = RIG_CATALOG[division].abilities[slot], held = kit[slot];
    if (held === ability) continue;
    const next = installAbility(build, ability);
    // Legacy builds are allowed to carry combinations that cannot move into an explicit kit.
    if (!build.kit && !isValidBuildState(next)) continue;
    if (!held) out.push({ offer: abilityOffer(ability), weight: tuning.emptyCore });
    else if (isNeutralAbility(held)) out.push({ offer: abilityOffer(ability), weight: tuning.neutralDashCore });
    else if (!swapBreaks(build, next).length) out.push({ offer: { ...abilityOffer(ability), replaces: abilityKey(held) }, weight: tuning.replaceCore });
  }
  return out;
}
/** Amplifiers, augments and capstones of this Division the build qualifies for. */
function boonCandidates(build: BuildState, division: DivisionId, depth: number, catalog: RewardCatalog = 'current'): Candidate[] {
  return LIVE_BOON_IDS
    .filter((id) => {
      const meta = BOON_META[id]!;
      if ((catalog === 'historical' && meta.logisticsFollowup) || meta.class === 'core' || (meta.division !== division && meta.partner !== division)) return false;
      if ((meta.class === 'crosslink' && depth < crosslinkMinDepth(meta)) || (meta.class === 'singular' && depth < DRAFT_TUNING.singularMinDepth)) return false;
      return available(build, id) && !STATION_LINKS.some(link=>build.stationCards?.includes(link.id) &&
        stationLinkChecklist(link.id,{...build,mutations:[...build.mutations,id]},Infinity).some(row=>!row.met));
    })
    .map((id) => ({ offer: boonOffer(id), weight: boonWeight(id, depth) }));
}
const isCapstone = (offer: Pick<OfferBase, 'class'>): boolean => offer.class === 'crosslink' || offer.class === 'singular';
/** True when rarity changes this card's numbers. The reward screen shows a rarity only on such cards. */
export const scalable = (offer: Pick<OfferBase, 'class' | 'ability' | 'mutation'>): boolean => !isCapstone(offer) && (offer.ability ? isScalableAbility(offer.ability) : !!offer.mutation && isScalableBoon(offer.mutation));

/** True when the next Overclock level changes at least one number the game reads: a stat already at its cap gains nothing. */
function levelGains(build: BuildState, key: string): boolean {
  const rank = rankOf(build, key);
  if (rank.level >= MAX_LEVEL) return false;
  const ability = abilityOfKey(key), stats = ability ? ABILITY_STATS[ability] : BOON_STATS[key as MutationId] ?? [];
  const now = potencyOfRank(rank), next = potencyOfRank({ tier: rank.tier, level: rank.level + 1 });
  return stats.some((entry) => scaleStat(entry, next) !== scaleStat(entry, now));
}
/** Owned boons and abilities an Overclock Module can still level, each with a real gain from the next level. */
export function levelableKeys(build: BuildState): readonly string[] {
  const keys: string[] = [];
  for (const ability of equippedAbilities(build)) if (!abilityInert(build, ability) && isScalableAbility(ability) && levelGains(build, abilityKey(ability))) keys.push(abilityKey(ability));
  for (const id of LIVE_BOON_IDS) {
    if (!build.mutations.includes(id)) continue;
    const meta = boonMeta(id);
    if (meta.class !== 'crosslink' && meta.class !== 'singular' && !MUTATION_CATALOG[id].retired && isScalableBoon(id) && levelGains(build, id)) keys.push(id);
  }
  return keys;
}

// ── Drafting ─────────────────────────────────────────────────────────────────

function drawer(random: () => number, exclude: readonly string[], picked: OfferBase[]) {
  /** Weighted pick without replacement; rerolls prefer cards not shown before. */
  return (candidates: readonly Candidate[]): boolean => {
    const open = candidates.filter((candidate) => !picked.some((offer) => offer.key === candidate.offer.key));
    const fresh = open.filter((candidate) => !exclude.includes(candidate.offer.key));
    const chosen = weighted(fresh.length ? fresh : open, random);
    if (chosen) picked.push(chosen.offer);
    return !!chosen;
  };
}

/** Logistics cards that change what a button does: Crash Landing, Blitz Reset and Gravity Anchor. */
const LATE_MOVES: readonly MutationId[] = ['impact-thruster', 'blitz-reset', 'gravity-anchor'];
/** The historical move classifier, before handling forms and Module decisions. */
export const changesPlay = (offer: OfferBase): boolean => offer.kind !== 'overclock' && (offer.class === 'core' || offer.class === 'augment' ||
  isCapstone(offer) || LATE_MOVES.includes(offer.mutation!));

export function isNewAmplifier(offer: Pick<DraftOffer, 'kind'|'mutation'>, build: BuildState) {
  const id = offer.kind === 'boon' ? offer.mutation : undefined;
  return id && isAmplifierId(id) && !build.mutations.includes(id) ? id : undefined;
}

export function isNewHandling(offer: Pick<DraftOffer, 'kind'|'mutation'|'supportForms'>, build: BuildState, supportForms = !!offer.supportForms) {
  const id = offer.kind === 'boon' ? offer.mutation : undefined;
  return id && isHandlingId(id) && (supportForms || isAmplifierId(id)) && !build.mutations.includes(id) ? id : undefined;
}

export function moduleHandlingFor(build: BuildState, offer: Pick<DraftOffer, 'kind'|'target'|'division'|'supportForms'|'plainModule'>, depth: number, supportForms = !!offer.supportForms): ModuleHandling | null {
  if (offer.kind !== 'overclock' || !offer.target || offer.plainModule) return null;
  const usable = supportForms ? isHandlingId : isAmplifierId;
  const owned = build.mutations.filter(usable).filter(id=>!STATION_LINKS.some(link=>build.stationCards?.includes(link.id)&&link.requiresAll.some(req=>req.kind==='form'&&req.id===id)));
  const target = usable(offer.target) && owned.includes(offer.target) ? offer.target : undefined;
  const held = target ?? owned.filter(id => BOON_META[id]?.division === offer.division).at(-1) ?? owned.at(-1);
  if (held) {
    const current = build.handlingVariants?.[held] ?? null;
    const levelsAmplifier = held === offer.target;
    const rank = rankOf(build, held);
    const next = projectHandlingStats(held, current ?? 'a', potencyOfRank({...rank, level: rank.level + 1}));
    const now = projectHandlingStats(held, current ?? 'a', potencyOfRank(rank));
    const canKeep = levelsAmplifier && current
      ? rank.level < MAX_LEVEL && now.some(({value}, i) => value !== next[i].value)
      : levelGains(build, offer.target);
    return { amplifier: held, kind: 'refit', current, levelsAmplifier, canKeep };
  }
  const legal = new Set((supportForms ? [...CORE_DIVISION_IDS, 'logistics'] as const : CORE_DIVISION_IDS).flatMap(division => boonCandidates(build, division, depth).map(({offer}) => offer.mutation)));
  const candidates = supportForms ? HANDLING_IDS : AMPLIFIER_IDS;
  const amplifier = candidates.find(id => BOON_META[id]?.division === offer.division && legal.has(id)) ??
    candidates.find(id => legal.has(id));
  return amplifier ? { amplifier, kind: 'exchange', current: null, levelsAmplifier: false } : null;
}

export function acceptsOfferDecision(build: BuildState, offer: DraftOffer, depth: number, decision?: ModuleDecision): boolean {
  if (isNewHandling(offer, build)) return isHandlingForm(decision);
  const module = moduleHandlingFor(build, offer, depth);
  if (!module) return decision === undefined;
  return isHandlingForm(decision) ? module.kind === 'exchange' || decision !== module.current || !!module.canKeep
    : module.kind === 'exchange' ? decision === 'level' : module.current === null && !!module.canKeep && decision === 'original';
}

/** Project a pending choice. Without a decision, preview a Module's ordinary level. */
export function applyOfferDecision(build: BuildState, offer: DraftOffer, depth: number, decision?: ModuleDecision): BuildState {
  const module = moduleHandlingFor(build, offer, depth);
  if (module?.kind === 'exchange' && isHandlingForm(decision))
    return withHandling(applyOffer(build, {...boonOffer(module.amplifier), tier: 0}), module.amplifier, decision);
  const picked = applyOffer(build, offer), amplifier = module?.amplifier ?? isNewHandling(offer, build);
  return amplifier && isHandlingForm(decision) ? withHandling(picked, amplifier, decision) : picked;
}

const levelsPlay = (offer: OfferBase): boolean => offer.kind === 'overclock' &&
  (!!offer.ability || changesPlay(boonOffer(offer.target as MutationId)));

/** Fills `picked` from this Division. Returns the key of a refit's promised augment, which must stay the first card. */
function stationOfferBase(key: StationCardId): OfferBase {
  const card = stationCard(key);
  const partner = card?.kind === 'station-link' ? card.definition.sources[1] : 'logistics';
  return { key, kind: 'station', station: key, class: card?.kind === 'station-link' ? 'crosslink' : 'support',
    division: isStationId(partner) ? 'logistics' : partner, slot: 'passive' };
}

export function stationOffer(key: StationCardId): DraftOffer {
  return {...stationOfferBase(key),tier:0};
}

/** The partner dealer has at most one station-link candidate in its capstone slot. */
export function partnerStationLink(build: BuildState, context: Pick<CacheContext, 'source'|'depth'|'stationEdition'|'elite'|'bonus'|'reward'|'catalog'|'recipePin'>) {
  const {source, depth, stationEdition, elite, bonus, reward, catalog, recipePin} = context;
  if (!stationEdition || elite || bonus || reward || isStationId(source) || source === 'overclock') return;
  const link = rotateStationLinks(readyStationLinks(build, depth, stationEdition).filter(link => link.sources[1] === source), depth, stationEdition, recipePin);
  if (source === 'logistics' && (stationEdition === 1 ||
      (stationEdition < 6 || link?.id !== recipePin && depth % 2 !== 0) &&
      boonCandidates(build, source, depth, catalog).some(({offer}) => isCapstone(offer)))) return;
  return link;
}

/** Cards competing for the destination Division's capstone slot, before the seeded roll. */
export function divisionSignalCapstones(build: BuildState, source: DivisionId, depth: number, elite: boolean, pinnedPartner = false) {
  const pool = boonCandidates(build, source, depth, 'current').map(({offer})=>offer);
  const singulars = pool.filter(offer=>offer.class==='singular').flatMap(offer=>offer.mutation?[offer.mutation]:[]);
  const links = pinnedPartner || (elite && singulars.length) ? [] : pool.filter(offer=>offer.class==='crosslink').flatMap(offer=>offer.mutation?[offer.mutation]:[]);
  return {singulars,links};
}

function draftDivision(build: BuildState, division: CoreDivisionId, context: CacheContext, random: () => number, picked: OfferBase[]): string | undefined {
  const tuning = DRAFT_TUNING, take = drawer(random, context.exclude ?? [], picked);
  const pool = [...coreCandidates(build, division), ...boonCandidates(build, division, context.depth, context.catalog)];
  let lead: string | undefined;
  // Refit: the bonus Cache of a late Core swap leads with an augment for an equipped ability that has none, this Division's first.
  // It is reserved before anything else, so an empty slot cannot take its place.
  if (context.bonus && context.depth >= tuning.refitMinDepth) {
    const unfitted = unfittedAugments(build, context.depth), own = unfitted.filter(({ offer }) => offer.division === division);
    if (take(own.length ? own : unfitted)) lead = picked.at(-1)!.key;
  }
  // A Tactical whose headline needs a status the build cannot apply yet (Flashfire without burn) is shown a card that supplies it.
  const need = !context.bonus && statusSupplier(build) === division ? STARTER_NEEDS[kitOf(build).tactical!] : undefined;
  if (need) take(pool.filter(({ offer }) => !isCapstone(offer) && canApply(applyOffer(build, { ...offer, tier: 0 }), need.status)));
  const emptyCores = pool.filter(({ offer }) => trulyEmpty(build, offer));
  if (emptyCores.length) take(emptyCores);
  // A capstone only ever arrives through this roll, so its odds stay readable: Singular first, then Cross-link.
  const singulars = pool.filter((candidate) => candidate.offer.class === 'singular'), crosslinks = pool.filter((candidate) => candidate.offer.class === 'crosslink');
  const singularRoll = random() < tuning.singularChance, crosslinkRoll = random() < tuning.crosslinkChance;
  const stationLink = crosslinkRoll ? partnerStationLink(build, context) : undefined;
  if (singulars.length && (context.elite || singularRoll)) take(singulars);
  else if (stationLink && (!crosslinks.length || (context.stationEdition ?? 0) >= 6 && stationLink.id === context.recipePin || random() < .5)) picked.push(stationOfferBase(stationLink.id));
  else if (crosslinks.length && (context.elite || crosslinkRoll)) take(crosslinks);
  const allowed = ({ offer }: Candidate): boolean => !isCapstone(offer) &&
    (offer.class !== 'core' || coreCountIn(picked) < tuning.maxCoresPerCache) &&
    (!offer.replaces || !picked.some((card) => card.replaces));
  if (context.elite && !picked.some(scalable)) {
    const premium = (candidates: Candidate[]) => take(candidates.filter((candidate) => allowed(candidate) && scalable(candidate.offer)));
    if (!premium(pool)) premium([
      ...CORE_DIVISION_IDS.flatMap((id) => [...coreCandidates(build, id), ...boonCandidates(build, id, context.depth, context.catalog)]),
      ...boonCandidates(build, 'logistics', context.depth, context.catalog),
    ]);
  }
  // A settled late kit still gets to change a button it owns: after this Division's first two cards, the last one is held
  // for an augment of an equipped ability that has none (this Division's first). Guardian and bonus Caches keep their own rules.
  // From sector 14 the hold is certain, and when no augment is left it falls back to the Logistics cards that change a button
  // (a dash that lands with a blast, a Tactical that refunds a dash, a Power that pulls the pack in), so the late run keeps teaching moves.
  const late = !context.bonus && !context.elite && context.depth >= tuning.refitMinDepth, rolled = late && random() < tuning.lateAugmentChance;
  const certain = late && context.depth >= tuning.lateMoveMinDepth;
  if (rolled || certain) {
    while (picked.length < 2 && take(pool.filter(allowed))) { /* the two cards the signal promised */ }
    // The promise is the best group that still has a card. A lesser card already drawn does not keep it.
    const held = lateHold(build, context.depth, certain), own = held.filter(({ offer }) => offer.division === division);
    if (picked.length < 3 && !picked.some((offer) => held.some((candidate) => candidate.offer.key === offer.key))) take(own.length ? own : held);
  }
  while (picked.length < 3 && take(pool.filter(allowed))) { /* weighted fill under the variety rules */ }
  while (picked.length < 3 && take(emptyCores)) { /* small pool: relax only for real empty slots */ }
  return lead;
}
/** Augments for equipped abilities that carry no augment yet. A weapon infusion alone never qualifies one. */
function unfittedAugments(build: BuildState, depth: number): Candidate[] {
  const fitted = new Set(build.mutations.flatMap((id) => BOON_META[id]?.class === 'augment' ? BOON_META[id]!.needs ?? [] : []));
  const equipped = new Set(equippedAbilities(build).map(abilityKey));
  return CORE_DIVISION_IDS.flatMap((division) => boonCandidates(build, division, depth))
    .filter(({ offer }) => offer.class === 'augment' && !!BOON_META[offer.mutation!]?.needs?.some((key) => equipped.has(key) && !fitted.has(key)));
}
/**
 * The late promise, best group first: a first augment for an equipped ability, then (when `deep`, from sector 14) a second
 * augment for one, which changes the button the player already likes, then a Logistics move.
 */
function lateHold(build: BuildState, depth: number, deep: boolean): Candidate[] {
  const unfitted = unfittedAugments(build, depth);
  if (unfitted.length || !deep) return unfitted;
  const equipped = new Set(equippedAbilities(build).map(abilityKey));
  const second = CORE_DIVISION_IDS.flatMap((id) => boonCandidates(build, id, depth)).filter(({ offer }) => offer.class === 'augment' && !!BOON_META[offer.mutation!]?.needs?.some((key) => equipped.has(key)));
  return second.length ? second : boonCandidates(build, 'logistics', depth).filter(({ offer }) => LATE_MOVES.includes(offer.mutation!));
}
/** Transformative augments the kit can take now, in slot order. `tieSeed` rotates the choices within a slot. */
export function legalTransformativeAugments(build: BuildState, tieSeed?: number): AugmentId[] {
  const kit = kitOf(build);
  const legal = TRANSFORMATIVE_AUGMENT_IDS.filter((id) => !TRANSFORMATIVE_AUGMENT_PAIRS[BOON_META[id]!.division as RigId].some((other) => build.mutations.includes(other)) && requirementsMet(id, build));
  return (['tactical', 'power', 'dash', 'overdrive'] as const).flatMap((slot) => {
    const choices = legal.filter((id) => kit[slot] && BOON_META[id]?.needs?.includes(abilityKey(kit[slot]!)));
    if (tieSeed === undefined || choices.length < 2) return choices;
    const start = tieSeed % choices.length;
    return [...choices.slice(start), ...choices.slice(0, start)];
  });
}
/** The one boon the last supply stop sells this build: a transformative augment first, else what a late Cache would hold for it. */
export function finalFittingChoice(build: BuildState, seed: number, depth: number): MutationId | undefined {
  const tie = (seed ^ Math.imul(depth, 0x9e3779b9)) >>> 0, fallback = lateHold(build, depth, true);
  return legalTransformativeAugments(build, tie)[0] ?? fallback[tie % Math.max(1, fallback.length)]?.offer.mutation;
}
/** True when the build's newest boon is the fitting that stop sells the build without it, still at Standard level one. */
export function fittedLast(build: BuildState, seed: number, depth: number): boolean {
  const fitted = build.mutations.at(-1);
  if (!fitted || (build.ranks && Object.hasOwn(build.ranks, fitted))) return false;
  const { augmentUpgrades, ...rest } = build, upgrades = augmentUpgrades?.filter((id) => id !== fitted);
  return finalFittingChoice(withoutHandling({ ...rest, mutations: build.mutations.slice(0, -1), ...(upgrades?.length ? { augmentUpgrades: upgrades } : {}) }, fitted), seed, depth) === fitted;
}
export function broodPiece(build: BuildState, division: CoreDivisionId, depth: number, catalog: RewardCatalog = 'current') {
  return boonCandidates(build, division, depth, catalog).find(({offer}) => isCapstone(offer))?.offer
    ?? unfittedAugments(build, depth).sort((a,b) => Number(b.offer.division===division)-Number(a.offer.division===division))[0]?.offer
    ?? coreCandidates(build, division).find(({offer}) => offer.ability ? !kitOf(build)[ABILITY_CATALOG[offer.ability].slot] : !ownedWeaponCore(build))?.offer;
}
function draftLogistics(build: BuildState, context: CacheContext, random: () => number, picked: OfferBase[]): void {
  const take = drawer(random, context.exclude ?? [], picked), pool = boonCandidates(build, 'logistics', context.depth, context.catalog);
  // Keep the original Logistics RNG stream until a recipe enters the pool. A Logistics Cache always shows one eligible
  // recipe: it is the only way a Logistics signal can pay a new maneuver, and a roll left it at 8 offers in 30 bot runs.
  const links = pool.filter(({offer}) => isCapstone(offer));
  const link = partnerStationLink(build, context);
  if (link) picked.push(stationOfferBase(link.id));
  else if (links.length) take(links);
  const support = pool.filter(({offer}) => !isCapstone(offer));
  while (picked.length < 3 && take(support)) { /* fill */ }
}
/** Deals the card a signal promised as a link's missing part. A reroll prefers another one and never drops the promise. */
function reservePart(build: BuildState, context: Pick<CacheContext, 'seed' | 'depth' | 'exclude'>, link: StationLinkId, picked: OfferBase[]): string | undefined {
  const pool = partCandidates(build, link, context.depth), random = rng(mix(context.seed, 0x3c6ef372));
  if (!drawer(random, context.exclude ?? [], picked)(pool) && !drawer(random, [], picked)(pool)) return undefined;
  return picked.at(-1)!.key;
}

/** Exhaust the legal fallback pools in order before returning a short spread. */
function topUp(build: BuildState, context: CacheContext, random: () => number, picked: OfferBase[]): void {
  const take = drawer(random, context.exclude ?? [], picked);
  const fill = (pool: Candidate[]) => { while (picked.length < 3 && take(pool)) { /* fill */ } };
  const cores = CORE_DIVISION_IDS.flatMap((division) => coreCandidates(build, division));
  const rest = CORE_DIVISION_IDS.flatMap((division) => boonCandidates(build, division, context.depth, context.catalog));
  fill(boonCandidates(build, 'logistics', context.depth, context.catalog).filter(({offer}) => !isCapstone(offer)));
  fill(cores.filter(({ offer }) => trulyEmpty(build, offer)));
  fill(rest.filter(({ offer }) => !isCapstone(offer)));
  if (picked.length < 3 && coreCountIn(picked) < (hasEmptySlot(build) ? 3 : DRAFT_TUNING.maxCoresPerCache)) {
    if (!picked.some((offer) => offer.replaces)) take(cores.filter(({ offer }) => !!offer.replaces));
    // A neutral-dash upgrade is neither a true empty slot nor a swap of a Division Core.
    while (picked.length < 3 && coreCountIn(picked) < (hasEmptySlot(build) ? 3 : DRAFT_TUNING.maxCoresPerCache) &&
      take(cores.filter(({ offer }) => !offer.replaces && !trulyEmpty(build, offer)))) { /* fill */ }
  }
  fill(overclockCandidates(build));
  if (isStationId(context.source)) return;
  if (context.source !== 'logistics' || !picked.some(offer => offer.partner === 'logistics'))
    fill(rest.filter(({ offer }) => isCapstone(offer) && offer.partner !== 'logistics'));
}
function overclockCandidates(build: BuildState): Candidate[] {
  const tuning = DRAFT_TUNING;
  return levelableKeys(build).map((key) => {
    const ability = abilityOfKey(key), base = ability ? abilityOffer(ability) : boonOffer(key as MutationId);
    return { offer: { ...base, key: `overclock:${key}`, kind: 'overclock', class: 'overclock', target: key, level: rankOf(build, key).level + 1 }, weight: base.class === 'core' ? tuning.overclockCore : tuning.overclockOther };
  });
}
/**
 * The Module a signal can name before the player commits to it: the lowest-level Core that still gains, rotating with depth so
 * it is not always the same button. It depends only on the build and the depth, so the signal step and the Cache agree.
 */
export function overclockPreview(build: BuildState, depth: number): DraftOffer | undefined {
  const pool = overclockCandidates(build).map(({ offer }) => offer);
  const cores = pool.filter((offer) => !!abilityOfKey(offer.target!) || BOON_META[offer.target as MutationId]?.class === 'core'), from = cores.length ? cores : pool;
  if (!from.length) return undefined;
  const lowest = Math.min(...from.map((offer) => offer.level ?? 1)), tied = from.filter((offer) => (offer.level ?? 1) === lowest);
  const lead = tied[Math.max(0, depth) % tied.length];
  return { ...lead, tier: rankOf(build, lead.target!).tier };
}
/** Leads with the Module its signal named; a reroll is free to move on. Returns that card's key so it stays first. */
function draftOverclock(build: BuildState, context: CacheContext, random: () => number, picked: OfferBase[]): string | undefined {
  const take = drawer(random, context.exclude ?? [], picked), pool = overclockCandidates(build);
  const named = overclockPreview(build, context.depth), lead = named && !(context.exclude ?? []).includes(named.key) ? pool.find(({ offer }) => offer.key === named.key) : undefined;
  if (lead) picked.push(lead.offer);
  while (picked.length < 3 && take(pool)) { /* fill */ }
  const qualifies = (offer: OfferBase) => context.moduleLateSpread
    ? !!moduleHandlingFor(build, offer, context.depth, context.supportForms ?? false)
    : levelsPlay(offer);
  if (!context.legacyLateSpread && context.depth >= DRAFT_TUNING.lateMoveMinDepth && !picked.some(qualifies)) {
    const held: OfferBase[] = [];
    if (drawer(random, context.exclude ?? [], held)(pool.filter(({ offer }) => qualifies(offer)))) {
      const spare = picked.length - 1 - Number(!!lead && picked.at(-1)?.key === lead.offer.key);
      if (spare >= 0) picked[spare] = held[0];
      else if (picked.length < 3) picked.push(held[0]);
    }
  }
  return lead?.offer.key;
}

function rollTier(random: () => number, depth: number, luck: number): RarityTier {
  const tuning = DRAFT_TUNING, d = Math.max(0, Math.min(18, depth)), l = Math.max(0, Math.min(tuning.maxLuck, luck));
  const experimental = tuning.experimental + d * tuning.experimentalPerDepth + l * tuning.experimentalPerLuck;
  const prototype = experimental + tuning.prototype + d * tuning.prototypePerDepth + l * tuning.prototypePerLuck;
  const enhanced = prototype + tuning.enhanced + d * tuning.enhancedPerDepth + l * tuning.enhancedPerLuck;
  const roll = random();
  return roll < experimental ? 3 : roll < prototype ? 2 : roll < enhanced ? 1 : 0;
}

const CLASS_ORDER: readonly DraftOffer['class'][] = ['core', 'augment', 'amplifier', 'support', 'overclock', 'crosslink', 'singular'];

/** A pick can replace or disable the last eligible Module target. Don't promise a Module in that spread. */
export function lockoutModuleAvailable(build:BuildState,offers:readonly DraftOffer[]):boolean {
  return levelableKeys(build).length>0&&offers.every(offer=>levelableKeys(applyOffer(build,offer)).length>0);
}

/** Repair a passive-only late spread without taking away anything the Cache already promised. */
function holdLateMove(build: BuildState, context: CacheContext, offers: DraftOffer[], lead: string | undefined): void {
  if (context.depth < DRAFT_TUNING.lateMoveMinDepth || context.source === 'overclock' || offers.some(offer => changesPlay(offer) || context.handlingLateSpread && isNewHandling(offer, build, context.supportForms ?? false) || context.moduleLateSpread && moduleHandlingFor(build, offer, context.depth, context.supportForms ?? false))) return;

  const { source, depth } = context;
  const fromSignal = (offer: OfferBase) => offer.kind !== 'overclock' && (offer.division === source || offer.partner === source);
  const own = offers.filter(fromSignal).length, stock = Math.min(own, DRAFT_TUNING.signalMinCards);
  const premium = context.elite ? offers.reduce<DraftOffer | undefined>((best, offer) =>
    offer.tier >= 2 && scalable(offer) && (!best || offer.tier > best.tier) ? offer : best, undefined) : undefined;
  const suppliesBurn = (offer: DraftOffer) => canApply(applyOffer(build, offer), 'burn');
  const burn = !context.bonus && statusSupplier(build) === source ? offers.find(suppliesBurn) : undefined;
  const lockout = context.reward === 'lockout' && !context.bonus && lockoutModuleAvailable(build, offers);
  const random = rng(mix(context.seed, 0x7da520f9));

  const held = lateHold(build, depth, true);
  const wider = [
    ...CORE_DIVISION_IDS.flatMap(id => [...coreCandidates(build, id), ...boonCandidates(build, id, depth, context.catalog)]),
    ...boonCandidates(build, 'logistics', depth, context.catalog),
  ];
  const unique = (pool: Candidate[]) => [...new Map(pool.map(candidate => [candidate.offer.key, candidate])).values()];
  const groups = [held, unique(wider.filter(({offer}) => changesPlay(offer)))];
  if (context.handlingLateSpread) groups.push(unique(wider.filter(({offer}) => isNewAmplifier(offer, build))));
  if (context.supportForms) groups.push(unique(wider.filter(({offer}) => offer.mutation && isSupportFormId(offer.mutation) && isNewHandling(offer, build, true))));
  for (const group of groups) {
    for (let at = Math.min(offers.length, 2); at >= 0; at -= 1) {
      const replaced = offers[at];
      if (replaced && (replaced.key === lead || replaced === premium || replaced === burn || isCapstone(replaced))) continue;
      const candidates = group.filter(({ offer }) =>
        !replaced || !fromSignal(replaced) || own > stock || fromSignal(offer));
      const picked: OfferBase[] = [];
      const take = drawer(random, context.exclude ?? [], picked);
      while (take(candidates)) {
        const card = picked.at(-1)!;
        const rolled = scalable(card) ? rollTier(random, depth + (context.elite ? 3 : 0), context.luck ?? 0) : 0;
        const tier = card.replaces ? Math.min(3, rolled + 1) as RarityTier : rolled;
        const next = { ...card, tier };
        if (lockout && !levelableKeys(applyOffer(build, next)).length) continue;
        offers[at] = isNewHandling(next, build, context.supportForms ?? false) ? {...next, handlingHold:true} : next;
        return;
      }
    }
  }
}

// ── Follow-ups: the named next step for a station recipe the player has started (edition 8) ──

export type FollowUp = Readonly<{ link: StationLinkId; stage: FollowUpStage; source: RewardSourceId; pinned: boolean }>;
export type Pursuit = Readonly<{
  /** Ordinary Cache rooms after the one this signal is for. */
  laterRooms: number;
  followUps?: FollowUpLedger;
  claims?: Readonly<Partial<Record<StationCardId, number>>>;
}>;

/** Checklist rows still unmet if the station tool were held and the sector reached: the part a Cache must supply. */
const missingParts = (build: BuildState, link: StationLinkId) => {
  const tool = STATIONS[stationForLink(stationLinks(8).find(item => item.id === link)!)].tool;
  return stationLinkChecklist(link, build, Infinity, [...(build.stationCards ?? []), tool]).filter(row => !row.met);
};

/**
 * Cards from the link's partner that supply its missing part on their own. Cards that replace nothing come first, so a
 * swap is only promised when there is no other way.
 */
function partCandidates(build: BuildState, link: StationLinkId, depth: number): Candidate[] {
  const definition = stationLinks(8).find(item => item.id === link), partner = definition && linkPartner(definition);
  if (!definition || !partner || !missingParts(build, link).length) return [];
  const pool = [
    ...(partner === 'logistics' ? [] : coreCandidates(build, partner)),
    ...boonCandidates(build, partner, depth).filter(({ offer }) => !isCapstone(offer)),
  ].filter(({ offer }) => {
    let next = applyOffer(build, { ...offer, tier: 0 });
    // A recipe that names a fit is supplied by the card that can take it.
    for (const requirement of definition.requiresAll)
      if (requirement.kind === 'form' && offer.mutation === requirement.id) next = withHandling(next, requirement.id, requirement.form);
    return !missingParts(next, link).length;
  });
  const free = pool.filter(({ offer }) => !offer.replaces);
  return free.length ? free : pool;
}

/**
 * The card the Cache behind a named-part signal reserves on its first roll, so the signal can say what taking it trades
 * away before the player commits. Same pool and same seed as the dealer.
 */
export function reservedPart(build: BuildState, context: Pick<CacheContext, 'seed' | 'depth'>, link: StationLinkId): DraftOffer | undefined {
  const picked: OfferBase[] = [];
  reservePart(build, context, link, picked);
  return picked[0] && { ...picked[0], tier: 0 };
}

const linkTool = (link: StationLinkId) => STATIONS[stationForLink(stationLinks(8).find(item => item.id === link)!)].tool;

/** A named part is open only while its tool is held, the part is still missing and some card can supply it. */
export const partOpen = (build: BuildState, link: StationLinkId, depth: number): boolean =>
  !!build.stationCards?.includes(linkTool(link)) && partCandidates(build, link, depth).length > 0;

/**
 * Whether `caches` ordinary Cache rooms (counting the one in front of the player) are enough to finish this link:
 * one for the tool if it is not held, one for a missing part, one for the link itself.
 */
export function recipeInTime(build: BuildState, link: StationLinkId, caches: number): boolean {
  if (build.stationCards?.includes(link)) return true;
  return caches >= 1 + Number(!build.stationCards?.includes(linkTool(link))) + Number(missingParts(build, link).length > 0);
}

/** True when taking this card would leave the link with no missing part. */
export function suppliesPart(build: BuildState, offer: DraftOffer, link: StationLinkId, depth: number): boolean {
  return partCandidates(build, link, depth).some(candidate => candidate.offer.key === offer.key);
}

/**
 * Follow-ups due at this signal, most deliberate first: the pinned recipe, then each station tool held without a link,
 * newest first. Each stage is offered once per run, taken or not.
 */
function dueFollowUps(build: BuildState, depth: number, edition: StationEdition, pursuit: Pursuit, pin?: StationLinkId): FollowUp[] {
  const owned = build.stationCards ?? [], links = stationLinks(edition), ready = readyStationLinks(build, depth, edition);
  const shown = Object.keys(pursuit.followUps ?? {}).flatMap(key => parseFollowUpKey(key, edition) ?? []);
  const due: FollowUp[] = [];
  const consider = (id: StationLinkId, pinned: boolean): boolean => {
    const link = links.find(item => item.id === id);
    if (!link || owned.includes(id)) return false;
    const station = stationForLink(link), partner = linkPartner(link);
    let stage: FollowUpStage, source: RewardSourceId;
    if (!owned.includes(STATIONS[station].tool)) {
      // The tool only helps while there is room left to finish the pair after it.
      if (!pinned || stationStock(station, build, depth, edition, pin) !== STATIONS[station].tool ||
          pursuit.laterRooms < (missingParts(build, id).length ? 2 : 1)) return false;
      stage = 'tool'; source = station;
    } else if (ready.some(item => item.id === id)) {
      if (stationStock(station, build, depth, edition, pin) !== id) return false;
      stage = 'link'; source = station;
    } else {
      if (!partner || pursuit.laterRooms < 1 || !partCandidates(build, id, depth).length) return false;
      stage = 'part'; source = partner;
    }
    // A pin asks about one recipe. A held tool asks once about its whole station.
    if (shown.some(item => item.stage === stage && (pinned ? item.link.id === id : stationForLink(item.link) === station))) return false;
    due.push({ link: id, stage, source, pinned });
    return true;
  };
  if (pin) consider(pin, true);
  const claimed = (tool: StationCardId) => pursuit.claims?.[tool] ?? Infinity;
  const stations = stationsInEdition(edition).filter(station => owned.includes(STATIONS[station].tool) &&
    !links.some(link => stationForLink(link) === station && owned.includes(link.id)))
    .sort((a, b) => claimed(STATIONS[b].tool) - claimed(STATIONS[a].tool));
  for (const station of stations) {
    const stock = stationStock(station, build, depth, edition, pin);
    if (stock && ready.some(link => link.id === stock)) consider(stock as StationLinkId, false);
    else links.filter(link => stationForLink(link) === station)
      .map(link => ({ link, invested: linkPartner(link) ? divisionCount(build, linkPartner(link)!) : 0 }))
      .sort((a, b) => b.invested - a.invested)
      .some(({ link }) => consider(link.id, false));
  }
  return due;
}

/** Whether a tool taken from this signal still leaves enough Cache rooms to finish one of its links. */
function toolHasTime(build: BuildState, source: StationId, edition: StationEdition, laterRooms: number): boolean {
  return stationLinks(edition).some(link => stationForLink(link) === source && recipeInTime(build, link.id, 1 + laterRooms));
}

/** Three cards (fewer only when the whole game has nothing left to offer). */
export function draftCache(build: BuildState, context: CacheContext): readonly DraftOffer[] {
  if (!isValidBuildState(build) || !uint(context.seed)) throw new Error('Invalid cache draft');
  const random = rng(context.seed), luck = context.luck ?? 0;
  const picked: OfferBase[] = [];
  let lead: string | undefined;
  if (isStationId(context.source)) {
    const key = context.stationEdition && stationStock(context.source, build, context.depth, context.stationEdition, context.recipePin);
    if (!key || context.stationKey !== key || context.elite || context.bonus || context.reward) return [];
    picked.push(stationOfferBase(key));
    lead = key;
  } else if (context.source === 'overclock') lead = draftOverclock(build, context, random, picked);
  else {
    // The promised part takes the first place; the Cache fills its other two as usual.
    const reserved = context.part && !context.bonus ? reservePart(build, context, context.part, picked) : undefined;
    if (context.source === 'logistics') draftLogistics(build, context, random, picked);
    else lead = draftDivision(build, context.source, context, random, picked);
    lead = reserved ?? lead;
  }
  if (picked.length < 3 && !(context.bonus && context.source === 'overclock')) topUp(build, context, random, picked);
  const missing = context.reward==='brood' && !context.bonus && context.source!=='logistics' && context.source!=='overclock' && !isStationId(context.source)
    ? broodPiece(build, context.source, context.depth, context.broodCatalog??context.catalog) : undefined;
  if (missing) {
    const index = picked.findIndex(card => card.key===missing.key);
    if (index >= 0) picked.splice(index, 1);
    else if (picked.length >= 3) {
      // A capstone takes the place of the one already drawn, so the Cache still shows one. Otherwise the last card that does not change a button goes, so a late Cache keeps the card it holds.
      const capstone = isCapstone(missing) ? picked.findIndex(card => isCapstone(card)) : -1;
      const spare = picked.map((card, at) => card.class === 'augment' || LATE_MOVES.includes(card.mutation!) ? -1 : at).filter(at => at >= 0).pop();
      picked.splice(capstone >= 0 ? capstone : spare ?? picked.length - 1, 1);
    }
    picked.unshift(missing);
    lead = missing.key;
  }
  // An older edition could reserve a card with no way to pay. Its Cache deals one the player can use in that place:
  // the station's current stock when the build has some, else another shared card. The other two cards do not change.
  if (isStationId(context.source) && lead && !isPayableStationCard(lead)) {
    picked.splice(picked.findIndex(card => card.key === lead), 1);
    const stock = stationStock(context.source, build, context.depth, STATION_CATALOG_EDITION, context.recipePin);
    if (stock) picked.push(stationOfferBase(stock));
    else topUp(build, { ...context, exclude: [...context.exclude ?? [], ...picked.map(card => card.key)] }, rng(context.seed ^ 0x5eed), picked);
    lead = stock;
  }
  const offers = picked.map((offer): DraftOffer => {
    if (offer.kind === 'overclock') return { ...offer, tier: rankOf(build, offer.target!).tier };
    if (!scalable(offer)) return { ...offer, tier: 0 };
    const rolled = rollTier(random, context.depth + (context.elite ? 3 : 0), luck);
    // Trading away a Core is a real cost: the replacement always arrives at least one tier up.
    return { ...offer, tier: offer.replaces ? Math.min(3, rolled + 1) as RarityTier : rolled };
  });
  if (context.elite && !offers.some((offer) => offer.tier >= 2)) {
    const index = offers.findIndex((offer) => scalable(offer));
    if (index >= 0) offers[index] = { ...offers[index], tier: 2 };
  }
  if (!context.legacyLateSpread) holdLateMove(build, context, offers, lead);
  offers.sort((a, b) => Number(b.key === lead) - Number(a.key === lead) || CLASS_ORDER.indexOf(a.class) - CLASS_ORDER.indexOf(b.class));
  return Object.freeze(!context.bonus&&(context.reward==='hits'||context.reward==='brood'&&!missing||context.reward==='lockout'&&!lockoutModuleAvailable(build,offers))?offers.map(offer=>offer.kind!=='overclock'&&scalable(offer)?{...offer,tier:Math.min(3,offer.tier+DRAFT_TUNING.hazard.tierBonus) as RarityTier}:offer):offers);
}

/** The Division whose Starting Cache card is this Tactical, if it is one a run can open with. */
export const openingDivision = (core: unknown): CoreDivisionId | undefined =>
  CORE_DIVISION_IDS.find((division) => RIG_CATALOG[division].abilities.tactical === core);

/**
 * First choice of a run: one Tactical ability from each of three Divisions. A Liaison's card is always among them.
 * `openingCore` (a Repeat the last ending asked for) is on the first roll beside two other Divisions.
 */
export function draftStartingCache(seed: number, build: BuildState, exclude: readonly string[] = [], liaison?: CoreDivisionId, openingCore?: AbilityId): readonly DraftOffer[] {
  if (!isValidBuildState(build) || !uint(seed)) throw new Error('Invalid starting draft');
  if (kitOf(build).tactical) return draftCache(build, { seed, depth: 0, source: defaultSignal(seed, 0, build, false, liaison), exclude });
  const random = rng(seed), order = [...CORE_DIVISION_IDS];
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  const key = (division: CoreDivisionId) => abilityKey(RIG_CATALOG[division].abilities.tactical);
  const fresh = order.filter((division) => !exclude.includes(key(division)));
  const ranked = [...fresh, ...order.filter((division) => !fresh.includes(division))];
  const asked = exclude.length ? undefined : openingDivision(openingCore);
  const held = [...new Set([liaison, asked].filter((id): id is CoreDivisionId => !!id))];
  return Object.freeze([...held, ...ranked.filter(id => !held.includes(id))].slice(0, 3)
    .map((division): DraftOffer => ({ ...abilityOffer(RIG_CATALOG[division].abilities.tactical), tier: 0 })));
}

// ── Signals: choosing the next room's reward ─────────────────────────────────

export function sourceAvailable(build: BuildState, depth: number, source: RewardSourceId, elite: boolean, catalog: RewardCatalog = 'current', edition: StationEdition = STATION_CATALOG_EDITION): boolean {
  if (isStationId(source)) return !elite && catalog === 'current' && !!stationStock(source, build, depth, edition);
  if (source === 'logistics') return !elite && depth >= 1 && boonCandidates(build, source, depth, catalog).length >= 2;
  if (source === 'overclock') return !elite && depth >= DRAFT_TUNING.overclockMinDepth && levelableKeys(build).length >= 3;
  return coreCandidates(build, source).length > 0 || boonCandidates(build, source, depth, catalog).length > 0;
}

/** How many of its own cards one Cache of this Division can show under the variety rules. A capstone counts only where it is guaranteed. */
export const signalStock = (build: BuildState, division: CoreDivisionId, depth: number, elite = false, catalog?: RewardCatalog): number => divisionCards(build, division, depth, elite, catalog);
function divisionCards(build: BuildState, division: CoreDivisionId, depth: number, elite: boolean, catalog: RewardCatalog = 'current'): number {
  const cores = coreCandidates(build, division), boons = boonCandidates(build, division, depth, catalog);
  const empty = cores.filter(({ offer }) => trulyEmpty(build, offer)).length, swaps = cores.filter(({ offer }) => !!offer.replaces).length;
  const coreCards = Math.min(Math.max(DRAFT_TUNING.maxCoresPerCache, empty), cores.length - swaps + Math.min(1, swaps));
  const capstones = boons.filter(({ offer }) => isCapstone(offer)).length;
  return Math.min(3, coreCards + boons.length - capstones + (elite && capstones ? 1 : 0));
}
/** Tacticals whose headline needs a status the ability cannot apply itself, and the Division that supplies it. */
const STARTER_NEEDS: Readonly<Partial<Record<AbilityId, Readonly<{ status: 'burn'; division: CoreDivisionId }>>>> = Object.freeze({ flashfire: { status: 'burn', division: 'pyro' } });
function statusSupplier(build: BuildState): CoreDivisionId | undefined {
  const tactical = kitOf(build).tactical, need = tactical && STARTER_NEEDS[tactical];
  return need && !canApply(build, need.status) ? need.division : undefined;
}

/**
 * Two reward sources the player chooses between for the draft at `depth` (the door choice).
 * Divisions the build has invested in are likelier, but every Division with something to offer can appear.
 * Guardian (elite) rooms only offer Division Caches.
 */
export function signalOptions(seed: number, depth: number, build: BuildState, elite = false, liaison?: CoreDivisionId, catalog: RewardCatalog = 'current', stationEdition?: StationEdition, recipePin?: import('./stations').StationLinkId, pursuit?: Pursuit): readonly RewardSourceId[] {
  return signalOffer(seed, depth, build, elite, liaison, catalog, stationEdition, recipePin, pursuit).options;
}

export type SignalOffer = Readonly<{ options: readonly RewardSourceId[]; followUp?: FollowUp }>;

/** The two signals, and the follow-up one of them carries. */
export function signalOffer(seed: number, depth: number, build: BuildState, elite = false, liaison?: CoreDivisionId, catalog: RewardCatalog = 'current', stationEdition?: StationEdition, recipePin?: import('./stations').StationLinkId, pursuit: Pursuit = { laterRooms: Infinity }): SignalOffer {
  if (!isValidBuildState(build) || !uint(seed)) throw new Error('Invalid signal request');
  const tuning = DRAFT_TUNING, random = rng(mix(seed, 0x51ed270b ^ Math.imul(depth + 1, 0x9e3779b9)));
  type Entry = { id: RewardSourceId; weight: number; capstone?: boolean; thin?: boolean };
  const all: Entry[] = [];
  for (const division of CORE_DIVISION_IDS) {
    const cores = coreCandidates(build, division), boons = boonCandidates(build, division, depth, catalog);
    if (!cores.length && !boons.length) continue;
    const empty = cores.filter(({ offer }) => trulyEmpty(build, offer)).length;
    const capstone = boons.some(({ offer }) => isCapstone(offer));
    // A signal is a promise: a Division that cannot put two of its own cards in one Cache steps aside, unless a Guardian capstone is the point.
    const thin = divisionCards(build, division, depth, elite, catalog) < tuning.signalMinCards && !(elite && capstone);
    all.push({ id: division, capstone, thin, weight: tuning.signalDivision + (ownsCore(build, division) ? tuning.signalOwnedCore : 0) + Math.min(2, empty) * tuning.signalPerEmptyCore + (capstone ? tuning.signalCapstone : 0) });
  }
  if (sourceAvailable(build, depth, 'logistics', elite, catalog)) all.push({ id: 'logistics', weight: tuning.signalLogistics });
  if (sourceAvailable(build, depth, 'overclock', elite, catalog)) all.push({ id: 'overclock', weight: tuning.signalOverclock });
  const isDivision = (id: RewardSourceId) => id !== 'logistics' && id !== 'overclock';
  const solid = all.filter((entry) => !entry.thin);
  const entries = solid.length >= 2 && solid.some((entry) => isDivision(entry.id)) ? solid : all;
  // A kit whose Tactical needs a status nothing in the build applies is always shown the Division that supplies it,
  // even when that Division is down to one card: that card may be the missing status.
  const supplier = all.find((entry) => entry.id === statusSupplier(build));
  const liaisonEntry = liaison && !resonant(build, liaison) ? entries.find(entry => entry.id === liaison) : undefined;
  const first = supplier ?? liaisonEntry ?? weighted(entries, random);
  // Nothing left to choose between: the caller commits without a signal and `defaultSignal` picks the fallback Cache.
  if (!first) return { options: Object.freeze([]) };
  const others = entries.filter((entry) => entry !== first), paired = others.filter((entry) => isDivision(first.id) || isDivision(entry.id));
  // One of the two is a Division whenever a Division is left; Logistics against a Module is still a real choice when none is.
  const rest = paired.length ? paired : others;
  const guaranteed = elite && !first.capstone ? rest.filter((entry) => entry.capstone) : [];
  // A Guardian's capstone signal outranks the liaison: the liaison takes the second place only when it does not push a capstone out.
  const eligible = stationEdition && catalog === 'current' && !elite && isDivision(first.id)
    ? stationsInEdition(stationEdition).flatMap(source => {
      const stationKey = stationStock(source, build, depth, stationEdition, recipePin);
      if (!stationKey || draftCache(build, { seed, depth, source, stationEdition, stationKey, recipePin }).length !== 3) return [];
      const card = stationCard(stationKey);
      const late = stationEdition >= 8 && card?.kind === 'station-tool' && !toolHasTime(build, source, stationEdition, pursuit.laterRooms);
      // Edition 8 withheld a tool whose link could no longer arrive. Both tools work on their own, so edition 9 offers them.
      if (late && stationEdition === 8) return [];
      const opensLink = card?.kind === 'station-tool' && readyStationLinks(
        {...build,stationCards:[...(build.stationCards??[]),stationKey]}, depth, stationEdition,
      ).some(link=>link.sources.includes(source));
      return [{source,late,weight:card?.kind === 'station-link'||opensLink?2:1}];
    })
    : [];
  // A late tool has the slot only when no station holds anything else, so it never costs a card that can still finish a recipe.
  const timely = eligible.filter(station => !station.late), stocked = timely.length ? timely : eligible;
  const pool = guaranteed.length ? guaranteed : rest;
  const second = liaisonEntry && liaisonEntry !== first && pool.includes(liaisonEntry) ? liaisonEntry : weighted(pool, random);
  const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
  // One flexible slot, with one Division's weight for the entire station category.
  const ticket = stocked.length && (!liaisonEntry || second !== liaisonEntry || liaisonEntry === first)
    ? rng(mix(seed, 0x55ca89d7 ^ Math.imul(depth + 1, 0x9e3779b9)))() * (total + tuning.signalDivision)
    : Infinity;
  let admitted: RewardSourceId | undefined;
  if (ticket < tuning.signalDivision) {
    let pick = ticket / tuning.signalDivision * stocked.reduce((sum, station)=>sum+station.weight,0);
    for (const station of stocked) {
      pick -= station.weight;
      if (pick < 0) { admitted = station.source; break; }
    }
  }
  // A late tool also yields to a recipe step that is due.
  const holding = !!admitted && !stocked.find(station => station.source === admitted)?.late;
  const options: readonly RewardSourceId[] = Object.freeze(admitted ? [first.id, admitted] : second ? [first.id, second.id] : [first.id]);
  if (!stationEdition || stationEdition < 8 || catalog !== 'current' || elite) return { options };
  // A signal already on offer just gets the step's name. Otherwise a held tool's step takes the second place and
  // leaves the first signal as the alternative; it waits rather than push out the Liaison's promise, the other
  // station or the last Division on offer. A pin alone never changes which signals appear.
  const promised = !!liaisonEntry && liaisonEntry !== first && second === liaisonEntry;
  for (const followUp of dueFollowUps(build, depth, stationEdition, pursuit, recipePin)) {
    const { source } = followUp;
    if (options.includes(source)) return { options, followUp };
    if (followUp.stage === 'tool' || promised || holding) continue;
    if (isStationId(source)) {
      const stationKey = stationStock(source, build, depth, stationEdition, recipePin);
      if (!isDivision(first.id) || draftCache(build, { seed, depth, source, stationEdition, stationKey, recipePin }).length !== 3) continue;
    } else {
      const entry = all.find(entry => entry.id === source);
      if (!entry || !isDivision(first.id) && !isDivision(source)) continue;
    }
    return { options: Object.freeze([first.id, source]), followUp };
  }
  return { options };
}
/** Source used when the player made no choice (old saves, fixtures, rooms reached without a signal step). */
export const defaultSignal = (seed: number, depth: number, build: BuildState, elite = false, liaison?: CoreDivisionId, catalog?: RewardCatalog): RewardSourceId => signalOptions(seed, depth, build, elite, liaison, catalog)[0] ?? 'breacher';

// ── Applying an offer ────────────────────────────────────────────────────────

/**
 * A Division ability Core that fills a missing kit slot without trading away a Core, or, from `refitMinDepth`,
 * one that swaps out an equipped ability (a refit). Pass the Cache's depth to allow the refit case, and the abilities
 * the run has already swapped out: going back to one of those is legal but pays no second pick, so trading two
 * buttons back and forth is not a source of cards.
 */
export function grantsInstallBonus(build: BuildState, offer: DraftOffer, depth?: number, swapped?: readonly AbilityId[]): boolean {
  if (offer.kind !== 'ability' || offer.class !== 'core' || !offer.ability || isNeutralAbility(offer.ability)) return false;
  if (offer.replaces) return depth !== undefined && depth >= DRAFT_TUNING.refitMinDepth && !swapped?.includes(offer.ability);
  const {slot}=ABILITY_CATALOG[offer.ability], held=kitOf(build)[slot];
  return slot==='dash'?isNeutralAbility(held):(slot==='power'||slot==='overdrive')&&!held;
}

/** Returns the build after taking this offer. Throws when the offer cannot legally apply. */
export function applyOffer(build: BuildState, offer: DraftOffer): BuildState {
  if (!isValidBuildState(build)) throw new Error('Invalid build');
  if (offer.kind === 'station') {
    const key = offer.station;
    if (!key || offer.key !== key || offer.tier !== 0 || build.stationCards?.includes(key)) throw new Error('Invalid station pick');
    const next = { ...build, stationCards: Object.freeze([...(build.stationCards ?? []), key]) };
    if (!isValidBuildState(next)) throw new Error('Station prerequisites not met');
    return next;
  }
  if (offer.kind === 'overclock') {
    const target = offer.target ?? '', rank = rankOf(build, target);
    if (!levelableKeys(build).includes(target)) throw new Error('Boon cannot be overclocked');
    return withRank(build, target, { tier: rank.tier, level: rank.level + 1 });
  }
  let next: BuildState;
  if (offer.kind === 'ability') {
    const ability = offer.ability!, definition = ABILITY_CATALOG[ability], held = kitOf(build)[definition.slot];
    const replaces = held && !isNeutralAbility(held) ? abilityKey(held) : undefined;
    if (held === ability || offer.replaces !== replaces) throw new Error('Invalid ability replacement');
    next = installAbility(build, ability);
  } else {
    const mutation = offer.mutation!, weapon = WEAPON_CORES.includes(mutation), held = ownedWeaponCore(build);
    if (offer.replaces !== (weapon ? held : undefined) || build.mutations.includes(mutation)) throw new Error('Invalid boon replacement');
    next = weapon && held ? replaceWeapon(build, held, mutation) : addMutation(build, mutation);
  }
  if (offer.replaces && swapBreaks(build, next).length) throw new Error('Core replacement breaks a boon requirement');
  next = withRank(next, offer.key, { tier: offer.tier, level: 1 });
  if (!isValidBuildState(next)) throw new Error('Invalid resulting build');
  return next;
}

/** Pity: a draft with no Prototype-or-better card raises the odds for the next one. */
export function nextLuck(luck: number, offers: readonly DraftOffer[]): number {
  return offers.some((offer) => offer.tier >= 2) ? 0 : Math.min(DRAFT_TUNING.maxLuck, luck + 1);
}

// ── Signposting ──────────────────────────────────────────────────────────────

export type OfferHint = Readonly<{ kind: 'bonus' | 'replaces' | 'opens' | 'resonance' | 'level' | 'note'; text: string }>;
const keyName = (key: string): string => { const ability = abilityOfKey(key); return ability ? ABILITY_CATALOG[ability].name : MUTATION_CATALOG[key as MutationId]?.name ?? key; };
/** Short card lines that make the build's future visible: what this pick replaces and what it opens. */
export function offerHints(build: BuildState, offer: DraftOffer, depth?: number, installBonus = false, swapped?: readonly AbilityId[]): readonly OfferHint[] {
  const hints: OfferHint[] = installBonus&&grantsInstallBonus(build,offer,depth,swapped)?[{kind:'bonus',text:offer.replaces?'Refit bonus: then pick from a fresh Cache':'Install bonus: then pick from a fresh Cache'}]
    :installBonus&&offer.ability&&swapped?.includes(offer.ability)&&grantsInstallBonus(build,offer,depth)?[{kind:'note',text:'No extra pick: you swapped this out earlier'}]:[];
  if (offer.kind === 'station') return hints;
  if (offer.kind === 'overclock') return [{ kind: 'level', text: `Level ${offer.level! - 1} → ${offer.level}` }];
  if (offer.replaces) hints.push({ kind: 'replaces', text: `Replaces ${keyName(offer.replaces)}` });
  else if (offer.kind === 'ability' && isNeutralAbility(kitOf(build)[offer.slot as 'dash'])) hints.push({ kind: 'replaces', text: `Upgrades ${keyName(abilityKey(kitOf(build)[offer.slot as 'dash']!))}` });
  let after: BuildState;
  try { after = applyOffer(build, offer); } catch { return hints; }
  const opened = LIVE_BOON_IDS.filter((id) => BOON_META[id]!.class !== 'core' && !available(build, id) && available(after, id));
  const label = (id: MutationId) => {
    const kind = BOON_META[id]!.class, name = MUTATION_CATALOG[id].name;
    const minDepth = kind === 'crosslink' ? crosslinkMinDepth(boonMeta(id)) : kind === 'singular' ? DRAFT_TUNING.singularMinDepth : 0;
    const title = kind === 'crosslink' ? `Cross-link: ${name}` : kind === 'singular' ? `Singular: ${name}` : name;
    return minDepth && depth !== undefined && depth < minDepth ? `${title} from sector ${minDepth + 1}` : title;
  };
  const hintPriority = (id: MutationId) => boonMeta(id).logisticsFollowup ? 2 : Number(isCapstoneClass(id));
  const ranked = [...opened].sort((a, b) => hintPriority(b) - hintPriority(a));
  if (ranked.length) hints.push({ kind: 'opens', text: `Opens ${ranked.slice(0, 2).map(label).join(', ')}${ranked.length > 2 ? ` and ${ranked.length - 2} more` : ''}` });
  if (offer.division !== 'logistics' || offer.class === 'support') {
    for (const division of [offer.division, ...(offer.partner ? [offer.partner] : [])]) {
      const before = divisionCount(build, division), now = divisionCount(after, division);
      // A dash maneuver is a Logistics card too: it can complete Logistics Resonance, but its progress line would crowd the card.
      if (offer.partner === 'logistics' && division === 'logistics' && now !== RESONANCE_THRESHOLD) continue;
      // Progress is only worth a line once the reward can be named beside it: the first boon of a Division says nothing yet.
      // The card's band already names a single Division; only a two-Division card needs the name to tell its lines apart.
      const name = offer.partner ? `${DIVISIONS[division].short} ` : '';
      if (now > before && now === RESONANCE_THRESHOLD) hints.push({ kind: 'resonance', text: `Turns on ${name}Resonance: ${DIVISIONS[division].resonance}` });
      else if (now > before && now === RESONANCE_THRESHOLD - 1) hints.push({ kind: 'resonance', text: `${name}Resonance ${now}/${RESONANCE_THRESHOLD} · at ${RESONANCE_THRESHOLD}: ${DIVISIONS[division].resonance}` });
    }
  }
  return hints;
}
const isCapstoneClass = (id: MutationId): boolean => { const kind = BOON_META[id]!.class; return kind === 'crosslink' || kind === 'singular'; };

/** Display name of the slot a card fills, e.g. "Tactical" or "Passive". */
export const offerSlotName = (offer: DraftOffer): string => offer.slot === 'passive' ? 'Passive' : SLOT_NAMES[offer.slot];
