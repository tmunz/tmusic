/** Two upright magnets under the paper, on the middle line of the grave, each with one pole up: the bass moves the one at
 * the foot, everything above it the one at the head. All in pixels of the cover. */
export const CENTER = { x: 512, y: 515 };
/** Half the grave's width and height, with its rim. */
export const GRAVE = { x: 205, y: 390 };
/** How far from the middle of the grave a pole is at the quietest, and how far out the loudest sound drives it: it stays
 * under the grave, also when it swings a little too far. */
const REACH = { from: 90, to: 335 };
/** Which part of the spectrum moves each pole, and the side of the grave it is on. */
const PARTS = [
  { from: 0, to: 0.05, side: 1 },
  { from: 0.05, to: 1, side: -1 },
];
/** How strong a pole is when it is the farthest out; at the quietest its magnet is too far below the paper. If both were
 * always equally strong, the field would look nearly the same wherever they are. */
const STRONGEST = 1.6;
/** Smaller differences in level do not drive a pole all the way. */
const LEAST = 0.03;
/** The poles are heavy: how strongly they are pulled, and slowed down, per sample. */
const SPRING = 0.16;
const SLOW = 0.5;
/** The magnet at the pointer, compared with a pole. */
const POINTER = 0.5;
/** How soft the poles are, in pixels: they have a size. */
const SOFT = 45;

/** The samples, the newest first, and how many there have been so far. */
export interface Heard {
  samples: ArrayLike<number>[];
  received: number;
}

const levelOf = (sample: ArrayLike<number>, { from, to }: { from: number; to: number }) => {
  const first = Math.floor(from * sample.length);
  const end = Math.max(Math.round(to * sample.length), first + 1);
  let level = 0;
  for (let band = first; band < end; band++) level += sample[band];
  return level / (end - first);
};

/** Where the level of a sample lies between the quietest (0) and the loudest (1) before it: some music is loud all the
 * time. The older a level is, the less it counts; samples without any sound do not count. */
const placeOf = (levels: number[], age: number) => {
  const level = levels[age];
  let quietest = level;
  let loudest = level;
  for (let i = age + 1; i < levels.length; i++) {
    if (levels[i] <= 0) continue;
    const then = level + (levels[i] - level) * (1 - (i - age) / levels.length);
    quietest = Math.min(quietest, then);
    loudest = Math.max(loudest, then);
  }
  return (level - quietest) / Math.max(loudest - quietest, LEAST);
};

export class Magnet {
  /** A magnet held over the paper, with one pole down. */
  readonly pointer = { x: 0, y: 0, strength: 0 };
  /** The two poles under the paper are only there while music plays (1). */
  strength = 0;
  /** How far down the page the poles are: the one at the foot, the one at the head. */
  readonly poles = Float64Array.from(PARTS, ({ side }) => CENTER.y + side * REACH.from);
  /** How strong each pole is. */
  private readonly pulls = Float64Array.of(1, 1);
  /** Where they are by the newest sample, and by the one before. */
  private readonly moved = Float64Array.from(this.poles);
  private readonly before = Float64Array.from(this.poles);
  private readonly speed = new Float64Array(2);
  private received: number | undefined = undefined;

  /** `lag` is the part of the newest sample that has not been reached yet. */
  hear({ samples, received }: Heard, lag: number, intensity: number) {
    const passed = Math.min(received - (this.received ?? received), samples.length);
    if (passed > 0) {
      const levels = PARTS.map(part => samples.map(sample => levelOf(sample, part)));
      for (let age = passed - 1; age >= 0; age--) this.move(levels, age, intensity);
    }
    this.received = received;
    this.poles.forEach((_, i) => {
      this.poles[i] = this.moved[i] + (this.before[i] - this.moved[i]) * lag;
      const out = (Math.abs(this.poles[i] - CENTER.y) - REACH.from) / (REACH.to - REACH.from);
      this.pulls[i] = STRONGEST * Math.max(out, 0);
    });
  }

  /** Writes the field at a point into `out`. A field of 1 is about the one at the rim of the grave. */
  at(x: number, y: number, out: { x: number; y: number }) {
    const { poles, pulls, pointer, strength } = this;
    out.x = 0;
    out.y = 0;
    const add = (dx: number, dy: number, pole: number) => {
      const squared = dx * dx + dy * dy + SOFT * SOFT;
      const pull = (pole * 40000) / (squared * Math.sqrt(squared));
      out.x += dx * pull;
      out.y += dy * pull;
    };
    if (strength > 0) {
      add(x - CENTER.x, y - poles[0], strength * pulls[0]);
      add(x - CENTER.x, y - poles[1], -strength * pulls[1]);
    }
    if (pointer.strength > 0) add(x - pointer.x, y - pointer.y, pointer.strength * POINTER);
  }

  /** One more sample. */
  private move(levels: number[][], age: number, intensity: number) {
    const { moved, before, speed } = this;
    before.set(moved);
    PARTS.forEach(({ side }, pole) => {
      const driven = Math.min(Math.max(0.5 + (placeOf(levels[pole], age) - 0.5) * intensity, 0), 1);
      const goal = CENTER.y + side * (REACH.from + (REACH.to - REACH.from) * driven);
      speed[pole] += (goal - before[pole]) * SPRING - speed[pole] * SLOW;
      moved[pole] = before[pole] + speed[pole];
    });
  }
}
