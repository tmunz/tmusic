import { typicalLevel } from '../../../sampleProvider/loudness';

/** Two magnetic poles under the paper, on the middle line of the grave: the bass moves the one at the foot, everything
 * above it the one at the head. All in pixels of the cover. */
export const CENTER = { x: 512, y: 515 };
/** Half the grave's width and height, with its rim. */
export const GRAVE = { x: 205, y: 390 };
/** How far from the middle of the grave a pole is in silence, and how far out the loudest sound drives it: it stays under
 * the grave, also when it swings a little too far. */
const REACH = { from: 90, to: 335 };
/** Which part of the spectrum moves each pole, and the side of the grave it is on. */
const PARTS = [
  { from: 0, to: 0.1, side: 1 },
  { from: 0.1, to: 1, side: -1 },
];
/** How much louder than in normal music a sound has to be to move a pole, and to move it as far as it can. */
const LOUD = { from: -0.04, to: 0.08 };
/** The share of a pole's part of the spectrum that has to be so loud. */
const SHARE = 0.5;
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

export class Magnet {
  /** A magnet held over the paper, with one pole down. */
  readonly pointer = { x: 0, y: 0, strength: 0 };
  /** The two poles under the paper are only there while music plays (1). */
  strength = 0;
  /** How far down the page the poles are: the one at the foot, the one at the head. */
  readonly poles = Float64Array.from(PARTS, ({ side }) => CENTER.y + side * REACH.from);
  /** Where they are by the newest sample, and by the one before. */
  private readonly moved = Float64Array.from(this.poles);
  private readonly before = Float64Array.from(this.poles);
  private readonly speed = new Float64Array(2);
  private received: number | undefined = undefined;

  /** `lag` is the part of the newest sample that has not been reached yet. */
  hear({ samples, received }: Heard, lag: number, intensity: number) {
    const passed = Math.min(received - (this.received ?? received), samples.length);
    for (let i = passed - 1; i >= 0; i--) this.move(samples[i], intensity);
    this.received = received;
    this.poles.forEach((_, i) => {
      this.poles[i] = this.moved[i] + (this.before[i] - this.moved[i]) * lag;
    });
  }

  /** Writes the field at a point into `out`. A field of 1 is about the one at the rim of the grave. */
  at(x: number, y: number, out: { x: number; y: number }) {
    const { poles, pointer, strength } = this;
    out.x = 0;
    out.y = 0;
    const add = (dx: number, dy: number, pole: number) => {
      const squared = dx * dx + dy * dy + SOFT * SOFT;
      const pull = (pole * 40000) / (squared * Math.sqrt(squared));
      out.x += dx * pull;
      out.y += dy * pull;
    };
    if (strength > 0) {
      add(x - CENTER.x, y - poles[0], strength);
      add(x - CENTER.x, y - poles[1], -strength);
    }
    if (pointer.strength > 0) add(x - pointer.x, y - pointer.y, pointer.strength * POINTER);
  }

  /** One more sample. */
  private move(sample: ArrayLike<number>, intensity: number) {
    const { moved, before, speed } = this;
    const bands = sample.length;
    before.set(moved);
    PARTS.forEach(({ from, to, side }, pole) => {
      const first = Math.floor(from * bands);
      const end = Math.max(Math.round(to * bands), first + 1);
      let loud = 0;
      for (let band = first; band < end; band++) {
        const louder = sample[band] - typicalLevel((band + 0.5) / bands);
        const over = (louder - LOUD.from) / (LOUD.to - LOUD.from);
        loud += Math.min(Math.max(over, 0), 1) / (end - first);
      }
      const driven = Math.min((loud / SHARE) * intensity, 1);
      const goal = CENTER.y + side * (REACH.from + (REACH.to - REACH.from) * driven);
      speed[pole] += (goal - before[pole]) * SPRING - speed[pole] * SLOW;
      moved[pole] = before[pole] + speed[pole];
    });
  }
}
