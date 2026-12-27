import { Kind } from './ride';

/** A piece cut out of the stills of the video: where it lies in the picture (pixels) and how high it is (metres). */
export interface Cutting {
  x: number;
  y: number;
  width: number;
  height: number;
  metres: number;
  /** Seen from the other side. */
  mirrored?: boolean;
}

/**
 * A part of a thing. Without a depth it is flat and faces the window. With one it is a body: its front stands along the
 * track, and slices of it are stacked up behind, which show the picture of its side at their edges.
 */
export interface Part extends Cutting {
  depth?: number;
  side?: Cutting;
  /** Where the slices have the outline of the front, from and to in parts of its height. Else they are upright. */
  outline?: [number, number];
  /** How much lower the roof is at the front and the back than in the middle. */
  arch?: number;
  /** Where the part stands within the thing. */
  along?: number;
  behind?: number;
  up?: number;
}

export const PICTURE = { width: 2048, height: 2296 };

const cut = (x: number, y: number, width: number, height: number, metres: number): Cutting => ({
  x,
  y,
  width,
  height,
  metres,
});

const ballTower = cut(947, 16, 175, 753, 12.6);
const chequeredTower: Part = { ...cut(1154, 16, 88, 620, 15.5), side: cut(1274, 16, 176, 620, 15.5), depth: 4.4 };
const house: Part = {
  ...cut(1549, 16, 232, 418, 9.6),
  side: cut(16, 1272, 410, 418, 9.6),
  depth: 9.4,
  outline: [0.85, 1],
};
/** A shorter one, for which there is room in front of the carriages. */
const lodge: Part = { ...house, side: cut(16, 1272, 262, 418, 9.6), depth: 6 };
const tank: Part = { ...cut(1443, 1272, 166, 223, 6.2), side: cut(1641, 1272, 360, 223, 6.2), depth: 9.5 };
const annex: Part = { ...cut(1719, 1970, 130, 104, 2.9), side: cut(16, 2176, 288, 104, 2.9), depth: 8 };
const hall: Part = { ...cut(1148, 1722, 259, 187, 5.2), side: cut(720, 1722, 396, 187, 5.2), depth: 10.5 };
const block: Part = { ...cut(1439, 1722, 158, 176, 4.9), side: cut(1629, 1722, 396, 176, 4.9), depth: 10.5 };
const head: Part = {
  ...cut(997, 1970, 158, 140, 3.9),
  side: cut(1187, 1970, 317, 140, 3.9),
  depth: 8.8,
  outline: [0, 0.12],
};
const post = cut(389, 16, 120, 900, 6.4);
const box: Part = {
  ...cut(790, 1272, 122, 252, 1.55),
  side: cut(944, 1272, 163, 252, 1.55),
  depth: 1,
  outline: [0.9, 1],
};
const pole = cut(177, 16, 180, 1205, 9.4);
const ladder: Part = { ...cut(16, 16, 97, 1224, 8.3), side: cut(113, 16, 32, 1224, 8.3), depth: 0.45 };
const tall = cut(541, 16, 61, 866, 1);
const slim = cut(634, 16, 66, 866, 1);
const red = cut(844, 16, 71, 866, 1);
const stout = cut(732, 16, 80, 866, 1);
const carriageEnd = cut(16, 1970, 152, 174, 3.95);
const seats: Part = { ...cut(652, 2176, 100, 30, 0.68), up: 1.52, behind: 0.8, depth: 0 };
/** What is seen through the windows of a carriage: its other wall. */
const wall = { up: 1.52, behind: 2.7, depth: 0 };
const vestibule: Part = { ...cut(468, 2176, 152, 62, 1.41), ...wall };

/**
 * The parts of each thing, from far to near, for every model of its kind. A carriage is its first model, windows as long
 * as it goes on, and its last model.
 */
export const CUTTINGS: Record<Kind, Part[][]> = {
  [Kind.TOWER]: [[ballTower], [chequeredTower], [lodge]],
  [Kind.MAST]: [[pole], [ladder], [{ ...pole, mirrored: true }]],
  [Kind.POST]: [[post], [box], [{ ...post, mirrored: true }]],
  [Kind.CARRIAGE]: [
    [vestibule, { ...carriageEnd, depth: 0 }],
    ...[0, 1, 2, 3, 4, 5].map(i => [
      { ...cut(336, 2176, 100, 62, 1.41), ...wall },
      seats,
      { ...cut(168 + i * 100, 1970, 100, 174, 3.95), depth: 0 },
    ]),
    [vestibule, { ...carriageEnd, mirrored: true, side: cut(840, 1970, 125, 174, 3.95), depth: 2.85, arch: 0.65 }],
  ],
  [Kind.WORKS]: [
    [
      { ...annex, along: 0.6, behind: 1.5 },
      // its head juts out over the block
      { ...head, along: 5.6, up: 4.9, behind: -1.8 },
      { ...block, along: 5.6 },
    ],
    [{ ...hall, along: 1.5 }],
    [
      cut(1482, 16, 35, 599, 15.3),
      { ...cut(268, 1722, 192, 212, 5.4), along: 1, up: 5.6, depth: 0 },
      { ...tank, along: 6.4 },
    ],
  ],
  [Kind.HOUSE]: [[tank], [house]],
  // mostly dark ones, like in the video
  [Kind.CHIMNEY]: [[tall], [slim], [stout], [tall], [slim], [red]],
  [Kind.PIER]: [
    [{ ...cut(16, 1722, 102, 216, 1), side: cut(150, 1722, 86, 216, 1), depth: 0.4 }],
    [{ ...cut(492, 1722, 88, 188, 1), side: cut(612, 1722, 76, 188, 1), depth: 0.4 }],
  ],
  [Kind.GATE]: [[{ ...cut(1536, 1970, 87, 111, 9), side: cut(1655, 1970, 32, 111, 9), depth: 2.4, outline: [0, 1] }]],
};

export const SMOKE = [cut(458, 1272, 300, 268, 1), cut(1139, 1272, 272, 232, 1)];
