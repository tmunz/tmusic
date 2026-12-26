import { ACCENT_LIFT, bandMean, faded, headAngle, HOWL_ANGLE, lift, LOUD, QUIET, REST_ANGLE, within } from './howl';

const frame = (...values: number[]) => Float32Array.from(values);
const mean = (f: ArrayLike<number>) => bandMean(f, [0, 1]);

describe('bandMean', () => {
  it('takes the mean of the bands between two shares of the frame', () => {
    const f = frame(1, 1, 0, 0, 0, 0, 2, 2);
    expect(bandMean(f, [0, 0.25])).toBe(1);
    expect(bandMean(f, [0.75, 1])).toBe(2);
    expect(bandMean(f, [0, 1])).toBe(0.75);
  });

  it('takes at least one band and is 0 without a frame', () => {
    expect(bandMean(frame(4, 8), [0, 0.1])).toBe(4);
    expect(bandMean(undefined, [0, 1])).toBe(0);
  });
});

describe('faded', () => {
  const history = [frame(1), frame(0.5), frame(0.5), frame(0.2), frame(0.2), frame(0.9)];

  it('does not jump when a sample arrives', () => {
    const before = faded(history, 1, 5, 2, mean);
    const after = faded([frame(0.7), ...history], 0, 5, 2, mean);
    expect(after).toBeCloseTo(before, 6);
  });

  it('lets a new sample fade in', () => {
    const quiet = [frame(0), frame(0), frame(0), frame(0)];
    const loud = [frame(1), ...quiet];
    expect(faded(loud, 0, 4, 2, mean)).toBe(0);
    expect(faded(loud, 0.5, 4, 2, mean)).toBeGreaterThan(0);
    expect(faded(loud, 1, 4, 2, mean)).toBeGreaterThan(faded(loud, 0.5, 4, 2, mean));
  });

  it('is 0 without frames', () => {
    expect(faded([], 0.5, 4, 2, mean)).toBe(0);
  });
});

describe('lift and headAngle', () => {
  it('rests in quiet and lifts its head with loud music', () => {
    expect(lift(QUIET, QUIET)).toBe(0);
    expect(lift(LOUD, LOUD)).toBeCloseTo(1 - ACCENT_LIFT);
    expect(headAngle(0)).toBe(REST_ANGLE);
    expect(headAngle(1)).toBeCloseTo(HOWL_ANGLE);
  });

  it('howls up on an accent, fully at loud music', () => {
    expect(lift(0.3, 0.35)).toBeGreaterThan(lift(0.3, 0.3));
    expect(lift(0.3, 0.25)).toBe(lift(0.3, 0.3));
    expect(lift(LOUD, LOUD + 1)).toBeCloseTo(1);
  });

  it('lifts further with more intensity', () => {
    expect(lift(LOUD, LOUD + 1, 1.5)).toBeCloseTo(1.5);
    expect(headAngle(1.5)).toBeLessThan(HOWL_ANGLE);
  });

  it('places a level within a range', () => {
    expect(within(0.1, [0.2, 0.4])).toBe(0);
    expect(within(0.3, [0.2, 0.4])).toBeCloseTo(0.5);
    expect(within(0.5, [0.2, 0.4])).toBe(1);
  });
});
