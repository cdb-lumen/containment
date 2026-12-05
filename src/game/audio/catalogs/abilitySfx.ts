import type { SfxClipSpec } from '../sfxCatalogTypes';
import type { AbilityEventPhase, AbilityId, RigId } from '../../abilities/contract';
import { ABILITY_CATALOG } from '../../abilities/catalog';

type Dsp = SfxClipSpec['dsp'];
type WorldPhase = Exclude<AbilityEventPhase, 'denied' | 'ready' | 'overdrive-ready'>;

const impactId = (id: AbilityId) => 'ability-' + id + '-impact';
const castId = (id: AbilityId) => 'ability-' + id + '-cast';
const loopId = (id: AbilityId) => 'ability-' + id + '-loop';
const isolated = ', isolated game sound effect, no music, no speech';

function impact(id: AbilityId, durationSeconds: number, dsp: Dsp, targetPeak: number, rmsCap: number, foley: string): SfxClipSpec {
  return { id: impactId(id), tier: 1, bus: 'abilities', durationSeconds, dsp, targetPeak, rmsCap, promptInfluence: .90, prompt: foley + isolated };
}

function loop(id: AbilityId, durationSeconds: number, targetPeak: number, rmsCap: number, foley: string): SfxClipSpec {
  return {
    id: loopId(id), tier: 2, bus: 'abilities', durationSeconds, loop: true, dsp: 'loop-effect',
    targetPeak, rmsCap, promptInfluence: .88,
    prompt: foley + ', no attack or fade, seamless steady loopable texture' + isolated,
  };
}

function accent(id: string, durationSeconds: number, dsp: Dsp, targetPeak: number, rmsCap: number, foley: string, maxDurationSec?: number): SfxClipSpec {
  return {
    id, tier: 2, bus: 'abilities', durationSeconds, dsp, targetPeak, rmsCap, promptInfluence: .86,
    prompt: foley + isolated, ...(maxDurationSec === undefined ? {} : { maxDurationSec }),
  };
}

export const ABILITY_SFX_CLIPS: readonly SfxClipSpec[] = Object.freeze([
  // Kinetic
  impact('ram', .65, 'heavy-impact', .89, .24, 'Hydraulic ram hits a steel stop with a compact chesty thump, an abrupt forward shockwave of air and grit skittering across the deck'),
  impact('seismic-slam', 1.1, 'heavy-impact', .92, .27, 'A pile driver slams a suspended steel deck plate, deep low boom rolling outward under rattling bolts and a short shower of concrete grit'),
  impact('bulwark', .75, 'mechanical', .87, .23, 'Heavy steel barricade panels unfold in a quick left-to-right run of hinge clanks, then seat together with a deep locking bolt and a short panel ring'),
  impact('railbreaker', 1.5, 'ballistic', .94, .28, 'Supersonic tungsten railgun crack, a single hard dry snap over a thunderous steel-deck recoil with an airy pressure tail and falling grit'),
  // Cryo
  impact('frost-trail', .65, 'energy', .85, .22, 'A fast skate of frost hardens along steel, a thin spray of coolant followed by a line of small glassy ice cracks and a bright brittle chime'),
  impact('cryo-nova', 1.2, 'energy', .90, .25, 'A circular blast of pressurized coolant, breathy white vapor behind a hard advancing edge of lake ice cracking into tiny crystalline splinters'),
  impact('glacier', 1.1, 'energy', .91, .26, 'Thick glacier ice columns grind up through a floor in staggered jolts, a deep ice fracture and a short shower of brittle glass-like chips'),
  impact('whiteout', 1.2, 'energy', .92, .26, 'A sudden roaring blizzard gust hits the room, dense low wind under wind-driven ice pellets that flurry and scatter off metal'),
  // Pyro
  impact('afterburn', .7, 'heavy-impact', .88, .24, 'Twin pressurized blowtorch jets catch with a tight fuel cough and a fast ripping exhaust roar, leaving a short string of hot ember pops'),
  impact('flashfire', .85, 'heavy-impact', .90, .25, 'A broad sheet of vaporized fuel catches in one rolling whoomph, a bright front of ripping flame widening into a short airy roar'),
  impact('napalm-charge', .95, 'heavy-impact', .91, .25, 'A weighted canister thunks onto steel, its glass liner bursts, and a wet slap of fuel spreads into ragged flame and bubbling pops'),
  impact('meltdown', 1.25, 'heavy-impact', .94, .28, 'An industrial furnace lights in one blunt bass-heavy ignition blast, the steel casing rattles briefly as a thick roar and a spray of embers billow out'),
  // Arc
  impact('static-step', .6, 'energy', .86, .22, 'A close static discharge snaps across two bare metal contacts at arrival, with a bright forked crack, one smaller answering spark and a short chassis ring'),
  impact('overload', .9, 'energy', .91, .25, 'A high-voltage Jacob’s ladder arc leaps hard across its first copper gap, a snapping thunderclap with smaller irregular crackles falling away behind it'),
  impact('tesla-pylon', .9, 'energy', .89, .24, 'A heavy transformer foot lands on steel, legs latch open with a metal click and the top coil catches with a brief rising hum and corona spit'),
  impact('overclock', 1.2, 'energy', .92, .26, 'A mechanical chronometer escapement ticks twice over an electric surge from a loaded transformer, its resonant wind winding down into a deep pressure ripple'),

  loop('bulwark', 2.8, .45, .09, 'Close transformer hum resonating through a latched steel barricade with a soft steady panel shiver'),
  loop('frost-trail', 2.8, .40, .08, 'Low strip of coolant mist hissing across steel with fine quiet ticks of frost forming in the background'),
  loop('glacier', 2.8, .44, .09, 'Quiet low creak under load inside thick ice columns with diffuse cold air leaking through narrow seams, no fracture hits'),
  loop('whiteout', 3.2, .51, .11, 'Continuous covered blizzard wind with fine snow grains rasping on steel, dense low body with no isolated gusts'),
  loop('afterburn', 2.8, .44, .09, 'Steady narrow burner flame along a strip of steel with a thin dry exhaust flutter and fine ember fizz'),
  loop('napalm-charge', 2.8, .47, .10, 'A shallow pool of burning fuel at an even simmer, thick liquid bubbling quietly beneath velvety flame and tiny wet spits'),
  loop('meltdown', 3.0, .52, .11, 'Sustained furnace draw, a low broad combustion roar with constant soft ember chatter and no ignition hits'),
  loop('tesla-pylon', 2.8, .46, .09, 'Loaded transformer winding hum with a fine steady Jacob’s ladder corona sizzle, no distinct lash or discharge'),
  loop('overclock', 2.5, .43, .08, 'Soft evenly spaced mechanical chronometer escapement, five identical ticks at half-second spacing over a constant low transformer hum'),

  accent(castId('railbreaker'), .7, 'energy', .78, .20, 'Railgun capacitor bank charges in a taut rising coil whine beneath a metal brace locking, cut clean before any shot'),
  accent(castId('seismic-slam'), .5, 'heavy-impact', .75, .19, 'Hydraulic pistons preload against a sprung steel brace, a low tightening metal groan and grit dragging inward with no deck strike'),
  accent(castId('napalm-charge'), .5, 'mechanical', .74, .18, 'Canister launcher latch clicks open, a padded steel thunk and a short puff of compressed gas as the canister clears the tube, no landing'),
  accent(castId('overclock'), .55, 'energy', .73, .18, 'Chronometer crown clicks into gear under a small rising electrical surge from a relay coil, no large discharge'),

  accent('ability-cast-kinetic', .5, 'mechanical', .70, .17, 'A steel actuator draws tight with a short spring clack and a close puff of hydraulic pressure', .30),
  accent('ability-cast-cryo', .5, 'energy', .67, .16, 'Coolant valve flicks open with a small glassy pin click and a tight bright intake of cold gas', .30),
  accent('ability-cast-pyro', .5, 'heavy-impact', .70, .17, 'Blowtorch pilot catches with a short pressurized hiss and a small dry ignition cough', .30),
  accent('ability-cast-arc', .5, 'energy', .68, .16, 'A copper relay closes with a dry contact click and a brief rising corona fizz', .30),
  accent('ability-pulse-kinetic', .5, 'mechanical', .69, .17, 'A steel panel takes one sharp muted strike with a small bright bolt ping', .28),
  accent('ability-pulse-cryo', .5, 'energy', .68, .16, 'Frost under pressure makes one clean brittle ice click, with a tiny breath of coolant', .28),
  accent('ability-pulse-pyro', .5, 'heavy-impact', .69, .17, 'One wet bubble of burning fuel spits with a tiny low breath of flame', .28),
  accent('ability-pulse-arc', .5, 'energy', .71, .17, 'One short copper-gap arc jumps with a sharp click and a dry high-voltage rasp', .28),
  accent('ability-tail-kinetic', .55, 'heavy-impact', .73, .19, 'Unloaded steel brace folds down with a short heavy clunk and a falling clatter of small metal fragments', .48),
  accent('ability-tail-cryo', .55, 'energy', .74, .19, 'A slab of ice fractures into a compact shower of brittle splinters behind a brief cold air release', .48),
  accent('ability-tail-pyro', .55, 'heavy-impact', .72, .18, 'A burner coughs out in a low falling puff with a few bright ember pops and dying airflow', .48),
  accent('ability-tail-arc', .55, 'energy', .71, .18, 'A transformer powers down with a sinking coil groan, one small terminal spark and an open relay click', .48),
]);

const clipsById = new Map(ABILITY_SFX_CLIPS.map(clip => [clip.id, clip]));
const WORLD_PHASES: readonly WorldPhase[] = ['impact', 'cast', 'tick', 'end', 'burst', 'link', 'dash-start', 'dash-end'];

export function resolveAbilitySfx(ability: AbilityId, phase: WorldPhase): {
  clipId: string; rate: number; level: number; priority: number; interval: number;
} {
  const { element, slot } = ABILITY_CATALOG[ability];
  const overdrive = slot === 'overdrive';
  switch (phase) {
    // The dash resolves at arrival and has no separate impact event.
    case 'dash-end':
    case 'impact':
      return { clipId: impactId(ability), rate: 1, level: slot === 'dash' ? .74 : 1, priority: overdrive ? 90 : 72, interval: .035 };
    case 'dash-start':
    case 'cast': {
      const signature = castId(ability);
      const hasSignature = phase === 'cast' && clipsById.has(signature);
      return {
        clipId: hasSignature ? signature : 'ability-cast-' + element,
        rate: hasSignature ? 1.25 : phase === 'dash-start' ? 1.35 : 1.1,
        level: hasSignature ? .65 : .48, priority: overdrive ? 76 : 58, interval: .035,
      };
    }
    case 'link':
    case 'tick':
      return {
        clipId: 'ability-pulse-' + element, rate: phase === 'link' ? 1.16 : 1,
        level: phase === 'link' ? .47 : .40, priority: 48, interval: phase === 'link' ? .045 : .14,
      };
    case 'burst':
    case 'end':
      return {
        clipId: 'ability-tail-' + element, rate: phase === 'burst' ? 1.08 : 1,
        level: phase === 'burst' ? .74 : .55, priority: phase === 'burst' ? 68 : 60, interval: .035,
      };
  }
}

export function resolveAbilityLoopSfx(ability: AbilityId): string | null {
  const id = loopId(ability);
  return clipsById.get(id)?.loop ? id : null;
}

export function rigClipIds(rig: RigId): readonly string[] {
  const ids = new Set<string>();
  for (const ability of Object.values(ABILITY_CATALOG)) {
    if (ability.rig !== rig) continue;
    for (const phase of WORLD_PHASES) ids.add(resolveAbilitySfx(ability.id, phase).clipId);
    const loop = resolveAbilityLoopSfx(ability.id);
    if (loop !== null) ids.add(loop);
  }
  return [...ids];
}
