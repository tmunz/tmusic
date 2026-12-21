import { edgesOf, getDominance, getSound, isSilent, standsOut, weigh } from './hearing';

// A moment of music with 128 frequency bands, the lower tones are the first two of them: the level of the lower tones
// and of the tones above, and levels of single bands.
const frame = (lows: number, highs: number, levels: Record<number, number> = {}) =>
  Float32Array.from({ length: 128 }, (_, band) => levels[band] ?? (band < 2 ? lows : highs));
const steady = (count: number = 58) => Array.from({ length: count }, () => frame(0.5, 0.3));
const sound = { weight: expect.any(Number), pitch: expect.any(Number) };

describe('edgesOf', () => {
  it('gives the lower tones a region, and the tones above them regions of as many octaves each', () => {
    expect(edgesOf(128, 12)).toEqual([0, 2, 3, 4, 6, 9, 13, 19, 28, 41, 60, 88, 128]);
  });

  it('gives every region a band at least, as long as there are bands', () => {
    const few = edgesOf(32, 10);
    expect(few).toHaveLength(11);
    expect(few[0]).toBe(0);
    expect(few[10]).toBe(32);
    few.slice(1).forEach((edge, i) => expect(edge).toBeGreaterThan(few[i]));

    expect(Math.max(...edgesOf(4, 10))).toBe(4);
  });
});

describe('getDominance', () => {
  it('is the level of the loudest of the bands, and more for the higher ones: 3 decibels an octave', () => {
    const low = getDominance(frame(0.5, 0.3, { 7: 0.8 }), 5, 8);
    const high = getDominance(frame(0.5, 0.3, { 15: 0.8 }), 13, 19);

    expect(high - low).toBeCloseTo(0.03 * Math.log2(15.5 / 7.5), 5);
    expect(low).toBeGreaterThan(0.8);
    expect(getDominance(frame(0.5, 0.3, { 7: 0.8 }), 8, 13)).toBeLessThan(0.5);
  });

  it('is none without sound, and without bands', () => {
    expect(getDominance(frame(0, 0), 0, 128)).toBe(0);
    expect(getDominance(frame(0.5, 0.3), 5, 5)).toBe(0);
  });
});

describe('getSound', () => {
  const soundIn = (from: number, to: number, levels: Record<number, number>, minRise: number = 0.02) =>
    getSound([frame(0.5, 0.3, levels), frame(0.5, 0.3), ...steady()], 0, from, to, minRise);

  it('finds none in music that goes on as it was, and none without music', () => {
    expect(getSound(steady(60), 0, 0, 128, 0.02)).toBeUndefined();
    expect(getSound([], 0, 0, 128, 0.02)).toBeUndefined();
    expect(getSound([frame(0.9, 0.9)], 0, 0, 128, 0.02)).toBeUndefined();
  });

  it('finds what sets in among its bands, and nothing of what sets in elsewhere', () => {
    expect(soundIn(5, 8, { 6: 0.6 })).toEqual(sound);
    expect(soundIn(8, 13, { 6: 0.6 })).toBeUndefined();
    expect(soundIn(0, 2, { 0: 0.7, 1: 0.7 })?.weight).toBeCloseTo(0.3, 5);
    expect(soundIn(5, 5, { 6: 0.6 })).toBeUndefined();
  });

  it('finds it some moments later as well', () => {
    const frames = [frame(0.7, 0.3), frame(0.7, 0.3), frame(0.7, 0.3), frame(0.5, 0.3), ...steady()];

    expect(getSound(frames, 0, 0, 2, 0.02)).toBeUndefined();
    expect(getSound(frames, 2, 0, 2, 0.02)).toEqual(sound);
    expect(getSound(frames, frames.length, 0, 2, 0.02)).toBeUndefined();
  });

  it('takes no notice of levels that fall, and of a rise that is too small', () => {
    expect(getSound([frame(0.3, 0.1), frame(0.5, 0.3), ...steady()], 0, 0, 128, 0.02)).toBeUndefined();
    expect(soundIn(5, 8, { 6: 0.4 })).toBeUndefined();
    expect(soundIn(5, 8, { 6: 0.6 }, 0.1)).toBeUndefined();
  });

  it('tells how high a sound is among its bands, an octave as far as any other', () => {
    expect(soundIn(2, 128, { 2: 0.9 })?.pitch).toBeCloseTo(0, 5);
    expect(soundIn(2, 128, { 16: 0.9, 17: 0.9, 18: 0.9 })?.pitch).toBeCloseTo(0.5, 1);
    expect(soundIn(8, 13, { 12: 0.9 })?.pitch).toBeCloseTo(1, 5);
    expect(soundIn(2, 3, { 2: 0.9 })?.pitch).toBeUndefined();
  });

  it('hears a beat however fast it comes again', () => {
    const beat = Array.from({ length: 60 }, (_, i) => (i % 8 < 2 ? frame(0.75, 0.3) : frame(0.55, 0.3)));

    expect(getSound(beat, 0, 0, 2, 0.02)).toEqual(sound);
    expect(getSound(beat, 5, 0, 2, 0.02)).toBeUndefined();
  });

  it('expects more of a rise in music that rises all the time', () => {
    // louder and louder, a decibel with every moment
    const swelling = (now: number) => [
      frame(now, 0.3),
      ...Array.from({ length: 59 }, (_, i) => frame(0.7 - 0.01 * (i + 1), 0.3)),
    ];

    expect(getSound(swelling(0.75), 0, 0, 2, 0.02)).toBeUndefined();
    expect(getSound(swelling(0.9), 0, 0, 2, 0.02)).toEqual(sound);
    expect(getSound([frame(0.57, 0.3), ...steady(59)], 0, 0, 2, 0.02)).toEqual(sound);
  });
});

describe('what is heard', () => {
  it('does not depend on how many samples there are: only the latest second counts', () => {
    // a beat every 8 moments, but long ago
    const before = Array.from({ length: 400 }, (_, i) => (i % 8 < 2 ? frame(0.9, 0.3) : frame(0.5, 0.3)));
    const frames = [frame(0.57, 0.3), ...steady(70), ...before];

    expect(getSound(frames, 0, 0, 2, 0.02)).toEqual(sound);
    expect(isSilent([...Array.from({ length: 60 }, () => frame(0, 0)), ...before])).toBe(true);
    expect(isSilent([...Array.from({ length: 59 }, () => frame(0, 0)), ...before])).toBe(false);
  });
});

describe('standsOut', () => {
  it('lets a sound follow at once only if it is far heavier than the one before', () => {
    expect(standsOut(0.6, 0.6, 0.12)).toBe(false);
    expect(standsOut(1.2, 0.6, 0.12)).toBe(true);
    expect(standsOut(1.1, 0.6, 0)).toBe(false);
  });

  it('lets lighter sounds follow the longer ago the one before was', () => {
    expect(standsOut(0.6, 0.6, 0.2)).toBe(false);
    expect(standsOut(0.6, 0.6, 0.3)).toBe(true);
    expect(standsOut(0.2, 0.6, 1)).toBe(true);
    expect(standsOut(0.1, 0, 0)).toBe(true);
  });
});

describe('weigh', () => {
  it('tells the lighter, the middle and the heaviest ones of the latest sounds apart', () => {
    const latest = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7];

    expect(weigh(0.1, [...latest])).toBe(0);
    expect(weigh(0.45, [...latest])).toBe(1);
    expect(weigh(0.9, [...latest])).toBe(2);
    expect(weigh(0.5, [])).toBe(1);
  });

  it('remembers the latest sounds only', () => {
    const latest: number[] = [];
    for (let i = 0; i < 30; i++) {
      weigh(0.8, latest);
    }
    expect(latest).toHaveLength(12);
    expect(weigh(0.5, latest)).toBe(0);
  });
});

describe('isSilent', () => {
  it('takes a single band at a single moment as sound', () => {
    const silence = Array.from({ length: 60 }, () => frame(0, 0));

    expect(isSilent(silence)).toBe(true);
    expect(isSilent([])).toBe(true);
    expect(isSilent([...silence.slice(1), frame(0, 0, { 7: 0.2 })])).toBe(false);
  });
});
