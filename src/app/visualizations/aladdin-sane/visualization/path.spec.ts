import { AREA, createSides, createWays, STARTS, STEPS } from './path';

const sides = createSides();
const middle = (way: number) => {
  const at = Math.round(way * (STEPS - 1)) * 4;
  return [(sides[at] + sides[at + 2]) / 2, (sides[at + 1] + sides[at + 3]) / 2];
};

describe('path', () => {
  it('should lead down to the left, back up to the right and down again', () => {
    const [, , corner, tip] = STARTS.map(middle);
    const [start, end] = [middle(0), middle(1)];
    expect(corner[0]).toBeLessThan(start[0]);
    expect(corner[1]).toBeGreaterThan(start[1]);
    expect(tip[0]).toBeGreaterThan(corner[0]);
    expect(tip[1]).toBeLessThan(corner[1]);
    expect(end[0]).toBeLessThan(tip[0]);
    expect(end[1]).toBeGreaterThan(corner[1]);
  });

  it('should have no jumps', () => {
    for (let i = 4; i < sides.length; i++) expect(Math.abs(sides[i] - sides[i - 4])).toBeLessThan(6);
  });

  it('should know for the places of the bolt where on the way they are', () => {
    const ways = createWays();
    [0.1, 0.3, 0.45, 0.8].forEach(way => {
      const [x, y] = middle(way);
      const at = (Math.floor(y - AREA.y) * AREA.width + Math.floor(x - AREA.x)) * 4;
      expect(ways[at]).toBeCloseTo(way, 1);
      expect(ways[at + 1]).toBeCloseTo(0.5, 0);
      expect(STARTS[ways[at + 2] - 1]).toBeLessThanOrEqual(way);
    });
  });
});
