import { bandMean, faded, held, HELD_RANGE, HOWL, lift, onset, pose, REST, swing, within } from './howl';

const BANDS = 160;
const frame = (...values: number[]) => Float32Array.from(values);
const mean = (f: ArrayLike<number>) => bandMean(f, [0, 1]);
/** a frame of the level `floor`, with other levels in some of the bands */
const spectrum = (floor: number, levels: Record<number, number> = {}) => {
  const f = new Float32Array(BANDS).fill(floor);
  Object.entries(levels).forEach(([band, level]) => (f[+band] = level));
  return f;
};
const repeat = (count: number, of: (index: number) => Float32Array) => Array.from({ length: count }, (_, i) => of(i));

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

  it('is 0 without frames', () => {
    expect(faded([], 0.5, 4, 2, mean)).toBe(0);
  });
});

describe('swing', () => {
  const kick = spectrum(0.3, { 0: 0.7, 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.7 });
  const quiet = spectrum(0.3);
  /** the beat started `ago` samples before the newest one and holds on */
  const beat = (ago: number) => repeat(64, k => (k <= ago ? kick : quiet));

  it('hears where a beat sets in, not that it holds on', () => {
    expect(onset(beat(0), 0)).toBeGreaterThan(0.3);
    expect(onset(beat(5), 0)).toBe(0);
  });

  it('swings the tail up fast after a beat and lets it down again', () => {
    expect(swing(beat(0), 0)).toBe(0);
    expect(swing(beat(4), 0)).toBeGreaterThan(0.9);
    expect(swing(beat(30), 0)).toBeLessThan(0.05);
  });

  it('does not jump when a sample arrives', () => {
    expect(swing(beat(6), 1)).toBeCloseTo(swing(beat(7), 0), 6);
  });

  it('lies still in silence and in an even sound', () => {
    expect(
      swing(
        repeat(64, () => spectrum(0)),
        0.5
      )
    ).toBe(0);
    expect(
      swing(
        repeat(64, () => kick),
        0.5
      )
    ).toBe(0);
  });
});

describe('held and lift', () => {
  /** a tone in a band that has lasted for the newest `length` samples */
  const tone = (band: number, length: number) =>
    repeat(64, k => (k < length ? spectrum(0.3, { [band - 1]: 0.5, [band]: 0.7, [band + 1]: 0.5 }) : spectrum(0.3)));

  it('counts a long high tone more than a short one', () => {
    expect(held(tone(20, 10), 0.5)).toBeGreaterThan(0);
    expect(held(tone(20, 40), 0.5)).toBeGreaterThan(2 * held(tone(20, 10), 0.5));
    expect(lift(tone(20, 10), 0.5)).toBeLessThan(0.1);
    expect(lift(tone(20, 54), 0.5)).toBeCloseTo(1);
  });

  it('counts a higher tone more', () => {
    expect(held(tone(20, 30), 0.5)).toBeGreaterThan(held(tone(9, 30), 0.5));
  });

  it('does not lift the head for low tones with their overtones, hiss or silence', () => {
    // a note of 250 Hz: an overtone in every fourth band
    const low = Float32Array.from({ length: BANDS }, (_, band) => (band % 4 === 3 ? 0.7 : 0.4));
    expect(
      lift(
        repeat(64, () => low),
        0.5
      )
    ).toBe(0);
    expect(lift(tone(3, 64), 0.5)).toBe(0);
    expect(
      lift(
        repeat(64, () => spectrum(0.6)),
        0.5
      )
    ).toBe(0);
    expect(
      lift(
        repeat(64, () => spectrum(0)),
        0.5
      )
    ).toBe(0);
  });

  it('follows a voice that wanders between two bands', () => {
    const vibrato = repeat(64, k => spectrum(0.3, { [k % 10 < 5 ? 20 : 21]: 0.7 }));
    expect(held(vibrato, 0.5)).toBeGreaterThan(HELD_RANGE[1]);
  });

  it('does not jump when a sample arrives', () => {
    const history = tone(20, 30);
    expect(held([spectrum(0.3), ...history].slice(0, 64), 0)).toBeCloseTo(held(history, 1), 6);
  });

  it('lifts further with more intensity', () => {
    expect(lift(tone(20, 54), 0.5, 1.1)).toBeCloseTo(1.1);
  });
});

describe('pose', () => {
  it('looks ahead at rest and howls at full lift', () => {
    expect(pose(0)).toEqual(REST);
    expect(pose(1).head).toBeCloseTo(HOWL.head);
    expect(pose(1).neck).toBeCloseTo(HOWL.neck);
  });

  it('places a level within a range', () => {
    expect(within(0.1, [0.2, 0.4])).toBe(0);
    expect(within(0.3, [0.2, 0.4])).toBeCloseTo(0.5);
    expect(within(0.5, [0.2, 0.4])).toBe(1);
  });
});
