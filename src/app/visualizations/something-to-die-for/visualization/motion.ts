import { BLACK, COLORS, Piece, SIZE } from './pieces';

// The tones are heard in that many regions, the lower tones first, and each color listens to two of them next to
// each other: its larger pieces to the lower one. From the low tones to the high ones: black, blue, magenta, green,
// yellow.
export const REGIONS = 2 * COLORS.length;
const LOW_TO_HIGH = [BLACK, 1, 0, 3, 2];
// The lower tones are that share of the bands: with 0 to 12 kHz the tones below about 190 Hz, a bass drum and a bass.
const LOWER_BANDS = 1 / 64;
// A piece moves when its tones get louder than they usually are, by more than that; with that much more (0.01 a
// decibel) it has gone all the way.
const STILL = 0.015;
const RANGE = 0.1;
// how many of the latest moments are taken together as "right now", against trembling
const NOW = 2;
// how far a piece goes at most, as a share of the cover
export const REACH = 0.05;
// the middle of the fields on the cover, from the left and from the top
const MIDDLE = [0.5 * SIZE, 0.58 * SIZE];
// A piece that is not pointed moves along its longer side: it is not pointed if its middle is no further from the
// middle of the box around it than that share of the box.
const POINTED = 0.04;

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
 * How far each region of tones stands out right now from what is usual: 0 (not at all) to 1.
 *
 * Reads the samples: a frame per moment, the latest first, each with a level (0 to 1) per frequency band, the lowest
 * first.
 */
export const getLevels = (frames: ArrayLike<ArrayLike<number>>, regions: number = REGIONS): number[] => {
  const bands = frames[0]?.length ?? 0;
  const edges = edgesOf(Math.max(bands, 1), regions);
  return Array.from({ length: regions }, (_, region) => {
    const [from, to] = [edges[region], Math.min(edges[region + 1], bands)];
    if (to <= from) {
      return 0;
    }
    let latest = 0;
    let usual = 0;
    for (let i = 0; i < frames.length; i++) {
      let level = 0;
      for (let band = from; band < to; band++) {
        level += frames[i][band] / (to - from);
      }
      usual += level / frames.length;
      latest += i < NOW ? level / Math.min(NOW, frames.length) : 0;
    }
    return Math.min(Math.max((latest - usual - STILL) / RANGE, 0), 1);
  });
};

const areaOf = (outline: number[]) => {
  let area = 0;
  for (let i = 0; i < outline.length; i += 2) {
    const j = (i + 2) % outline.length;
    area += outline[i] * outline[j + 1] - outline[j] * outline[i + 1];
  }
  return Math.abs(area) / 2;
};

/**
 * The way a piece moves, right and down: where it points to, in one of the eight ways the lines of the cover go. A
 * triangle points away from its longest side. A piece that is not pointed moves along its longer side, away from the
 * middle.
 */
export const directionOf = (outline: number[]): [number, number] => {
  const xs = outline.filter((_, i) => i % 2 === 0);
  const ys = outline.filter((_, i) => i % 2 === 1);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const [width, height] = [box[2] - box[0], box[3] - box[1]];
  // where its weight is: the middle of its area
  let [area, x, y] = [0, 0, 0];
  for (let i = 0; i < outline.length; i += 2) {
    const j = (i + 2) % outline.length;
    const cross = outline[i] * outline[j + 1] - outline[j] * outline[i + 1];
    area += cross / 2;
    x += (outline[i] + outline[j]) * cross;
    y += (outline[i + 1] + outline[j + 1]) * cross;
  }
  const weight = area !== 0 ? [x / (6 * area), y / (6 * area)] : [box[0] + width / 2, box[1] + height / 2];
  let pointing = [box[0] + width / 2 - weight[0], box[1] + height / 2 - weight[1]];
  if (Math.hypot(...pointing) < POINTED * Math.hypot(width, height)) {
    const away = [Math.sign(weight[0] - MIDDLE[0]) || 1, Math.sign(weight[1] - MIDDLE[1]) || 1];
    pointing = width >= height ? [away[0], 0] : [0, away[1]];
  }
  const eighth = Math.round(Math.atan2(pointing[1], pointing[0]) / (Math.PI / 4));
  const [right, down] = [Math.cos((eighth * Math.PI) / 4), Math.sin((eighth * Math.PI) / 4)];
  return [Math.round(right * 1000) / 1000, Math.round(down * 1000) / 1000];
};

export interface Moving {
  /** the region of tones it listens to */
  region: number;
  /** the way it moves: right and down, together of length 1 */
  direction: [number, number];
  /** Its own tone within the region, from the lowest to the highest. */
  tone: number;
  /** Smaller pieces travel a little further and answer more quickly. */
  gain: number;
  attack: number;
  release: number;
  /** Which side the small echo of a note passes on. */
  handedness: number;
}

/** How each of the pieces moves: which tones it listens to, and which way it goes. */
export const getMoving = (pieces: Piece[]): Moving[] => {
  const moving: Moving[] = [];
  const largest = Math.max(1, ...pieces.map(piece => areaOf(piece.outline)));
  LOW_TO_HIGH.forEach((color, place) => {
    const own = pieces.map((_, i) => i).filter(i => pieces[i].color === color);
    own.sort((a, b) => areaOf(pieces[b].outline) - areaOf(pieces[a].outline));
    own.forEach((i, rank) => {
      const lower = rank < own.length / 2;
      const split = Math.ceil(own.length / 2);
      const size = Math.sqrt(areaOf(pieces[i].outline) / largest);
      const variation = ((i * 7) % 11) / 10;
      moving[i] = {
        region: 2 * place + (lower ? 0 : 1),
        direction: directionOf(pieces[i].outline),
        tone: (rank - (lower ? 0 : split) + 0.5) / (lower ? split : own.length - split),
        gain: 0.62 + 0.3 * (1 - size) + 0.08 * variation,
        attack: 0.045 + 0.065 * size + 0.015 * variation,
        release: 0.22 + 0.22 * size + 0.04 * (1 - variation),
        handedness: i % 2 === 0 ? 1 : -1,
      };
    });
  });
  return moving;
};

export interface MotionState {
  accent: number;
  body: number;
  echo: number;
  /** Translation in cover coordinates. */
  x: number;
  y: number;
}

export const createMotion = (moving: Moving[]): MotionState[] =>
  moving.map(() => ({ accent: 0, body: 0, echo: 0, x: 0, y: 0 }));

const clamp = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** Follow a note in seconds rather than rendering frames; settle exactly when the tail becomes invisible. */
const follow = (value: number, target: number, seconds: number, delta: number) => {
  const next = value + (target - value) * -Math.expm1(-delta / seconds);
  return Math.abs(next - target) < 0.0001 ? target : next;
};

/** Each band supplies both an onset and a quieter, sustained presence. */
const getTones = (frames: ArrayLike<ArrayLike<number>>) =>
  Array.from({ length: frames[0]?.length ?? 0 }, (_, band) => {
    let latest = 0;
    let usual = 0;
    for (let i = 0; i < frames.length; i++) {
      const level = clamp(frames[i][band]);
      usual += level / frames.length;
      latest += i < NOW ? level / Math.min(NOW, frames.length) : 0;
    }
    return { accent: clamp((latest - usual - STILL) / RANGE), body: clamp((latest - 0.08) / 0.55) };
  });

/**
 * A note opens a piece quickly and lets it glide home more slowly. Pieces share the character of their color,
 * but hear different tones and have their own weight and timing. A tiny sideways echo curves the return;
 * everything comes from the audio, so silence always settles back into the original cover.
 */
export const advanceMotion = (
  state: MotionState[],
  moving: Moving[],
  frames: ArrayLike<ArrayLike<number>>,
  active: boolean,
  delta: number,
  intensity: number = 1
): void => {
  if (!Number.isFinite(delta) || delta <= 0) {
    return;
  }
  // A backgrounded tab should resume gently rather than jumping across a long missed interval.
  const elapsed = Math.min(delta, 0.1);
  const levels = active ? getLevels(frames) : [];
  const tones = active ? getTones(frames) : [];
  const edges = edgesOf(Math.max(tones.length, 1), REGIONS);
  const strength = Number.isFinite(intensity) ? Math.max(0, intensity) : 0;

  state.forEach((current, i) => {
    const piece = moving[i];
    const from = edges[piece.region];
    const to = Math.min(edges[piece.region + 1], tones.length);
    const tone =
      to > from ? tones[from + Math.min(to - from - 1, Math.floor(clamp(piece.tone) * (to - from)))] : undefined;
    const accent = clamp(0.6 * (levels[piece.region] ?? 0) + 0.4 * (tone?.accent ?? 0));
    const body = tone?.body ?? 0;

    current.accent = follow(current.accent, accent, accent > current.accent ? piece.attack : piece.release, elapsed);
    current.body = follow(current.body, body, body > current.body ? 0.5 : 0.35, elapsed);
    current.echo = follow(current.echo, accent, 0.5, elapsed);

    const reach = REACH * SIZE * strength * piece.gain;
    if (reach === 0 || (current.accent === 0 && current.body === 0 && current.echo === 0)) {
      current.x = 0;
      current.y = 0;
      return;
    }
    const along = reach * (0.82 * current.accent + 0.18 * current.body);
    const across = reach * 0.09 * (current.accent - current.echo) * piece.handedness;
    const limit = Math.min(1, reach / (Math.hypot(along, across) || 1));
    current.x = (piece.direction[0] * along - piece.direction[1] * across) * limit;
    current.y = (piece.direction[1] * along + piece.direction[0] * across) * limit;
  });
};
