/** Where a piece lies on the cover, in pixels of a cover of 3000 x 3000. */
export interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type Point = [x: number, y: number];

export const COVER = 3000;
export const RED = '#cd162c';

/** The arms go on below the cover until they have left it at the sides. */
export const STICK: Place = { left: -811, top: 217, width: 1944, height: 4881 };
export const BEATER: Place = { left: 1794, top: 112, width: 1707, height: 4986 };
export const STRIP: Place = { left: 116, top: 997, width: 2799, height: 615 };

/** Where the strip is fixed to the stick and to the beater. */
export const HELD: [stick: Point, beater: Point] = [
  [871, 1336],
  [2093, 1271],
];
/** What the arms turn around. */
export const ELBOWS: [stick: Point, beater: Point] = [
  [-100, 4200],
  [3000, 4200],
];

/** The way the letters slide: as they slant. */
export const SLANT: Point = [0.129, -0.992];

/** The letters lie side by side in a picture of this size, `at` pixels from its left edge, at two thirds of the size. */
export const LETTER_PICTURE = { width: 1950, height: 236, scale: 2 / 3, top: 2 };
export const LETTERS: (Place & { at: number })[] = [
  { left: 252, top: 1199, width: 219, height: 327, at: 2 },
  { left: 413, top: 1189, width: 255, height: 330, at: 152 },
  { left: 610, top: 1180, width: 234, height: 330, at: 326 },
  { left: 871, top: 1167, width: 219, height: 327, at: 486 },
  { left: 1032, top: 1162, width: 159, height: 324, at: 636 },
  { left: 1133, top: 1151, width: 261, height: 330, at: 746 },
  { left: 1335, top: 1139, width: 306, height: 333, at: 924 },
  { left: 1692, top: 1117, width: 225, height: 345, at: 1132 },
  { left: 1857, top: 1111, width: 171, height: 342, at: 1286 },
  { left: 1967, top: 1100, width: 273, height: 348, at: 1404 },
  { left: 2180, top: 1090, width: 264, height: 345, at: 1590 },
  { left: 2382, top: 1080, width: 267, height: 345, at: 1770 },
];
