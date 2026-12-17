/**
 * What the effects on the cover want to know of the music, apart from the single samples.
 */
export interface MusicLevels {
  /** how far the lows of right now stand out from those of the moments before: 0 (not at all) to 1 */
  beat: number;
  /** how loud it is right now, all frequency bands taken together: 0 (silence) to 1 */
  loudness: number;
  /** the level of the lows that is usual over the moments that are known (as the samples are: 0 to 1) */
  lowsUsual: number;
}

export const NO_MUSIC: MusicLevels = { beat: 0, loudness: 0, lowsUsual: 0 };

// The part of the frequency bands, from the lowest on, that counts as the lows: bass and drums.
// The bands are equally wide, so with 20 Hz to 10 kHz that is up to some 300 Hz.
const LOWS = 0.03;
// How far above what is usual the lows have to be for a full beat. The samples are levels in decibels, 0.01 a decibel.
const BEAT_RANGE = 0.1;
// the levels of all bands together that count as quiet and as loud: music hardly ever fills all bands
const QUIET = 0.15;
const LOUD = 0.6;
// how many of the latest moments are taken together as "right now", against flickering
const NOW = 2;

const mean = (values: ArrayLike<number>, count: number = values.length): number => {
  const length = Math.min(count, values.length);
  let sum = 0;
  for (let i = 0; i < length; i++) {
    sum += values[i];
  }
  return length > 0 ? sum / length : 0;
};

const clamp = (value: number): number => Math.max(0, Math.min(1, value));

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

/**
 * Reads the music from its samples: a frame per moment, the latest first, each with a level (0 to 1) per
 * frequency band, the lowest first.
 */
export const getMusicLevels = (frames: ArrayLike<ArrayLike<number>>): MusicLevels => {
  if (frames.length === 0 || frames[0].length === 0) {
    return NO_MUSIC;
  }
  const lows = getLows(frames);
  const lowsUsual = mean(lows);

  let level = 0;
  const latest = Math.min(NOW, frames.length);
  for (let i = 0; i < latest; i++) {
    level += mean(frames[i]) / latest;
  }

  return {
    beat: clamp((mean(lows, NOW) - lowsUsual) / BEAT_RANGE),
    loudness: clamp((level - QUIET) / (LOUD - QUIET)),
    lowsUsual,
  };
};
