export enum Color {
  BLUE = '#0e63bd',
  RED = '#c8140f',
  WHITE = '#e9e6df',
  BLACK = '#17171a',
  YELLOW = '#f2b705',
  GREY = '#b8bcbe',
}

/** Height of a brick in studs. */
export const ROW = 1.2;

/** A brick by its left, lower, back corner: x and z in studs, y in rows. */
export interface Brick {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  color: Color;
  /** which of the studs on it are free, from left to right; none is left out */
  studs: boolean[];
}

/** Tells for a point (studs, both ways) whether it is part of a shape. */
export type Shape = (x: number, y: number) => boolean;

/** Shapes of the same depth; later ones hide earlier ones. */
export interface Layer {
  z: number;
  depth: number;
  shapes: [Color, Shape][];
}

export type Point = [x: number, y: number];

/** A limb of a thickness from joint to joint. */
export const limb =
  (thickness: number, ...joints: Point[]): Shape =>
  (x, y) =>
    joints.slice(1).some(([bx, by], i) => {
      const [ax, ay] = joints[i];
      const [dx, dy] = [bx - ax, by - ay];
      const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - ax - along * dx, y - ay - along * dy) < thickness / 2;
    });

export const ellipse =
  ([cx, cy]: Point, width: number, height: number): Shape =>
  (x, y) =>
    ((x - cx) / width) ** 2 + ((y - cy) / height) ** 2 < 0.25;

export const polygon =
  (...corners: Point[]): Shape =>
  (x, y) =>
    corners.reduce((inside, [ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % corners.length];
      return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
    }, false);

const LONGEST = 4;

/** Sub-samples per brick and direction, and how many of them a shape must cover to get the brick. */
const SAMPLES = 4;
const COVERED = 5;

/** Builds a layer out of bricks, no two joints above each other where the colour allows it. */
export const build = ({ z, depth, shapes }: Layer, left: number, right: number, rows: number): Brick[] => {
  const upmost = [...shapes].reverse();
  const colorAt = (x: number, row: number) => {
    const counts = new Map<Color, number>();
    for (let i = 0; i < SAMPLES; i++) {
      for (let j = 0; j < SAMPLES; j++) {
        const [px, py] = [x + (i + 0.5) / SAMPLES, (row + (j + 0.5) / SAMPLES) * ROW];
        const color = upmost.find(([, shape]) => shape(px, py))?.[0];
        if (color) counts.set(color, (counts.get(color) ?? 0) + 1);
      }
    }
    const covered = [...counts.values()].reduce((sum, count) => sum + count, 0);
    if (covered < COVERED) return undefined;
    return [...counts].reduce((most, next) => (next[1] > most[1] ? next : most))[0];
  };
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: right - left }, (_, i) => (row < rows ? colorAt(left + i, row) : undefined))
  );
  const bricks: Brick[] = [];
  for (let row = 0; row < rows; row++) {
    let brick: Brick | undefined;
    grid[row].forEach((color, i) => {
      const joint = (i + (row % 2) * 2) % LONGEST === 0;
      if (!color) {
        brick = undefined;
        return;
      }
      if (!brick || brick.color !== color || joint) {
        brick = { x: left + i, y: row, z, width: 0, depth, color, studs: [] };
        bricks.push(brick);
      }
      brick.width++;
      brick.studs.push(!grid[row + 1][i]);
    });
  }
  return bricks;
};
