export interface Wave {
  /** Waves per unit of the camera's height above the water, in radians. */
  number: number;
  /** Where it runs, in radians off the view, and its speed in radians per second: long waves are faster (deep water). */
  course: number;
  speed: number;
  phase: number;
  /** The part of the spectrum that raises it: the bass makes the swell, the treble the ripples. */
  place: number;
}

const SHORTEST = 130;
const LONGEST = 1.6;
/** In heights of the camera per second squared: slow, like a lake from far above. */
const GRAVITY = 1.6;

export const createWaves = (count: number): Wave[] =>
  Array.from({ length: count }, (_, i) => {
    const place = (i + 0.5) / count;
    const number = LONGEST * Math.pow(SHORTEST / LONGEST, place);
    const chance = (i * 0.618034) % 1;
    return {
      number,
      course: 0.14 + (chance - 0.5) * 1.1,
      speed: Math.sqrt(GRAVITY * number),
      phase: ((i * 0.754877) % 1) * 2 * Math.PI,
      place: Math.pow(place, 1.6),
    };
  });
