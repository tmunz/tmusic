import { HEARD, Hits, Part } from '../../../sampleProvider/hits';

export enum Arm {
  STICK,
  BEATER,
}

/** An arm is thrown up by a beat; `at` is the number of the sample that it was heard in. */
export interface Beat {
  arm: Arm;
  strength: number;
  at: number;
  /** the side that the arm leans to, left (-1) and right (1) in turns */
  side: number;
}

/** The bass drum is played with the beater, the snare with the stick. */
const ARMS: Partial<Record<Part, Arm>> = { [Part.SNARE]: Arm.STICK, [Part.KICK]: Arm.BEATER };

export const LETTERS = 12;
const LOWEST = 90;
const HIGHEST = 9000;
const SILENT = 0.2;
/** There are no beats while even the loudest tone is below this: noise of a microphone. */
const QUIET = 0.35;
/** A tone moves its letter when it is so much louder than it was lately; with that much more it goes all the way. */
const STILL = 0.025;
const RANGE = 0.09;
const FORGETS = 1 / 45;

/** In samples: how long a throw takes to calm down, and half a swing. */
const CALMS = 7;
const SWINGS = 14;
const HIGHEST_AT = (SWINGS / Math.PI) * Math.atan((Math.PI * CALMS) / SWINGS);
const swing = (age: number) => Math.exp(-age / CALMS) * Math.sin((Math.PI * age) / SWINGS);

/** Up at once (1 after about 4 samples), back down and a little past it, so many samples after a beat. */
export const thrown = (age: number): number => (age <= 0 ? 0 : swing(age) / swing(HIGHEST_AT));

/** Up like `thrown`, but it stays there. */
export const raised = (age: number): number => (age < HIGHEST_AT ? thrown(age) : 1);

/** A letter jumps up within 3 samples and slides back until `falls` samples have passed. */
export const jumped = (age: number, falls: number): number => {
  if (age <= 0 || age >= falls) return 0;
  const up = Math.min(1, age / 3);
  return up * (2 - up) * (1 - Math.max(0, age - 3) / (falls - 3)) ** 2;
};

/** What the arms and the letters do to the music. */
export class Playing {
  beats: Beat[] = [];
  private hits = new Hits();
  private usual?: Float32Array;
  /** how far each letter jumps, the newest sample first, and that sample's number */
  private jumps: Float32Array[] = [];
  private newest = 0;
  private sides = [1, -1];

  /** Takes in the sample with this number. */
  hear(sample: Float32Array, at: number, sampleSize: number, sensitivity: number = 1) {
    const hits = this.hits.hear(sample, sensitivity);
    const quiet = sample.every(level => level < QUIET);
    Object.entries(quiet ? {} : hits).forEach(([part, strength]) => {
      const arm = ARMS[part as Part];
      if (arm === undefined) return;
      this.sides[arm] = -this.sides[arm];
      this.beats.push({ arm, strength, at, side: this.sides[arm] });
    });
    this.beats = this.beats.filter(beat => at - beat.at < sampleSize);
    const levels = Float32Array.from({ length: LETTERS }, (_, letter) => levelAt(sample, letter));
    const usual = (this.usual ??= levels.slice());
    const jump = levels.map((level, i) => Math.min(1, Math.max(0, (level - usual[i] - STILL) / RANGE)));
    levels.forEach((level, i) => (usual[i] += (level - usual[i]) * FORGETS));
    this.jumps = [jump, ...this.jumps.slice(0, sampleSize - 1)];
    this.newest = at;
  }

  forget() {
    this.beats = [];
    this.jumps = [];
    this.usual = undefined;
  }

  /** How far up an arm is and how far it leans to the right, at this position of the samples. */
  arm(arm: Arm, position: number): { up: number; lean: number } {
    return this.beats
      .filter(beat => beat.arm === arm)
      .reduce(
        ({ up, lean }, { strength, at, side }) => {
          const far = strength * thrown(position - at);
          return { up: up + far, lean: lean + side * far };
        },
        { up: 0, lean: 0 }
      );
  }

  /** How far a letter is out of its card (0 to 1), the lowest tones on the left. */
  letter(letter: number, position: number, falls: number): number {
    let far = 0;
    for (let i = 0; i < Math.min(this.jumps.length, falls + 1); i++) {
      far = Math.max(far, this.jumps[i][letter] * jumped(position - this.newest + i, falls));
    }
    return far;
  }
}

const bandAt = (letter: number, bands: number) =>
  ((LOWEST * (HIGHEST / LOWEST) ** (letter / LETTERS)) / HEARD.to) * bands;

const levelAt = (sample: Float32Array, letter: number): number => {
  const from = Math.min(sample.length - 1, Math.floor(bandAt(letter, sample.length)));
  const to = Math.max(from + 1, bandAt(letter + 1, sample.length));
  let level = SILENT;
  for (let band = from; band < to; band++) level = Math.max(level, sample[band] ?? 0);
  return level;
};
