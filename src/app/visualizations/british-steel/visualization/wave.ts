import { SLOT } from './slot';

/** How many peaks of the waveform the slot shows on each side of its middle (at least one per sample). */
const PEAKS = 150;
/** The half-slot is drawn with this many columns to each side. */
const SIDE = 256;
export const COLUMNS = 2 * SIDE;

export const SMOOTHNESS = 1.2;
export const CONTRAST = 2;
/** The peak level (0 to 1) that cuts the wave to about two thirds of its full height. */
const LOUD = 0.6;
/** In pixels of the cover: half the height of the cut without sound and at its loudest (as far as the slot's own ends
 * reach), and the length over which it closes to a round end. */
export const SLIT = 8;
export const DEPTH = 90;
/** Half the slot's length, in pixels of the cover. */
export const LENGTH = 510;
const ROUND = 30;

export interface Peaks {
  up: Float32Array;
  down: Float32Array;
}

const known = new WeakMap<Float32Array, Peaks>();

/** A sample's waveform as an audio editor draws it: how far it reaches up and down in each part, newest part first. */
export const peaksOf = (sample: Float32Array, parts: number): Peaks => {
  const cached = known.get(sample);
  if (cached?.up.length === parts) return cached;
  const up = new Float32Array(parts);
  const down = new Float32Array(parts);
  sample.forEach((value, i) => {
    const part = parts - 1 - Math.floor((i * parts) / sample.length);
    if (value > up[part]) up[part] = value;
    if (-value > down[part]) down[part] = -value;
  });
  const peaks = { up, down };
  known.set(sample, peaks);
  return peaks;
};

/** How far the cut opens for a peak, from 0 to 1 at the most. */
export const opening = (level: number, intensity = 1, contrast = CONTRAST) =>
  1 - Math.exp(-(((level * intensity) / LOUD) ** contrast));

export interface CutOptions {
  /** How far the newest sample is ahead of the shown time (0 to 1). */
  lag?: number;
  stereo?: boolean;
  intensity?: number;
  contrast?: number;
  smoothness?: number;
}

/**
 * The wave's outline along the slot, in pixels of the cover: COLUMNS heights above its axis, then as many depths below
 * it. The newest sound is in the middle and runs to both ends, the left channel to the left and the right one to the right (in mono the same to both).
 * The history fills the slot at any sample size; a single sample shows the wave of the moment.
 */
export const cutOf = (
  left: Float32Array[],
  right: Float32Array[],
  { lag = 0, stereo = false, intensity = 1, contrast = CONTRAST, smoothness = SMOOTHNESS }: CutOptions = {}
): Float32Array => {
  const cut = new Float32Array(2 * COLUMNS);
  const size = left.length;
  if (size === 0 || left[0].length === 0) return cut;
  const parts = Math.max(1, Math.min(Math.round(PEAKS / size), left[0].length));
  const count = size * parts;
  const sigma = Math.max(smoothness, 0.6);
  const reach = Math.ceil(3 * sigma);
  // both ends lie far enough inside the history that peaks are smoothed in full before they come into sight
  const moves = size > 2;
  const margin = moves ? Math.min(reach, count / 8) : 0;
  const first = margin + (moves ? lag * parts : 0);
  const span = Math.max(count - 1 - 2 * margin - (moves ? parts : 0), 0);

  [left, stereo ? right : left].forEach((samples, side) => {
    const up = new Float32Array(count);
    const down = new Float32Array(count);
    samples.forEach((sample, n) => {
      const peaks = peaksOf(sample, parts);
      for (let part = 0; part < parts; part++) {
        up[n * parts + part] = opening(peaks.up[part], intensity, contrast);
        down[n * parts + part] = opening(peaks.down[part], intensity, contrast);
      }
    });
    for (let column = 0; column < SIDE; column++) {
      const way = (column + 0.5) / SIDE;
      const at = first + way * span;
      let above = 0;
      let below = 0;
      let sum = 0;
      for (let i = Math.max(Math.ceil(at - reach), 0); i <= Math.min(at + reach, count - 1); i++) {
        const weight = Math.exp(-((i - at) ** 2) / (2 * sigma * sigma));
        above += weight * up[i];
        below += weight * down[i];
        sum += weight;
      }
      const target = side === 0 ? SIDE - 1 - column : SIDE + column;
      const round = Math.sqrt(1 - (Math.max(way * LENGTH - LENGTH + ROUND, 0) / ROUND) ** 2);
      cut[target] = (SLIT + ((DEPTH - SLIT) * above) / sum) * round;
      cut[COLUMNS + target] = (SLIT + ((DEPTH - SLIT) * below) / sum) * round;
    }
  });
  return cut;
};

/** The outline of the cover's own slot, laid out like the wave's. */
export const slotOutline = (): Float32Array =>
  Float32Array.from({ length: 2 * COLUMNS }, (_, i) => {
    const edge = i < COLUMNS ? SLOT.up : SLOT.down;
    const at = (((i % COLUMNS) + 0.5) / COLUMNS) * edge.length - 0.5;
    const before = Math.max(Math.floor(at), 0);
    const after = Math.min(before + 1, edge.length - 1);
    return edge[before] + (edge[after] - edge[before]) * Math.max(at - before, 0);
  });

/** The steel on its way from one outline to another. */
export const between = (from: Float32Array, to: Float32Array, share: number): Float32Array =>
  from.map((value, i) => value + (to[i] - value) * share);
