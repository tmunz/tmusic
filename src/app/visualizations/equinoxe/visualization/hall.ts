/** A row of the audience in Michel Granger's painting, measured in pixels of `painting.jpg` (y down): its figures hold
 * their binoculars at x = first + k * pitch (k from `figures[0]` to `figures[1]`), at a height of
 * y + tilt * (x - CENTER); `bottom` is the lowest pixel of the row's paint. */
export interface Row {
  y: number;
  pitch: number;
  first: number;
  tilt: number;
  figures: [number, number];
  bottom: number;
}

export const WIDTH = 1204;
export const HEIGHT = 1215;
/** Where the rows' tilt is measured from (the middle of the painting). */
export const CENTER = 604;
/** How far below the binoculars the white V under them ends, in pixels of the front row: down to there a figure stays
 * rigid as it stands up (head, binoculars, V), below it its body stretches. */
export const CHIN = 72;
/** How far the top of a figure's head is above its binoculars, in pixels of the front row. */
export const HEAD = 64.4;
/** A figure k of a row is stored at k + FIGURE_OFFSET, in `owner.png` (green) and the rises texture. */
export const FIGURE_OFFSET = 64;
export const FIGURE_SLOTS = 128;

/** Measured from the binoculars found in the painting; front row first. The pitch shrinks by about 16.5 px a row,
 * every other row is offset by half a pitch, and the rows tilt slightly to the right, as painted. */
export const ROWS: Row[] = [
  { y: 909.66, pitch: 207.064, first: 190.74, tilt: 0.00486, figures: [-1, 5], bottom: 1083 },
  { y: 779.03, pitch: 189.664, first: 132.88, tilt: 0.00664, figures: [-1, 6], bottom: 938 },
  { y: 658.88, pitch: 173.421, first: 87.53, tilt: 0.00796, figures: [-1, 6], bottom: 807 },
  { y: 549.38, pitch: 156.878, first: 58.51, tilt: 0.00796, figures: [0, 7], bottom: 684 },
  { y: 449.47, pitch: 139.964, first: 47.33, tilt: 0.00761, figures: [0, 8], bottom: 572 },
  { y: 360.29, pitch: 124.029, first: 51.99, tilt: 0.00689, figures: [0, 9], bottom: 470 },
  { y: 284.95, pitch: 107.242, first: 73.58, tilt: 0.00846, figures: [-1, 11], bottom: 378 },
  { y: 217.99, pitch: 90.903, first: 20.11, tilt: 0.00021, figures: [0, 13], bottom: 303 },
  { y: 165.63, pitch: 74.243, first: 17.44, tilt: 0.00591, figures: [0, 16], bottom: 230 },
  { y: 121.64, pitch: 57.848, first: 61.57, tilt: 0.00725, figures: [-1, 20], bottom: 178 },
];

/** Each row's level in each band (rows front first, bands across). The history runs from the front row (the newest
 * samples) to the back row (the oldest), so whatever the music does moves back through the hall, and the sample size
 * sets how fast. Each row hears a Gaussian window over its stretch of the history, half a row's spacing wide; its
 * newest sample fades in and its oldest fades out by `shown` (0 to 1: how far the shown time has moved on from the
 * newest sample), so nothing jumps when a sample arrives. */
export const rowLevels = (frames: Float32Array[], shown: number, rows: number = ROWS.length): Float32Array => {
  const n = frames.length;
  const bands = n > 0 ? frames[0].length : 0;
  const levels = new Float32Array(rows * bands);
  if (n < 2 || bands === 0) return levels;
  const spacing = (n - 2) / Math.max(rows - 1, 1);
  const sigma = Math.max(spacing / 2, 1);
  for (let row = 0; row < rows; row++) {
    const center = 1 - shown + row * spacing;
    const from = Math.max(0, Math.floor(center - 3 * sigma));
    const to = Math.min(n - 1, Math.ceil(center + 3 * sigma));
    let total = 0;
    for (let i = from; i <= to; i++) {
      const end = i === 0 ? shown : i === n - 1 ? 1 - shown : 1;
      const weight = end * Math.exp(-((i - center) ** 2) / (2 * sigma * sigma));
      if (weight <= 0) continue;
      total += weight;
      const frame = frames[i];
      for (let band = 0; band < bands; band++) levels[row * bands + band] += weight * (frame[band] ?? 0);
    }
    if (total > 0) for (let band = 0; band < bands; band++) levels[row * bands + band] /= total;
  }
  return levels;
};

/** The level of a band in normal music, by its place across the spectrum (0 the lowest band, 1 the highest): the bass
 * is always louder than the treble. The median of five normal tracks. */
export const typicalLevel = (place: number) => 0.25 + 0.365 * Math.exp(-place / 0.33);

/** How far each figure stands up, from 0 (seated, as painted) to 1: by how much the bands beneath it (the bass on the
 * left) are louder in its row than their level in normal music, eased from `seated` to `standing`. The levels are
 * taken as they are, so the same sound always lifts the same figures as far, and loud music moves back through the
 * hall row by row. Stored row by row at k + FIGURE_OFFSET. */
export const figureRises = (
  levels: Float32Array,
  seated: number,
  standing: number,
  rows: Row[] = ROWS
): Float32Array => {
  const rises = new Float32Array(FIGURE_SLOTS * rows.length);
  const bands = Math.floor(levels.length / rows.length);
  if (bands === 0) return rises;
  const typical = Float32Array.from({ length: bands }, (_, band) => typicalLevel((band + 0.5) / bands));
  const steps = 6;
  rows.forEach((row, r) => {
    // how many bands one figure covers
    const width = (row.pitch / WIDTH) * bands;
    for (let k = row.figures[0]; k <= row.figures[1]; k++) {
      const center = ((row.first + k * row.pitch) / WIDTH) * bands - 0.5;
      let sum = 0;
      for (let s = 0; s < steps; s++) {
        const at = Math.min(Math.max(center + ((s + 0.5) / steps - 0.5) * width, 0), bands - 1);
        const low = Math.floor(at);
        const high = Math.min(low + 1, bands - 1);
        const above = (band: number) => levels[r * bands + band] - typical[band];
        sum += above(low) * (1 - (at - low)) + above(high) * (at - low);
      }
      const t = Math.min(Math.max((sum / steps - seated) / (standing - seated), 0), 1);
      rises[r * FIGURE_SLOTS + k + FIGURE_OFFSET] = t * t * (3 - 2 * t);
    }
  });
  return rises;
};
