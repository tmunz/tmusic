import { SIZE } from './pieces';

/** A drop of the black spray, on the cover. */
export interface Drop {
  /** its middle, from the left and from the top */
  x: number;
  y: number;
  /** how long and how wide it is: it is long the way it flies */
  long: number;
  wide: number;
  /** the way it flies, as an angle from the right downwards */
  turn: number;
}

// The spray comes from above the fields and goes to the lower left, as on the cover: where from, the way it goes (as
// an angle from the right downwards), how wide it fans out, and how far the drops fly at most.
const NOZZLE = [0.485 * SIZE, 0.21 * SIZE];
const TOWARDS = 2.22;
const FAN = 0.95;
const REACH = 0.75 * SIZE;
// A moment sprays if it is louder than usual by more than that (0.01 a decibel); with that much more it sprays as
// far as it can.
const STILL = 0.02;
const RANGE = 0.1;
// a drop for each tone that stands out at that moment, but no more than that many
const MOST_OF_A_MOMENT = 16;
// that share of the drops goes any way, and not far: the blot around where the spray comes from
const BLOT = 0.3;
const BLOT_REACH = 0.22;
// how wide a drop is, in pixels of the cover
const SMALLEST = 1.4;
const LARGEST = 7;

interface Thrown {
  turn: number;
  /** how far it flies, as a share of how far drops fly */
  far: number;
  wide: number;
}

// what each moment has thrown: it is thrown once, and flies as long as the moment is among the samples
const thrown = new WeakMap<ArrayLike<number>, Thrown[]>();

const levelOf = (frame: ArrayLike<number>) => {
  let level = 0;
  for (let band = 0; band < frame.length; band++) {
    level += frame[band] / frame.length;
  }
  return level;
};

const throwDrops = (frame: ArrayLike<number>, usual: number, random: () => number): Thrown[] => {
  const level = levelOf(frame);
  const loud = Math.min(Math.max((level - usual - STILL) / RANGE, 0), 1);
  if (loud === 0) {
    return [];
  }
  // the tones that stand out: louder than the bands beside them, and than the moment is as a whole
  const tones: number[] = [];
  for (let band = 1; band < frame.length - 1; band++) {
    if (frame[band] > level && frame[band] > frame[band - 1] && frame[band] >= frame[band + 1]) {
      tones.push(band);
    }
  }
  tones.sort((a, b) => frame[b] - frame[a]);
  return tones.slice(0, MOST_OF_A_MOMENT).map(band => {
    const blot = random() < BLOT;
    // the low tones at one side of the fan, the high ones at the other
    const inFan = TOWARDS + (band / frame.length - 0.5 + 0.3 * (random() - 0.5)) * FAN;
    return {
      turn: blot ? random() * 2 * Math.PI : inFan,
      // most of them not far
      far: (blot ? BLOT_REACH : 1) * (0.25 + 0.75 * loud) * random() ** 2.5,
      wide: SMALLEST + (LARGEST - SMALLEST) * Math.min(1, (frame[band] - level) / 0.3) * random(),
    };
  });
};

/**
 * The drops of the spray, as the music throws them: every moment that is louder than usual throws some, one for each
 * tone that stands out. They fly as long as the moment is among the samples, fast at first, and get smaller at the end.
 *
 * Reads the samples: a frame per moment, the latest first, each with a level (0 to 1) per frequency band, the lowest
 * first.
 */
export const getDrops = (
  frames: ArrayLike<ArrayLike<number>>,
  intensity: number = 1,
  random: () => number = Math.random
): Drop[] => {
  const drops: Drop[] = [];
  if (frames.length < 2) {
    return drops;
  }
  let usual = 0;
  for (let i = 0; i < frames.length; i++) {
    usual += levelOf(frames[i]) / frames.length;
  }
  for (let i = 0; i < frames.length; i++) {
    let own = thrown.get(frames[i]);
    if (!own) {
      own = throwDrops(frames[i], usual, random);
      thrown.set(frames[i], own);
    }
    const age = i / (frames.length - 1);
    const flown = 1 - (1 - age) ** 3;
    const speed = (1 - age) ** 2;
    const left = Math.min(1, 4 * (1 - age));
    own.forEach(({ turn, far, wide }) => {
      const distance = far * flown * REACH * intensity;
      drops.push({
        x: NOZZLE[0] + Math.cos(turn) * distance,
        y: NOZZLE[1] + Math.sin(turn) * distance,
        long: wide * left * (1 + 3 * far * speed),
        wide: wide * left,
        turn,
      });
    });
  }
  return drops;
};
