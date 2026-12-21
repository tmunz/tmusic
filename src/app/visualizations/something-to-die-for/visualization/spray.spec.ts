import { SIZE } from './pieces';
import { getDrops } from './spray';

const NOZZLE = [0.485 * SIZE, 0.21 * SIZE];

// a moment of music with 128 frequency bands, the lower tones are the first two of them
const frame = (lows: number, highs: number, levels: Record<number, number> = {}) =>
  Float32Array.from({ length: 128 }, (_, band) => levels[band] ?? (band < 2 ? lows : highs));
const steady = (count: number) => Array.from({ length: count }, () => frame(0.5, 0.3));
// louder than usual, with three tones that stand out
const loud = () => frame(0.7, 0.45, { 10: 0.9, 40: 0.8, 90: 0.7 });
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const fromNozzle = ({ x, y }: { x: number; y: number }) => Math.hypot(x - NOZZLE[0], y - NOZZLE[1]);

describe('getDrops', () => {
  it('sprays nothing without music, and with music that goes on as it was', () => {
    expect(getDrops([])).toEqual([]);
    expect(getDrops([frame(0.9, 0.9)])).toEqual([]);
    expect(getDrops(Array.from({ length: 128 }, () => frame(0, 0)))).toEqual([]);
    expect(getDrops(steady(128))).toEqual([]);
  });

  it('throws a drop for each tone that stands out in a moment that is louder than usual', () => {
    const drops = getDrops([loud(), ...steady(127)], 1, seeded(1));

    expect(drops).toHaveLength(3);
    // they begin where the spray comes from
    drops.forEach(drop => {
      expect(fromNozzle(drop)).toBeCloseTo(0, 5);
      expect(drop.wide).toBeGreaterThan(1);
      expect(drop.wide).toBeLessThanOrEqual(7);
      expect(drop.long).toBeGreaterThanOrEqual(drop.wide);
    });
  });

  it('lets the drops fly as their moment gets older: fast at first, each its own way, and smaller at the end', () => {
    const moment = loud();
    const at = (age: number) => getDrops([...steady(age), moment, ...steady(127 - age)], 1, seeded(2));
    const [thrown, early, late, last] = [at(0), at(16), at(100), at(127)];

    expect(early).toHaveLength(thrown.length);
    early.forEach((drop, i) => {
      expect(drop.turn).toBe(thrown[i].turn);
      expect(fromNozzle(drop)).toBeGreaterThan(0);
      expect(fromNozzle(drop)).toBeLessThanOrEqual(0.75 * SIZE);
      // a third of the way in an eighth of the time
      expect(fromNozzle(drop) / fromNozzle(late[i])).toBeGreaterThan(0.3);
      expect(fromNozzle(late[i])).toBeGreaterThan(fromNozzle(drop));
      expect(drop.wide).toBe(thrown[i].wide);
      expect(late[i].wide).toBeLessThan(drop.wide);
      expect(last[i].wide).toBe(0);
    });
  });

  it('sprays further with more intensity, and nothing more than once', () => {
    const frames = [...steady(40), loud(), ...steady(87)];
    const drops = getDrops(frames, 1, seeded(3));

    expect(getDrops(frames, 1, seeded(4))).toEqual(drops);
    getDrops(frames, 2).forEach((drop, i) => expect(fromNozzle(drop)).toBeCloseTo(2 * fromNozzle(drops[i]), 5));
  });

  it('throws no more than sixteen drops a moment', () => {
    const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [2 * i + 4, 0.9]));

    expect(getDrops([frame(0.7, 0.45, many), ...steady(127)], 1, seeded(5))).toHaveLength(16);
  });
});
