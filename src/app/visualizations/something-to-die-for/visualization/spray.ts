import { SIZE } from './pieces';

/** A drop of the black spray, in cover coordinates. */
export interface Drop {
  x: number;
  y: number;
  long: number;
  wide: number;
  turn: number;
}

export interface SprayDrop {
  turn: number;
  /** Distance as a share of the spray's reach. */
  far: number;
  wide: number;
  /** A small delay within the single shot. */
  delay: number;
}

export const DROP_COUNT = 1600;
export const NOZZLE = [0.485 * SIZE, 0.21 * SIZE];
const TOWARDS = 2.22;
const FAN = 0.95;
const REACH = 0.75 * SIZE;

/** Make one spray, reused throughout playback and its reverse on stop. */
export const createSpray = (random: () => number = Math.random): SprayDrop[] =>
  Array.from({ length: DROP_COUNT }, () => {
    const blot = random() < 0.3;
    return {
      turn: blot ? random() * 2 * Math.PI : TOWARDS + (random() - 0.5) * FAN,
      far: (blot ? 0.22 : 1) * random() ** 2.5,
      wide: 1.4 + 5.6 * random() ** 2,
      delay: random() * 0.15,
    };
  });

/**
 * Unfold the shot from 0 to 1, then leave its speckles on the canvas. Running the same progress backwards
 * pulls every drop back into the nozzle, along exactly the path it came from.
 */
export const getDrops = (spray: SprayDrop[], progress: number, intensity: number = 1): Drop[] => {
  const drops: Drop[] = [];
  spray.forEach(({ turn, far, wide, delay }) => {
    const age = Math.min(1, Math.max(0, (progress - delay) / (1 - delay)));
    if (age === 0) {
      return;
    }
    const flown = 1 - (1 - age) ** 3;
    const distance = far * flown * REACH * intensity;
    const width = wide * Math.min(1, age * 10);
    drops.push({
      x: NOZZLE[0] + Math.cos(turn) * distance,
      y: NOZZLE[1] + Math.sin(turn) * distance,
      long: width * (1 + 3 * far * (1 - age) ** 2),
      wide: width,
      turn,
    });
  });
  return drops;
};
