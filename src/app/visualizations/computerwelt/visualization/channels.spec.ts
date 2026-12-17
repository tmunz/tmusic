import { getChannels, SILENCE } from './channels';

// a moment of music with 32 bands: the levels of the lows, the low and the high mids, and the highs
const frame = (lows: number, lowMids: number, highMids: number, highs: number) =>
  Float32Array.from({ length: 32 }, (_, band) => (band < 1 ? lows : band < 4 ? lowMids : band < 12 ? highMids : highs));

describe('getChannels', () => {
  const steady = Array.from({ length: 40 }, () => frame(0.6, 0.5, 0.4, 0.2));

  it('is in the middle for music that goes on as it was, and for none', () => {
    expect(getChannels(steady)).toEqual({ levels: [0.5, 0.5, 0.5, 0.5].map(v => expect.closeTo(v, 5)), beat: 0 });
    expect(getChannels([])).toEqual(SILENCE);
    expect(getChannels([new Float32Array(0)])).toEqual(SILENCE);
  });

  it('tells each part of the spectrum on its own', () => {
    // the highs 10 decibels up, the low mids as far down
    const { levels, beat } = getChannels([frame(0.6, 0.4, 0.4, 0.3), frame(0.6, 0.4, 0.4, 0.3), ...steady]);

    expect(levels[0]).toBeCloseTo(0.5, 1);
    expect(levels[1]).toBeLessThan(0.1);
    expect(levels[2]).toBeCloseTo(0.5, 1);
    expect(levels[3]).toBeGreaterThan(0.9);
    expect(beat).toBe(0);
  });

  it('takes the lows that stand out as the beat', () => {
    const { levels, beat } = getChannels([frame(0.7, 0.5, 0.4, 0.2), frame(0.7, 0.5, 0.4, 0.2), ...steady]);

    expect(beat).toBeGreaterThan(0.9);
    expect(levels[0]).toBeGreaterThan(0.9);
  });

  it('gives every part at least a band, however few there are', () => {
    const frames = [
      Float32Array.of(0.8, 0.2),
      Float32Array.of(0.8, 0.2),
      Float32Array.of(0.4, 0.2),
      Float32Array.of(0.4, 0.2),
    ];

    const { levels } = getChannels(frames);
    expect(levels).toHaveLength(4);
    levels.forEach(level => expect(Number.isFinite(level)).toBe(true));
    expect(levels[0]).toBeGreaterThan(0.9);
  });
});
