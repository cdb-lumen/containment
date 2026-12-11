/**
 * Handling variants: every live Amplifier is taken in one of two forms, A or B, and each form asks the player to use a button they
 * already have differently (aim, range, timing, position or target). This module is the shared contract: stable ids, player-facing
 * names and card lines, and the numbers each form's rule uses. Simulation, draft, saves, cards, HUD and bot all read it.
 *
 * A build stores the chosen form per owned Amplifier in `BuildState.handlingVariants`. A missing map or a missing entry for an owned
 * Amplifier means the card was taken before forms existed: it keeps its original rule exactly ("legacy"). Never fill in a form on load.
 * Design: docs/nextgen/02-DIVISION-PROTOCOL.md, "Handling variants".
 */
import type {BuildState} from './types';

export const AMPLIFIER_IDS = [
  'chain-reaction', 'seismic-impact', 'bull-rush', 'ricochet-rounds', 'implosion-grenade',
  'shattershot', 'ice-lance', 'glacial-wake',
  'scavenger', 'combustion', 'volatile-remains', 'fragmentation',
  'ball-lightning', 'aftershock', 'crossfire',
] as const;
export type AmplifierId = typeof AMPLIFIER_IDS[number];
/** Logistics Support cards with two forms (phase three; design /tmp/claude-501/boon/r26/design/support-forms.md). They stay
 *  class 'support', slot 'passive', Logistics; only the rule that pays changes. 'adrenaline-surge' is shown as Counterstrike. */
export const SUPPORT_FORM_IDS = ['breach-harvest', 'phase-drain', 'adrenaline-surge', 'shock-absorber', 'piercing-rounds'] as const;
export type SupportFormId = typeof SUPPORT_FORM_IDS[number];
/** Every card that is taken in a form: the fifteen Amplifiers, then the five Support cards. */
export const HANDLING_IDS = [...AMPLIFIER_IDS, ...SUPPORT_FORM_IDS] as const;
export type HandlingId = AmplifierId | SupportFormId;
export type HandlingForm = 'a' | 'b';
export type HandlingVariants = Readonly<Partial<Record<HandlingId, HandlingForm>>>;

/** One form: its short name, its one-line card text, and the numbers its rule uses (world units, ms, degrees, damage at Standard). */
export type HandlingFormSpec = Readonly<{name: string; line: string; n: Readonly<Record<string, number>>}>;
/** `choose` is the collapsed card face line naming both actions. */
export type HandlingSpec = Readonly<{choose: string; a: HandlingFormSpec; b: HandlingFormSpec}>;

const spec = (choose: string, a: HandlingFormSpec, b: HandlingFormSpec): HandlingSpec => Object.freeze({choose, a: Object.freeze(a), b: Object.freeze(b)});

/** Damage numbers scale with the parent card's potency exactly where the parent's own damage stat scales; geometry, caps, arming
 *  windows, impulses and cooldowns are fixed. */
export const HANDLING: Readonly<Record<HandlingId, HandlingSpec>> = Object.freeze({
  'chain-reaction': spec('Drive a row forward or kick the hit sideways.',
    {name: 'Straight Through', line: 'Launch the front enemy down a row to drive the next one forward.', n: {damageCap: 22, damagePerSpeed: .076, transfer: .68, speedCap: 270}},
    {name: 'Side Kick', line: 'Launch one enemy into another to kick it toward a foe beside the impact.', n: {damageCap: 18, damagePerSpeed: .058, transfer: .68, speedCap: 270, sideRange: 115, sideMin: 45, sideMax: 120}}),
  'seismic-impact': spec('Sweep along the wall or send a wave back into the room.',
    {name: 'Wall Sweep', line: 'Slam an enemy beside a wall to hit foes along that wall.', n: {damage: 30, length: 155, halfWidth: 42, targets: 4}},
    {name: 'Return Wave', line: 'Slam an enemy into the far wall to send a wave back into the room.', n: {damage: 30, length: 155, halfAngle: 46, targets: 4}}),
  'bull-rush': spec('Fire ahead as you land, or turn and fire back.',
    {name: 'Lead Shot', line: 'Dash toward a target and fire ahead as you land.', n: {travel: 24, window: 1250, halfAngle: 55, bonus: .25, launch: 250, launchMs: 900}},
    {name: 'Parting Shot', line: 'Dash away, turn and shoot back down your escape route.', n: {travel: 24, window: 1250, halfAngle: 55, bonus: .25, launch: 250, launchMs: 900}}),
  'ricochet-rounds': spec('Bank shots off walls or bounce them through a pack.',
    {name: 'Wall Bank', line: 'Shoot a wall beside an enemy to bounce a round into it.', n: {damage: 34, range: 250, cooldown: 550}},
    {name: 'Edge Bounce', line: 'Shoot the outside enemy in a pack to bounce a round inward.', n: {damage: 34, range: 185, halfAngle: 75, cooldown: 550}}),
  'implosion-grenade': spec('Pull a pack together or drag a file into the blast.',
    {name: 'Center Pull', line: 'Throw into the middle of a pack to pull enemies together before the blast.', n: {radius: 150, pullRadius: 260, pullCap: 150}},
    {name: 'Lane Pull', line: 'Throw past the front enemy to drag the file into the blast.', n: {radius: 150, laneLength: 325, laneHalfWidth: 96, pullCap: 225}}),
  'shattershot': spec('Break ice by focused fire or by a dash or slam.',
    {name: 'Focus Break', line: 'Keep shooting one chilled enemy until its ice breaks.', n: {streak: 3, streakGap: 1000, direct: 88, area: 29, radius: 68, targets: 4}},
    {name: 'Body Break', line: 'Dash through a chilled enemy or slam it into a wall to burst the ice.', n: {direct: 64, area: 76, radius: 96, targets: 5}}),
  'ice-lance': spec('Fan ice into a crowd or pierce a line.',
    {name: 'Broad Fan', line: 'Shoot a chilled enemy at the edge of a crowd to fan ice through its neighbors.', n: {reach: 125, halfAngle: 58, damage: 21, targets: 2, chill: 2500, cooldown: 800}},
    {name: 'Long Needle', line: 'Shoot through a chilled enemy lined up with distant foes.', n: {length: 285, halfWidth: 32, damage: 25, targets: 2, chill: 2500, cooldown: 800}}),
  'glacial-wake': spec('Leave frost behind you or where you land.',
    {name: 'Rear Guard', line: 'Dash away from pursuers to leave a frost patch in their path.', n: {radius: 98, duration: 2850, slow: .4, cap: 4}},
    {name: 'Forward Camp', line: 'Dash across an entrance to chill the ground where you land.', n: {radius: 98, duration: 2100, slow: .4, cap: 4, travel: 24}}),
  'scavenger': spec('Keep a burning carrier alive, or finish it to pass the flame.',
    {name: 'Slow Burn', line: 'Light a tough enemy and keep it alive beside fresh targets.', n: {range: 135, tick: 5, duration: 1500}},
    {name: 'Torch Pass', line: 'Finish a burning enemy inside a pack to pass the flame on.', n: {range: 160, targets: 3, tick: 7, duration: 1250}}),
  'combustion': spec('Burst burning enemies up close or set them off from range.',
    {name: 'Contact Burn', line: 'Dash through a burning enemy to burst the pack around you.', n: {damage: 40, radius: 110, targets: 4, push: 150, cooldown: 1000}},
    {name: 'Distant Spark', line: 'Back away from a burning enemy and shoot it to set it off.', n: {damage: 39, radius: 98, targets: 4, push: 150, cooldown: 1000, minRange: 175}}),
  'volatile-remains': spec('Time a short fuse or dash past a body to set it off.',
    {name: 'Short Fuse', line: 'Kill the lead enemy just before its followers reach the body.', n: {delay: 650, damage: 43, radius: 95, targets: 6, launch: 165, charges: 3}},
    {name: 'Dash Fuse', line: 'Kill an enemy near a group, then dash past its body to set it off.', n: {life: 2500, trigger: 95, damage: 105, radius: 165, targets: 6, launch: 165, charges: 3}}),
  'fragmentation': spec('Spray fragments down a line or out to both sides.',
    {name: 'Through Spray', line: 'Finish the front enemy to spray fragments down the line behind it.', n: {reach: 205, halfAngle: 32, damage: 39, push: 140, targets: 4}},
    {name: 'Side Spray', line: 'Finish the middle enemy to throw fragments out to both sides.', n: {reach: 145, halfAngle: 45, damage: 32, push: 140, targets: 4}}),
  'ball-lightning': spec('Burst orbs with a shot or with a dash.',
    {name: 'Shot Relay', line: 'Place an orb between two enemies, then shoot through it to burst it.', n: {burst: 42, radius: 120, targets: 5, push: 160, shotRange: 51}},
    {name: 'Dash Relay', line: 'Place an orb near your dash route and cross it to burst it.', n: {burst: 89, radius: 165, targets: 5, push: 160, dashRange: 85}}),
  'aftershock': spec('Mine where you leave or where you land.',
    {name: 'Bait Mine', line: 'Dash away from a pursuer and lead it over your starting point.', n: {arm: 250, live: 4000, trigger: 75, damage: 36, placementGap: 2200, radius: 103, targets: 5, launch: 220, cap: 3}},
    {name: 'Gate Mine', line: 'Dash across an entrance to leave a mine where you land.', n: {arm: 550, live: 4000, trigger: 75, damage: 36, placementGap: 2750, radius: 108, targets: 5, launch: 220, cap: 3, travel: 24}}),
  'crossfire': spec('Swap guns on one target or across two.',
    {name: 'Double Tap', line: 'Hit a tough enemy, swap guns and hit that same enemy again.', n: {window: 2500, damage: 46, stagger: 500, cooldown: 1000}},
    {name: 'Split Pair', line: 'Hit one enemy, swap guns and shoot a different enemy beside it.', n: {window: 2500, damage: 74, stagger: 500, cooldown: 1000, range: 190}}),

  // Logistics Support forms (phase three). Starting numbers from the approved design; `cap` is the per-room recovery budget.
  'breach-harvest': spec('Dash in or salvage a distant kill.',
    {name: 'Breach Entry', line: 'Dash in and finish a nearby foe to repair your suit.', n: {window: 3850, travel: 30, closer: 20, reach: 195, armor: 12, health: 8, cap: 24}},
    {name: 'Field Salvage', line: 'Kill at range, then reach the fallen foe to repair your suit.', n: {range: 95, life: 6500, radius: 82, armor: 15, health: 10, cap: 24}}),
  'phase-drain': spec('Cross two foes or shoot back at one.',
    {name: 'Double Draw', line: 'Dash through two foes at once to drain armor and slow them.', n: {armor: 5, slow: .4, duration: 2000, cap: 25}},
    {name: 'Return Tap', line: 'Dash through a foe, then shoot it to drain armor and slow it.', n: {window: 2200, armor: 1.5, slow: .4, duration: 2000, cap: 25}}),
  'adrenaline-surge': spec('Answer the miss or shoot during the windup.',
    {name: 'Riposte', line: 'Dodge a swing, then shoot the marked attacker for armor and speed.', n: {window: 1450, range: 300, armor: 15, bonus: .3, duration: 1800, cooldown: 2600}},
    {name: 'Quickstep', line: 'Strafe and shoot as a foe winds up to gain armor and speed.', n: {range: 270, sample: 420, strafe: 12, armor: 9, bonus: .4, duration: 1800, cooldown: 2800}}),
  'shock-absorber': spec('Vent on reload or carry the pulse in a shot.',
    {name: 'Front Vent', line: 'Aim at a pack and reload early to freeze and push it back.', n: {length: 175, halfAngle: 55, freeze: 215, freezeCap: 1100, chill: 2500, launch: 180, targets: 4, cooldown: 5000}},
    {name: 'Shock Carrier', line: 'Reload early, then shoot into a pack to freeze and scatter it.', n: {window: 2000, radius: 110, freeze: 360, freezeCap: 1100, chill: 2500, launch: 180, targets: 4, cooldown: 5000}}),
  'piercing-rounds': spec('Finish the front foe of a file or strafe around one foe.',
    {name: 'Carry Through', line: 'Finish the front foe of a marked line with a pistol, rifle or plasma shot. The round carries on harder.', n: {bonus: 4, targets: 1, fileReach: 420}},
    {name: 'Cross Bore', line: 'Hit one foe, strafe sideways and hit it again for extra damage.', n: {window: 2600, sidestep: 33, damage: 19, cooldown: 1050}}),
});

/** Potency-dependent fields in both forms, matching the runtime. Everything else stays fixed. */
const HANDLING_SCALED: Readonly<Record<HandlingId, readonly string[]>> = {
  'chain-reaction': ['damageCap', 'damagePerSpeed'],
  'seismic-impact': ['damage'],
  'bull-rush': ['bonus'],
  'ricochet-rounds': ['damage'],
  'implosion-grenade': [],
  'shattershot': ['direct', 'area'],
  'ice-lance': ['damage', 'chill'],
  'glacial-wake': ['duration', 'slow'],
  'scavenger': ['tick', 'duration'],
  'combustion': ['damage'],
  'volatile-remains': ['damage'],
  'fragmentation': ['damage'],
  'ball-lightning': ['burst'],
  'aftershock': ['damage'],
  'crossfire': ['damage', 'stagger'],
  'breach-harvest': ['armor', 'health'],
  'phase-drain': ['armor'],
  'adrenaline-surge': ['armor'],
  'shock-absorber': ['freeze'],
  'piercing-rounds': ['bonus', 'damage'],
};

export function projectHandlingStats(id: HandlingId, form: HandlingForm, potency: number) {
  const n = HANDLING[id][form].n;
  return Object.entries(n).map(([key, base]) => {
    const scaled = HANDLING_SCALED[id].includes(key);
    const value = scaled ? base * potency : base;
    if (id === 'glacial-wake' && key === 'slow') return {key, value: Math.min(.79, value)};
    if (key === 'freeze' && n.freezeCap !== undefined) return {key, value: Math.min(n.freezeCap, value)};
    return {key, value};
  });
}

export const isAmplifierId = (id: string): id is AmplifierId => (AMPLIFIER_IDS as readonly string[]).includes(id);
export const isSupportFormId = (id: string): id is SupportFormId => (SUPPORT_FORM_IDS as readonly string[]).includes(id);
/** Any card taken in a form (Amplifier or Support). Use this, not isAmplifierId, wherever a claim, Fit step, Module refit,
 *  save or draft count asks "does this card need a form?"; keep isAmplifierId where the rule is Amplifier-only. */
export const isHandlingId = (id: string): id is HandlingId => (HANDLING_IDS as readonly string[]).includes(id);
export const isHandlingForm = (value: unknown): value is HandlingForm => value === 'a' || value === 'b';

/** The form a build runs for this card: 'a', 'b', or undefined for an owned card taken before forms existed (original rule). */
export function handlingOf(build: BuildState, id: HandlingId): HandlingForm | undefined {
  return build.handlingVariants?.[id];
}
/** A form's number, or the fallback when the build runs the original rule. */
export function handlingNumber(build: BuildState, id: HandlingId, key: string): number | undefined {
  const form = handlingOf(build, id);
  return form ? HANDLING[id][form].n[key] : undefined;
}
/** Player-facing name for a held card, with its form when it has one ("Ice Lance · Long Needle" is built by the caller). */
export const handlingName = (id: HandlingId, form: HandlingForm): string => HANDLING[id][form].name;

/**
 * Validates a stored map against the owned mutations. Returns the frozen map (or undefined when absent), or null when corrupt:
 * not a plain record, an unknown or non-owned id, or a value other than 'a' or 'b'.
 */
export function parseHandlingVariants(value: unknown, owned: readonly string[]): HandlingVariants | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > HANDLING_IDS.length) return null;
  for (const [id, form] of entries) if (!isHandlingId(id) || !owned.includes(id) || !isHandlingForm(form)) return null;
  return Object.freeze(Object.fromEntries(entries)) as HandlingVariants;
}
/** A build with one more chosen form (used when a handling card is claimed). */
export function withHandling(build: BuildState, id: HandlingId, form: HandlingForm): BuildState {
  return {...build, handlingVariants: Object.freeze({...(build.handlingVariants ?? {}), [id]: form})};
}
/** A build without the form for a card that left it (removal or rollback). */
export function withoutHandling(build: BuildState, id: string): BuildState {
  if (!build.handlingVariants || !isHandlingId(id) || !(id in build.handlingVariants)) return build;
  const {[id]: _gone, ...rest} = build.handlingVariants;
  return {...build, handlingVariants: Object.keys(rest).length ? Object.freeze(rest) : undefined};
}

/**
 * A Module (overclock offer) can also set a handling card’s form:
 * - 'refit': the Module levels its target as before and lets the player keep or switch the form of this held card
 *   (or keep a legacy card on its original rule). When the target is the subject itself, `levelsAmplifier` is true.
 * - 'exchange': the build holds no eligible subject yet; the player may spend the whole Module on this new Standard level-1
 *   card in a chosen form instead of taking the level.
 */
export type ModuleHandling = Readonly<{
  amplifier: HandlingId;
  kind: 'refit' | 'exchange';
  /** The held form, or null when the held card runs its original rule. Always null for 'exchange'. */
  current: HandlingForm | null;
  levelsAmplifier: boolean;
  canKeep?: boolean;
}>;
/** The decision passed with a claim or hold: a form ('a' / 'b'), 'original' (refit only: keep a legacy card as it is), or
 *  'level' (exchange only: take the level, not the card). A newly dealt handling card accepts only 'a' / 'b'. */
export type ModuleDecision = HandlingForm | 'original' | 'level';
export const isModuleDecision = (value: unknown): value is ModuleDecision =>
  value === 'a' || value === 'b' || value === 'original' || value === 'level';
