import type { AudioEnvironment, UiCue } from '../contract';
import type { SfxClipSpec } from '../sfxCatalogTypes';

// UI takes are steered away from beeps and rings toward padded, low-mid physical foley.
const uiEnding = ', isolated UI sound effect, low-pitched and muffled, no beep, no chime, no ring, no hiss, no music, no voice';
const warmUiEnding = ', isolated UI sound effect, warm low-mid, no beep, no chime, no ring, no hiss, no music, no voice';
const midUiEnding = ', isolated UI sound effect, warm mid-range, no high beep, no chime, no hiss, no music, no voice';
const ambienceEnding = ', seamless steady background room tone, no music, no speech';

type ClipExtra = { ending?: string; toneCeilingHz?: number };

function stinger(
  cue: UiCue, durationSeconds: number, dsp: SfxClipSpec['dsp'],
  targetPeak: number, rmsCap: number, prompt: string, { ending = uiEnding, toneCeilingHz }: ClipExtra = {},
): SfxClipSpec {
  return {
    id: 'ui-' + cue, tier: 2, bus: 'ui', durationSeconds, dsp, targetPeak, rmsCap,
    promptInfluence: 0.75, prompt: prompt + ending,
    ...(toneCeilingHz === undefined ? {} : { toneCeilingHz }),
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
  cue: UiCue, maxDurationSec: number, targetPeak: number, rmsCap: number, prompt: string, { ending = uiEnding, toneCeilingHz }: ClipExtra = {},
): SfxClipSpec {
  return {
    id: 'ui-' + cue, tier: 4, bus: 'ui', durationSeconds: 0.5, maxDurationSec,
    dsp: 'ui', targetPeak, rmsCap, promptInfluence: 0.8, prompt: prompt + ending,
    ...(toneCeilingHz === undefined ? {} : { toneCeilingHz }),
  };
}

export const ENVIRONMENT_UI_SFX_CLIPS: readonly SfxClipSpec[] = [
  stinger('room-enter', 0.9, 'ui', 0.66, 0.15,
    'Heavy pressure door unlocking, a deep muffled bolt thunk and a soft low hydraulic air sigh'),
  stinger('room-clear', 1.3, 'ui', 0.74, 0.18,
    'Heavy security door locks releasing one after another, two solid muted clunks, then a warm calm mid-range tone that settles, relief',
    { ending: warmUiEnding }),
  stinger('boss-intro', 1.7, 'heavy-impact', 0.82, 0.22,
    'Emergency quarantine bulkhead slam, one massive low steel impact followed by a tense descending structural groan and a short alarm-like harmonic'),
  stinger('overdrive-ready', 0.95, 'heavy-impact', 0.76, 0.18,
    'Heavy power core charging with a deep low swelling hum that locks in with one solid muffled clunk'),
  stinger('draft-reveal', 0.8, 'ui', 0.68, 0.15,
    'Heavy cabinet drawer sliding open on rails with a soft wooden-metal stop knock and a short warm air whoosh, mid-range',
    { ending: warmUiEnding }),
  stinger('boon-acquired', 0.8, 'ui', 0.68, 0.16,
    'Firm satisfying latch click of a heavy module locking in, followed by a warm soft two-note mid-range tone like a muted marimba, gentle reward',
    { ending: midUiEnding, toneCeilingHz: 2400 }),
  stinger('rig-equip', 0.8, 'ui', 0.73, 0.18,
    'Heavy padded armor vest strapped on and buckled, two dull thick clunks of molded plastic armor plates and a firm thud, no metal ring',
    { ending: warmUiEnding }),
  stinger('death', 1.6, 'heavy-impact', 0.79, 0.19,
    'Life-support power collapse, a blunt chassis impact and a descending electrical sag that falls into silence, no flatline tone'),
  stinger('victory', 1.8, 'ui', 0.80, 0.20,
    'Heavy blast door rolling open with solid mechanical clunks and a warm swelling brass-like mid-range drone that resolves and fades, triumphant but dark',
    { ending: warmUiEnding }),
  stinger('checkpoint', 0.65, 'ui', 0.62, 0.14,
    'Heavy data cartridge pushed into a slot, one soft low muffled clunk and a short warm low hum'),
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
    'Very soft muffled felt-covered key tap, a single dull low thock like a padded keyboard key, barely audible'),
  micro('select', 0.14, 0.46, 0.10,
    'Soft rubber-dome button press, one dull low-mid thock with a tiny muted plastic detent'),
  micro('confirm', 0.28, 0.51, 0.12,
    'Firm heavy padded button press followed by a soft low magnetic latch thunk, solid and warm'),
  micro('back', 0.20, 0.43, 0.09,
    'Soft padded latch releasing, a muted low wooden knock that drops slightly in pitch, dry'),
  micro('denied', 0.16, 0.47, 0.11,
    'Blocked lock gives a short low double knock with rough dissonant coil texture, sharply cut off',
    { toneCeilingHz: 1600 }),
  micro('tab', 0.13, 0.42, 0.09,
    'Soft sliding drawer shuttle stopping with one muted low wooden clack'),
  micro('toggle', 0.18, 0.43, 0.10,
    'Chunky vintage rocker switch flipped once, a solid muted plastic clack with warm mid-range body',
    { ending: warmUiEnding }),
  micro('slider', 0.08, 0.34, 0.07,
    'Tiny muffled rotary knob detent, one very soft dull low tick, felt-dampened'),
  micro('reroll', 0.36, 0.49, 0.11,
    'Short muffled rolling shuffle of heavy plastic tumblers settling into one soft low thunk'),
  micro('purchase', 0.42, 0.52, 0.12,
    'Heavy padded rubber stamp pressed onto a steel desk, a soft low thump then a warm muted latch thunk'),
  micro('ability-ready', 0.14, 0.40, 0.08,
    'Short warm relay clunk with a soft rounded mid-range tonal hum, gentle readiness cue',
    { ending: warmUiEnding }),
  micro('low-health', 0.42, 0.44, 0.10,
    'Subtle low-passed suit chest thump pair with a quiet muted mechanical relay click, subdued medical warning, no horn, no siren'),
];

type UiSfxRoute = { clipId: string; level: number; priority: number; interval: number };

// Keep the existing priority and retrigger cadence. Levels trim the clip before the UI bus.
function route(cue: UiCue, level: number, priority = 75, interval = 0.07): UiSfxRoute {
  return { clipId: 'ui-' + cue, level, priority, interval };
}

/** A cue that plays another cue's recorded take at its own level and cadence. */
function reuse(source: UiCue, level: number, priority = 75, interval = 0.07): UiSfxRoute {
  return { clipId: 'ui-' + source, level, priority, interval };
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
  // Division Protocol reward cues share recorded takes until dedicated ones are generated.
  'rarity-enhanced': reuse('select', 0.6, 90, 0.25),
  'rarity-prototype': reuse('ability-ready', 0.74, 90, 0.25),
  'rarity-experimental': reuse('overdrive-ready', 0.88, 95, 0.35),
  'capstone-reveal': reuse('checkpoint', 0.8, 95, 0.35),
  'signal-select': reuse('confirm', 0.72, 90, 0.25),
  'overclock-acquired': reuse('purchase', 0.8, 90, 0.25),
  'slot-empty': reuse('denied', 0.34, 75, 0.15),
  'draft-reveal': route('draft-reveal', 0.78, 95, 0.45),
  'boon-acquired': route('boon-acquired', 0.82, 95, 0.45),
  'rig-equip': route('rig-equip', 0.86, 95, 0.45),
  reroll: route('reroll', 0.78, 75, 0.2),
  purchase: route('purchase', 0.72, 75, 0.2),
  'room-enter': route('room-enter', 0.70, 95, 0.45),
  'room-clear': route('room-clear', 0.82, 95, 0.45),
  'boss-intro': route('boss-intro', 0.95, 100, 1.2),
  'overdrive-ready': route('overdrive-ready', 0.85, 100, 0.45),
  'ability-ready': route('ability-ready', 0.58, 75, 0.18),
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
