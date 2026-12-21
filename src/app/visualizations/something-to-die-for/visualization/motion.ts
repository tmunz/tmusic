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
export const REACH = 0.07;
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
}

/** How each of the pieces moves: which tones it listens to, and which way it goes. */
export const getMoving = (pieces: Piece[]): Moving[] => {
  const moving: Moving[] = [];
  LOW_TO_HIGH.forEach((color, place) => {
    const own = pieces.map((_, i) => i).filter(i => pieces[i].color === color);
    own.sort((a, b) => areaOf(pieces[b].outline) - areaOf(pieces[a].outline));
    own.forEach((i, rank) => {
      moving[i] = { region: 2 * place + (rank < own.length / 2 ? 0 : 1), direction: directionOf(pieces[i].outline) };
    });
  });
  return moving;
};
