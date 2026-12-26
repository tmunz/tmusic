import { COPIES, DEPTH, END, paceOf, PERIOD, REPETITIONS, Source, Tunnel } from './tunnel';

const BANDS = 32;
const ROWS = 60;
const BINS = 128;
const PACE = paceOf(ROWS);

const frameOf = (value: (band: number) => number) => Float32Array.from({ length: BANDS }, (_, band) => value(band));
const loud = frameOf(() => 0.4);
const silent = frameOf(() => 0);

/** Feeds samples one at a time, as they arrive. */
const feed = (tunnel: Tunnel, samples: Float32Array[]) => samples.forEach(sample => tunnel.take(sample, ROWS));
const times = (count: number, frame: Float32Array) => Array.from({ length: count }, () => frame);

/** The depths of the copies that have come off. */
const copiesOf = (tunnel: Tunnel, shown = 1) => tunnel.copies(shown).filter(depth => depth > 0 && depth < 1e6);

/** A sample provider that has received the given samples (the newest last) and is on or off. */
const sourceOf = (samples: Float32Array[], active: boolean, position: number): Source => ({
  active,
  samples: [...samples].reverse(),
  received: samples.length,
  sampleSize: ROWS,
  rps: active ? 62.5 / ROWS : 0,
  position: () => position,
});

describe('tunnel', () => {
  it('shows the photograph without copies in silence', () => {
    const tunnel = new Tunnel();
    feed(tunnel, times(30, silent));
    expect(tunnel.resting).toBe(true);
    expect(tunnel.nestedShown(0.5)).toBe(0);
    expect(copiesOf(tunnel)).toEqual([]);
  });

  it('carries the copies in with the music, a period of depth between them', () => {
    const tunnel = new Tunnel();
    feed(tunnel, times(10, loud));
    expect(tunnel.depth).toBeCloseTo(10 * PACE);
    const copies = copiesOf(tunnel);
    expect(copies).toHaveLength(Math.ceil((10 * PACE) / PERIOD));
    expect(copies[copies.length - 1]).toBeCloseTo(10 * PACE);
    for (let i = 1; i < copies.length; i++) expect(copies[i] - copies[i - 1]).toBeCloseTo(PERIOD);
  });

  it('lets each copy come off at the size of the photograph, so that none appears at once', () => {
    const tunnel = new Tunnel();
    let count = 0;
    for (let sample = 0; sample < 3 * ROWS; sample++) {
      tunnel.take(loud, ROWS);
      for (let shown = 0; shown <= 1; shown += 0.1) {
        const copies = copiesOf(tunnel, shown);
        if (copies.length > count) expect(copies[0]).toBeLessThanOrEqual(0.1 * PACE + 1e-9);
        // and none goes before it is too small to see
        if (copies.length < count) expect(copies[copies.length - 1]).toBeGreaterThan(END - PERIOD - PACE);
        count = copies.length;
      }
    }
    expect(count).toBeGreaterThan(REPETITIONS);
    expect(count).toBeLessThanOrEqual(COPIES);
  });

  it('fills the history from the oval to its depth at any sample size', () => {
    [30, 60, 240].forEach(rows => {
      const tunnel = new Tunnel();
      Array.from({ length: rows }, () => tunnel.take(loud, rows));
      const reach = tunnel.steps.reduce((sum, step) => sum + step, 0);
      expect(reach).toBeCloseTo(REPETITIONS * PERIOD, 6);
    });
  });

  it('goes in faster with a louder sample and slower with a quieter one', () => {
    const stepOf = (level: number) => {
      const tunnel = new Tunnel();
      feed(tunnel, [...times(ROWS - 1, loud), frameOf(() => level)]);
      return tunnel.steps[0];
    };
    expect(stepOf(0.4)).toBeCloseTo(PACE);
    expect(stepOf(0.5)).toBeGreaterThan(1.8 * PACE);
    expect(stepOf(0.32)).toBeLessThan(0.6 * PACE);
    expect(stepOf(0.32)).toBeGreaterThan(0);
  });

  it('lets the copies fade when the music stops, brings no new ones, and then rests as the photograph', () => {
    const tunnel = new Tunnel();
    feed(tunnel, times(30, loud));
    const count = copiesOf(tunnel).length;
    feed(tunnel, times(30, silent));
    expect(copiesOf(tunnel)).toHaveLength(count);
    expect(tunnel.nested).toBeCloseTo(0.5);
    feed(tunnel, times(40, silent));
    expect(tunnel.resting).toBe(true);
    expect(tunnel.depth).toBe(0);
    // the next music starts anew
    feed(tunnel, [loud]);
    expect(copiesOf(tunnel)).toEqual([expect.closeTo(PACE)]);
    expect(tunnel.nestedShown(0)).toBe(1);
  });

  it('takes in the newest step over the time it is the newest, without a jump when the next one arrives', () => {
    const tunnel = new Tunnel();
    feed(tunnel, times(5, loud));
    const before = copiesOf(tunnel, 1);
    feed(tunnel, [loud]);
    copiesOf(tunnel, 0).forEach((depth, i) => expect(depth).toBeCloseTo(before[i]));
  });

  it('bends where a band is louder than usual, and not at all in silence', () => {
    const tunnel = new Tunnel();
    feed(tunnel, times(ROWS - 1, loud));
    feed(tunnel, [frameOf(band => (band === 20 ? 0.9 : 0.4))]);
    const field = tunnel.field(ROWS, BANDS, 1, BINS);
    const at = (bin: number, band: number) => field[bin * BANDS + band];
    const newest = Math.round((tunnel.steps[0] / DEPTH) * (BINS - 1));
    expect(at(newest, 20)).toBeGreaterThan(0.02);
    expect(Math.abs(at(newest, 5))).toBeLessThan(0.01);

    const quiet = new Tunnel();
    feed(quiet, times(ROWS, silent));
    expect(quiet.field(ROWS, BANDS, 0.5, BINS).every(value => value === 0)).toBe(true);
  });

  it('bends the same just before and just after a sample arrives', () => {
    const tunnel = new Tunnel();
    const music = Array.from({ length: ROWS + 10 }, (_, row) =>
      frameOf(band => 0.3 + 0.3 * Math.sin(row * 0.7 + band))
    );
    feed(tunnel, music);
    const before = tunnel.field(ROWS, BANDS, 1, BINS);
    feed(tunnel, [frameOf(band => (band % 2 ? 0.9 : 0.1))]);
    const after = tunnel.field(ROWS, BANDS, 0, BINS);
    const largest = before.reduce((most, value, i) => Math.max(most, Math.abs(value - after[i])), 0);
    expect(largest).toBeLessThan(1e-3);
  });

  it('goes on in silence at the samples rate when the input stops, and comes to rest', () => {
    const tunnel = new Tunnel();
    const music = times(25, loud);
    expect(tunnel.update(sourceOf(music, true, 24.5), 1000)).toBeCloseTo(0.5);
    const depth = tunnel.depth;
    // a third of a sample period later the input is off: nothing new yet
    tunnel.update(sourceOf(music, false, 24.5), 1000 + 16 / 3);
    expect(tunnel.depth).toBe(depth);
    // half a second on, about 30 silent samples have come, and after two seconds the photograph rests
    tunnel.update(sourceOf(music, false, 24.5), 1500);
    expect(tunnel.depth).toBeGreaterThan(depth);
    expect(tunnel.nested).toBeCloseTo(0.5, 1);
    tunnel.update(sourceOf(music, false, 24.5), 3000);
    expect(tunnel.resting).toBe(true);
  });
});
