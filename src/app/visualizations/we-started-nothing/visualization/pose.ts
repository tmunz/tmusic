import { Arm } from './playing';
import { ELBOWS, HELD, Point, SLANT } from './pieces';

/** How a piece is moved: turned around a point (radians, clockwise), then shifted. */
export interface Pose {
  around: Point;
  angle: number;
  shift: Point;
}

/** How far a beat throws an arm up at most, and how far it leans then. */
export const UP = 330;
const LEAN = 0.024;
/** How far a letter comes out of its card at most. */
const OUT = 330;

export const poseOfArm = (arm: Arm, { up, lean }: { up: number; lean: number }, aside: number = 0): Pose => ({
  around: ELBOWS[arm],
  angle: lean * LEAN,
  shift: [aside, -up * UP],
});

const turn = ([x, y]: Point, angle: number): Point => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
];

export const move = ([x, y]: Point, { around, angle, shift }: Pose): Point => {
  const [right, down] = turn([x - around[0], y - around[1]], angle);
  return [around[0] + right + shift[0], around[1] + down + shift[1]];
};

/** The strip hangs on both arms, so it goes up and tilts with them. */
export const poseOfStrip = (stick: Pose, beater: Pose): Pose => {
  const middle = ([a, b]: Point[]): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const slope = ([a, b]: Point[]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const held = [move(HELD[0], stick), move(HELD[1], beater)];
  const [from, to] = [middle(HELD), middle(held)];
  return { around: from, angle: slope(held) - slope(HELD), shift: [to[0] - from[0], to[1] - from[1]] };
};

/** A letter lies on the strip and slides out of its card the way it slants. */
export const poseOfLetter = (strip: Pose, out: number): Pose => {
  const [right, down] = turn([SLANT[0] * out * OUT, SLANT[1] * out * OUT], strip.angle);
  return { ...strip, shift: [strip.shift[0] + right, strip.shift[1] + down] };
};
