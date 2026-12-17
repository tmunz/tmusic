export interface Onset {
  /** how far the rise of the levels stands out from the rises before, in their standard deviations */
  strength: number;
  /** the part of the spectrum that rises: 0 the lows, 1 the mids, 2 the highs */
  part: number;
  /** where in that part the levels rise: 0 (its lowest band) to 1 (its highest); none if the part is a single band */
  pitch?: number;
}

// The samples are levels in decibels, 0.01 a decibel.
const SILENCE = 0.05;
const MIN_RISE = 0.02;
const MIN_STRENGTH = 3;
// how many moments a rise is measured over
const SPAN = 2;
// Where the lows, the mids and the highs end, as shares of the frequency bands. The bands are equally wide, so with
// 20 Hz to 10 kHz that is at about 330 Hz and 2.5 kHz: a bass drum, a snare drum and a hi-hat are in a part each.
const EDGES = [0, 1 / 32, 0.25, 1];
export const PARTS = EDGES.length - 1;

const bandsOf = (part: number, bands: number): [number, number] => {
  const from = Math.min(bands - 1, Math.floor(EDGES[part] * bands));
  return [from, Math.max(from + 1, Math.min(bands, Math.round(EDGES[part + 1] * bands)))];
};

const getRise = (frames: ArrayLike<ArrayLike<number>>, i: number, from: number, to: number) => {
  let rise = 0;
  for (let band = from; band < to; band++) {
    rise += Math.max(0, frames[i][band] - frames[i + SPAN][band]);
  }
  return rise / (to - from);
};

const getPitch = (frames: ArrayLike<ArrayLike<number>>, i: number, from: number, to: number) => {
  let rise = 0;
  let weighted = 0;
  for (let band = from; band < to; band++) {
    const difference = Math.max(0, frames[i][band] - frames[i + SPAN][band]);
    rise += difference;
    weighted += difference * (band - from);
  }
  return rise > 0 && to - from > 1 ? weighted / rise / (to - from - 1) : undefined;
};

/**
 * Tells whether a note or a beat sets in at a moment: right now, or that many moments ago. Each part of the spectrum
 * is listened to on its own, so that a bass drum counts as much as a sound that fills all bands; of several parts
 * the one that stands out most is told. Reads the samples: a frame per moment, the latest first, each with a level
 * (0 to 1) per frequency band, the lowest first.
 */
export const getOnset = (frames: ArrayLike<ArrayLike<number>>, ago: number = 0): Onset | undefined => {
  const moments = frames.length - SPAN - ago;
  if (moments < 3 || frames[0].length === 0) {
    return undefined;
  }
  let onset: Onset | undefined;
  for (let part = 0; part < PARTS; part++) {
    const [from, to] = bandsOf(part, frames[0].length);
    const rise = getRise(frames, ago, from, to);
    if (rise < MIN_RISE) {
      continue;
    }
    let sum = 0;
    let squares = 0;
    for (let i = 1; i < moments; i++) {
      const before = getRise(frames, ago + i, from, to);
      sum += before;
      squares += before * before;
    }
    const usual = sum / (moments - 1);
    const deviation = Math.sqrt(Math.max(0, squares / (moments - 1) - usual * usual));
    const strength = (rise - usual) / Math.max(deviation, MIN_RISE / MIN_STRENGTH);
    if (strength >= MIN_STRENGTH && strength > (onset?.strength ?? 0)) {
      onset = { strength, part, pitch: getPitch(frames, ago, from, to) };
    }
  }
  return onset;
};

export const isSilent = (frames: ArrayLike<ArrayLike<number>>): boolean => {
  for (let i = 0; i < frames.length; i++) {
    for (let band = 0; band < frames[i].length; band++) {
      if (frames[i][band] > SILENCE) {
        return false;
      }
    }
  }
  return true;
};
