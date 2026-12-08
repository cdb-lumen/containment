import type { AudioBus } from './synthesis';

export type DspPreset =
  | 'ballistic'
  | 'mechanical'
  | 'energy'
  | 'heavy-impact'
  | 'creature'
  | 'ui'
  | 'loop-effect'
  | 'ambience';

export type SfxTier = 1 | 2 | 3 | 4;

export type SfxClipSpec = Readonly<{
  id: string;
  tier: SfxTier;
  bus: AudioBus;
  prompt: string;
  durationSeconds: number;
  promptInfluence: number;
  loop?: boolean;
  dsp: DspPreset;
  targetPeak: number;
  rmsCap: number;
  maxDurationSec?: number;
  /** Optional 24 dB/oct ceiling for metallic foley whose source take stays bright. */
  toneCeilingHz?: number;
}>;
