// The part of the frequency bands, from the lowest on, that counts as the lows: bass and drums.
// The bands are equally wide, so with 20 Hz to 10 kHz that is up to some 300 Hz.
const LOWS = 0.03;
// How far above what is usual the lows have to be for a full beat. The samples are levels in decibels, 0.01 a decibel.
const BEAT_RANGE = 0.1;
// how many of the latest moments are taken together as "right now", against flickering
export const NOW = 2;

export const mean = (values: ArrayLike<number>, count: number = values.length): number => {
  const length = Math.min(count, values.length);
  let sum = 0;
  for (let i = 0; i < length; i++) {
    sum += values[i];
  }
  return length > 0 ? sum / length : 0;
};

/**
 * The level of the lows at each moment that is known, the latest first: of all the lowest bands together.
 * A single band is not to be relied on: with many bands, the analyzer leaves some of them empty, the lowest one first.
 */
export const getLows = (frames: ArrayLike<ArrayLike<number>>): Float32Array => {
  const lows = new Float32Array(frames.length);
  if (frames.length === 0 || frames[0].length === 0) {
    return lows;
  }
  const lowBands = Math.max(1, Math.round(frames[0].length * LOWS));
  for (let i = 0; i < frames.length; i++) {
    lows[i] = mean(frames[i], lowBands);
  }
  return lows;
};

/** How far the lows of right now stand out from those of the moments before: 0 (not at all) to 1. */
export const getBeat = (lows: Float32Array): number =>
  Math.max(0, Math.min(1, (mean(lows, NOW) - mean(lows)) / BEAT_RANGE));
