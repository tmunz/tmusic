export interface Channels {
  /** how loud each of the four parts of the spectrum is right now, the lowest first: 0 to 1, 0.5 as it usually is */
  levels: [number, number, number, number];
  /** how far the lows stand out from the moments before: 0 (not at all) to 1 */
  beat: number;
}

export const SILENCE: Channels = { levels: [0.5, 0.5, 0.5, 0.5], beat: 0 };

// Where the four parts end, as shares of the frequency bands. The bands are equally wide, so with 20 Hz to 10 kHz
// that is at about 330 Hz, 1.3 kHz and 3.6 kHz.
const EDGES = [0, 1 / 32, 4 / 32, 0.36, 1];
// how far from what is usual a part has to be to count as all or nothing; the samples are levels in decibels, 0.01 a decibel
const RANGE = 0.1;
// how many of the latest moments are taken together as "right now", against flickering
const NOW = 2;

const clamp = (value: number): number => Math.max(0, Math.min(1, value));

/**
 * Reads the four parts from the samples: a frame per moment, the latest first, each with a level (0 to 1) per
 * frequency band, the lowest first.
 */
export const getChannels = (frames: ArrayLike<ArrayLike<number>>): Channels => {
  if (frames.length === 0 || frames[0].length === 0) {
    return SILENCE;
  }
  const bands = frames[0].length;
  const now = Math.min(NOW, frames.length);
  const levels: number[] = [];
  let beat = 0;
  for (let channel = 0; channel < 4; channel++) {
    const from = Math.min(bands - 1, Math.floor(EDGES[channel] * bands));
    const to = Math.max(from + 1, Math.min(bands, Math.round(EDGES[channel + 1] * bands)));
    let latest = 0;
    let usual = 0;
    for (let i = 0; i < frames.length; i++) {
      let sum = 0;
      for (let band = from; band < to; band++) {
        sum += frames[i][band];
      }
      const level = sum / (to - from);
      usual += level / frames.length;
      if (i < now) {
        latest += level / now;
      }
    }
    levels.push(clamp(0.5 + (latest - usual) / (2 * RANGE)));
    if (channel === 0) {
      beat = clamp((latest - usual) / RANGE);
    }
  }
  return { levels: levels as Channels['levels'], beat };
};
