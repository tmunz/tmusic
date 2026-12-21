/** What sets in among some bands: a beat, a note. */
export interface Sound {
  /** how much sets in: what the levels of the bands rise by, added up, an octave counting as much as any other */
  weight: number;
  /** how high among those bands: 0 (the lowest) to 1 (the highest); none if it is a single band */
  pitch?: number;
}

// The samples are levels in decibels, 0.01 a decibel.
const SILENCE = 0.05;
// how many moments a rise is measured over
const SPAN = 2;
// No more than that many of the latest moments are looked at, a second: what is heard does not depend on how many
// samples there are.
const MOMENTS = 60;
// A rise is a sound if it is that many times the rise that is usual in the moments before.
const STANDS_OUT = 6;
// The lower tones are that share of the bands: with 0 to 12 kHz the tones below about 190 Hz, a bass drum and a bass.
const LOWER_BANDS = 1 / 64;
// Music is quieter by about that much with every octave up (0.01 a decibel): a band that is as loud as a lower one
// is that much more dominant.
const TILT = 0.03;
// how many of the latest sounds the weight of a sound is compared with
const WEIGHTS = 12;
// A sound right after another one has to be that many times as heavy as that one; the longer ago, the less (in
// that many seconds what it has to be falls to about a third).
const HEAVIER = 2;
const FORGOTTEN = 0.35;

// Of equally wide bands an octave has the more, the higher it is. Each octave counts the same.
const weightOf = (band: number) => 1 / (band + 1);
const heightOf = (band: number) => Math.log(band + 0.5);

/**
 * Where the regions of tones begin, as bands: the lower tones first, then the tones above them in regions of as
 * many octaves each. One more than there are regions: the last one is where the bands end.
 */
export const edgesOf = (bands: number, regions: number): number[] => {
  const lower = Math.min(Math.max(Math.round(LOWER_BANDS * bands), 1), Math.max(bands - 1, 1));
  const edges = [0, lower];
  for (let i = 1; i < regions; i++) {
    const edge = Math.round(lower * (bands / lower) ** (i / (regions - 1)));
    edges.push(Math.min(bands, Math.max(edges[i] + 1, edge)));
  }
  return edges;
};

/**
 * How dominant the most dominant of those bands is: its level, and with it what the higher tones are quieter by in
 * music (0 for none of them sounding).
 */
export const getDominance = (frame: ArrayLike<number>, from: number, to: number): number => {
  let dominance = 0;
  for (let band = from; band < to; band++) {
    if (frame[band] > 0) {
      dominance = Math.max(dominance, frame[band] + TILT * Math.log2(band + 0.5));
    }
  }
  return dominance;
};

const getRise = (frames: ArrayLike<ArrayLike<number>>, i: number, from: number, to: number) => {
  let rise = 0;
  for (let band = from; band < to; band++) {
    rise += weightOf(band) * Math.max(0, frames[i][band] - frames[i + SPAN][band]);
  }
  return rise;
};

const getPitch = (frames: ArrayLike<ArrayLike<number>>, i: number, from: number, to: number) => {
  let rise = 0;
  let height = 0;
  for (let band = from; band < to; band++) {
    const difference = weightOf(band) * Math.max(0, frames[i][band] - frames[i + SPAN][band]);
    rise += difference;
    height += difference * heightOf(band);
  }
  const lowest = heightOf(from);
  return rise > 0 && to - from > 1 ? (height / rise - lowest) / (heightOf(to - 1) - lowest) : undefined;
};

/**
 * What sets in among those bands at a moment (right now, or that many moments ago): their levels rise by at least
 * that much, and far more than in most of the moments before.
 *
 * Reads the samples: a frame per moment, the latest first, each with a level (0 to 1) per frequency band, the lowest
 * first.
 */
export const getSound = (
  frames: ArrayLike<ArrayLike<number>>,
  ago: number,
  from: number,
  to: number,
  minRise: number
): Sound | undefined => {
  const moments = Math.min(frames.length - SPAN - ago, MOMENTS);
  if (moments < 3 || to <= from) {
    return undefined;
  }
  const rise = getRise(frames, ago, from, to);
  if (rise < minRise) {
    return undefined;
  }
  const before: number[] = [];
  for (let i = 1; i < moments; i++) {
    before.push(getRise(frames, ago + i, from, to));
  }
  // the one in the middle: what sets in again and again in those moments, a beat, is not what is usual
  const usual = before.sort((a, b) => a - b)[before.length >> 1];
  return rise >= STANDS_OUT * usual ? { weight: rise, pitch: getPitch(frames, ago, from, to) } : undefined;
};

/**
 * Tells whether a sound is to be drawn after the one before it: right after it only if it is far heavier, the longer
 * ago the lighter it may be.
 */
export const standsOut = (weight: number, weightBefore: number, secondsSince: number): boolean =>
  weight >= HEAVIER * weightBefore * Math.exp(-Math.max(secondsSince, 0) / FORGOTTEN);

/**
 * The weight of a sound among the latest ones: 0 if it is one of the lighter ones, 1 in between, 2 one of the
 * heaviest. The sound is added to those it is compared with.
 */
export const weigh = (weight: number, latest: number[]): number => {
  const lighter = latest.filter(other => other < weight).length;
  const same = latest.filter(other => other === weight).length;
  const rank = latest.length > 0 ? (lighter + same / 2) / latest.length : 0.5;
  latest.push(weight);
  latest.splice(0, latest.length - WEIGHTS);
  return Math.min(2, Math.floor(rank * 3));
};

export const isSilent = (frames: ArrayLike<ArrayLike<number>>): boolean => {
  for (let i = 0; i < Math.min(frames.length, MOMENTS); i++) {
    for (let band = 0; band < frames[i].length; band++) {
      if (frames[i][band] > SILENCE) {
        return false;
      }
    }
  }
  return true;
};
