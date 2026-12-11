import type { SfxClipSpec } from '../sfxCatalogTypes';
import type { AbilityEventPhase, AbilityId, RigId } from '../../abilities/contract';
import { ABILITY_CATALOG } from '../../abilities/catalog';

type Dsp = SfxClipSpec['dsp'];
type WorldPhase = Exclude<AbilityEventPhase, 'denied' | 'ready' | 'overdrive-ready'>;

const impactId = (id: AbilityId) => 'ability-' + id + '-impact';
const castId = (id: AbilityId) => 'ability-' + id + '-cast';
const loopId = (id: AbilityId) => 'ability-' + id + '-loop';
const isolated = ', isolated dark sci-fi game sound effect, warm mix, no high screech, no music, no human voice';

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

function accent(
  id: string, durationSeconds: number, dsp: Dsp, targetPeak: number, rmsCap: number, foley: string,
  maxDurationSec?: number, toneCeilingHz?: number,
): SfxClipSpec {
  return {
    id, tier: 2, bus: 'abilities', durationSeconds, dsp, targetPeak, rmsCap, promptInfluence: .86,
    prompt: foley + isolated, ...(maxDurationSec === undefined ? {} : { maxDurationSec }),
    ...(toneCeilingHz === undefined ? {} : { toneCeilingHz }),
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
  impact('whiteout', 1.2, 'heavy-impact', .88, .24, 'Deep sub-bass polar gale sweeping through a steel chamber, dense low-frequency rushing wind rumble and heavy muffled snow thuds, no high hiss'),
  // Pyro
  impact('afterburn', .7, 'heavy-impact', .86, .23, 'Twin heavy jet-fuel nozzles igniting cleanly with a tight low-end woosh and punchy burner flame roar, no throat clearing'),
  impact('flashfire', .85, 'heavy-impact', .90, .25, 'A broad sheet of vaporized fuel catches in one rolling whoomph, a bright front of ripping flame widening into a short airy roar'),
  impact('napalm-charge', .95, 'heavy-impact', .88, .24, 'Heavy iron canister striking steel deck with a blunt hollow thud and erupting into a thick enveloping low-mid oil fire whoosh'),
  impact('meltdown', 1.25, 'heavy-impact', .90, .26, 'Massive furnace blast door slamming into an explosive deep low-frequency combustion roar and thick glowing ember wave'),
  // Arc
  impact('static-step', .6, 'energy', .82, .21, 'Sharp dry high-current electrical snap with a punchy low-mid magnetic thump and tight metallic click, clean and warm'),
  impact('overload', .9, 'energy', .91, .25, 'A high-voltage Jacob’s ladder arc leaps hard across its first copper gap, a snapping thunderclap with smaller irregular crackles falling away behind it'),
  impact('tesla-pylon', .9, 'energy', .84, .22, 'Heavy iron pylon base anchoring onto a steel floor with a chunky latch slam and a warm deep electrical transformer thrum'),
  impact('overclock', 1.2, 'mechanical', .86, .23, 'Heavy mechanical brass escapement gear locking into a deep warm electrical turbine spin-up, solid rhythmic mechanical punch'),

  loop('bulwark', 2.8, .44, .09, 'Low quiet steady magnetic shield transformer hum around 90 Hz and soft heavy steel air draft, no musical notes, no bassline'),
  loop('frost-trail', 2.8, .38, .08, 'Quiet low-pitched pressurized cold draft gliding over chilled steel deck with very faint soft frost creaks, muted low-mid texture'),
  loop('glacier', 2.8, .42, .09, 'Deep slow tectonic glacier ice groan under load with dark hollow sub-bass creaking and muted cold air, no white noise hiss'),
  loop('whiteout', 3.2, .51, .11, 'Continuous covered blizzard wind with fine snow grains rasping on steel, dense low body with no isolated gusts'),
  loop('afterburn', 2.8, .44, .09, 'Steady narrow burner flame along a strip of steel with a thin dry exhaust flutter and fine ember fizz'),
  loop('napalm-charge', 2.8, .47, .10, 'A shallow pool of burning fuel at an even simmer, thick liquid bubbling quietly beneath velvety flame and tiny wet spits'),
  loop('meltdown', 3.0, .52, .11, 'Sustained furnace draw, a low broad combustion roar with constant soft ember chatter and no ignition hits'),
  loop('tesla-pylon', 2.8, .44, .09, 'Warm low 100 Hz industrial power substation transformer hum with occasional soft muted static ticks, deep steady current'),
  loop('overclock', 2.5, .42, .08, 'Soft steady deep muffled clockwork ticking twice per second over a low 80 Hz turbine hum'),

  accent(castId('railbreaker'), .7, 'energy', .78, .20, 'Heavy railgun charging with a deep low rising electrical hum and a heavy brace clunk, no whine, low-pitched and muffled, no high frequencies'),
  accent(castId('seismic-slam'), .5, 'heavy-impact', .75, .19, 'Hydraulic pistons preload against a sprung steel brace, a low tightening metal groan and grit dragging inward with no deck strike'),
  accent(castId('napalm-charge'), .5, 'mechanical', .74, .18, 'Canister launcher latch clicks open, a padded steel thunk and a short puff of compressed gas as the canister clears the tube, no landing'),
  accent(castId('overclock'), .55, 'mechanical', .70, .17, 'Heavy mechanical winding crank turning with three deep muffled ratchet clunks and a low motor swell, low-pitched and muffled, no high frequencies', undefined, 2800),

  accent('ability-cast-kinetic', .5, 'mechanical', .70, .17, 'Heavy hydraulic actuator compressing with a deep muffled clunk and a short low air puff, low-pitched and muffled, no high frequencies', .30),
  accent('ability-cast-cryo', .5, 'energy', .67, .16, 'Heavy coolant valve opening with a soft low thunk and a short muffled cold gas puff, low-pitched and muffled, no high frequencies', .30, 3000),
  accent('ability-cast-pyro', .5, 'mechanical', .68, .16, 'Heavy gas burner igniting with a soft low whump and a short warm fuel rush, no sizzle, low-pitched and muffled, no high frequencies', .30),
  accent('ability-cast-arc', .5, 'heavy-impact', .66, .16, 'Heavy copper electrical contactor slamming closed with a chunky mechanical thud and brief warm 150 Hz coil hum, no sharp fizz', .30),
  accent('ability-pulse-kinetic', .5, 'heavy-impact', .66, .16, 'Muted heavy piston hammer striking a steel plate once, tight deadened dull metal thud, no bell, no bright chime', .28),
  accent('ability-pulse-cryo', .5, 'energy', .68, .16, 'Frost under pressure makes one clean brittle ice click, with a tiny breath of coolant', .28),
  accent('ability-pulse-pyro', .5, 'heavy-impact', .69, .17, 'One wet bubble of burning fuel spits with a tiny low breath of flame', .28),
  accent('ability-pulse-arc', .5, 'mechanical', .66, .16, 'Short dry electrical relay switch snap with a compact 180 Hz transformer pop, tight magnetic pulse, no spring boing', .28),
  accent('ability-tail-kinetic', .55, 'heavy-impact', .72, .19, 'Heavy steel brace folding closed with two dull low-mid mechanical thuds and a heavy damp latch clunk, no bright metal clatter', .48),
  accent('ability-tail-cryo', .55, 'energy', .74, .19, 'Thick block of ice cracking with a deep low crunch and soft muffled debris, low-pitched and muffled, no high frequencies', .48),
  accent('ability-tail-pyro', .55, 'heavy-impact', .68, .17, 'Pressurized fuel burner shutting off cleanly with a heavy steel valve clack and soft dying air puff, no cough', .48),
  accent('ability-tail-arc', .55, 'energy', .71, .18, 'A transformer powers down with a sinking coil groan, one small terminal spark and an open relay click', .48),
]);

const clipsById = new Map(ABILITY_SFX_CLIPS.map(clip => [clip.id, clip]));
const WORLD_PHASES: readonly WorldPhase[] = ['impact', 'cast', 'tick', 'end', 'burst', 'link', 'dash-start', 'dash-end'];

export function resolveAbilitySfx(ability: AbilityId, phase: WorldPhase): {
  clipId: string; rate: number; level: number; priority: number; interval: number;
} {
  // Thruster Evade has no recorded take of its own: a lighter, faster pass of the kinetic actuator puff.
  if (ability === 'evade') return { clipId: 'ability-cast-kinetic', rate: 1.18, level: .4, priority: 56, interval: .08 };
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
        rate: hasSignature ? 1 : phase === 'dash-start' ? 1.05 : 1,
        level: hasSignature ? .65 : .48, priority: overdrive ? 76 : 58, interval: .035,
      };
    }
    case 'link':
    case 'tick':
      return {
        clipId: 'ability-pulse-' + element, rate: phase === 'link' ? 1.04 : 1,
        level: phase === 'link' ? .42 : .35, priority: 48, interval: phase === 'link' ? .045 : .14,
      };
    case 'burst':
    case 'end':
      return {
        clipId: 'ability-tail-' + element, rate: 1,
        level: phase === 'burst' ? .72 : .55, priority: phase === 'burst' ? 68 : 60, interval: .035,
      };
  }
}

export function resolveAbilityLoopSfx(ability: AbilityId): string | null {
  const id = loopId(ability);
  return clipsById.get(id)?.loop ? id : null;
}

export function rigAbilityIds(rig: RigId): readonly AbilityId[] {
  return Object.values(ABILITY_CATALOG).filter(ability => ability.rig === rig && !ability.neutral).map(ability => ability.id);
}

export function rigClipIds(kit: RigId | readonly AbilityId[]): readonly string[] {
  const ids = new Set<string>();
  for (const id of typeof kit === 'string' ? rigAbilityIds(kit) : kit) {
    const ability = ABILITY_CATALOG[id];
    for (const phase of WORLD_PHASES) ids.add(resolveAbilitySfx(ability.id, phase).clipId);
    const loop = resolveAbilityLoopSfx(ability.id);
    if (loop !== null) ids.add(loop);
  }
  return [...ids];
}
