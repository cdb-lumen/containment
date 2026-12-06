import type { AlertCue } from '../alertCues';
import type { SfxClipSpec } from '../sfxCatalogTypes';
import type { AudioBus } from '../synthesis';

type EnemyPhase = 'warning' | 'attack' | 'death';
type Caste = 'crawler' | 'stalker' | 'spitter' | 'brute' | 'carrier' | 'boss';

const SUFFIX = ', isolated dark sci-fi game foley, warm low-mid focus, no high screech, no music, no human voice';

const warning = (caste: Caste, durationSeconds: number, targetPeak: number, prompt: string): SfxClipSpec => ({
  id: `enemy-${caste}-warning`, tier: 1, bus: 'danger', dsp: 'creature', prompt: prompt + SUFFIX,
  durationSeconds, promptInfluence: .65, targetPeak, rmsCap: .19,
});
const attack = (caste: Caste, durationSeconds: number, targetPeak: number, prompt: string): SfxClipSpec => ({
  id: `enemy-${caste}-attack`, tier: 1, bus: 'enemies', dsp: 'creature', prompt: prompt + SUFFIX,
  durationSeconds, promptInfluence: .6, targetPeak, rmsCap: .18,
});
const death = (caste: Caste, durationSeconds: number, targetPeak: number, prompt: string): SfxClipSpec => ({
  id: `enemy-${caste}-death`, tier: 2, bus: 'enemies', dsp: 'creature', prompt: prompt + SUFFIX,
  durationSeconds, promptInfluence: .55, targetPeak, rmsCap: .17,
});
const alert = (
  name: string, bus: AudioBus, dsp: SfxClipSpec['dsp'], durationSeconds: number, maxDurationSec: number,
  targetPeak: number, rmsCap: number, prompt: string,
): SfxClipSpec => ({
  id: `alert-${name}`, tier: 4, bus, dsp, prompt: prompt + SUFFIX,
  durationSeconds, promptInfluence: .65, targetPeak, rmsCap, maxDurationSec,
});

export const CREATURE_ALERT_SFX_CLIPS: readonly SfxClipSpec[] = Object.freeze([
  // Tier 1: warnings must read cleanly over gunfire without high-frequency ear pain.
  warning('crawler', .5, .74, 'Dry chitinous beetle mandibles clattering rapidly in short woody clicks, low hollow insect rasp, dark close foley'),
  warning('stalker', .6, .75, 'Deep gravelly big-cat predator growl tightening into a dry low throat snarl, tense breathy exhale, no high hiss'),
  warning('spitter', .6, .74, 'Heavy thick mud and viscous acid churning low in a swollen throat sac, deep pressurized glottal rumble and a muffled wet valve hiss, no high squeal'),
  warning('brute', 1.0, .82, 'Huge armoured alien beast warning, immediate massive chest guttural bellow swelling in intensity, deep wet jaw rasp, heavy and menacing'),
  warning('carrier', .75, .74, 'Huge swollen hive sac stretching with a deep rubbery membrane creak and a hollow wet pulse, muffled subterranean brood throb'),
  warning('boss', 1.0, .78, 'Colossal armored alien behemoth drawing a massive deep sub-bass chest rumble and grinding chitinous jaws, low terrifying bellow'),
  attack('crawler', .5, .68, 'Sharp dry crab claw snap against metal and two crisp chitin leg clicks, tight low-mid insect bite'),
  attack('stalker', .55, .72, 'Fast heavy predator claw slash through air with a short guttural catlike snarl and firm meaty swipe'),
  attack('spitter', .6, .70, 'Pressurized wet sac compression firing a heavy glob of thick mucus with a low damp whoosh and short muffled acid splash'),
  attack('brute', .75, .80, 'Huge alien beast melee attack, short guttural bellow into a heavy body slam thud with wet jaw rasp'),
  attack('carrier', .7, .73, 'Bloated alien brood carrier attack, hollow gurgling heave, wet sac slap and a scatter of chittering clicks'),
  attack('boss', .9, .76, 'Massive heavy monster jaw slam and deep resonant bone-shaking chest roar with a blunt floor thud'),

  // Tier 2
  death('crawler', .55, .68, 'Dry brittle crab shell crunch collapsing onto steel deck with three quick fading wooden carapace taps'),
  death('stalker', .65, .70, 'Breathy low animal exhale collapsing into a weak muffled growl and soft limp leather thud on steel'),
  death('spitter', .7, .70, 'Heavy wet membrane rupture tearing open and deflating with a low soggy splatter and brief fizzing slime, no straw bubbles'),
  death('brute', .95, .76, 'Huge alien beast dying, deep falling guttural groan, wet rattling exhale and a heavy body collapse thud'),
  death('carrier', .9, .72, 'Large bloated sack splitting with a heavy low-end wet splat and a sinking hollow air sigh fading out'),
  death('boss', 1.2, .74, 'Huge creature collapsing onto metal decking with a deep chest rumble fading out and heavy body thud'),

  // Tier 4
  alert('pickup', 'ui', 'ui', .5, .30, .48, .13, 'Compact dark steel magnetic supply latch snapping shut with a warm low-mid electronic wooden knock, subtle tactile UI'),
  alert('armor-break', 'danger', 'mechanical', .5, .28, .72, .18, 'Combat armour plate breaking, hard metallic crack with splintering ceramic fragments, dry and urgent'),
  alert('critical', 'danger', 'ui', .6, .45, .64, .16, 'Low warm submarine bulkhead two-pulse brass buzzer, muted mid-range caution thump-thump around 380 Hz, urgent but soft on ears, no siren'),
  alert('flank', 'enemies', 'ui', .5, .32, .56, .14, 'Two muted dark submarine radar sonar thumps around 420 Hz on a tactile metal console, warm low-mid directional tap, no whistle'),
  alert('ambush', 'ui', 'ui', .55, .35, .58, .15, 'Quick double muted low-mid tactical console thump and heavy relay clack around 350 Hz, tense dry hardware transient, no alarm screech'),
  alert('resolved', 'ui', 'ui', .55, .35, .48, .13, 'Two muted low-mid magnetic relay clicks descending gently, warm dull mechanical acknowledgment on steel console, no bell, no chime, no musical note'),
  alert('exposed', 'ui', 'ui', .5, .32, .52, .14, 'Tight muted mechanical rangefinder ratchet lock, two dry low-pitched clicks and a soft warm 500 Hz blip'),
  alert('elite', 'enemies', 'creature', .65, .48, .72, .18, 'Elite alien arrival signature, three pulse distorted throaty alien bark over a low resonant growl'),
  alert('hazard-steam', 'danger', 'heavy-impact', .6, .45, .62, .16, 'Heavy cast-iron boiler hatch thudding open with a deep low-frequency furnace draft rumble and warm low-mid pressure whoomph, no steam hiss, no whistle'),
  alert('hazard-arc', 'danger', 'energy', .55, .40, .62, .16, 'Thick electrical transformer breaker clunk with three low-mid 200 Hz transformer buzz snaps, grounded heavy current, no treble crackle'),
  alert('hazard-coolant', 'ui', 'energy', .6, .42, .52, .14, 'Heavy cryogenic manifold latch release with a cold low rush of dense gas and dull muted frost thud, no high hiss'),
  alert('hazard-hatch', 'enemies', 'mechanical', .6, .45, .68, .17, 'Spaceship maintenance hatch forced open, heavy latch clunk, scraping metal and a short pneumatic burst'),
]);

type EnemySfx = {
  clipId: string; baseRate: number; level: number; priority: number; interval: number; bus: 'danger' | 'enemies';
};

const ENEMY_VOICES: ReadonlyMap<string, Readonly<{ caste: Caste; rate: number }>> = new Map([
  ['crawler', { caste: 'crawler', rate: 1 }],
  ['stalker', { caste: 'stalker', rate: 1 }],
  ['spitter', { caste: 'spitter', rate: 1 }],
  ['brute', { caste: 'brute', rate: 1 }],
  ['carrier', { caste: 'carrier', rate: 1 }],
  ['champion', { caste: 'boss', rate: .88 }],
  ['warden', { caste: 'boss', rate: .94 }],
  ['matron', { caste: 'boss', rate: .98 }],
  ['queen', { caste: 'boss', rate: .84 }],
  ['queen-phase-2', { caste: 'boss', rate: .94 }],
  ['queen-phase-3', { caste: 'boss', rate: 1.04 }],
]);

/** Native enemy family, champion identity or Queen phase; unknown families use the crawler voice. */
export function resolveEnemySfx(family: string, phase: EnemyPhase, elite = false): EnemySfx {
  const { caste, rate } = ENEMY_VOICES.get(family) ?? { caste: 'crawler' as const, rate: 1 };
  const isWarning = phase === 'warning', isDeath = phase === 'death', boss = caste === 'boss';
  // Priorities and retrigger intervals follow the synthesized recipes in combatCues.ts.
  const priority = isDeath ? (boss ? 76 : 36)
    : caste === 'brute' ? 84
    : boss ? (isWarning ? 77 : 76)
    : caste === 'crawler' ? 65 : 78;
  const interval = boss && phase === 'attack' ? .16 : caste === 'crawler' ? .10 : .12;
  const level = isWarning ? .84
    : boss || caste === 'brute' ? .90
    : caste === 'crawler' ? .68 : .80;
  return {
    clipId: `enemy-${caste}-${phase}`,
    baseRate: elite ? rate * .86 : rate,
    level: isDeath ? level * .9 : level,
    priority, interval,
    bus: isWarning ? 'danger' : 'enemies',
  };
}

type AlertSfx = Readonly<{
  clipId: string; rate: number; level: number; bus: AudioBus; priority: number; interval: number;
}>;

const route = (clipId: string, rate: number, level: number, bus: AudioBus): AlertSfx =>
  ({ clipId, rate, level, bus, priority: bus === 'ui' ? 42 : 88, interval: .24 });

/** Every native alert cue; related cues share a clip and separate by playback rate. */
export const ALERT_SFX_MAP: Readonly<Record<AlertCue, AlertSfx>> = Object.freeze({
  elite: route('alert-elite', 1, .95, 'enemies'),
  warden: { ...route('enemy-boss-warning', .92, .78, 'enemies'), priority: 52 },
  matron: { ...route('enemy-boss-warning', 1.02, .76, 'enemies'), priority: 52 },
  charge: route('enemy-brute-warning', .94, .80, 'danger'),
  exposed: route('alert-exposed', 1, .74, 'ui'),
  pod: route('alert-hazard-hatch', 1.04, .72, 'danger'),
  hatch: route('alert-hazard-hatch', .96, .78, 'enemies'),
  critical: route('alert-critical', 1, .78, 'danger'),
  armor: route('alert-armor-break', 1, .82, 'danger'),
  ambush: route('alert-ambush', 1, .72, 'ui'),
  dark: route('alert-hazard-arc', .76, .62, 'ui'),
  coolant: route('alert-hazard-coolant', 1, .74, 'ui'),
  vent: route('alert-hazard-steam', .82, .62, 'ui'),
  conduit: route('alert-hazard-arc', .85, .64, 'ui'),
  brood: route('enemy-carrier-warning', .90, .58, 'ui'),
  sealed: route('alert-hazard-hatch', .78, .70, 'ui'),
  slip: route('alert-hazard-coolant', 1.04, .62, 'ui'),
  pressure: route('alert-hazard-steam', 1.04, .74, 'danger'),
  steam: route('alert-hazard-steam', .95, .74, 'danger'),
  arc: route('alert-hazard-arc', .96, .76, 'danger'),
  release: route('alert-resolved', .82, .68, 'ui'),
  encounter: route('alert-flank', .88, .52, 'ui'),
  flank: route('alert-flank', 1, .74, 'enemies'),
  crossfire: route('alert-flank', .90, .74, 'enemies'),
  resolved: route('alert-resolved', 1, .72, 'ui'),
  pickup: route('alert-pickup', 1, .70, 'ui'),
});
