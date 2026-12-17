import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { convertWaterData } from './WaterDataConverter';

const SAMPLES = 192;
const BANDS = 4;

/** a provider whose bands differ only in loudness: band i has the level levels[i], wavering over time */
const providerWith = (levels: number[]) => {
  const provider = new SampleProvider(SAMPLES, 60, new Float32Array(levels.length));
  for (let n = 0; n < SAMPLES; n++) {
    provider.push(new Float32Array(levels.map((level, i) => level * (0.75 + 0.25 * Math.sin(n * (0.7 + i))))));
  }
  return provider;
};

const band = (data: Float32Array, bands: number, i: number) => data.filter((_, index) => index % bands === i);
const mean = (values: Float32Array) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('convertWaterData', () => {
  it('lays still water in the body colour while nothing sounds', () => {
    const data = convertWaterData(new SampleProvider(SAMPLES, 60, new Float32Array(BANDS)));

    expect(data).toHaveLength(SAMPLES * BANDS);
    data.forEach(tone => expect(tone).toBe(0.5));
  });

  it('spreads a loud and a much quieter band over the same tones, from dark to light', () => {
    const data = convertWaterData(providerWith([0.9, 0.35]));

    [0, 1].forEach(i => {
      const tones = band(data, 2, i);
      expect(Math.min(...tones)).toBeCloseTo(0, 2);
      expect(Math.max(...tones)).toBeCloseTo(1, 2);
      expect(mean(tones)).toBeCloseTo(0.5, 2);
      // as much of every tone: a quarter of the samples in each quarter
      [0.25, 0.5, 0.75].forEach(limit => {
        expect(tones.filter(tone => tone < limit).length / tones.length).toBeCloseTo(limit, 1);
      });
    });
  });

  it('lets a band swell less the quieter it is', () => {
    const data = convertWaterData(providerWith([0.9, 0.15, 0.04]));
    const range = (i: number) => Math.max(...band(data, 3, i)) - Math.min(...band(data, 3, i));

    expect(range(0)).toBeCloseTo(1, 2);
    expect(range(1)).toBeGreaterThan(0.1);
    expect(range(1)).toBeLessThan(0.9);
    expect(range(2)).toBe(0);
    expect(mean(band(data, 3, 1))).toBeCloseTo(0.5, 2);
  });

  it('gives equal samples one tone', () => {
    const provider = new SampleProvider(SAMPLES, 60, new Float32Array(1));
    for (let n = 0; n < SAMPLES / 2; n++) {
      provider.push(new Float32Array([0.8]));
    }
    const tones = convertWaterData(provider);

    // the older half of the samples is still silent: all of it shares one tone, below the sounding half
    const silent = tones.filter(tone => tone < 0.5);
    expect(silent.length).toBeGreaterThanOrEqual(SAMPLES / 2);
    expect(new Set(silent).size).toBe(1);
  });
});
