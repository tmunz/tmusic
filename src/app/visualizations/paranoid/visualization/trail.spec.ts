import { exposures } from './trail';

const BANDS = 32;
const SIZE = 192;
const history = (level: (n: number, band: number) => number) =>
  Array.from({ length: SIZE }, (_, n) => Float32Array.from({ length: BANDS }, (_, band) => level(n, band)));
const row = (lit: Float32Array, n: number) => lit.slice(n * BANDS, (n + 1) * BANDS);
const mean = (values: Float32Array) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('exposures', () => {
  it('is dark in silence', () => {
    expect(Math.max(...exposures(history(() => 0)))).toBe(0);
  });

  it('lights the blade once for a beat and leaves a haze after it', () => {
    // newest first: the beat came with sample 100, the sound stays
    const lit = exposures(history(n => (n <= 100 ? 0.6 : 0.4)));
    expect(mean(row(lit, 105))).toBeLessThan(0.3);
    expect(mean(row(lit, 100))).toBeGreaterThan(0.9);
    expect(mean(row(lit, 90))).toBeLessThan(0.5);
    expect(mean(row(lit, 90))).toBeGreaterThan(mean(row(lit, 40)));
  });

  it('lights the hilt more for a bass drum and the tip more for a cymbal', () => {
    const beat = (from: number, to: number) =>
      history((n, band) => (n <= 100 && band >= from && band < to ? 0.6 : 0.3));
    const drum = row(exposures(beat(0, 6)), 99);
    const cymbal = row(exposures(beat(24, 32)), 99);
    expect(drum[0]).toBeGreaterThan(drum[31]);
    expect(cymbal[31]).toBeGreaterThan(cymbal[0]);
  });

  it('keeps an exposure as it is while it moves on', () => {
    const level = (n: number, band: number) => 0.4 + 0.2 * Math.sin(n * 0.7 + band * 0.2);
    const before = exposures(history(level));
    const after = exposures(history((n, band) => level(n - 1, band)));
    row(before, 60).forEach((value, band) => expect(row(after, 61)[band]).toBeCloseTo(value, 4));
  });

  it('gets brighter with the intensity and keeps the beats without afterglow', () => {
    const samples = history(n => (n <= 100 ? 0.43 : 0.4));
    const at = (options: Parameters<typeof exposures>[1]) => mean(row(exposures(samples, options), 100));
    expect(at({ intensity: 2 })).toBeGreaterThan(at({ intensity: 1 }));
    expect(at({ afterglow: 0 })).toBeGreaterThan(0.2);
    expect(mean(row(exposures(samples, { afterglow: 0 }), 40))).toBeCloseTo(0);
  });

  it.each([0, 1, 3])('copes with a history of %i samples', size => {
    const lit = exposures(history(() => 0.5).slice(0, size));
    expect(lit).toHaveLength(size * BANDS);
    expect(lit.every(Number.isFinite)).toBe(true);
  });
});
