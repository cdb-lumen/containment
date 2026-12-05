import type { AlertCue } from '../alertCues';
import type { SfxClipSpec } from '../sfxCatalogTypes';
import type { AudioBus } from '../synthesis';

type EnemyPhase = 'warning' | 'attack' | 'death';
type Caste = 'crawler' | 'stalker' | 'spitter' | 'brute' | 'carrier' | 'boss';

const SUFFIX = ', isolated sound effect, no music, no speech';

const warning = (caste: Caste, durationSeconds: number, targetPeak: number, prompt: string): SfxClipSpec => ({
  id: `enemy-${caste}-warning`, tier: 1, bus: 'danger', dsp: 'creature', prompt: prompt + SUFFIX,
  durationSeconds, promptInfluence: .6, targetPeak, rmsCap: .22,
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
  // Tier 1: warnings must read instantly over gunfire, so each opens on a sharp caste-specific onset.
  warning('crawler', .5, .80, 'Small alien insect threat, immediate rapid dry chitin mandible clicks accelerating into a thin skittering screech, tight and close'),
  warning('stalker', .6, .81, 'Alien predator warning, immediate sharp breathy raptor and feline hiss rising in pitch, tense inhaled snarl, airy and high'),
  warning('spitter', .6, .80, 'Alien acid spitter charging, wet bubbling throat pressure building quickly, gurgling phlegm swelling with a rising strained squeal'),
  warning('brute', 1.0, .84, 'Huge armoured alien beast warning, immediate massive chest guttural bellow swelling in intensity, deep wet jaw rasp, heavy and menacing'),
  warning('carrier', .75, .78, 'Bloated alien brood carrier warning, hollow gurgling sac groan rising, many tiny chittering clicks inside a resonant wet cavity'),
  warning('boss', 1.0, .85, 'Colossal alien apex monster warning, immediate resonant shriek layered over a cavernous roar, enormous throat, terrifying and swelling'),
  attack('crawler', .5, .72, 'Small alien insect lunge attack, one hard dry mandible snap with a brief skittering screech, very short and crisp'),
  attack('stalker', .55, .76, 'Alien predator slash attack, explosive breathy hiss burst with a fast razor claw swipe tearing the air'),
  attack('spitter', .6, .74, 'Alien acid spit attack, forceful wet throat expulsion, phlegmy launch splat and a short fizzing acid spray'),
  attack('brute', .75, .80, 'Huge alien beast melee attack, short guttural bellow into a heavy body slam thud with wet jaw rasp'),
  attack('carrier', .7, .73, 'Bloated alien brood carrier attack, hollow gurgling heave, wet sac slap and a scatter of chittering clicks'),
  attack('boss', .9, .80, 'Colossal alien apex monster attack, violent resonant roar with a crushing strike impact and snapping giant jaws'),

  // Tier 2
  death('crawler', .55, .70, 'Small alien insect dying, cracking chitin shell, thin failing screech and a few weakening dry leg clicks'),
  death('stalker', .65, .72, 'Alien predator dying, sharp pained raptor shriek falling into a ragged breathy hiss'),
  death('spitter', .7, .72, 'Alien acid spitter dying, ruptured throat sac burst, wet bubbling gurgle draining with faint acid sizzle'),
  death('brute', .95, .76, 'Huge alien beast dying, deep falling guttural groan, wet rattling exhale and a heavy body collapse thud'),
  death('carrier', .9, .75, 'Bloated alien brood carrier dying, hollow sac splitting wetly, sinking gurgling groan and scattering tiny chitters'),
  death('boss', 1.2, .78, 'Colossal alien apex monster dying, immense agonised shriek collapsing into a long cavernous roar and massive wet fall'),

  // Tier 4
  alert('pickup', 'ui', 'ui', .5, .30, .52, .14, 'Tactical sci-fi item pickup confirmation, two bright rising glassy electronic blips with a tiny magnetic latch'),
  alert('armor-break', 'danger', 'mechanical', .5, .28, .72, .18, 'Combat armour plate breaking, hard metallic crack with splintering ceramic fragments, dry and urgent'),
  alert('critical', 'danger', 'ui', .6, .45, .70, .18, 'Critical health military warning, urgent three pulse high low high electronic alarm, harsh and clear'),
  alert('flank', 'enemies', 'ui', .5, .32, .62, .16, 'Tactical motion sensor flank warning, two quick rising sonar pings with a gritty digital edge'),
  alert('ambush', 'ui', 'ui', .55, .35, .64, .16, 'Sudden ambush detection alert, fast sharp rising double electronic stab, tense tactical interface'),
  alert('resolved', 'ui', 'ui', .55, .35, .50, .14, 'Threat cleared tactical confirmation, three soft ascending clean electronic notes, calm and brief'),
  alert('exposed', 'ui', 'ui', .5, .32, .56, .15, 'Weak point exposed tactical cue, quick descending three step targeting tones with a crisp lock click'),
  alert('elite', 'enemies', 'creature', .65, .48, .72, .18, 'Elite alien arrival signature, three pulse distorted throaty alien bark over a low resonant growl'),
  alert('hazard-steam', 'danger', 'energy', .6, .45, .66, .17, 'Industrial steam pipe hazard, sharp pressure valve pop and a forceful hissing steam jet with warning tone'),
  alert('hazard-arc', 'danger', 'energy', .55, .40, .68, .17, 'Electrical arc hazard, snapping high voltage crackle with buzzing sparks stuttering in three bursts'),
  alert('hazard-coolant', 'ui', 'energy', .6, .42, .54, .15, 'Cryogenic coolant leak cue, icy pressurised hiss with brittle frosty crackle and a descending chime'),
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
  ['matron', { caste: 'boss', rate: 1.02 }],
  ['queen', { caste: 'boss', rate: .85 }],
  ['queen-phase-2', { caste: 'boss', rate: 1.05 }],
  ['queen-phase-3', { caste: 'boss', rate: 1.22 }],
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
  const level = isWarning ? 1
    : boss || caste === 'brute' ? .95
    : caste === 'crawler' ? .72 : .85;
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
  warden: { ...route('enemy-boss-warning', .94, .90, 'enemies'), priority: 52 },
  matron: { ...route('enemy-boss-warning', 1.18, .86, 'enemies'), priority: 52 },
  charge: route('enemy-brute-warning', 1.15, .92, 'danger'),
  exposed: route('alert-exposed', 1, .80, 'ui'),
  pod: route('alert-hazard-hatch', 1.30, .85, 'danger'),
  hatch: route('alert-hazard-hatch', 1, .90, 'enemies'),
  critical: route('alert-critical', 1, 1, 'danger'),
  armor: route('alert-armor-break', 1, 1, 'danger'),
  ambush: route('alert-ambush', 1, .85, 'ui'),
  dark: route('alert-hazard-arc', .65, .65, 'ui'),
  coolant: route('alert-hazard-coolant', 1, .80, 'ui'),
  vent: route('alert-hazard-steam', .80, .65, 'ui'),
  conduit: route('alert-hazard-arc', .85, .65, 'ui'),
  brood: route('enemy-carrier-warning', .90, .60, 'ui'),
  sealed: route('alert-hazard-hatch', .72, .72, 'ui'),
  slip: route('alert-hazard-coolant', 1.35, .70, 'ui'),
  pressure: route('alert-hazard-steam', 1.18, .90, 'danger'),
  steam: route('alert-hazard-steam', 1, .90, 'danger'),
  arc: route('alert-hazard-arc', 1, .92, 'danger'),
  release: route('alert-resolved', .78, .72, 'ui'),
  encounter: route('alert-ambush', .82, .75, 'ui'),
  flank: route('alert-flank', 1, .88, 'enemies'),
  crossfire: route('alert-flank', .85, .92, 'enemies'),
  resolved: route('alert-resolved', 1, .80, 'ui'),
  pickup: route('alert-pickup', 1, .75, 'ui'),
});
