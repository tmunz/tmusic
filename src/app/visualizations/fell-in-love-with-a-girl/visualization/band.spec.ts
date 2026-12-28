import { Band, PITCHES } from './band';
import { build, Color, ROW } from './bricks';
import { players, REST, STAGE } from './players';
import { buildWall } from './wall';

const BANDS = 512;

const play = (band: Band, length: number, { kick = false, level = 0.45 } = {}) => {
  for (let i = 0; i < length; i++) {
    const sample = new Float32Array(BANDS).fill(level);
    if (kick && i % 40 >= 30 && i % 40 < 36) sample.fill(level + 0.25, 1, 5);
    band.hear(sample, 6, 30);
  }
};

describe('Band', () => {
  it('builds a new picture at once for a hit, otherwise one per column', () => {
    const band = new Band();
    play(band, 30);
    const before = band.picture;
    expect(before).toBe(5);
    play(band, 40, { kick: true });
    expect(band.pose.turn).toBeCloseTo(1 / 12);
    expect(band.columns).toHaveLength(12);
  });

  it('stands still in silence', () => {
    const band = new Band();
    play(band, 120, { level: 0 });
    expect({ ...band.pose, strum: 0, fret: 0 }).toEqual({ ...REST, strum: 0, fret: 0 });
    expect(band.columns.every(column => column.every(depth => depth === 0))).toBe(true);
  });

  it('comes back to rest step by step', () => {
    const band = new Band();
    play(band, 200, { kick: true });
    expect(band.columns.some(column => column.some(depth => depth > 0))).toBe(true);
    let steps = 0;
    while (band.rest() && steps < 50) steps++;
    expect(steps).toBeLessThan(10);
    expect(band.pose).toBe(REST);
    expect(band.rest()).toBe(false);
  });
});

describe('Bricks', () => {
  it('fills every place of a shape once, with bricks of a colour that covers it', () => {
    players(REST).forEach(layer => {
      const taken = new Set<string>();
      build(layer, STAGE.left, STAGE.right, STAGE.rows).forEach(({ x, y, width, color, studs }) => {
        expect(width).toBeLessThanOrEqual(4);
        expect(studs).toHaveLength(width);
        for (let i = 0; i < width; i++) {
          expect(taken.has(`${x + i} ${y}`)).toBe(false);
          taken.add(`${x + i} ${y}`);
          const upmost = (u: number, v: number) =>
            [...layer.shapes].reverse().find(([, shape]) => shape(x + i + u, (y + v) * ROW))?.[0];
          const covering = [0.125, 0.375, 0.625, 0.875].flatMap(u =>
            [0.125, 0.375, 0.625, 0.875].map(v => upmost(u, v))
          );
          expect(covering).toContain(color);
        }
      });
      expect(taken.size).toBeGreaterThan(0);
    });
  });

  it('builds a flat blue wall when nothing sounds, and stripes along what is pushed out', () => {
    const flat = buildWall(() => 0, -8, 8, 0, 3);
    expect(flat.reduce((sum, { width }) => sum + width, 0)).toBe(48);
    expect(flat.every(({ color, studs }) => color === Color.BLUE && !studs.includes(true))).toBe(true);
    const pushed = buildWall((column, row) => (column === 0 && row === 1 ? 4 : 0), -8, 8, 0, 3);
    const out = pushed.filter(({ x, y, z }) => x === 0 && y === 1 && z >= 0).sort((a, b) => b.z - a.z);
    expect(out.map(({ color }) => color)).toEqual([Color.BLUE, Color.WHITE, Color.RED, Color.WHITE]);
    expect(out.every(({ studs }) => studs[0])).toBe(true);
  });

  it('knows a depth for every pitch', () => {
    const band = new Band();
    play(band, 10);
    expect(band.columns[0]).toHaveLength(PITCHES);
    expect(band.depth(29, 0, 30)).toBeLessThanOrEqual(band.columns[0][0]);
  });
});
