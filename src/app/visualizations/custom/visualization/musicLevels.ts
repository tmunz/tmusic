import { getBeat, getLows, mean, NOW } from '../../../sampleProvider/beat';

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

// the levels of all bands together that count as quiet and as loud: music hardly ever fills all bands
const QUIET = 0.15;
const LOUD = 0.6;

const clamp = (value: number): number => Math.max(0, Math.min(1, value));

/**
 * Reads the music from its samples: a frame per moment, the latest first, each with a level (0 to 1) per
 * frequency band, the lowest first.
 */
export const getMusicLevels = (frames: ArrayLike<ArrayLike<number>>): MusicLevels => {
  if (frames.length === 0 || frames[0].length === 0) {
    return NO_MUSIC;
  }
  const lows = getLows(frames);

  let level = 0;
  const latest = Math.min(NOW, frames.length);
  for (let i = 0; i < latest; i++) {
    level += mean(frames[i]) / latest;
  }

  return {
    beat: getBeat(lows),
    loudness: clamp((level - QUIET) / (LOUD - QUIET)),
    lowsUsual: mean(lows),
  };
};
