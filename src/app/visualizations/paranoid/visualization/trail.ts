export const AFTERGLOW = 1;

/** Over how many samples a beat's rise is measured, and over how many (at most) the usual level the haze stands out from. */
const RISE = 4;
const USUAL = 40;
/** The rise (in the levels' 0 to 1) that lights the blade to about two thirds. */
const BEAT = 0.036;
/** How much a beat lights the whole blade rather than only the bands it is in. */
const WHOLE = 0.55;
/** The haze between the beats at its brightest. */
const HAZE = 0.42;
/** Smoothing along the blade, in 32nds of its length. */
const SOFT = 1.6;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/** The usual level of music from the lowest (0) to the highest bands (1). */
const usualAt = (place: number) => 0.25 + 0.365 * Math.exp(-place / 0.33);

const known = new WeakMap<Float32Array, Float32Array>();

/** A sample's levels, smoothed along the blade. */
const alongBlade = (sample: Float32Array): Float32Array => {
  const cached = known.get(sample);
  if (cached) return cached;
  const last = sample.length - 1;
  const sigma = (SOFT * sample.length) / 32;
  const reach = Math.ceil(2.5 * sigma);
  const smooth = sample.map((_, band) => {
    let sum = 0;
    let total = 0;
    for (let k = -reach; k <= reach; k++) {
      const weight = Math.exp(-(k * k) / (2 * sigma * sigma));
      sum += weight * sample[Math.min(Math.max(band + k, 0), last)];
      total += weight;
    }
    return sum / total;
  });
  known.set(sample, smooth);
  return smooth;
};

export interface TrailOptions {
  intensity?: number;
  afterglow?: number;
}

/**
 * How brightly each moment of the music lit the blade (0 to 1): one row per sample, newest first, from the hilt (lowest
 * band) to the tip. A beat is one bright exposure of the blade, the sound after it a haze that fades.
 */
export const exposures = (
  samples: Float32Array[],
  { intensity = 1, afterglow = AFTERGLOW }: TrailOptions = {}
): Float32Array => {
  const size = samples.length;
  const bands = samples[0]?.length ?? 0;
  const lit = new Float32Array(size * bands);
  if (bands === 0) return lit;

  const levels = samples.map(alongBlade);
  const span = Math.max(Math.min(USUAL, Math.floor(size / 5)), 1);
  const recent = new Float32Array(bands);
  const rises = new Float32Array(bands);
  // from the oldest sample on, `recent` being the sum of the samples in the span
  for (let n = size - 1; n >= 0; n--) {
    const level = levels[n];
    const before = levels[Math.min(n + RISE, size - 1)];
    const count = Math.min(size - n, span + 1);
    let mean = 0;
    for (let band = 0; band < bands; band++) {
      recent[band] += level[band] - (levels[n + span + 1]?.[band] ?? 0);
      rises[band] = Math.max(level[band] - before[band], 0);
      mean += rises[band] / bands;
    }
    for (let band = 0; band < bands; band++) {
      const rise = WHOLE * mean + (1 - WHOLE) * rises[band];
      const beat = 1 - Math.exp(-(((rise * intensity) / BEAT) ** 1.7));
      const present = clamp((level[band] - usualAt((band + 0.5) / bands) + 0.2) / 0.3);
      const haze = HAZE * afterglow * present * clamp(0.45 + (level[band] - recent[band] / count) / 0.09);
      lit[n * bands + band] = 1 - (1 - beat) * (1 - clamp(haze));
    }
  }
  return lit;
};
