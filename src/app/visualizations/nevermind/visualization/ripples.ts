/** The lines of the waveform are counted up to here, then again from 0. */
export const COUNTED = 4096;

export interface Ripple {
  /** Radians across the water and from line to line. */
  across: number;
  along: number;
  /** In lines; a long ripple is higher and slower. */
  length: number;
  /** Radians per second. */
  speed: number;
  phase: number;
}

const LONGEST = 5;
const SHORTEST = 0.28;
/** How far to both sides they run, in radians, and by how much they are steeper across than from line to line. */
const SPREAD = 1.35;
const SLANT = 10;
const SPEED = 1.6;

/** Ripples that cross each other. They travel with the lines, and each one moves a little by itself. */
export const createRipples = (count: number): Ripple[] =>
  Array.from({ length: count }, (_, i) => {
    const length = LONGEST * Math.pow(SHORTEST / LONGEST, (i + 0.5) / count);
    const course = (((i * 0.618034) % 1) * 2 - 1) * SPREAD;
    return {
      across: ((2 * Math.PI) / length) * SLANT * Math.sin(course),
      // a whole number of ripples, so that nothing jumps where the lines are counted from 0 again
      along: ((2 * Math.PI) / COUNTED) * Math.round((COUNTED / length) * Math.cos(course)),
      length,
      speed: SPEED / Math.sqrt(length),
      phase: ((i * 0.754877) % 1) * 2 * Math.PI,
    };
  });
