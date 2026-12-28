import { Brick, Color, ellipse, Layer, limb, Point, polygon, ROW, Shape } from './bricks';

/** How the two of them stand at a moment. Everything is 0 at rest. */
export interface Pose {
  /** how far the hands of the drummer are down on the snare drum and the cymbal, 0 to 1 */
  snare: number;
  cymbal: number;
  /** how far the bass drum has been turned by the beats, in parts of a turn */
  turn: number;
  /** how far the bass drum has been pushed out, 0 to 1 */
  kick: number;
  /** where the strumming hand is, from -1 (above the strings) to 1 (below) */
  strum: number;
  /** where the other hand is on the neck, 0 (high notes, near the body) to 1 */
  fret: number;
  /** how far they lean, -1 to 1 */
  drummerLean: number;
  guitaristLean: number;
  /** how far the guitarist's mouth is open, 0 to 1 */
  mouth: number;
}

export const REST: Pose = {
  snare: 0,
  cymbal: 0,
  turn: 0,
  kick: 0,
  strum: 0.4,
  fret: 0.6,
  drummerLean: 0,
  guitaristLean: 0,
  mouth: 0,
};

/** Where the two of them stand, in studs and rows: the frame of the video is about 26 studs wide. */
export const STAGE = { left: -13, right: 13, rows: 15 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = ([ax, ay]: Point, [bx, by]: Point, t: number): Point => [mix(ax, bx, t), mix(ay, by, t)];

/** A point by its stud and its row. */
const at = (x: number, row: number): Point => [x, row * ROW];
const box = (left: number, bottom: number, right: number, top: number) =>
  polygon(at(left, bottom), at(right, bottom), at(right, top), at(left, top));

/** Thickness of an arm: one stud. */
const ARM = 1.1;

/** Stripes that wind out of the middle, as on a peppermint. */
const swirl =
  ([cx, cy]: Point, size: number, turn: number): Shape =>
  (x, y) => {
    const [dx, dy] = [x - cx, y - cy];
    const distance = Math.hypot(dx, dy) / (size / 2);
    const angle = Math.atan2(dy, dx) / (2 * Math.PI) + turn + 0.2 * distance;
    return distance < 1 && (((angle * 3) % 1) + 1) % 1 < 0.5;
  };

const BASS = at(-8.1, 2.5);
const BASS_SIZE = 7.2;

const drummer = ({ snare, cymbal: struck, drummerLean }: Pose): Layer[] => {
  const lean = drummerLean * 0.7;
  // the stick goes up beside the head and comes down on the snare drum, the other hand on the hi-hat
  const stickHand = between(at(-7.5, 11.6), at(-5.6, 5.8), snare);
  const hiHatHand = between(at(-2.4, 8.4), at(-1.4, 6.6), struck);
  return [
    { z: 8, depth: 2, shapes: [[Color.BLACK, box(-6 + lean, 8, -5 + lean, 11)]] },
    {
      z: 10,
      depth: 2,
      shapes: [
        [Color.RED, box(-5, 4, -1, 10)],
        [Color.RED, box(-6, 0, -4, 4)],
        [Color.WHITE, box(-5 + lean, 10, -3 + lean, 11)],
        [Color.BLACK, box(-5 + lean, 11, -3 + lean, 12)],
      ],
    },
    {
      z: 12,
      depth: 1,
      shapes: [
        [Color.WHITE, limb(ARM, at(-5, 9), at(-7.4, 8.4), stickHand)],
        [Color.WHITE, limb(ARM, at(-1.6, 9.2), hiHatHand)],
      ],
    },
  ];
};

/** The drums, cymbals and their stands, in front of the two of them. */
const drums = ({ cymbal: struck, turn }: Pose): [Color, Shape][] => {
  const tilt = struck * 0.5;
  return [
    [Color.BLACK, box(-4, 0, 2, 5)],
    [Color.BLACK, limb(1, at(-11.5, 0), at(-11.6, 5), at(-10.4, 6.6))],
    [Color.BLACK, limb(1, at(0, 0), at(0, 9))],
    [Color.YELLOW, box(-12, 7, -8, 8)],
    [Color.YELLOW, limb(1.2, at(-2, 9.5 - tilt), at(2, 9.5 + tilt))],
    [Color.YELLOW, box(-1.6, 7, -0.5, 8)],
    [Color.YELLOW, box(0.5, 7, 2, 8)],
    [Color.WHITE, polygon(at(-5, 4), at(-2, 4), at(-2, 6), at(-4, 6), at(-4, 5), at(-5, 5))],
    [Color.WHITE, ellipse(BASS, 6.6, BASS_SIZE)],
    [Color.RED, swirl(BASS, BASS_SIZE - 1.4, turn)],
  ];
};

const guitarist = ({ strum, fret, guitaristLean, mouth }: Pose): Layer[] => {
  const lean = (row: number) => (guitaristLean * row) / 12;
  const g = (x: number, row: number) => at(x + lean(row), row);
  const pick = between(g(3, 7.4), g(4, 5.4), (strum + 1) / 2);
  const nut = g(11.4, 8.6);
  const hand = between(g(8.2, 6.9), nut, fret);
  return [
    {
      z: 8,
      depth: 2,
      shapes: [[Color.BLACK, polygon(g(4.6, 11), g(8.6, 11), g(8.6, 13), g(7.6, 14.3), g(5.6, 14.3), g(4.6, 13))]],
    },
    {
      z: 10,
      depth: 2,
      shapes: [
        [Color.RED, polygon(at(1.7, 0), at(7.6, 0), g(8.6, 6.5), g(8.6, 11), g(3.6, 11), g(3.6, 6.5), g(1.7, 6.5))],
        [Color.BLACK, box(4.5, 0, 5.5, 2)],
        [Color.WHITE, polygon(g(6, 9), g(7, 9), g(7, 10), g(7.6, 10), g(7.6, 13), g(5.6, 13), g(5.6, 10), g(6, 10))],
        [Color.BLACK, polygon(g(5.6, 13), g(7.6, 13), g(7.6, 14), g(5.6, 14))],
        [Color.RED, (x, y) => mouth > 0.4 && polygon(g(6.1, 10.1), g(7.1, 10.1), g(7.1, 10.9), g(6.1, 10.9))(x, y)],
      ],
    },
    {
      z: 12,
      depth: 1,
      shapes: [
        [Color.BLACK, ellipse(g(4.6, 4.8), 3.2, 2.2)],
        [Color.BLACK, limb(ARM, g(4.6, 5), nut)],
        [Color.BLACK, limb(1.3, nut, g(12.2, 9.2))],
      ],
    },
    {
      z: 13,
      depth: 1,
      shapes: [
        [Color.WHITE, limb(ARM, g(4.5, 10), g(2.2, 8.6), pick)],
        [Color.WHITE, limb(ARM, g(8.4, 10), g(11.8, 9.6), hand)],
      ],
    },
  ];
};

/** Built flat like a mosaic, walls of bricks two studs deep: her at the back, the drums, and him in front of all. */
const DRUMMER = { z: 10, depth: 2 };
const DRUMS = { z: 13, depth: 2 };
const GUITARIST = { z: 16, depth: 2 };

/** Each of them as one flat layer, where what stood further in front takes the place. */
const flat = (layers: Layer[]) => [...layers].sort((a, b) => a.z - b.z).flatMap(({ shapes }) => shapes);

export const players = (pose: Pose): Layer[] => [
  { ...DRUMMER, shapes: flat(drummer(pose)) },
  { ...DRUMS, shapes: drums(pose) },
  { ...GUITARIST, shapes: flat(guitarist(pose)) },
];

/** The grey baseplate they stand on, in bricks one row below the floor. */
export const baseplate = (left: number, right: number, depth: number): Brick[] =>
  Array.from({ length: Math.ceil((right - left) / 4) }, (_, i) => ({
    x: left + i * 4,
    y: -1,
    z: 0,
    width: 4,
    depth,
    color: Color.GREY,
    studs: [true, true, true, true],
  }));
