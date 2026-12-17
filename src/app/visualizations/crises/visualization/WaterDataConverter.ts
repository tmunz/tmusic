import { SampleProvider } from '../../../sampleProvider/SampleProvider';

type WaterData = { value: number; sampleIndex: number };

/** a frequency band quieter than this lies still, one as loud as this or louder has the cover's full swell */
const STILL_LEVEL = 0.05;
const SWELL_LEVEL = 0.3;

/**
 * The tone of the water for every frequency band (x) and sample (y): 0 is the darkest paint of the cover's water,
 * 0.5 its body colour, 1 its highlights. Each band spreads its samples evenly over the tones, however loud it is:
 * the cover has as much dark as light at the horizon and at the shore, while sound has far more bass than treble.
 */
export function convertWaterData(sampleProvider?: SampleProvider) {
  if (!sampleProvider) return new Float32Array();
  const result = new Float32Array(sampleProvider.sampleSize * sampleProvider.frameSize);
  const band = new Float32Array(sampleProvider.sampleSize);
  const ordered = new Float32Array(sampleProvider.sampleSize);
  for (let i = 0; i < sampleProvider.frameSize; i++) {
    const frequency: WaterData[] = sampleProvider.samples.map((sample, sampleIndex) => ({
      value: sample[i],
      sampleIndex,
    }));
    const sortedFrequency: WaterData[] = [...frequency].sort((a, b) => b.value - a.value);
    for (let j = 0; j < sampleProvider.sampleSize; j++) {
      const sampleRelevance = calculateRelevance(
        sortedFrequency[j].sampleIndex,
        sampleProvider.sampleSize,
        sampleProvider.sampleSize
      );
      band[j] = sortedFrequency[j].value * sampleRelevance;
    }
    toTones(band, ordered);
    for (let j = 0; j < sampleProvider.sampleSize; j++) {
      result[j * sampleProvider.frameSize + i] = band[j];
    }
  }
  return result;
}

/** Replaces each value by its place among the others (0 lowest, 1 highest), drawn towards 0.5 where all are low. */
function toTones(values: Float32Array, ordered: Float32Array) {
  ordered.set(values);
  ordered.sort();
  const last = ordered.length - 1;
  const level = (ordered[last] - STILL_LEVEL) / (SWELL_LEVEL - STILL_LEVEL);
  const swell = level <= 0 ? 0 : level >= 1 ? 1 : level * level * (3 - 2 * level);
  for (let j = 0; j < values.length; j++) {
    // equal values share one tone, the middle of their places: silence is flat, not noise
    const place =
      last > 0 ? (firstAbove(ordered, values[j], false) + firstAbove(ordered, values[j], true) - 1) / 2 / last : 0.5;
    values[j] = 0.5 + (place - 0.5) * swell;
  }
}

/** index of the first entry of the ascending list that is above the value (or, if not strictly, not below it) */
function firstAbove(ordered: Float32Array, value: number, strictly: boolean) {
  let low = 0;
  let high = ordered.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (ordered[middle] < value || (strictly && ordered[middle] === value)) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function calculateRelevance(n: number, length: number, threshold: number) {
  if (n < 0 || length < n) return 0;
  const relativeX = n / length;
  const fallStart = threshold / length;
  if (relativeX <= fallStart) {
    return Math.sin((relativeX / fallStart) * (Math.PI / 2));
  }
  return Math.cos(((relativeX - fallStart) / (1 - fallStart)) * (Math.PI / 2));
}
