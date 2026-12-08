import type { DspPreset, SfxClipSpec } from './sfxCatalogTypes';

type BiquadCoeffs = Readonly<{ b0: number; b1: number; b2: number; a1: number; a2: number }>;

function highpassCoeffs(freq: number, q: number, rate: number): BiquadCoeffs {
  const w0 = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: (1 + cos) / 2 / a0,
    b1: -(1 + cos) / a0,
    b2: (1 + cos) / 2 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

function lowshelfCoeffs(freq: number, gainDb: number, rate: number): BiquadCoeffs {
  const a = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  // Shelf slope S = 1 keeps the discriminant strictly positive for any boost/cut.
  const alpha = (sin / 2) * Math.SQRT2;
  const twoSqrtAAlpha = 2 * Math.sqrt(a) * alpha;
  const a0 = a + 1 + (a - 1) * cos + twoSqrtAAlpha;
  return {
    b0: (a * (a + 1 - (a - 1) * cos + twoSqrtAAlpha)) / a0,
    b1: (2 * a * (a - 1 - (a + 1) * cos)) / a0,
    b2: (a * (a + 1 - (a - 1) * cos - twoSqrtAAlpha)) / a0,
    a1: (-2 * (a - 1 + (a + 1) * cos)) / a0,
    a2: (a + 1 + (a - 1) * cos - twoSqrtAAlpha) / a0,
  };
}

function lowpassCoeffs(freq: number, q: number, rate: number): BiquadCoeffs {
  const w0 = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: (1 - cos) / 2 / a0,
    b1: (1 - cos) / a0,
    b2: (1 - cos) / 2 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

function highshelfCoeffs(freq: number, gainDb: number, rate: number): BiquadCoeffs {
  const a = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = (sin / 2) * Math.SQRT2;
  const twoSqrtAAlpha = 2 * Math.sqrt(a) * alpha;
  const a0 = a + 1 - (a - 1) * cos + twoSqrtAAlpha;
  return {
    b0: (a * (a + 1 + (a - 1) * cos + twoSqrtAAlpha)) / a0,
    b1: (-2 * a * (a - 1 + (a + 1) * cos)) / a0,
    b2: (a * (a + 1 + (a - 1) * cos - twoSqrtAAlpha)) / a0,
    a1: (2 * (a - 1 - (a + 1) * cos)) / a0,
    a2: (a + 1 - (a - 1) * cos - twoSqrtAAlpha) / a0,
  };
}

function peakingCoeffs(freq: number, gainDb: number, q: number, rate: number): BiquadCoeffs {
  const a = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha / a;
  return {
    b0: (1 + alpha * a) / a0,
    b1: (-2 * cos) / a0,
    b2: (1 - alpha * a) / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha / a) / a0,
  };
}

function applyBiquad(samples: Float32Array, coeffs: BiquadCoeffs): void {
  const { b0, b1, b2, a1, a2 } = coeffs;
  let z1 = 0;
  let z2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    samples[i] = y;
  }
}

function filterChain(preset: DspPreset, rate: number): BiquadCoeffs[] {
  switch (preset) {
    case 'ballistic':
      return [highpassCoeffs(38, 0.707, rate), lowshelfCoeffs(110, 2.0, rate), peakingCoeffs(3400, -2.2, 1.1, rate), lowpassCoeffs(10500, 0.707, rate)];
    case 'mechanical':
      return [highpassCoeffs(55, 0.707, rate), lowshelfCoeffs(180, 1.5, rate), peakingCoeffs(3400, -2.8, 1.0, rate), lowpassCoeffs(8800, 0.707, rate)];
    case 'energy':
      return [highpassCoeffs(40, 0.707, rate), lowshelfCoeffs(130, 2.2, rate), highshelfCoeffs(2800, -3.8, rate), lowpassCoeffs(7800, 0.707, rate)];
    case 'heavy-impact':
      return [highpassCoeffs(30, 0.707, rate), lowshelfCoeffs(90, 2.4, rate), highshelfCoeffs(3200, -2.5, rate), lowpassCoeffs(8500, 0.707, rate)];
    case 'creature':
      return [highpassCoeffs(42, 0.707, rate), lowshelfCoeffs(150, 2.5, rate), peakingCoeffs(3000, -4.6, 0.85, rate), lowpassCoeffs(5800, 0.707, rate)];
    case 'ui':
      // Interface cues live in the 90 Hz–2 kHz body; nothing above ~4.5 kHz should reach the ear.
      return [highpassCoeffs(90, 0.707, rate), lowshelfCoeffs(160, 1.0, rate), highshelfCoeffs(2000, -6.0, rate), lowpassCoeffs(4500, 0.707, rate)];
    case 'loop-effect':
      return [highpassCoeffs(45, 0.707, rate), highshelfCoeffs(2200, -4.5, rate), lowpassCoeffs(5200, 0.707, rate)];
    case 'ambience':
      return [highpassCoeffs(28, 0.707, rate), highshelfCoeffs(1900, -5.0, rate), lowpassCoeffs(4400, 0.707, rate)];
  }
}

function removeDc(ch: Float32Array): void {
  let sum = 0;
  for (let i = 0; i < ch.length; i++) sum += ch[i];
  const mean = sum / Math.max(1, ch.length);
  for (let i = 0; i < ch.length; i++) ch[i] -= mean;
}

function normalizeChannels(channels: Float32Array[], targetPeak: number, rmsCap: number): void {
  const len = channels[0].length;
  let energy = 0;
  let peak = 0;
  for (let c = 0; c < channels.length; c++) {
    const ch = channels[c];
    for (let i = 0; i < len; i++) {
      const v = ch[i];
      energy += v * v;
      const av = Math.abs(v);
      if (av > peak) peak = av;
    }
  }
  const rms = Math.sqrt(energy / Math.max(1, channels.length * len));
  if (peak < 1e-8 || rms < 1e-8) return;
  const gain = Math.min(targetPeak / peak, rmsCap / rms);
  for (let c = 0; c < channels.length; c++) {
    const ch = channels[c];
    for (let i = 0; i < len; i++) ch[i] *= gain;
  }
}

/** Deterministic in-memory mastering for decoded ElevenLabs MP3 buffers. */
export function polishAudioBuffer(context: BaseAudioContext, decoded: AudioBuffer, spec: SfxClipSpec): AudioBuffer {
  const rate = decoded.sampleRate;
  const chCount = Math.max(1, decoded.numberOfChannels);
  const rawLen = decoded.length;
  const chain = filterChain(spec.dsp, rate);
  if (spec.toneCeilingHz) chain.push(lowpassCoeffs(spec.toneCeilingHz, 0.707, rate), lowpassCoeffs(spec.toneCeilingHz, 0.707, rate));

  const filtered: Float32Array[] = [];
  for (let c = 0; c < chCount; c++) {
    const buf = new Float32Array(decoded.getChannelData(c));
    removeDc(buf);
    for (const coeffs of chain) applyBiquad(buf, coeffs);
    removeDc(buf);
    filtered.push(buf);
  }

  let outputChannels: Float32Array[];

  if (spec.loop) {
    const pad = rawLen > Math.round(0.25 * rate) ? Math.round(0.025 * rate) : 0;
    const trimmedLen = Math.max(Math.round(0.1 * rate), rawLen - pad * 2);
    const crossfadeSec = spec.dsp === 'ambience' ? 0.35 : spec.id === 'system-heartbeat' ? 0.10 : 0.22;
    const overlap = Math.min(Math.floor(trimmedLen * 0.25), Math.round(crossfadeSec * rate));
    const loopLen = Math.max(1, trimmedLen - overlap);

    outputChannels = filtered.map((ch) => {
      const out = new Float32Array(loopLen);
      for (let i = 0; i < loopLen; i++) out[i] = ch[pad + i];
      for (let i = 0; i < overlap; i++) {
        const u = i / Math.max(1, overlap - 1);
        const headWeight = Math.sin(u * Math.PI * 0.5);
        const tailWeight = Math.cos(u * Math.PI * 0.5);
        out[i] = ch[pad + i] * headWeight + ch[pad + loopLen + i] * tailWeight;
      }
      removeDc(out);
      return out;
    });
  } else {
    let rawPeak = 0;
    for (let c = 0; c < chCount; c++) {
      const ch = filtered[c];
      for (let i = 0; i < rawLen; i++) {
        const av = Math.abs(ch[i]);
        if (av > rawPeak) rawPeak = av;
      }
    }

    const leadThresh = 0.02 * rawPeak;
    let firstActive = 0;
    while (firstActive < rawLen) {
      let maxVal = 0;
      for (let c = 0; c < chCount; c++) maxVal = Math.max(maxVal, Math.abs(filtered[c][firstActive]));
      if (maxVal >= leadThresh) break;
      firstActive++;
    }
    const startIdx = Math.max(0, firstActive - Math.round(0.0015 * rate));
    const maxEndIdx = spec.maxDurationSec
      ? Math.min(rawLen - 1, startIdx + Math.max(Math.round(0.04 * rate), Math.round(spec.maxDurationSec * rate)) - 1)
      : rawLen - 1;

    const tailThresh = 10 ** (-62 / 20);
    let lastActive = maxEndIdx;
    while (lastActive > startIdx) {
      let maxVal = 0;
      for (let c = 0; c < chCount; c++) maxVal = Math.max(maxVal, Math.abs(filtered[c][lastActive]));
      if (maxVal >= tailThresh) break;
      lastActive--;
    }

    const fadeOutMax = Math.round(0.022 * rate);
    const endIdx = Math.min(maxEndIdx + 1, lastActive + 1 + fadeOutMax);
    const cleanLen = Math.max(Math.round(0.04 * rate), endIdx - startIdx);
    const attackSamples = Math.min(Math.round(0.0015 * rate), Math.floor(cleanLen / 4));
    const fadeSamples = Math.min(fadeOutMax, Math.floor(cleanLen / 3));

    outputChannels = filtered.map((ch) => {
      const out = new Float32Array(cleanLen);
      for (let i = 0; i < cleanLen; i++) {
        const src = startIdx + i;
        out[i] = src < rawLen ? ch[src] : 0;
      }
      for (let i = 0; i < attackSamples; i++) {
        out[i] *= i / Math.max(1, attackSamples);
      }
      const fadeStart = Math.max(0, cleanLen - fadeSamples);
      for (let i = fadeStart; i < cleanLen; i++) {
        const u = (cleanLen - 1 - i) / Math.max(1, cleanLen - 1 - fadeStart);
        out[i] *= 0.5 * (1 - Math.cos(Math.PI * u));
      }
      out[0] = 0;
      out[cleanLen - 1] = 0;
      return out;
    });
  }

  normalizeChannels(outputChannels, spec.targetPeak, spec.rmsCap);

  const outLen = outputChannels[0].length;
  const result = context.createBuffer(chCount, outLen, rate);
  for (let c = 0; c < chCount; c++) result.getChannelData(c).set(outputChannels[c]);
  return result;
}
