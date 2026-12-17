import { getLows, getMusicLevels, NO_MUSIC } from './musicLevels';

// a moment of music: the level of the lows, and the one of all the bands above them
const frame = (lows: number, rest: number = lows, bands: number = 32) =>
  Float32Array.from({ length: bands }, (_, band) => (band === 0 ? lows : rest));

describe('getMusicLevels', () => {
  it('finds no music where there are no samples', () => {
    expect(getMusicLevels([])).toEqual(NO_MUSIC);
    expect(getMusicLevels([new Float32Array(0)])).toEqual(NO_MUSIC);
  });

  it('takes as a beat what stands out from the lows of the moments before', () => {
    const steady = Array.from({ length: 60 }, () => frame(0.5));
    expect(getMusicLevels(steady).beat).toBe(0);

    // the drum hits: 10 decibels up for the two latest moments
    const hit = [frame(0.6), frame(0.6), ...steady];
    expect(getMusicLevels(hit).beat).toBeGreaterThan(0.9);
    expect(getMusicLevels(hit).lowsUsual).toBeCloseTo(0.503, 2);

    // half as much, half the beat; less than usual, none
    expect(getMusicLevels([frame(0.55), frame(0.55), ...steady]).beat).toBeCloseTo(0.5, 1);
    expect(getMusicLevels([frame(0.3), frame(0.3), ...steady]).beat).toBe(0);
  });

  it('does not take the highs for a beat', () => {
    const steady = Array.from({ length: 60 }, () => frame(0.5, 0.3));

    expect(getMusicLevels([frame(0.5, 0.9), frame(0.5, 0.9), ...steady]).beat).toBe(0);
  });

  it('knows the lows whatever the number of bands', () => {
    // 256 bands: the lowest eight are the lows
    const frameOf = (lows: number) => Float32Array.from({ length: 256 }, (_, band) => (band < 8 ? lows : 0.2));
    const steady = Array.from({ length: 30 }, () => frameOf(0.4));

    expect(getMusicLevels([frameOf(0.5), frameOf(0.5), ...steady]).beat).toBeGreaterThan(0.9);
    // a single band is all there is
    const single = [0.7, 0.7, 0.5, 0.5].map(level => Float32Array.of(level));
    expect(getMusicLevels(single).beat).toBeCloseTo(1);
  });

  it('does not lose the beat when the lowest band is empty, as it is with many bands', () => {
    // 128 bands, the lowest four are the lows; the analyzer has nothing for the very lowest
    const frameOf = (lows: number) =>
      Float32Array.from({ length: 128 }, (_, band) => (band === 0 ? 0 : band < 4 ? lows : 0.2));
    const steady = Array.from({ length: 30 }, () => frameOf(0.4));
    const hit = [frameOf(0.6), frameOf(0.6), ...steady];

    expect(getMusicLevels(hit).beat).toBeGreaterThan(0.9);
    // the lows of each moment, for what shows them one after the other
    expect(Array.from(getLows(hit).slice(0, 3))).toEqual([0.45, 0.45, 0.3].map(value => expect.closeTo(value, 5)));
    expect(getLows(hit)).toHaveLength(32);
    expect(getLows([])).toHaveLength(0);
  });

  it('tells how loud it is, from silence to all there is', () => {
    expect(getMusicLevels([frame(0)]).loudness).toBe(0);
    expect(getMusicLevels([frame(0.15)]).loudness).toBeCloseTo(0);
    expect(getMusicLevels([frame(0.375)]).loudness).toBeCloseTo(0.5);
    expect(getMusicLevels([frame(0.6)]).loudness).toBeCloseTo(1);
    expect(getMusicLevels([frame(0.9)]).loudness).toBe(1);
    // right now: the moments before do not count
    expect(getMusicLevels([frame(0.6), frame(0.6), frame(0), frame(0)]).loudness).toBeCloseTo(1);
  });

  it('has no beat with a single moment', () => {
    expect(getMusicLevels([frame(0.8)]).beat).toBe(0);
  });
});
