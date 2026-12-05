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
  clip('weapon-shotgun-pump', { bus: 'weapons', durationSeconds: .6, promptInfluence: .68, dsp: 'mechanical', targetPeak: .72, rmsCap: .25 },
    'Close-mic pump-action shotgun being racked once, heavy steel forend sliding back and slamming forward, crisp two-part clack, dry recording'),
  clip('weapon-shotgun-shell', { bus: 'impacts', durationSeconds: .6, promptInfluence: .65, dsp: 'mechanical', targetPeak: .55, rmsCap: .2 },
    'Single spent plastic shotgun shell with brass base dropping onto a steel deck plate, hollow clunk, two small bounces and a short roll, close dry recording'),
  clip('weapon-brass-casing', { bus: 'impacts', durationSeconds: .5, promptInfluence: .68, dsp: 'mechanical', targetPeak: .48, rmsCap: .16, maxDurationSec: .24 },
    'One tiny empty brass rifle casing hitting a metal floor, bright delicate tinkle with a single quick bounce, close dry recording'),
  clip('weapon-plasma-discharge', { bus: 'weapons', durationSeconds: .7, promptInfluence: .6, dsp: 'energy', targetPeak: .86, rmsCap: .24 },
    'Single high-voltage plasma capacitor arc firing, instant electric snap, searing ionized hiss, fast descending resonant discharge, crackling sparks in the tail'),
  clip('weapon-rocket-launch', { bus: 'weapons', durationSeconds: .9, promptInfluence: .62, dsp: 'heavy-impact', targetPeak: .9, rmsCap: .26 },
    'Single shoulder-fired rocket ignition whoosh, hard tube thump, roaring propellant jet, pressurized backblast rushing away from a close microphone'),
  clip('reload-mag-out', { bus: 'weapons', durationSeconds: .5, promptInfluence: .68, dsp: 'mechanical', targetPeak: .68, rmsCap: .2, maxDurationSec: .28 },
    'Close-mic metallic magazine latch release, rifle magazine sliding out of the magwell, crisp click and short scrape, dry recording'),
  clip('reload-mag-in', { bus: 'weapons', durationSeconds: .5, promptInfluence: .68, dsp: 'mechanical', targetPeak: .72, rmsCap: .22, maxDurationSec: .3 },
    'Close-mic full rifle magazine pushed firmly into the magwell, short slide, solid palm slap and sharp metallic latch click, dry recording'),
  clip('reload-bolt-rack', { bus: 'weapons', durationSeconds: .55, promptInfluence: .68, dsp: 'mechanical', targetPeak: .75, rmsCap: .23, maxDurationSec: .36 },
    'Close-mic rifle charging handle pulled and released, tense spring rasp, heavy steel bolt snapping forward with a hard clack, dry recording'),
  clip('weapon-vent', { bus: 'weapons', durationSeconds: .65, promptInfluence: .6, dsp: 'energy', targetPeak: .72, rmsCap: .22 },
    'Overheated energy weapon venting, metal flap snapping open, sharp pressurized steam hiss, hot sizzling coils cooling down'),
  clip('weapon-dry', { bus: 'weapons', durationSeconds: .5, promptInfluence: .7, dsp: 'mechanical', targetPeak: .58, rmsCap: .16, maxDurationSec: .14 },
    'Single empty gun trigger pull, firing pin striking an empty chamber, one small hard dry metal click, very close recording'),
  clip('weapon-switch', { bus: 'weapons', durationSeconds: .5, promptInfluence: .65, dsp: 'mechanical', targetPeak: .62, rmsCap: .18, maxDurationSec: .26 },
    'Quick weapon swap foley, nylon sling rustle, gloved hand gripping a firearm, compact metal safety catch click, close dry recording'),
  clip('weapon-grenade', { bus: 'impacts', durationSeconds: .6, promptInfluence: .65, dsp: 'mechanical', targetPeak: .72, rmsCap: .2, maxDurationSec: .34 },
    'Hand grenade pin yanked with a metallic ping, safety spoon springing off, short cloth swish of the throw, close dry recording'),

  // Impacts
  clip('impact-flesh', { bus: 'impacts', durationSeconds: .5, promptInfluence: .65, dsp: 'heavy-impact', targetPeak: .65, rmsCap: .18, maxDurationSec: .24 },
    'Single bullet striking alien flesh, wet heavy thud, quick juicy splat, tight and dry with no tail'),
  clip('impact-armor', { bus: 'impacts', durationSeconds: .5, promptInfluence: .65, dsp: 'mechanical', targetPeak: .62, rmsCap: .18, maxDurationSec: .26 },
    'Single bullet hitting thick armor plate, sharp metal armor ricochet ping, hard crunchy crack, brief ringing steel'),
  clip('impact-blocked', { bus: 'impacts', durationSeconds: .5, promptInfluence: .68, dsp: 'mechanical', targetPeak: .52, rmsCap: .15, maxDurationSec: .2 },
    'Single bullet stopped dead by a solid steel shield, dull flat metallic clunk, damped with almost no ring'),
  clip('impact-kill', { bus: 'impacts', durationSeconds: .6, promptInfluence: .62, dsp: 'heavy-impact', targetPeak: .78, rmsCap: .22, maxDurationSec: .36 },
    'Lethal hit bursting an alien creature, cracking chitin shell, wet rupture, meaty low thud with a short splatter'),
  clip('impact-plasma-hit', { bus: 'impacts', durationSeconds: .55, promptInfluence: .6, dsp: 'energy', targetPeak: .68, rmsCap: .2, maxDurationSec: .32 },
    'Single plasma bolt striking a surface, electric zap burst, scorching sizzle of burning material, quick crackling decay'),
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
  clip('elemental-freeze', { bus: 'impacts', durationSeconds: .6, promptInfluence: .62, dsp: 'energy', targetPeak: .68, rmsCap: .2 },
    'Rapid flash freeze, crackling frost spreading over a surface, tightening glassy creak, fine icy air hiss rising in pitch'),
  clip('elemental-shatter', { bus: 'impacts', durationSeconds: .65, promptInfluence: .65, dsp: 'energy', targetPeak: .74, rmsCap: .22 },
    'Shattering thick ice, one hard brittle crack, burst of heavy frozen shards scattering and tinkling on a metal floor'),
  clip('elemental-reactor', { bus: 'impacts', durationSeconds: .8, promptInfluence: .58, dsp: 'heavy-impact', targetPeak: .76, rmsCap: .22 },
    'Short electromagnetic reactor surge, deep induction coil thump, swelling electrical hum, crackling arcs releasing once and fading'),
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
