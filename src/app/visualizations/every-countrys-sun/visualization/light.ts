/** The music's stream, in shares of the cover (x to the right, y down): its middle (where the bass pours), the
 * horizon it pours down from, and how far its highest bands lie from the middle (the cover's edges). `painting.jpg` is
 * the cover without its light: no stream, no bright horizon line, no light in the notch, the sky going on down to the
 * rocks. */
export const STREAM = { x: 0.4998, top: 0.507, spread: 0.5 };
/** The level at which a band starts to pour, and how much louder it has to be to pour fully: the threshold and the
 * contrast, so that mostly the loud bass pours, in the middle. */
export const THRESHOLD = 0.3;
export const SOFTNESS = 0.12;
/** How the bands are laid out from the middle to the sides: the distance's share of the way to the side, raised to this
 * power, is the band's place in the spectrum. Below 1 the lowest bands get a narrow strip in the middle, so the loud
 * bass of normal music pours as a thin stream like the painted one, and the higher bands fan out to the sides. */
export const CENTRE = 0.5;
/** How much higher the threshold is at the cover's bottom edge than at the horizon: the music pours less and less on
 * its way down. It rises fastest right below the horizon (with the square root of the way), so the music spreads
 * along the horizon, like the painted bright line, and soon narrows into the stream. */
export const THRESHOLD_RISE = 0.25;

const clamp = (value: number, min = 0, max = 1) => Math.min(Math.max(value, min), max);

/** History rows (`width` values each, newest first) with both ends fading, by `shown` (0 to 1: how far the shown time
 * has moved on from the newest sample): the newest row moves from its neighbour's values to its own, the oldest from
 * its own to its neighbour's. When a sample arrives, the history moves on by one row, the new one starts where the one
 * before it ended and the oldest leaves as a copy of the one after it, so nothing jumps at either end of the stream. */
export const fadeEnds = (rows: Float32Array, width: number, shown: number): Float32Array => {
  const n = width > 0 ? Math.floor(rows.length / width) : 0;
  if (n < 2) return rows;
  const t = clamp(shown);
  const faded = rows.slice();
  const last = (n - 1) * width;
  for (let i = 0; i < width; i++) {
    faded[i] = rows[width + i] + (rows[i] - rows[width + i]) * t;
    faded[last + i] = rows[last + i] + (rows[last - width + i] - rows[last + i]) * t;
  }
  return faded;
};

/** History rows smoothed along the history (a Gaussian over `sigma` rows; beyond its ends the end rows go on), so that
 * a beat swells the stream instead of cutting a step into it. On rows whose ends fade (`fadeEnds`), the smoothed
 * history still moves on by exactly one row when a sample arrives. */
export const smoothRows = (rows: Float32Array, width: number, sigma: number): Float32Array => {
  const n = width > 0 ? Math.floor(rows.length / width) : 0;
  if (n < 2 || sigma <= 0) return rows;
  const reach = Math.ceil(3 * sigma);
  const kernel = Array.from({ length: 2 * reach + 1 }, (_, k) => Math.exp(-((k - reach) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((sum, weight) => sum + weight, 0);
  const smooth = new Float32Array(rows.length);
  for (let row = 0; row < n; row++) {
    for (let k = 0; k <= 2 * reach; k++) {
      const from = Math.min(Math.max(row + k - reach, 0), n - 1) * width;
      const weight = kernel[k] / total;
      for (let i = 0; i < width; i++) smooth[row * width + i] += weight * rows[from + i];
    }
  }
  return smooth;
};

/** Rows of bands smoothed across the bands (a Gaussian over `sigma` bands; beyond the ends the end bands go on), so
 * that the threshold cuts the poured music into rounded shapes instead of one block per band. */
export const smoothBands = (rows: Float32Array, width: number, sigma: number): Float32Array => {
  if (width < 2 || sigma <= 0) return rows;
  const reach = Math.ceil(3 * sigma);
  const kernel = Array.from({ length: 2 * reach + 1 }, (_, k) => Math.exp(-((k - reach) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((sum, weight) => sum + weight, 0);
  const smooth = new Float32Array(rows.length);
  for (let start = 0; start + width <= rows.length; start += width) {
    for (let band = 0; band < width; band++) {
      let sum = 0;
      for (let k = 0; k <= 2 * reach; k++)
        sum += kernel[k] * rows[start + Math.min(Math.max(band + k - reach, 0), width - 1)];
      smooth[start + band] = sum / total;
    }
  }
  return smooth;
};

/** A channel's history as rows of bands (newest first), its ends faded and smoothed along the history (`sigma` rows)
 * and across the bands (`bandSigma`): what the stream pours down. */
export const pouring = (frames: Float32Array[], shown: number, sigma: number, bandSigma = 0): Float32Array => {
  const width = frames[0]?.length ?? 0;
  const rows = new Float32Array(frames.length * width);
  frames.forEach((frame, i) => rows.set(frame.subarray(0, width), i * width));
  return smoothBands(smoothRows(fadeEnds(rows, width, shown), width, sigma), width, bandSigma);
};
