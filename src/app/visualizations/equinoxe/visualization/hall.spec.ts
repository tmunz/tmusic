import { FIGURE_OFFSET, FIGURE_SLOTS, figureRises, ROWS, rowLevels } from './hall';
import { typicalLevel } from '../../../sampleProvider/loudness';

const BANDS = 32;
const SAMPLES = 120;
const flat = (level: number) => new Float32Array(BANDS).fill(level);
const rise = (rises: Float32Array, row: number, k: number) => rises[row * FIGURE_SLOTS + k + FIGURE_OFFSET];
/** Every band of every row as loud as in normal music, and `above` louder. */
const typical = (above = 0) =>
  Float32Array.from({ length: ROWS.length * BANDS }, (_, i) => typicalLevel(((i % BANDS) + 0.5) / BANDS) + above);

describe('rowLevels', () => {
  it('gives every row the level of music that goes on as it was', () => {
    const levels = rowLevels(
      Array.from({ length: SAMPLES }, () => flat(0.4)),
      0.3
    );

    expect(levels).toHaveLength(ROWS.length * BANDS);
    levels.forEach(level => expect(level).toBeCloseTo(0.4, 5));
  });

  it('hears what has just started in the front row first and passes it back', () => {
    const history = Array.from({ length: SAMPLES }, (_, i) => flat(i < 10 ? 0.6 : 0.2));
    const levels = rowLevels(history, 1);
    const front = levels[0];
    const back = levels[(ROWS.length - 1) * BANDS];

    expect(front).toBeGreaterThan(0.5);
    expect(back).toBeCloseTo(0.2, 5);
  });

  it('moves on without a jump when a sample arrives', () => {
    // just before a sample arrives (shown 1), and right after (shown 0): the new sample in front, the oldest gone
    const history = Array.from({ length: SAMPLES + 1 }, (_, i) => flat(Math.sin(i / 3) * 0.2 + 0.4));
    const before = rowLevels(history.slice(1), 1);
    const after = rowLevels(history.slice(0, SAMPLES), 0);

    before.forEach((level, i) => expect(after[i]).toBeCloseTo(level, 5));
  });

  it('stays silent without a history', () => {
    expect(rowLevels([], 0.5).every(level => level === 0)).toBe(true);
  });
});

describe('figureRises', () => {
  it('leaves the audience seated in silence and while the music is as loud as normal music', () => {
    expect(figureRises(new Float32Array(ROWS.length * BANDS), 0.01, 0.06).every(value => value === 0)).toBe(true);
    expect(figureRises(typical(), 0.01, 0.06).every(value => value === 0)).toBe(true);
  });

  it('lets the figures above loud bands stand up, the bass on the left', () => {
    // the lowest quarter of the bands louder in the front row
    const levels = typical();
    for (let band = 0; band < BANDS / 4; band++) levels[band] += 0.1;
    const rises = figureRises(levels, 0.01, 0.06);
    const [first, last] = ROWS[0].figures;

    expect(rise(rises, 0, 0)).toBe(1);
    expect(rise(rises, 0, last)).toBe(0);
    expect(rise(rises, 0, first)).toBe(1);
    for (let row = 1; row < ROWS.length; row++) {
      for (let k = ROWS[row].figures[0]; k <= ROWS[row].figures[1]; k++) expect(rise(rises, row, k)).toBe(0);
    }
  });

  it('eases from seated to standing', () => {
    const rises = figureRises(typical(0.035), 0.01, 0.06);

    expect(rise(rises, 3, 2)).toBeCloseTo(0.5, 5);
  });

  it('lifts no one further when the music has just started than once it has been going on', () => {
    // half a second of loud music after silence, and the same music all through the history
    const loud = Float32Array.from({ length: BANDS }, (_, band) => typicalLevel((band + 0.5) / BANDS) + 0.05);
    const start = figureRises(
      rowLevels(
        Array.from({ length: SAMPLES }, (_, i) => (i < 30 ? loud : flat(0))),
        0.5
      ),
      0.01,
      0.06
    );
    const later = figureRises(
      rowLevels(
        Array.from({ length: SAMPLES }, () => loud),
        0.5
      ),
      0.01,
      0.06
    );

    expect(rise(later, 0, 0)).toBeGreaterThan(0.5);
    expect(rise(start, 0, 0)).toBeCloseTo(rise(later, 0, 0), 2);
    start.forEach((value, i) => expect(value).toBeLessThanOrEqual(later[i] + 1e-6));
  });
});
