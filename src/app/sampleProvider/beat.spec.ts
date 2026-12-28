import { getBeat, getLows } from './beat';

const frame = (bands: number, lows: number) =>
  Float32Array.from({ length: bands }, (_, band) => (band < Math.max(1, bands / 32) ? lows : 0.2));
const beatOf = (frames: Float32Array[]) => getBeat(getLows(frames));

describe('getBeat', () => {
  it('should be what the lows stand out by from the moments before, whatever the number of bands', () => {
    [1, 32, 128, 256].forEach(bands => {
      const steady = Array.from({ length: 60 }, () => frame(bands, 0.4));
      const after = (lows: number) => beatOf([frame(bands, lows), frame(bands, lows), ...steady]);

      expect(beatOf(steady)).toBe(0);
      expect(after(0.5)).toBeGreaterThan(0.9);
      expect(after(0.45)).toBeCloseTo(0.5, 1);
      expect(after(0.3)).toBe(0);
    });
  });

  it('should not lose the beat when the lowest band is empty, as it is with many bands', () => {
    const frameOf = (lows: number) => frame(128, lows).fill(0, 0, 1);
    const hit = [frameOf(0.6), frameOf(0.6), ...Array.from({ length: 30 }, () => frameOf(0.4))];

    expect(beatOf(hit)).toBeGreaterThan(0.9);
    expect(Array.from(getLows(hit).slice(0, 3))).toEqual([0.45, 0.45, 0.3].map(value => expect.closeTo(value, 5)));
    expect(getLows(hit)).toHaveLength(32);
  });

  it('should find none where there are no samples', () => {
    expect(getLows([])).toHaveLength(0);
    expect(beatOf([])).toBe(0);
    expect(beatOf([new Float32Array(0)])).toBe(0);
  });
});
