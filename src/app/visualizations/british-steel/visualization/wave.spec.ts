import { between, COLUMNS, cutOf, DEPTH, opening, peaksOf, SLIT, slotOutline } from './wave';

const FRAME = 735;
const MIDDLE = COLUMNS / 2;
const tone = (level: number) => Float32Array.from({ length: FRAME }, (_, i) => level * Math.sin((i / FRAME) * 60));
const history = (size: number, level: (n: number) => number) => Array.from({ length: size }, (_, n) => tone(level(n)));
const furthest = (cut: Float32Array, from = 0, to = COLUMNS) =>
  cut.slice(from, to).reduce((best, value, i, all) => (value > all[best] ? i : best), 0) + from;

describe('peaksOf', () => {
  it('finds how far the wave reaches up and down, newest part first', () => {
    const { up, down } = peaksOf(Float32Array.from([0.1, -0.2, 0.5, 0.3, -0.7, 0]), 2);
    expect(up[0]).toBeCloseTo(0.3);
    expect(down[0]).toBeCloseTo(0.7);
    expect(up[1]).toBeCloseTo(0.5);
    expect(down[1]).toBeCloseTo(0.2);
  });
});

describe('opening', () => {
  it('grows with the level and never opens further than fully', () => {
    expect(opening(0)).toBe(0);
    expect(opening(0.6)).toBeGreaterThan(opening(0.3));
    expect(opening(5)).toBeLessThanOrEqual(1);
  });
});

describe('cutOf', () => {
  it('is a thin slit in silence', () => {
    const cut = cutOf(
      history(75, () => 0),
      []
    );
    expect(cut[MIDDLE]).toBeCloseTo(SLIT);
    expect(Math.max(...cut)).toBeCloseTo(SLIT);
  });

  it('never cuts deeper than the slot on the cover', () => {
    const cut = cutOf(
      history(75, () => 1),
      [],
      { intensity: 3 }
    );
    expect(Math.max(...cut)).toBeLessThanOrEqual(DEPTH);
  });

  it('carries a sound from the middle to both ends', () => {
    const early = cutOf(
      history(75, n => (n === 15 ? 1 : 0)),
      []
    );
    const late = cutOf(
      history(75, n => (n === 45 ? 1 : 0)),
      []
    );
    expect(furthest(late, MIDDLE)).toBeGreaterThan(furthest(early, MIDDLE));
    expect(furthest(late, 0, MIDDLE)).toBeLessThan(furthest(early, 0, MIDDLE));
  });

  it('shows the left channel on the left and the right one on the right in stereo', () => {
    const loud = history(75, () => 0.8);
    const silent = history(75, () => 0);
    const cut = cutOf(loud, silent, { stereo: true });
    expect(cut[MIDDLE / 2]).toBeGreaterThan(40);
    expect(cut[MIDDLE + MIDDLE / 2]).toBeCloseTo(SLIT);
  });

  it('moves on without a jump when a sample arrives', () => {
    const level = (n: number) => 0.5 + 0.4 * Math.sin(n * 1.7);
    const before = cutOf(
      history(75, n => level(n)),
      [],
      { lag: 0 }
    );
    const after = cutOf(
      history(75, n => level(n - 1)),
      [],
      { lag: 1 }
    );
    before.forEach((value, i) => expect(after[i]).toBeCloseTo(value, 3));
  });

  it.each([1, 2, 3, 10, 500])('draws a history of %i samples', size => {
    const cut = cutOf(
      history(size, () => 0.6),
      history(size, () => 0.6),
      { stereo: true, lag: 0.5, smoothness: 6 }
    );
    expect(cut.every(Number.isFinite)).toBe(true);
    expect(Math.max(...cut)).toBeGreaterThan(SLIT);
  });

  it('copes with an empty history', () => {
    expect(cutOf([], []).every(value => value === 0)).toBe(true);
  });
});

describe('slotOutline', () => {
  it('is widest at the ends, narrow beside the round hole in the middle', () => {
    const slot = slotOutline();
    expect(Math.max(...slot)).toBeLessThanOrEqual(DEPTH);
    expect(slot[8]).toBeGreaterThan(60);
    expect(slot[MIDDLE]).toBeGreaterThan(60);
    expect(slot[Math.round(COLUMNS * 0.38)]).toBeLessThan(30);
  });
});

describe('between', () => {
  it('leads from one outline to the other', () => {
    const slot = slotOutline();
    const wave = cutOf(
      history(75, () => 0.5),
      []
    );
    expect(between(slot, wave, 0)).toEqual(slot);
    expect(between(slot, wave, 1)[MIDDLE]).toBeCloseTo(wave[MIDDLE], 3);
  });
});
