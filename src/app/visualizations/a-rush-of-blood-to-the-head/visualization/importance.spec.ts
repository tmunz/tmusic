import { typicalLevel } from '../../../sampleProvider/loudness';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Importance } from './importance';

const BANDS = 2;
const frame = (...louder: number[]) => Float32Array.from(louder, (by, band) => typicalLevel((band + 0.5) / BANDS) + by);
const LOUD = 0.2;
const QUIET = -0.2;

describe('importance', () => {
  it('compares each band with how loud it is in normal music', () => {
    const provider = new SampleProvider(1, 60, new Float32Array(BANDS));
    const importance = new Importance();
    provider.push(frame(LOUD, QUIET));
    importance.hear(provider, 0);
    expect(Array.from(importance.shown)).toEqual([1, 0]);
    provider.push(frame(QUIET, LOUD));
    importance.hear(provider, 0);
    expect(Array.from(importance.shown)).toEqual([0, 1]);
  });

  it('moves from one sample to the next', () => {
    const provider = new SampleProvider(4, 60, new Float32Array(BANDS));
    const importance = new Importance();
    const low = (lag: number) => {
      importance.hear(provider, lag);
      return importance.shown[0];
    };
    provider.push(frame(QUIET, QUIET));
    low(0);
    provider.push(frame(LOUD, QUIET));
    expect(low(1)).toBe(0);
    expect(low(0.25)).toBeCloseTo(0.75);
    expect(low(0)).toBe(1);
    provider.push(frame(QUIET, QUIET));
    expect(low(1)).toBe(1);
    expect(low(0)).toBeCloseTo(0.75);
  });

  it('forgets the last song when the input stops', () => {
    const provider = new SampleProvider(4, 60, new Float32Array(BANDS));
    const importance = new Importance();
    provider.push(frame(LOUD, LOUD));
    importance.hear(provider, 0);
    provider.push(undefined);
    importance.hear(provider, 0);
    provider.push(frame(QUIET, QUIET));
    importance.hear(provider, 1);
    expect(Array.from(importance.shown)).toEqual([0, 0]);
  });
});
