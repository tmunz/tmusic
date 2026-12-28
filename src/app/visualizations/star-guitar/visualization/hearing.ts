import { HEARD, Hits, Part } from '../../../sampleProvider/hits';

export interface Hit {
  part: Part;
  /** 0 to 1 */
  strength: number;
  /** which of the part's sounds it is: hits that sound alike have the same number */
  sound: number;
}

export interface Tone {
  /** Hz */
  frequency: number;
  /** 0 to 1 */
  strength: number;
  /** samples since it began */
  age: number;
}

/** Over how many samples the sound of a hit is taken. */
const RISE = 2;
/** How alike (cosine) the spectra of two hits of the same sound are, and how many sounds of a part are told apart. */
const ALIKE = 0.86;
const SOUNDS = 4;
const SHAPE = 12;

const TONES = { from: 100, to: 3500 };
/** How far a band stands out from its surroundings when a tone begins in it, and while the tone goes on. */
const BEGINS = 0.09;
const GOES_ON = 0.05;
const QUIET = 0.38;
/** Samples a tone has to last to count, and samples it may be missing without being over. */
const LASTS = 4;
const MISSING = 5;

interface Track extends Tone {
  band: number;
  missing: number;
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

/** Tells the sounds in the music apart: the hits of the band, and the tones that sound at the moment. */
export class Hearing {
  private recent: Float32Array[] = [];
  private hits = new Hits();
  private sounds: Partial<Record<Part, number[][]>> = {};
  private tracks: Track[] = [];

  /** The tones that sound at the moment; one that goes on stays the same object. */
  get tones(): readonly Tone[] {
    return this.tracks.filter(({ age }) => age >= LASTS);
  }

  /** Takes in the next sample and returns what is struck in it. */
  hear(sample: Float32Array, sensitivity: number = 1): Hit[] {
    const before = this.recent[RISE - 1];
    this.recent = [sample, ...this.recent.slice(0, RISE - 1)];
    this.followTones(sample, sensitivity);
    return Object.entries(this.hits.hear(sample, sensitivity)).map(([key, strength]) => {
      const part = key as Part;
      return { part, strength, sound: soundOf(shapeOf(sample, before), (this.sounds[part] ??= [])) };
    });
  }

  private followTones(sample: Float32Array, sensitivity: number) {
    const begins = BEGINS / Math.max(sensitivity, 0.01);
    const goesOn = Math.min(GOES_ON, begins);
    const peaks: { band: number; out: number; taken?: boolean }[] = [];
    for (let band = bandOf(TONES.from, sample.length); band < bandOf(TONES.to, sample.length); band++) {
      if (sample[band] <= QUIET || sample[band] < sample[band - 1] || sample[band] < sample[band + 1]) continue;
      const reach = band < 12 ? 4 : 8;
      const around: number[] = [];
      for (let other = Math.max(1, band - reach); other <= band + reach; other++) {
        if (Math.abs(other - band) > 1) around.push(sample[other] ?? 0);
      }
      const out = sample[band] - median(around);
      if (out > goesOn) peaks.push({ band, out });
    }
    this.tracks.forEach(track => {
      const peak = peaks.find(({ band, taken }) => !taken && Math.abs(band - track.band) <= 1);
      track.age++;
      track.missing = peak ? 0 : track.missing + 1;
      if (peak) {
        peak.taken = true;
        track.band = peak.band;
        track.strength = Math.max(track.strength, strengthOf(peak.out));
      }
    });
    this.tracks = this.tracks.filter(({ missing }) => missing <= MISSING);
    peaks.forEach(({ band, out, taken }) => {
      if (taken || out <= begins) return;
      const frequency = ((band + 0.5) / sample.length) * HEARD.to;
      this.tracks.push({ band, frequency, strength: strengthOf(out), age: 0, missing: 0 });
    });
  }
}

const strengthOf = (out: number) => Math.min(out / 0.3, 1);

const bandOf = (frequency: number, bands: number) =>
  Math.min(Math.max(Math.round((frequency / HEARD.to) * bands), 1), bands - 1);

/** What rose in a hit from the lowest to the highest frequencies, as a vector of length 1. */
const shapeOf = (sample: Float32Array, before: Float32Array): number[] => {
  const edges = Array.from({ length: SHAPE + 1 }, (_, i) =>
    bandOf(40 * Math.pow(HEARD.to / 40, i / SHAPE), sample.length)
  );
  const shape = edges.slice(1).map((to, i) => {
    const from = edges[i];
    let rise = 0;
    for (let band = from; band < Math.max(to, from + 1); band++) rise += Math.max(0, sample[band] - before[band]);
    return rise / Math.max(to - from, 1);
  });
  const length = Math.hypot(...shape) || 1;
  return shape.map(value => value / length);
};

/** The number of the known sound that is most like this one; one unlike all of them becomes known. */
const soundOf = (shape: number[], known: number[][]): number => {
  const alike = known.map(other => other.reduce((sum, value, i) => sum + value * shape[i], 0));
  const best = alike.indexOf(Math.max(...alike));
  if (known.length < SOUNDS && !(alike[best] > ALIKE)) return known.push(shape) - 1;
  // it goes along when a sound changes slowly
  const mixed = known[best].map((value, i) => value + (shape[i] - value) * 0.1);
  const length = Math.hypot(...mixed) || 1;
  known[best] = mixed.map(value => value / length);
  return best;
};
