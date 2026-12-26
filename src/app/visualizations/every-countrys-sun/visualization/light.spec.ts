import { fadeEnds, pouring, smoothBands, smoothRows } from './light';

const BANDS = 32;
const SAMPLES = 240;
const flat = (level: number) => new Float32Array(BANDS).fill(level);

describe('fadeEnds', () => {
  const rows = (...values: number[]) => Float32Array.from(values.flatMap(value => [value, value + 0.1]));

  it('lets the newest row move from its neighbour to its own values', () => {
    expect(fadeEnds(rows(0.8, 0.2, 0.4), 2, 0)[0]).toBeCloseTo(0.2, 5);
    expect(fadeEnds(rows(0.8, 0.2, 0.4), 2, 1)[1]).toBeCloseTo(0.9, 5);
    expect(fadeEnds(rows(0.8, 0.2, 0.4), 2, 0.5)[0]).toBeCloseTo(0.5, 5);
  });

  it('lets the oldest row move from its own values to its neighbour', () => {
    expect(fadeEnds(rows(0.8, 0.2, 0.4), 2, 0)[4]).toBeCloseTo(0.4, 5);
    expect(fadeEnds(rows(0.8, 0.2, 0.4), 2, 1)[5]).toBeCloseTo(0.3, 5);
  });

  it('leaves the rows in between as they are', () => {
    expect(Array.from(fadeEnds(rows(0.8, 0.2, 0.4, 0.6), 2, 0.3).slice(2, 6))).toEqual(Array.from(rows(0.2, 0.4)));
  });
});

describe('smoothRows', () => {
  it('leaves music that goes on as it was', () => {
    smoothRows(new Float32Array(2 * SAMPLES).fill(0.4), 2, 3).forEach(value => expect(value).toBeCloseTo(0.4, 5));
  });

  it('turns a step into a swell', () => {
    const step = Float32Array.from({ length: SAMPLES }, (_, i) => (i < 100 ? 1 : 0));
    const smooth = smoothRows(step, 1, 3);

    expect(smooth[90]).toBeCloseTo(1, 3);
    expect(smooth[99]).toBeGreaterThan(0.5);
    expect(smooth[99]).toBeLessThan(0.7);
    expect(smooth[100]).toBeLessThan(0.5);
    expect(smooth[110]).toBeCloseTo(0, 3);
  });

  it('moves the faded history on by exactly one row when a sample arrives', () => {
    // just before a sample arrives (shown 1), and right after (shown 0): the new sample in front, the oldest gone
    const width = 3;
    const history = Float32Array.from({ length: (SAMPLES + 1) * width }, (_, i) => Math.sin(i / 5) * 0.4 + 0.5);
    const before = smoothRows(fadeEnds(history.slice(width), width, 1), width, 3);
    const after = smoothRows(fadeEnds(history.slice(0, SAMPLES * width), width, 0), width, 3);

    for (let i = 0; i < (SAMPLES - 1) * width; i++) expect(after[i + width]).toBeCloseTo(before[i], 5);
  });
});

describe('pouring', () => {
  it('gives the bands of each moment, newest first', () => {
    const frames = Array.from({ length: SAMPLES }, (_, i) => flat(i < 120 ? 0.6 : 0.2));
    const rows = pouring(frames, 1, 3);

    expect(rows).toHaveLength(SAMPLES * BANDS);
    expect(rows[10 * BANDS]).toBeCloseTo(0.6, 5);
    expect(rows[200 * BANDS + 5]).toBeCloseTo(0.2, 5);
  });

  it('stays empty without a history', () => {
    expect(pouring([], 0.5, 3)).toHaveLength(0);
  });
});

describe('smoothBands', () => {
  it('leaves an even spectrum as it is and rounds off a single loud band', () => {
    smoothBands(new Float32Array(BANDS).fill(0.4), BANDS, 1.2).forEach(value => expect(value).toBeCloseTo(0.4, 5));
    const one = new Float32Array(BANDS);
    one[10] = 1;
    const smooth = smoothBands(one, BANDS, 1.2);

    expect(smooth[10]).toBeLessThan(0.5);
    expect(smooth[11]).toBeGreaterThan(0);
    expect(smooth[11]).toBeCloseTo(smooth[9], 6);
    expect(smooth.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
  });
});
