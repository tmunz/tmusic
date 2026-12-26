import type { SampleProvider } from '../../../sampleProvider/SampleProvider';

/** The part of the mirrored photograph that the cover shows, squeezed to its square (shares of the photograph's width
 * and height, y down), measured against the cover. */
export const FRAME = { left: 0.1144, right: 0.99, top: 0.0043, bottom: 0.9823 };
/** The middle of the cover's base, a circle (shares of the frame, y down) in which the photograph is a little smaller,
 * drawn in towards a point near the centre: that lifts the trees at the bottom up to the valley. */
export const MIDDLE = { x: 0.49, y: 0.5, radius: 0.36, scale: 0.9376, towards: { x: 0.5015, y: 0.5035 } };
/** Where the copies go: the foot of the cover's valley (shares of the frame, y down). */
export const VANISHING = { x: 0.498, y: 0.624 };
/** The circle in which a copy is seen (its centre and radius, shares of the frame): as on the cover it just takes in
 * the tips of the branches, which then repeat into the valley. It lies higher than the vanishing point, so that the
 * trees at the bottom stay out of it. */
export const SEAM = { x: 0.477, y: 0.425, radius: 0.32 };
/** How much smaller each copy is than the one around it, as on the cover, and that as a depth (minus the log of the
 * scale). */
export const SCALE = 0.82;
export const PERIOD = -Math.log(SCALE);
/** How many copies deep the history reaches while music plays: whatever the sample size, it fills the valley from the
 * circle into the vanishing point, and the sample size sets how fast it flows. */
export const REPETITIONS = 14;
/** How far (as a depth) the spectrum of one sample spreads over its neighbours, so that the rings flow. */
export const SPREAD = 0.08;
/** The deepest the history reaches, with the spread of its oldest samples. */
export const DEPTH = REPETITIONS * PERIOD + 3 * SPREAD;
/** The depth at which a copy has shrunk to less than a pixel or two and is dropped, and the most copies there are. */
export const END = 5.5;
export const COPIES = Math.ceil(END / PERIOD) + 1;
/** Loudness (mean band value) of silence and of music: from the one to the other the music carries the copies in up to
 * its full pace. */
const SILENCE = 0.05;
const MUSIC = 0.2;
/** Below that share of the music a sample counts as silence: the copies glide on at GLIDE of the music's pace while
 * they fade out. */
const QUIET = 0.02;
const GLIDE = 0.5;
/** How strongly the pace follows the loudness (as a power of its ratio to the usual one), and its limits. */
const SURGE = 4;
const SLOWEST = 0.25;
const FASTEST = 3;
/** Samples over which the copies fade out in silence, which then shows the photograph as it is, and over which they
 * come back when the music goes on before that. */
const FADE = 60;
const RISE = 8;

const clamp = (value: number, min = 0, max = 1) => Math.min(Math.max(value, min), max);

const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The loudness of a frame: the mean of all its bands. */
export const loudnessOf = (frame?: ArrayLike<number>) => {
  if (!frame || frame.length === 0) return 0;
  let sum = 0;
  for (let band = 0; band < frame.length; band++) sum += frame[band];
  return sum / frame.length;
};

/** How much of a loudness is music (0 in silence, 1 from normal loudness on). */
const musicIn = (loudness: number) => smoothstep(SILENCE, MUSIC, loudness);

/** The depth one sample of usual loudness carries the copies in: the history reaches REPETITIONS deep. */
export const paceOf = (rows: number) => (REPETITIONS * PERIOD) / Math.max(rows, 1);

export type Source = Pick<SampleProvider, 'active' | 'samples' | 'received' | 'sampleSize' | 'rps' | 'position'>;

/**
 * The music carried into the valley: each sample enters at the circle and goes in by the steps of the samples after it,
 * louder ones taking larger steps. After each PERIOD of music another copy comes off the photograph; it comes off at
 * the photograph's own size, where it cannot be told from it. Without music none do, so silence is the photograph.
 * Keeps its own copy of the history, so that when the input stops, silence goes on at the samples' rate.
 */
export class Tunnel {
  /** the depth the music has gone in, with the newest sample's step */
  depth = 0;
  /** the depths at which the copies came off (newest first): a copy is as deep as the music has gone in since */
  born: number[] = [];
  /** how much the copies show, with the newest sample and before it */
  nested = 0;
  nestedBefore = 0;
  /** the samples (newest first), their loudness and the step each took */
  history: ArrayLike<number>[] = [];
  loudness: number[] = [];
  steps: number[] = [];

  private heard: number;
  private period = 16;
  private pausedAt?: number;
  private paused = 0;

  constructor(received: number = 0) {
    this.heard = received;
  }

  /** Whether the photograph shows as it is. */
  get resting() {
    return this.born.length === 0;
  }

  /** Takes one sample in: music carries the copies in and brings new ones, silence lets them glide on and fade. */
  take(frame: ArrayLike<number>, rows: number) {
    const loudness = loudnessOf(frame);
    const music = musicIn(loudness);
    const playing = music >= QUIET;
    if (!playing && this.nested === 0) {
      this.rest();
      return;
    }
    this.history.unshift(frame);
    this.loudness.unshift(loudness);
    if (this.history.length > rows) this.history.length = this.loudness.length = rows;

    const before = this.depth;
    const step = paceOf(rows) * (playing ? music * this.surge() : GLIDE);
    this.depth += step;
    this.steps.unshift(step);
    if (this.steps.length > rows) this.steps.length = rows;

    // the first copies come off unseen, so they are there at once
    this.nestedBefore = this.nested === 0 ? 1 : this.nested;
    this.nested = clamp(this.nestedBefore + (playing ? 1 / RISE : -1 / FADE));
    if (this.nested < 1e-9) this.nested = 0;

    if (playing) {
      if (this.resting) this.born.push(before);
      while (this.depth - this.born[0] >= PERIOD) this.born.unshift(this.born[0] + PERIOD);
    }
    while (before - this.born[this.born.length - 1] > END) this.born.pop();
  }

  private rest() {
    this.depth = 0;
    this.nestedBefore = 0;
    this.born.length = this.history.length = this.loudness.length = this.steps.length = 0;
  }

  /** How much faster than usual the newest sample goes in: its loudness against that of the music in the history. */
  private surge() {
    let sum = 0;
    let total = 0;
    for (const loudness of this.loudness) {
      const weight = musicIn(loudness);
      sum += weight * loudness;
      total += weight;
    }
    return total > 0 ? clamp((this.loudness[0] / (sum / total)) ** SURGE, SLOWEST, FASTEST) : 1;
  }

  /**
   * Takes in what came in since the last call and returns the newest sample's share of its time (`shown`, 0 to 1).
   * While the input is off, silent samples go on at the rate the samples last came in.
   */
  update(source: Source, now: number) {
    const rows = source.sampleSize;
    if (source.active) {
      this.pausedAt = undefined;
      if (source.rps > 0) this.period = 1000 / (source.rps * rows);
      const fresh = Math.min(source.received - this.heard, rows);
      for (let ago = fresh - 1; ago >= 0; ago--) this.take(source.samples[ago], rows);
      this.heard = source.received;
      return clamp(source.position(now) - source.received + 1);
    }
    if (this.pausedAt === undefined) {
      this.pausedAt = now - clamp(source.position(now) - source.received + 1) * this.period;
      this.paused = 0;
    }
    const due = Math.floor((now - this.pausedAt) / this.period);
    // after a long pause only its end matters: by then the photograph rests
    this.paused = Math.max(this.paused, due - 2 * FADE);
    const silence = new Float32Array(this.history[0]?.length ?? 1);
    for (; this.paused < due; this.paused++) this.take(silence, rows);
    return clamp((now - this.pausedAt) / this.period - due);
  }

  /** The depth shown: the newest sample's step is taken in over the time it is the newest. */
  depthShown(shown: number) {
    return this.depth - (this.steps[0] ?? 0) * (1 - shown);
  }

  nestedShown(shown: number) {
    return this.nestedBefore + (this.nested - this.nestedBefore) * shown;
  }

  /** How deep each copy is (the newest, which is the largest, first). One that is not above 0 has yet to come off, and
   * the rest of the array lies beyond any depth. */
  copies(shown: number, out: number[] = []) {
    const depth = this.depthShown(shown);
    out.length = COPIES;
    for (let i = 0; i < COPIES; i++) out[i] = i < this.born.length ? depth - this.born[i] : 1e6;
    return out;
  }

  /**
   * How far the music bends the picture at each depth (`bins` of them from the circle to DEPTH) and each band (across):
   * each sample's bands against their usual level over the history, spread over SPREAD of depth around where that
   * sample has been carried; silence does not bend. The newest sample comes in and the oldest goes with `shown`, so
   * nothing jumps when a sample arrives.
   */
  field(rows: number, bands: number, shown: number, bins: number, out?: Float32Array<ArrayBuffer>) {
    const data = out?.length === bins * bands ? out.fill(0) : new Float32Array(bins * bands);
    const n = Math.min(rows, this.history.length, this.steps.length);
    if (n === 0 || bands === 0 || bins < 2) return data;
    const weights = new Float32Array(n);
    const usual = new Float64Array(bands);
    let total = 0;
    for (let row = 0; row < n; row++) {
      const fade = (row === 0 ? shown : 1) * (row === rows - 1 ? 1 - shown : 1);
      weights[row] = fade * musicIn(this.loudness[row]);
      if (weights[row] <= 0) continue;
      total += weights[row];
      const frame = this.history[row];
      for (let band = 0; band < bands; band++) usual[band] += weights[row] * (frame[band] ?? 0);
    }
    if (total <= 0) return data;
    for (let band = 0; band < bands; band++) usual[band] /= total;

    const pace = paceOf(rows);
    const spread = Math.max(SPREAD, pace);
    // at the usual pace the rows' spreads add up to 1
    const scale = pace / (Math.sqrt(2 * Math.PI) * spread);
    const binDepth = DEPTH / (bins - 1);
    const kernel = bandKernel(bands);
    const radius = (kernel.length - 1) / 2;
    const deviation = new Float32Array(bands);
    const smooth = new Float32Array(bands);
    let depth = 0;
    for (let row = 0; row < n; row++) {
      depth += row === 0 ? this.steps[0] * shown : this.steps[row];
      if (weights[row] <= 0) continue;
      const frame = this.history[row];
      for (let band = 0; band < bands; band++) deviation[band] = (frame[band] ?? 0) - usual[band];
      for (let band = 0; band < bands; band++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += kernel[k + radius] * deviation[clamp(band + k, 0, bands - 1)];
        smooth[band] = sum;
      }
      const from = Math.max(0, Math.ceil((depth - 3 * spread) / binDepth));
      const to = Math.min(bins - 1, Math.floor((depth + 3 * spread) / binDepth));
      for (let bin = from; bin <= to; bin++) {
        const x = (bin * binDepth - depth) / spread;
        const g = Math.exp(-0.5 * x * x) * weights[row] * scale;
        const offset = bin * bands;
        for (let band = 0; band < bands; band++) data[offset + band] += g * smooth[band];
      }
    }
    return data;
  }
}

const kernels = new Map<number, number[]>();
/** A Gaussian over neighbouring bands, a band wide at 32 bands. */
const bandKernel = (bands: number) => {
  const deviation = Math.max(0.5, bands / 32);
  let kernel = kernels.get(deviation);
  if (!kernel) {
    const radius = Math.ceil(deviation * 2.5);
    const weights = Array.from({ length: 2 * radius + 1 }, (_, k) =>
      Math.exp(-((k - radius) ** 2) / (2 * deviation ** 2))
    );
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    kernel = weights.map(weight => weight / total);
    kernels.set(deviation, kernel);
  }
  return kernel;
};
