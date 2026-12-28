/** The frequencies (Hz) that a sample spans, in bands of equal width. */
export const HEARD = { from: 0, to: 12000 };

export enum Part {
  KICK = 'kick',
  SNARE = 'snare',
  CYMBAL = 'cymbal',
  GUITAR = 'guitar',
}

/** Where each part is heard (Hz). A snare drum has its body low and its rattle high; loud guitars leave only one free. */
const PLACES: Record<Part, [from: number, to: number][]> = {
  [Part.KICK]: [[25, 110]],
  [Part.SNARE]: [
    [185, 330],
    [1400, 4700],
  ],
  [Part.CYMBAL]: [[7000, 12000]],
  [Part.GUITAR]: [[330, 1400]],
};
/** A hit rises at least this much within two samples, */
const LEAST = 0.011;
/** this many times as much as is usual in its place at the moment, and by this share of the strongest recent hits. */
const UNUSUAL = 3.2;
const SHARE = 0.34;
const FORGET = 0.997;
/** Samples between two hits of the same part. */
const REST = 8;
/** Levels below this are noise. */
const SILENT = 0.2;

interface Place {
  from: number;
  to: number;
  usual: number;
  strongest: number;
}

/** Hears when the parts of a band are struck, by what rises suddenly compared with the last seconds. */
export class Hits {
  private recent: Float32Array[] = [];
  private parts = Object.values(Part).map(part => ({
    part,
    rest: REST,
    places: PLACES[part].map(([from, to]): Place => ({ from, to, usual: 0, strongest: 0 })),
  }));

  /** Takes in the next sample and returns how strongly (0 to 1) which part is struck in it. */
  hear(sample: Float32Array, sensitivity: number = 1): Partial<Record<Part, number>> {
    const before = this.recent.length === 2 ? this.recent[1] : undefined;
    this.recent = [sample, ...this.recent.slice(0, 1)];
    const hits: Partial<Record<Part, number>> = {};
    if (before?.length !== sample.length) return hits;
    this.parts.forEach(state => {
      state.rest++;
      const strength = Math.max(...state.places.map(place => struck(place, sample, before, sensitivity)));
      if (strength <= 0 || state.rest <= REST) return;
      state.rest = 0;
      hits[state.part] = strength;
    });
    return hits;
  }
}

const bandOf = (frequency: number, bands: number) => Math.round((frequency / HEARD.to) * bands);

const struck = (place: Place, sample: Float32Array, before: Float32Array, sensitivity: number): number => {
  const first = Math.max(1, bandOf(place.from, sample.length));
  const last = Math.min(sample.length, Math.max(first + 1, bandOf(place.to, sample.length)));
  let rise = 0;
  for (let band = first; band < last; band++) {
    rise += Math.max(0, Math.max(sample[band], SILENT) - Math.max(before[band], SILENT));
  }
  rise /= last - first;
  const enough = Math.max(LEAST, UNUSUAL * place.usual, SHARE * place.strongest) / Math.max(sensitivity, 0.01);
  place.usual += (Math.min(rise, 0.04) - place.usual) * 0.012;
  place.strongest = Math.max(place.strongest * FORGET, Math.min(rise, 0.12));
  return rise > enough ? Math.min(1, 0.35 + rise / Math.max(place.strongest, 0.05) / 1.5) : 0;
};
