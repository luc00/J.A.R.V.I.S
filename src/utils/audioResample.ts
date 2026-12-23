/**
 * Pure audio resampling, PCM16 encoding, level metering, and streaming
 * transcript merge helpers for the J.A.R.V.I.S microphone pipeline.
 */

export const TARGET_LIVE_SAMPLE_RATE = 16000;

/**
 * Downsamples (or passes through) Float32 mono audio to 16 kHz using
 * box-filter averaging to prevent aliasing artifacts on 44.1/48 kHz mics.
 */
export function downsampleTo16k(
  input: Float32Array,
  sourceRate: number,
  targetRate: number = TARGET_LIVE_SAMPLE_RATE
): Float32Array {
  if (input.length === 0) return new Float32Array(0);
  if (!Number.isFinite(sourceRate) || sourceRate <= 0 || sourceRate === targetRate) {
    return input;
  }
  if (sourceRate < targetRate) {
    // Linear interpolation upsample if an unusual low-rate mic is encountered
    const ratio = sourceRate / targetRate;
    const outLen = Math.max(1, Math.round(input.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = input[idx] ?? 0;
      const b = input[Math.min(input.length - 1, idx + 1)] ?? a;
      out[i] = a + (b - a) * frac;
    }
    return out;
  }

  const ratio = sourceRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);

  let offsetBuffer = 0;
  for (let i = 0; i < outLen; i += 1) {
    const nextOffset = Math.min(input.length, Math.round((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = offsetBuffer; j < nextOffset; j += 1) {
      sum += input[j];
      count += 1;
    }
    out[i] = count > 0 ? sum / count : 0;
    offsetBuffer = nextOffset;
  }
  return out;
}

export function float32ToInt16Base64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function computeLevelBars(
  samples: Float32Array,
  barCount: number,
  gain: number = 680
): { bars: number[]; rms: number; peak: number } {
  const safeBars = Math.max(1, Math.floor(barCount));
  const bars = new Array<number>(safeBars).fill(0);
  if (samples.length === 0) {
    return { bars, rms: 0, peak: 0 };
  }

  const windowSize = Math.max(1, Math.floor(samples.length / safeBars));
  let totalSq = 0;
  let peak = 0;

  for (let i = 0; i < safeBars; i += 1) {
    const start = i * windowSize;
    const end = i === safeBars - 1 ? samples.length : Math.min(samples.length, start + windowSize);
    let sq = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      const v = samples[j];
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
      sq += v * v;
      count += 1;
    }
    const segRms = count > 0 ? Math.sqrt(sq / count) : 0;
    totalSq += sq;
    // Slight noise gate so quiet ambient hiss stays calm
    const gated = segRms < 0.008 ? 0 : segRms;
    bars[i] = Math.min(255, Math.round(gated * gain));
  }

  const rms = Math.sqrt(totalSq / samples.length);
  return { bars, rms, peak };
}

/**
 * Merges streaming transcript chunks from Gemini Live without inserting
 * broken spaces before punctuation or dropping natural spacing between words.
 */
export function appendTranscriptChunk(previous: string, chunk: string): string {
  const nextRaw = chunk.replace(/\r/g, '');
  if (!nextRaw) return previous;
  if (!previous) return nextRaw.trimStart();

  const startsWithPunct = /^[,.;:!?%)}\]]/.test(nextRaw);
  const endsWithSpace = /\s$/.test(previous);
  const startsWithSpace = /^\s/.test(nextRaw);

  if (startsWithPunct) {
    return `${previous.trimEnd()}${nextRaw}`;
  }
  if (endsWithSpace || startsWithSpace) {
    return `${previous}${nextRaw}`;
  }
  return `${previous}${nextRaw}`;
}
