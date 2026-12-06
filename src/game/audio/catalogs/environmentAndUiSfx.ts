import type { AudioEnvironment, UiCue } from '../contract';
import type { SfxClipSpec } from '../sfxCatalogTypes';

const uiEnding = ', isolated UI sound effect, no music, no voice';
const ambienceEnding = ', seamless steady background room tone, no music, no speech';

function stinger(
  cue: UiCue, durationSeconds: number, dsp: SfxClipSpec['dsp'],
  targetPeak: number, rmsCap: number, prompt: string,
): SfxClipSpec {
  return {
    id: 'ui-' + cue, tier: 2, bus: 'ui', durationSeconds, dsp, targetPeak, rmsCap,
    promptInfluence: 0.75, prompt: prompt + uiEnding,
  };
}

function ambience(environment: AudioEnvironment, prompt: string): SfxClipSpec {
  return {
    id: 'ambience-' + environment, tier: 3, bus: 'ambience', durationSeconds: 4.5,
    loop: true, dsp: 'ambience', targetPeak: 0.35, rmsCap: 0.08,
    promptInfluence: 0.75, prompt: prompt + ambienceEnding,
  };
}

function micro(
  cue: UiCue, maxDurationSec: number, targetPeak: number, rmsCap: number, prompt: string,
): SfxClipSpec {
  return {
    id: 'ui-' + cue, tier: 4, bus: 'ui', durationSeconds: 0.5, maxDurationSec,
    dsp: 'ui', targetPeak, rmsCap, promptInfluence: 0.8, prompt: prompt + uiEnding,
  };
}

export const ENVIRONMENT_UI_SFX_CLIPS: readonly SfxClipSpec[] = [
  stinger('room-enter', 0.9, 'ui', 0.66, 0.15,
    'Ship compartment access annunciator, a low magnetic bolt clack opening into a hollow two-tone terminal resonance and a brief pressure wash'),
  stinger('room-clear', 1.3, 'ui', 0.74, 0.18,
    'Ship security all-clear, two firm interlock relays settle into a rising open-fifth terminal resonance with a clean metallic decay'),
  stinger('boss-intro', 1.7, 'heavy-impact', 0.82, 0.22,
    'Emergency quarantine bulkhead slam, one massive low steel impact followed by a tense descending structural groan and a short alarm-like harmonic'),
  stinger('overdrive-ready', 0.95, 'heavy-impact', 0.76, 0.18,
    'Heavy armored suit power core latching into full charge, warm low-mid capacitor swell resolving into one solid damped steel relay clunk'),
  stinger('draft-reveal', 0.8, 'ui', 0.68, 0.15,
    'Encrypted ship terminal unseals a selection panel, a brief air sweep uncovers staggered relay contacts and a suspended glass-metal ring'),
  stinger('boon-acquired', 0.8, 'ui', 0.68, 0.16,
    'Magnetic upgrade module seating cleanly with a solid steel latch click and a warm muted low wooden-metal two-note chord around 280 Hz, no whistle'),
  stinger('rig-equip', 0.8, 'mechanical', 0.73, 0.18,
    'Exosuit hardware mounts, close pneumatic seat, two chunky ratchet teeth and one definitive steel latch with a short chassis ring'),
  stinger('death', 1.6, 'heavy-impact', 0.79, 0.19,
    'Life-support power collapse, a blunt chassis impact and a descending electrical sag that falls into silence, no flatline tone'),
  stinger('victory', 1.8, 'ui', 0.80, 0.20,
    'Final ship protocol accepted, a decisive paired relay and broad luminous open steel harmonics that resolve once and fade'),
  stinger('checkpoint', 0.65, 'ui', 0.62, 0.14,
    'Ship terminal commits a checkpoint, compact storage relay snap and a restrained two-tone metallic acknowledgement'),
  {
    id: 'system-heartbeat', tier: 2, bus: 'ambience', durationSeconds: 1.3,
    loop: true, dsp: 'loop-effect', targetPeak: 0.34, rmsCap: 0.06, promptInfluence: 0.8,
    prompt: 'One soft low-passed heartbeat pair heard through a sealed suit, heavy first thud and softer second thud, leave the rest of the loop quiet with no breath or monitor tone, seamless steady background room tone, no music, no speech',
  },

  ambience('cryogenics',
    'Deep insulated cold-storage hall air circulation rumble, low distant muffled ventilation drone and faint deep ice settle, no high hiss'),
  ambience('habitation',
    'Quiet empty crew deck, soft low HVAC circulation over a warm even drone and subtle hull resonance'),
  ambience('security',
    'Deep quiet concrete and steel bunker ventilation rumble with a dark subdued generator thrum, completely steady room tone with no beeps, no pulse, no alarm'),
  ambience('cargo',
    'Vast hollow industrial cargo bay, deep cavernous air moving through the steel structure with faint distant metal groan'),
  ambience('communications',
    'Quiet server room cooling airflow hum and deep warm power rack drone, smooth steady fan airflow with no clicks, no chirps, no static bursts'),
  ambience('engineering',
    'Heavy turbine machinery thrum, steady generator rumble and soft rhythmic steam valve hiss set back in the engine room'),
  ambience('maintenance',
    'Narrow service shaft ventilation rumble, quiet sump pump hum and occasional soft water-pipe drips in the distance'),
  ambience('infested',
    'Damp organic cave air, muffled wet squelches in a diffuse spore haze above a low unsettling bio-drone'),
  ambience('containment',
    'Deep sub-bass magnetic containment vault drone around 75 Hz with heavy sealed chamber stillness, smooth low rumble with no electric buzz'),
  ambience('reactor',
    'Deep resonant fusion reactor roar, dense steady low machinery resonance with a pressurized plasma conduit thrum'),

  micro('hover', 0.08, 0.34, 0.07,
    'Soft damped low-pitched mechanical key switch tap, subtle warm tactile click, no scratchy hiss'),
  micro('select', 0.14, 0.46, 0.10,
    'Compact spring-loaded selector snaps into a detent with a tiny secondary metal contact'),
  micro('confirm', 0.28, 0.51, 0.12,
    'Decisive magnetic latch closing into one short rising dark-terminal resonance'),
  micro('back', 0.20, 0.43, 0.09,
    'Latch releases with a soft pin click, a short descending metal tone and a dry finish'),
  micro('denied', 0.16, 0.47, 0.11,
    'Blocked lock gives a short low double knock with rough dissonant coil texture, sharply cut off'),
  micro('tab', 0.13, 0.42, 0.09,
    'Flat contact shuttle slides to the next terminal bank with two closely spaced dry clicks'),
  micro('toggle', 0.18, 0.43, 0.10,
    'Guarded heavy plastic-and-rubber rocker switch throwing once with a warm muted low mechanical thud, soft and rounded, no metallic ring'),
  micro('slider', 0.08, 0.34, 0.07,
    'Tiny muffled matte plastic rotary knob detent click, soft warm low-mid tick, dull and gentle, no sharp tic'),
  micro('reroll', 0.36, 0.49, 0.11,
    'Quick irregular ratchet shuffle resolving to one firm indexing stop and a faint air release'),
  micro('purchase', 0.42, 0.52, 0.12,
    'Ship requisition terminal stamps a transaction, crisp relay then a warm metallic confirmation pair, no coin jingle'),
  micro('ability-ready', 0.14, 0.40, 0.08,
    'Suit circuit comes ready with one quiet contact snap and a short focused coil ping'),
  micro('low-health', 0.42, 0.44, 0.10,
    'Subtle low-passed suit chest thump pair with a quiet muted mechanical relay click, subdued medical warning, no horn, no siren'),
];

type UiSfxRoute = { clipId: string; level: number; priority: number; interval: number };

// Keep the existing priority and retrigger cadence. Levels trim the clip before the UI bus.
function route(cue: UiCue, level: number, priority = 75, interval = 0.07): UiSfxRoute {
  return { clipId: 'ui-' + cue, level, priority, interval };
}

export const UI_SFX_MAP: Readonly<Record<UiCue, UiSfxRoute>> = {
  hover: route('hover', 0.40, 75, 0.09),
  select: route('select', 0.65),
  confirm: route('confirm', 0.72),
  back: route('back', 0.57),
  denied: route('denied', 0.62, 75, 0.15),
  tab: route('tab', 0.55),
  toggle: route('toggle', 0.62),
  slider: route('slider', 0.38, 75, 0.045),
  'draft-reveal': route('draft-reveal', 0.78, 95, 0.45),
  'boon-acquired': route('boon-acquired', 0.82, 95, 0.45),
  'rig-equip': route('rig-equip', 0.76, 95, 0.45),
  reroll: route('reroll', 0.67, 75, 0.2),
  purchase: route('purchase', 0.72, 75, 0.2),
  'room-enter': route('room-enter', 0.70, 95, 0.45),
  'room-clear': route('room-clear', 0.82, 95, 0.45),
  'boss-intro': route('boss-intro', 0.95, 100, 1.2),
  'overdrive-ready': route('overdrive-ready', 0.85, 100, 0.45),
  'ability-ready': route('ability-ready', 0.46, 75, 0.18),
  'low-health': route('low-health', 0.57, 75, 2.5),
  death: route('death', 0.84, 100, 1.5),
  victory: route('victory', 0.90, 100, 1.5),
  checkpoint: route('checkpoint', 0.61, 75, 0.6),
};

export const ENVIRONMENT_SFX_MAP: Readonly<Record<AudioEnvironment, string>> = {
  cryogenics: 'ambience-cryogenics',
  habitation: 'ambience-habitation',
  security: 'ambience-security',
  cargo: 'ambience-cargo',
  communications: 'ambience-communications',
  engineering: 'ambience-engineering',
  maintenance: 'ambience-maintenance',
  infested: 'ambience-infested',
  containment: 'ambience-containment',
  reactor: 'ambience-reactor',
};
