import { loudness, typicalLevel } from './loudness';

describe('loudness', () => {
  it('is 0 in music as loud as normal, whatever the band', () => {
    const typical = Float32Array.from({ length: 16 }, (_, i) => typicalLevel((i + 0.5) / 16));
    loudness([typical, typical]).forEach(value => expect(Math.abs(value)).toBeLessThan(0.05));
  });

  it('keeps the order of the samples and says by how much each band is louder', () => {
    const quiet = new Float32Array(8);
    const loud = quiet.map((_, i) => (i === 3 ? 0.5 : 0));
    const result = loudness([loud, quiet]);
    expect(result).toHaveLength(16);
    expect(result[3] - result[8 + 3]).toBeCloseTo(0.5);
    expect(result[2]).toBeCloseTo(result[8 + 2]);
  });

  it('is empty without samples', () => expect(loudness([])).toHaveLength(0));
});
