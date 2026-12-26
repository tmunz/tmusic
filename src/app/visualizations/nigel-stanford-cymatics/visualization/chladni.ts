import type { SampleProvider } from '../../../sampleProvider/SampleProvider';

/**
 * A Chladni plate as in the video: a square metal plate with free edges, held in its middle by a shaker that shakes
 * it with one tone at a time, and dry sand on it.
 *
 * The plate is a real one, not a formula that looks like it: a thin elastic (Kirchhoff) plate, whose modes are found
 * with the Ritz method and which answers a tone with all of them, each the more the nearer it is to the tone. The four
 * tones Nigel Stanford found for his plate (657, 932, 1565 and 3592 Hz) are where this one resonates, too.
 *
 * The sand is not led to the lines: a grain is tossed where the plate throws it up faster than gravity takes it back,
 * in any direction and the further the wilder the plate swings there, and stays where the plate leaves it alone. Where
 * too many come to lie on each other, they roll off the pile.
 */

/** The spectrum the plate listens to, in Hz. */
export const HEARD = { from: 20, to: 10000 };
/** The tones that are played to the plate, in Hz: below, it has no figure but a ring, above, its lines are too fine for
 * the sand. */
export const TONES = { from: 300, to: 4000 };

/** Grains of sand on the plate. */
export const GRAINS = 20000;
/** Cells across the plate in which the grains are counted, about as large as a grain, and how many can lie on each other
 * in one before they roll off. */
const CELLS = 400;
const PILE = 2;
const ROLL = 3 / CELLS;

/** Metal: Poisson's ratio, and the share of its swing that the plate loses. */
const POISSON = 0.33;
const DAMPING = 0.005;
/** How heavy and stiff the plate is, as one number: the tone in Hz per unit of its frequency parameter
 * λ = ω a² √(ρh/D). With it (and a shaker that weighs a tenth of the plate) the plate of the video resonates at its
 * four tones to within 1.4%. */
const HZ = 6.37;
/** Polynomials per direction from which the modes are made, and how many of the modes answer a tone. */
const TERMS = 14;
const MODES = 44;
/** Cells across a quarter of the plate, on which a figure is kept. */
const GRID = 96;

/** The amplifier: how many times gravity the plate reaches (on average over it) at the usual loudness of the music, and
 * how much more on what is louder than that. */
const DRIVE = 7;
const PUNCH = 4;
/** How far a grain is tossed within a sample, as a share of the distance between two lines, where the plate swings as
 * much as on average, and at most. */
const TOSS = 0.055;
const FURTHEST = 0.3;
/** Before the music starts the sand lies as a tone of the video left it (in Hz): in lines about as wide as the plate
 * swings less than that (1 on average), with that share of the grains loose. */
const WAITING = 932;
const LINE = 0.1;
const LOOSE = 0.004;
/** Loudness (mean band value) of silence and of music. */
const SILENCE = 0.02;
const MUSIC = 0.08;
/** Samples over which a tone's level is taken; its usual level is taken over so many times the sample size. */
const LEVEL = 6;
const USUAL = 2;
/** How many bands to each side of a tone say how loud its surroundings are. */
const AROUND = 8;
/** A tone is played for at least as many samples as the sample size, so that the sand can find its lines. Then another
 * one takes over as soon as it is struck, if it stands out by so much, and by so many times what the old one does. */
const STRUCK = 0.015;
const MIN = 0.08;
const CLEARLY = 1.3;

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

/** The even Legendre polynomials P0, P2, ... at x, scaled to a norm of 1 over -1 to 1, with their derivatives. */
const polynomials = (count: number, x: number) => {
  const p = [1, x];
  const d = [0, 1];
  const dd = [0, 0];
  for (let i = 2; i < 2 * count; i++) {
    p[i] = ((2 * i - 1) * x * p[i - 1] - (i - 1) * p[i - 2]) / i;
    d[i] = d[i - 2] + (2 * i - 1) * p[i - 1];
    dd[i] = dd[i - 2] + (2 * i - 1) * d[i - 1];
  }
  const even = (values: number[]) => Array.from({ length: count }, (_, i) => values[2 * i] * Math.sqrt(2 * i + 0.5));
  return { value: even(p), slope: even(d), bend: even(dd) };
};

/** Points and weights that integrate polynomials over -1 to 1 exactly (Gauss-Legendre). */
const quadrature = (count: number) =>
  Array.from({ length: count }, (_, i) => {
    let x = Math.cos((Math.PI * (i + 0.75)) / (count + 0.5));
    let slope = 1;
    for (let step = 0; step < 20; step++) {
      let before = 1;
      let p = x;
      for (let n = 2; n <= count; n++) [before, p] = [p, ((2 * n - 1) * x * p - (n - 1) * before) / n];
      slope = (count * (x * p - before)) / (x * x - 1);
      x -= p / slope;
    }
    return { x, weight: 2 / ((1 - x * x) * slope * slope) };
  });

/** Eigenvalues (left on the diagonal of a) and eigenvectors (the columns of what it returns) of a symmetric n x n
 * matrix, by Jacobi rotations. */
const eigen = (a: Float64Array, n: number) => {
  const vectors = new Float64Array(n * n);
  for (let i = 0; i < n; i++) vectors[i * n + i] = 1;
  /** turns two rows or columns of a matrix into each other: from i and j on, so far from one element to the next */
  const rotate = (m: Float64Array, i: number, j: number, next: number, c: number, s: number) => {
    for (let k = 0; k < n; k++, i += next, j += next) {
      const x = m[i];
      const y = m[j];
      m[i] = c * x - s * y;
      m[j] = s * x + c * y;
    }
  };
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    let diagonal = 0;
    for (let i = 0; i < n; i++) {
      diagonal += a[i * n + i] ** 2;
      for (let j = 0; j < i; j++) off += a[i * n + j] ** 2;
    }
    if (off < 1e-24 * diagonal) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q];
        if (apq === 0) continue;
        const theta = (a[q * n + q] - a[p * n + p]) / (2 * apq);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        rotate(a, p, q, n, c, t * c);
        rotate(a, p * n, q * n, 1, c, t * c);
        rotate(vectors, p, q, n, c, t * c);
      }
    }
  }
  return vectors;
};

export interface Mode {
  /** frequency parameter λ = ω a² √(ρh/D) */
  lambda: number;
  /** how far it swings in the middle of the plate, where the shaker holds it */
  middle: number;
  /** its swing on the quarter of the plate right of and below the middle, GRID x GRID cells */
  shape: Float32Array;
}

/**
 * The modes of a square plate with free edges that a shaker in its middle can excite, lowest first: those that look
 * the same from all four sides and in the mirror. Ritz: of all sums of products of polynomials, those for which the
 * energy of the bent plate is stationary.
 */
const solve = (): Mode[] => {
  const n = TERMS;
  const bends = new Float64Array(n * n);
  const mixed = new Float64Array(n * n);
  const slopes = new Float64Array(n * n);
  quadrature(2 * n + 2).forEach(({ x, weight }) => {
    const { value, slope, bend } = polynomials(n, x);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        bends[i * n + j] += weight * bend[i] * bend[j];
        mixed[i * n + j] += weight * bend[i] * value[j];
        slopes[i * n + j] += weight * slope[i] * slope[j];
      }
    }
  });
  const same = (i: number, j: number) => (i === j ? 1 : 0);
  /** energy between the bent shapes P_i(x) P_j(y) and P_k(x) P_l(y) */
  const energy = (i: number, j: number, k: number, l: number) =>
    bends[i * n + k] * same(j, l) +
    same(i, k) * bends[j * n + l] +
    POISSON * (mixed[i * n + k] * mixed[l * n + j] + mixed[k * n + i] * mixed[j * n + l]) +
    2 * (1 - POISSON) * slopes[i * n + k] * slopes[j * n + l];
  // products that are the same when x and y change places
  const pairs = Array.from({ length: n }, (_, i) => Array.from({ length: i + 1 }, (_, j) => [i, j])).flat();
  const norm = ([i, j]: number[]) => (i === j ? 0.5 : Math.SQRT1_2);
  const size = pairs.length;
  const matrix = new Float64Array(size * size);
  pairs.forEach(([i, j], row) => {
    pairs.forEach(([k, l], column) => {
      matrix[row * size + column] =
        norm([i, j]) *
        norm([k, l]) *
        (energy(i, j, k, l) + energy(j, i, k, l) + energy(i, j, l, k) + energy(j, i, l, k));
    });
  });
  const vectors = eigen(matrix, size);

  const across = Array.from({ length: GRID }, (_, i) => polynomials(n, i / (GRID - 1)).value);
  const middle = across[0];
  return (
    pairs
      .map((_, i) => i)
      .sort((a, b) => matrix[a * size + a] - matrix[b * size + b])
      // the lowest is no swing but the whole plate moving up and down: it takes part, too
      .slice(0, MODES)
      .map(i => {
        const weights = new Float64Array(n * n);
        pairs.forEach(([k, l], row) => {
          weights[k * n + l] = weights[l * n + k] = vectors[row * size + i] * (k === l ? 1 : Math.SQRT1_2);
        });
        const along = (y: ArrayLike<number>) =>
          Array.from({ length: n }, (_, k) => {
            let sum = 0;
            for (let l = 0; l < n; l++) sum += weights[k * n + l] * y[l];
            return sum;
          });
        const at = (row: number[], x: number[]) => row.reduce((sum, value, k) => sum + value * x[k], 0);
        const shape = new Float32Array(GRID * GRID);
        for (let r = 0; r < GRID; r++) {
          const row = along(across[r]);
          for (let c = 0; c < GRID; c++) shape[r * GRID + c] = at(row, across[c]);
        }
        return {
          lambda: 4 * Math.sqrt(Math.max(matrix[i * size + i], 0)),
          middle: at(along(middle), middle),
          shape,
        };
      })
  );
};

let solved: Mode[] | undefined;
/** The plate's modes (worked out once). */
export const modesOf = () => (solved ??= solve());

export interface Figure {
  tone: number;
  /** how far the plate swings on its lower right quarter (GRID x GRID cells, the others mirror it), 1 on average */
  swing: Float32Array;
  /** the distance from one line where the plate stands still to the next */
  gap: number;
}

/** How the plate swings when the shaker plays it a tone (in Hz). */
export const figureOf = (tone: number): Figure => {
  const lambda = tone / HZ;
  const size = GRID * GRID;
  // the part of the swing that is in step with the shaker, and the part that lags behind
  const inStep = new Float64Array(size);
  const behind = new Float64Array(size);
  modesOf().forEach(({ lambda: own, middle, shape }) => {
    const off = own * own - lambda * lambda;
    const loss = DAMPING * (own * own + lambda * lambda);
    const answer = middle / (off * off + loss * loss);
    const a = answer * off;
    const b = answer * loss;
    for (let i = 0; i < size; i++) {
      inStep[i] += a * shape[i];
      behind[i] += b * shape[i];
    }
  });
  const swing = new Float32Array(size);
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const square = inStep[i] * inStep[i] + behind[i] * behind[i];
    sum += square;
    swing[i] = Math.sqrt(square);
  }
  const average = Math.sqrt(sum / size);
  for (let i = 0; i < size; i++) swing[i] /= average;
  return { tone, swing, gap: (2 * Math.PI) / Math.sqrt(lambda) };
};

/** How far the plate swings at a point (-1 to 1 each way) when it shows a figure. */
export const swingAt = ({ swing }: Figure, x: number, y: number) => {
  const gx = Math.min(x < 0 ? -x : x, 1) * (GRID - 1);
  const gy = Math.min(y < 0 ? -y : y, 1) * (GRID - 1);
  const c = Math.min(gx | 0, GRID - 2);
  const r = Math.min(gy | 0, GRID - 2);
  const at = r * GRID + c;
  const top = swing[at] + (swing[at + 1] - swing[at]) * (gx - c);
  const bottom = swing[at + GRID] + (swing[at + GRID + 1] - swing[at + GRID]) * (gx - c);
  return top + (bottom - top) * (gy - r);
};

/** The cell in which a point of the plate lies. */
const cellAt = (x: number, y: number) =>
  Math.min(((y + 1) * 0.5 * CELLS) | 0, CELLS - 1) * CELLS + Math.min(((x + 1) * 0.5 * CELLS) | 0, CELLS - 1);

/** The loudness of a frame: the mean of all its bands. */
export const loudnessOf = (frame: ArrayLike<number>) => {
  let sum = 0;
  for (let band = 0; band < frame.length; band++) sum += frame[band];
  return frame.length > 0 ? sum / frame.length : 0;
};

/** The tone in the middle of a band, in Hz. */
export const toneOf = (band: number, bands: number) => HEARD.from + ((band + 0.5) / bands) * (HEARD.to - HEARD.from);

export type Source = Pick<SampleProvider, 'active' | 'samples' | 'received' | 'sampleSize'>;

/** The plate with its sand, played by the music. Everything moves one step per sample. */
export class Plate {
  /** what the plate shows now */
  figure: Figure = figureOf(WAITING);
  /** the band of the tone that is played, and for how many samples it has been */
  band = -1;
  private held = 0;
  /** level and usual level of each band, and of the loudness */
  private level = new Float32Array(0);
  private usual = new Float32Array(0);
  private loudness = 0;
  /** the grains (x, y from -1 to 1, y down), now and a sample before */
  readonly grains: Float32Array;
  readonly before: Float32Array;
  /** the state of the random numbers (xorshift): the sand is the same each time */
  private seed = 1;
  /** how often the sand has moved on */
  moved = 0;
  /** whether the last sample has moved the sand */
  private tossed = false;
  private source?: Source;
  private heard = 0;
  /** how wildly the sand dances (the Intensity setting) */
  intensity = 1;

  /** how many grains lie in each of CELLS x CELLS cells */
  private lying = new Uint16Array(CELLS * CELLS);

  /** The plate waits with the figure of a tone already on it. */
  constructor(count: number = GRAINS) {
    this.grains = new Float32Array(2 * count);
    this.before = new Float32Array(2 * count);
    for (let g = 0; g < count; g++) {
      let swing = 0;
      do {
        this.sprinkle(g);
        swing = swingAt(this.figure, this.grains[2 * g], this.grains[2 * g + 1]) / LINE;
      } while (Math.abs(this.random()) > LOOSE + Math.exp(-swing * swing));
      this.lying[cellAt(this.grains[2 * g], this.grains[2 * g + 1])]++;
    }
    this.before.set(this.grains);
  }

  /** A random number between -1 and 1. */
  private random() {
    let seed = this.seed;
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    this.seed = seed;
    return seed / 2147483648;
  }

  /** Lets a grain fall anywhere on the plate (from -1 to 1 each way). */
  private sprinkle(g: number) {
    const { grains } = this;
    grains[2 * g] = this.random();
    grains[2 * g + 1] = this.random();
  }

  /** How much a band stands out, of its surroundings and of what it usually is. */
  private standsOut(band: number) {
    const { level, usual } = this;
    const from = Math.max(band - AROUND, 0);
    const to = Math.min(band + AROUND, level.length - 1);
    let around = 0;
    for (let i = from; i <= to; i++) around += level[i];
    return 2 * level[band] - around / (to - from + 1) - usual[band];
  }

  /** Picks the tone that is played to the plate: the one that stands out most, once the last one had its time. */
  private listen(frame: ArrayLike<number>, rows: number) {
    const bands = frame.length;
    if (this.level.length !== bands) {
      this.level = Float32Array.from(frame);
      this.usual = Float32Array.from(frame);
      this.band = -1;
    }
    const { level, usual } = this;
    for (let i = 0; i < bands; i++) {
      level[i] += (frame[i] - level[i]) / LEVEL;
      usual[i] += (frame[i] - usual[i]) / Math.max(USUAL * rows, 1);
    }
    if (++this.held < rows && this.band >= 0) return;
    let best = -1;
    let most = MIN;
    for (let i = 0; i < bands; i++) {
      const tone = toneOf(i, bands);
      if (tone < TONES.from || tone > TONES.to || frame[i] - level[i] < STRUCK) continue;
      const out = this.standsOut(i);
      if (out > most) {
        best = i;
        most = out;
      }
    }
    if (best < 0 || Math.abs(best - this.band) < 2) return;
    if (this.band >= 0 && most < CLEARLY * this.standsOut(this.band)) return;
    this.band = best;
    this.held = 0;
    this.figure = figureOf(toneOf(best, bands));
  }

  /** Ends the way of the grains that were tossed. */
  private land() {
    this.before.set(this.grains);
    this.tossed = false;
    this.moved++;
  }

  /** Takes one sample in. */
  take(frame: ArrayLike<number>, rows: number) {
    this.land();
    const loudness = loudnessOf(frame);
    const music = smoothstep(SILENCE, MUSIC, loudness);
    if (music === 0) return;
    if (this.loudness === 0) this.loudness = loudness;
    this.loudness += (loudness - this.loudness) / Math.max(USUAL * rows, 1);
    this.listen(frame, rows);
    this.shake(DRIVE * music * Math.min((loudness / this.loudness) ** PUNCH, 3) * this.intensity);
  }

  /** Shakes the plate for the time of a sample, that many times as hard as gravity pulls (on average over it). */
  shake(force: number) {
    const { figure, grains, before, lying } = this;
    const count = grains.length / 2;
    if (force <= 0) return;
    this.tossed = true;
    const reach = 2 * TOSS * figure.gap * Math.min(force / DRIVE, 2);
    const furthest = 2 * FURTHEST * figure.gap;
    // the random numbers are drawn right here: this runs for every grain
    let seed = this.seed;
    for (let g = 0; g < count; g++) {
      const x = grains[2 * g];
      const y = grains[2 * g + 1];
      const swing = swingAt(figure, x, y);
      const cell = cellAt(x, y);
      let far = ROLL;
      if (swing * force > 1) {
        // Thrown up with speed v it is in the air for a time ~ v, and tossed to the side by ~ v on each of its landings,
        // of which there are ~ 1 / v in the time of a sample: a random walk of ~ v^1.5.
        far = Math.min(reach * swing * Math.sqrt(swing), furthest);
      } else if (lying[cell] <= PILE) {
        // slower than gravity pulls: it stays on the plate
        continue;
      }
      let dx = 0;
      let dy = 0;
      do {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        // two numbers from one: 16 bits each
        dx = (seed >> 16) / 32768;
        dy = ((seed << 16) >> 16) / 32768;
      } while (dx * dx + dy * dy > 1);
      const nx = x + dx * far;
      const ny = y + dy * far;
      grains[2 * g] = nx;
      grains[2 * g + 1] = ny;
      if (nx < -1 || nx > 1 || ny < -1 || ny > 1) {
        // over the edge: another one is sprinkled for it
        this.seed = seed;
        this.sprinkle(g);
        seed = this.seed;
        before[2 * g] = grains[2 * g];
        before[2 * g + 1] = grains[2 * g + 1];
      }
      lying[cell]--;
      lying[cellAt(grains[2 * g], grains[2 * g + 1])]++;
    }
    this.seed = seed;
  }

  /** Takes in what came in since the last call. Once the input is off, what is in the air lands, and all lies still. */
  update(source: Source) {
    if (source !== this.source) {
      // what came before is not heard as new
      this.source = source;
      this.heard = source.received;
    }
    const fresh = Math.min(source.received - this.heard, source.sampleSize);
    for (let ago = fresh - 1; ago >= 0; ago--) this.take(source.samples[ago], source.sampleSize);
    this.heard = source.received;
    if (!source.active && this.tossed) this.land();
  }
}
