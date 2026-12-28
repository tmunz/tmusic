import { Brick, Color } from './bricks';

/** How far the bricks of the wall are pushed out, in studs, by column and row. */
export type Relief = (column: number, row: number) => number;

const LONGEST = 4;
const STRIPES = [Color.RED, Color.WHITE];

/** The bricks of the wall that can be seen: blue ones in front, and stripes along the sides of what is pushed out. */
export const buildWall = (relief: Relief, left: number, right: number, bottom: number, top: number): Brick[] => {
  const bricks: Brick[] = [];
  for (let row = bottom; row < top; row++) {
    const open: (Brick | undefined)[] = [];
    for (let column = left; column < right; column++) {
      const depth = relief(column, row);
      const above = relief(column, row + 1);
      const hidden = Math.min(relief(column - 1, row), relief(column + 1, row), relief(column, row - 1), above, depth);
      const joint = (((column + (row % 2) * 2) % LONGEST) + LONGEST) % LONGEST === 0;
      for (let z = depth; z >= 0; z--) {
        const front = z === depth;
        if (!front && z < hidden) {
          open[z] = undefined;
          continue;
        }
        const color = front ? Color.BLUE : STRIPES[(depth - z) % 2];
        let brick = open[z];
        if (!brick || brick.color !== color || joint) {
          brick = { x: column, y: row, z: z - 1, width: 0, depth: 1, color, studs: [] };
          bricks.push(brick);
        }
        brick.width++;
        brick.studs.push(above < z);
        open[z] = brick;
      }
      open.length = depth + 1;
    }
  }
  return bricks;
};
