import { getOnset, isSilent } from './onsets';

// a moment of music with 32 bands: the levels of the lower and of the upper half
const frame = (lows: number, highs: number) =>
  Float32Array.from({ length: 32 }, (_, band) => (band < 16 ? lows : highs));
// the same with the levels of the lows (a single band), the mids and the highs
const parts = (lows: number, mids: number, highs: number) =>
  Float32Array.from({ length: 32 }, (_, band) => (band < 1 ? lows : band < 8 ? mids : highs));

describe('getOnset', () => {
  const steady = Array.from({ length: 58 }, () => frame(0.5, 0.3));

  it('finds none in music that goes on as it was, and none without music', () => {
    expect(getOnset([frame(0.5, 0.3), frame(0.5, 0.3), ...steady])).toBeUndefined();
    expect(getOnset([])).toBeUndefined();
    expect(getOnset([new Float32Array(0), new Float32Array(0), new Float32Array(0)])).toBeUndefined();
  });

  it('finds the moment the levels rise', () => {
    const onset = getOnset([frame(0.6, 0.4), frame(0.5, 0.3), ...steady]);

    expect(onset?.strength).toBeGreaterThan(3);
  });

  it('finds it some moments later as well', () => {
    const frames = [frame(0.6, 0.4), frame(0.6, 0.4), frame(0.6, 0.4), frame(0.5, 0.3), ...steady];

    expect(getOnset(frames)).toBeUndefined();
    expect(getOnset(frames, 2)?.strength).toBeGreaterThan(3);
    expect(getOnset(frames, frames.length)).toBeUndefined();
  });

  it('takes no notice of levels that fall', () => {
    expect(getOnset([frame(0.3, 0.1), frame(0.5, 0.3), ...steady])).toBeUndefined();
  });

  it('tells the part of the spectrum the levels rise in', () => {
    const calm = Array.from({ length: 58 }, () => parts(0.5, 0.4, 0.3));
    const onsetOf = (lows: number, mids: number, highs: number) =>
      getOnset([parts(lows, mids, highs), parts(0.5, 0.4, 0.3), ...calm]);

    expect(onsetOf(0.7, 0.4, 0.3)?.part).toBe(0);
    expect(onsetOf(0.5, 0.6, 0.3)?.part).toBe(1);
    expect(onsetOf(0.5, 0.4, 0.5)?.part).toBe(2);
    expect(onsetOf(0.6, 0.4, 0.6)?.part).toBe(2);
  });

  it('tells where in that part they rise', () => {
    const calm = Array.from({ length: 58 }, () => parts(0.3, 0.2, 0.1));
    // a single band, loud enough to count among the many bands of the highs
    const pitchOf = (band: number) => {
      const now = parts(0.3, 0.2, 0.1);
      now[band] += 0.6;
      return getOnset([now, parts(0.3, 0.2, 0.1), ...calm]);
    };

    expect(pitchOf(0)).toMatchObject({ part: 0, pitch: undefined });
    expect(pitchOf(1)).toMatchObject({ part: 1, pitch: 0 });
    expect(pitchOf(7)).toMatchObject({ part: 1, pitch: 1 });
    expect(pitchOf(8)).toMatchObject({ part: 2, pitch: 0 });
    expect(pitchOf(31)).toMatchObject({ part: 2, pitch: 1 });
  });

  it('hears a bass drum, though it is a single band of many', () => {
    // twice a second, the latest one right now
    const beat = Array.from({ length: 60 }, (_, i) => (i % 30 < 2 ? parts(0.75, 0.4, 0.3) : parts(0.55, 0.4, 0.3)));

    expect(getOnset(beat)).toMatchObject({ part: 0 });
    expect(getOnset(beat, 5)).toBeUndefined();
  });

  it('expects more of a rise in music that rises all the time', () => {
    const lively = Array.from({ length: 58 }, (_, i) => (i % 8 < 2 ? frame(0.6, 0.4) : frame(0.5, 0.3)));

    expect(getOnset([frame(0.6, 0.4), frame(0.5, 0.3), ...lively])).toBeUndefined();
    expect(getOnset([frame(0.9, 0.7), frame(0.5, 0.3), ...lively])).toBeDefined();
  });
});

describe('isSilent', () => {
  it('takes a single band at a single moment as sound', () => {
    const silence = Array.from({ length: 60 }, () => frame(0, 0));
    const sound = frame(0, 0);
    sound[7] = 0.2;

    expect(isSilent(silence)).toBe(true);
    expect(isSilent([])).toBe(true);
    expect(isSilent([...silence.slice(1), sound])).toBe(false);
  });
});
