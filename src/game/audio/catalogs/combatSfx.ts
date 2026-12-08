import type { ImpactCueId } from '../combatCues';
import type { ElementalCue } from '../elementalCues';
import type { SfxClipSpec } from '../sfxCatalogTypes';

type ClipOptions = Omit<SfxClipSpec, 'id' | 'tier' | 'prompt'>;

const clip = (id: string, options: ClipOptions, prompt: string): SfxClipSpec =>
  ({ id, tier: 1, prompt: `${prompt}, isolated game sound effect, no music, no speech`, ...options });

/** Weapons, Foley, contacts, explosions and elemental statuses: layered physical one-shots. */
export const COMBAT_SFX_CLIPS: readonly SfxClipSpec[] = Object.freeze([
  // Weapons and Foley
  clip('weapon-pistol-blast', { bus: 'weapons', durationSeconds: .6, promptInfluence: .7, dsp: 'ballistic', targetPeak: .88, rmsCap: .24, maxDurationSec: .58 },
    'Single close-mic 9mm tactical pistol shot, bright crisp supersonic muzzle snap, snappy mid-range gunshot crack, metallic steel slide clack, dry tight acoustics'),
  clip('weapon-rifle-blast', { bus: 'weapons', durationSeconds: .55, promptInfluence: .65, dsp: 'ballistic', targetPeak: .88, rmsCap: .24, maxDurationSec: .54 },
    'Single close-mic 5.56 assault rifle carbine shot, bright supersonic snap, hard percussive punch, quick metal bolt carrier cycling, tight short tail'),
  clip('weapon-shotgun-blast', { bus: 'weapons', durationSeconds: .9, promptInfluence: .65, dsp: 'ballistic', targetPeak: .92, rmsCap: .28 },
    'Single close-mic 12 gauge combat shotgun blast, huge explosive muzzle boom, thick low-mid body, crackling powder burst, short steel corridor reflection'),
  clip('weapon-shotgun-pump', { bus: 'weapons', durationSeconds: .6, promptInfluence: .68, dsp: 'mechanical', targetPeak: .72, rmsCap: .25, toneCeilingHz: 3000 },
    'Pump shotgun racked once, chunky wooden forend slide and a heavy solid clack, close, warm low-mid focus, no high frequencies'),
  clip('weapon-shotgun-shell', { bus: 'impacts', durationSeconds: .6, promptInfluence: .65, dsp: 'mechanical', targetPeak: .55, rmsCap: .2 },
    'Single spent plastic shotgun shell with brass base dropping onto a steel deck plate, hollow clunk, two small bounces and a short roll, close dry recording'),
  clip('weapon-brass-casing', { bus: 'impacts', durationSeconds: .5, promptInfluence: .72, dsp: 'mechanical', targetPeak: .46, rmsCap: .15, maxDurationSec: .24 },
    'Two spent shell casings bouncing on a rubber floor mat, dull muted clinks with soft thuds, close, warm low-mid focus, no high frequencies'),
  clip('weapon-plasma-discharge', { bus: 'weapons', durationSeconds: .7, promptInfluence: .6, dsp: 'energy', targetPeak: .86, rmsCap: .24 },
    'Heavy sci-fi energy blaster shot, a punchy electric thump with a warm buzzing mid-range zap that drops in pitch, no sizzle, warm low-mid focus, no high frequencies'),
  clip('weapon-rocket-launch', { bus: 'weapons', durationSeconds: .9, promptInfluence: .62, dsp: 'heavy-impact', targetPeak: .9, rmsCap: .26 },
    'Single shoulder-fired rocket ignition whoosh, hard tube thump, roaring propellant jet, pressurized backblast rushing away from a close microphone'),
  clip('reload-mag-out', { bus: 'weapons', durationSeconds: .5, promptInfluence: .68, dsp: 'mechanical', targetPeak: .68, rmsCap: .2, maxDurationSec: .28 },
    'Close-mic metallic magazine latch release, rifle magazine sliding out of the magwell, crisp click and short scrape, dry recording'),
  clip('reload-mag-in', { bus: 'weapons', durationSeconds: .5, promptInfluence: .68, dsp: 'mechanical', targetPeak: .72, rmsCap: .22, maxDurationSec: .3 },
    'Close-mic full rifle magazine pushed firmly into the magwell, short slide, solid palm slap and sharp metallic latch click, dry recording'),
  clip('reload-bolt-rack', { bus: 'weapons', durationSeconds: .55, promptInfluence: .68, dsp: 'mechanical', targetPeak: .75, rmsCap: .23, maxDurationSec: .36 },
    'Heavy rifle bolt pulled back and slammed forward, two deep solid metal clunks, close, dry, low-pitched and muffled, no high frequencies'),
  clip('weapon-vent', { bus: 'weapons', durationSeconds: .65, promptInfluence: .68, dsp: 'heavy-impact', targetPeak: .70, rmsCap: .20 },
    'Heavy mechanical rifle heat-shield unlatching with a solid steel clunk and a low bellows air exhaust puff, warm close foley, no whistle'),
  clip('weapon-dry', { bus: 'weapons', durationSeconds: .5, promptInfluence: .7, dsp: 'mechanical', targetPeak: .58, rmsCap: .16, maxDurationSec: .14, toneCeilingHz: 3000 },
    'Empty gun trigger pull, one dull low muffled metal click, very close, low-pitched and muffled, no high frequencies'),
  clip('weapon-switch', { bus: 'weapons', durationSeconds: .5, promptInfluence: .70, dsp: 'heavy-impact', targetPeak: .60, rmsCap: .17, maxDurationSec: .26 },
    'Firm gloved palm slapping a rifle stock grip and flipping a heavy damped steel safety lever, warm low mechanical thud, no bright metallic scratch'),
  clip('weapon-grenade', { bus: 'impacts', durationSeconds: .6, promptInfluence: .65, dsp: 'mechanical', targetPeak: .72, rmsCap: .2, maxDurationSec: .34, toneCeilingHz: 2200 },
    'Hand grenade pin yanked with a metallic ping, safety spoon springing off, short cloth swish of the throw, close dry recording'),

  // Impacts
  clip('impact-flesh', { bus: 'impacts', durationSeconds: .5, promptInfluence: .65, dsp: 'heavy-impact', targetPeak: .65, rmsCap: .18, maxDurationSec: .24 },
    'Single bullet striking alien flesh, wet heavy thud, quick juicy splat, tight and dry with no tail'),
  clip('impact-armor', { bus: 'impacts', durationSeconds: .5, promptInfluence: .65, dsp: 'mechanical', targetPeak: .62, rmsCap: .18, maxDurationSec: .26 },
    'Single bullet hitting thick armor plate, sharp metal armor ricochet ping, hard crunchy crack, brief ringing steel'),
  clip('impact-blocked', { bus: 'impacts', durationSeconds: .5, promptInfluence: .72, dsp: 'heavy-impact', targetPeak: .54, rmsCap: .16, maxDurationSec: .2 },
    'Dense lead bullet stopping dead inside a solid thick steel plate, blunt heavy metallic thud, dry dead stop, no human breath'),
  clip('impact-kill', { bus: 'impacts', durationSeconds: .6, promptInfluence: .62, dsp: 'heavy-impact', targetPeak: .78, rmsCap: .22, maxDurationSec: .36 },
    'Lethal hit bursting an alien creature, cracking chitin shell, wet rupture, meaty low thud with a short splatter'),
  clip('impact-plasma-hit', { bus: 'impacts', durationSeconds: .5, promptInfluence: .70, dsp: 'heavy-impact', targetPeak: .60, rmsCap: .16, maxDurationSec: .26 },
    'Dense plasma charge hitting steel with a muted deep magnetic thump and a brief warm low-frequency thermal fizz, no high electric screech'),
  clip('impact-body', { bus: 'impacts', durationSeconds: .65, promptInfluence: .62, dsp: 'heavy-impact', targetPeak: .68, rmsCap: .18, maxDurationSec: .42 },
    'Heavy creature carcass slumping onto a metal deck, wet heavy thud, limbs slapping steel, short soft squelch'),
  clip('impact-wall', { bus: 'impacts', durationSeconds: .75, promptInfluence: .62, dsp: 'heavy-impact', targetPeak: .76, rmsCap: .22 },
    'Massive body slamming into a steel bulkhead, deep metal panel boom, buckling plate crunch, loose bolts rattling'),
  clip('impact-hurt', { bus: 'impacts', durationSeconds: .65, promptInfluence: .6, dsp: 'heavy-impact', targetPeak: .8, rmsCap: .24 },
    'Violent claw strike hitting an armored soldier, hard blunt thud, scraping composite plate, rattling tactical gear, no voice'),

  // Explosions
  clip('explosion-small', { bus: 'impacts', durationSeconds: .9, promptInfluence: .6, dsp: 'heavy-impact', targetPeak: .85, rmsCap: .24 },
    'Small fragmentation grenade explosion indoors, sharp cracking blast, punchy thump, spray of shrapnel ticking on metal, short tail'),
  clip('explosion-medium', { bus: 'impacts', durationSeconds: 1.3, promptInfluence: .58, dsp: 'heavy-impact', targetPeak: .92, rmsCap: .26 },
    'Rocket warhead explosion in a steel corridor, violent initial crack, deep rolling boom, roaring fireball, clattering metal debris'),
  clip('explosion-large', { bus: 'impacts', durationSeconds: 1.5, promptInfluence: .55, dsp: 'heavy-impact', targetPeak: .95, rmsCap: .28, maxDurationSec: 1.44 },
    'Huge fuel tank explosion inside an industrial hangar, crushing blast wave, long thunderous rumble, tearing steel, heavy debris raining down'),

  // Elemental statuses
  clip('elemental-freeze', { bus: 'impacts', durationSeconds: .6, promptInfluence: .68, dsp: 'heavy-impact', targetPeak: .68, rmsCap: .19 },
    'Thick heavy ice block locking solid with a deep muffled sub-bass crack and damp cold wooden thud, no high hiss'),
  clip('elemental-shatter', { bus: 'impacts', durationSeconds: .65, promptInfluence: .65, dsp: 'energy', targetPeak: .74, rmsCap: .22 },
    'Shattering thick ice, one hard brittle crack, burst of heavy frozen shards scattering and tinkling on a metal floor'),
  clip('elemental-reactor', { bus: 'impacts', durationSeconds: .8, promptInfluence: .65, dsp: 'heavy-impact', targetPeak: .74, rmsCap: .20 },
    'Deep industrial power transformer engaging with a heavy sub-bass thump and warm 120 Hz induction coil swell fading smoothly, no static buzz'),
]);

type ImpactSfxRoute = Readonly<{ clipId: string; level?: number; rate?: number; priority?: number; interval?: number }>;

/** Every native contact cue to its recorded clip; priority and interval follow the synth recipes. */
export const IMPACT_SFX_MAP: Readonly<Record<ImpactCueId, ImpactSfxRoute>> = Object.freeze({
  flesh: { clipId: 'impact-flesh', priority: 45, interval: .055 },
  armor: { clipId: 'impact-armor', priority: 45, interval: .055 },
  blocked: { clipId: 'impact-blocked', priority: 45, interval: .055 },
  kill: { clipId: 'impact-kill', priority: 66, interval: .075 },
  body: { clipId: 'impact-body', priority: 43, interval: .1 },
  wall: { clipId: 'impact-wall', priority: 68, interval: .085 },
  'small-explosion': { clipId: 'explosion-small', priority: 68, interval: .08 },
  explosion: { clipId: 'explosion-medium', priority: 80, interval: .09 },
  'large-explosion': { clipId: 'explosion-large', priority: 90, interval: .15 },
  reload: { clipId: 'reload-mag-in', priority: 52, interval: .08 },
  vent: { clipId: 'weapon-vent', priority: 60, interval: .055 },
  dry: { clipId: 'weapon-dry', priority: 54, interval: .055 },
  'plasma-hit': { clipId: 'impact-plasma-hit', priority: 57, interval: .055 },
  shell: { clipId: 'weapon-brass-casing', priority: 18, interval: .09 },
  hurt: { clipId: 'impact-hurt', priority: 86, interval: .16 },
  grenade: { clipId: 'weapon-grenade', priority: 59, interval: .12 },
  switch: { clipId: 'weapon-switch', priority: 52, interval: .07 },
});

export const ELEMENTAL_SFX_MAP: Readonly<Record<ElementalCue, string>> = Object.freeze({
  freeze: 'elemental-freeze',
  shatter: 'elemental-shatter',
  reactor: 'elemental-reactor',
});
