import { directionOf, edgesOf, getLevels, getMoving, REGIONS } from './motion';
import { BLACK, COLORS, PIECES, SIZE } from './pieces';

// a moment of music with 128 frequency bands, the lower tones are the first two of them
const frame = (lows: number, highs: number, levels: Record<number, number> = {}) =>
  Float32Array.from({ length: 128 }, (_, band) => levels[band] ?? (band < 2 ? lows : highs));
const steady = (count: number) => Array.from({ length: count }, () => frame(0.5, 0.3));

describe('edgesOf', () => {
  it('gives the lower tones a region, and the tones above them regions of as many octaves each', () => {
    expect(edgesOf(128, 10)).toEqual([0, 2, 3, 5, 8, 13, 20, 32, 51, 81, 128]);
  });
});

describe('getLevels', () => {
  it('is still without music, and with music that goes on as it was', () => {
    expect(getLevels([])).toEqual(Array.from({ length: REGIONS }, () => 0));
    expect(getLevels(Array.from({ length: 64 }, () => frame(0, 0)))).toEqual(Array.from({ length: REGIONS }, () => 0));
    expect(getLevels(steady(64))).toEqual(Array.from({ length: REGIONS }, () => 0));
  });

  it('tells the region that gets louder than usual, the more the louder', () => {
    const [lows, ...above] = getLevels([frame(0.56, 0.3), frame(0.56, 0.3), ...steady(62)]);
    expect(lows).toBeGreaterThan(0.3);
    expect(lows).toBeLessThan(0.6);
    expect(above.every(level => level === 0)).toBe(true);

    expect(getLevels([frame(0.8, 0.3), frame(0.8, 0.3), ...steady(62)])[0]).toBe(1);
    // the region that begins at band 13
    const tone = getLevels([
      frame(0.5, 0.3, { 13: 0.9, 14: 0.9 }),
      frame(0.5, 0.3, { 13: 0.9, 14: 0.9 }),
      ...steady(62),
    ]);
    expect(tone.map(level => level > 0)).toEqual([false, false, false, false, false, true, false, false, false, false]);
  });

  it('takes no notice of what gets quieter, and of a tremble', () => {
    expect(getLevels([frame(0.3, 0.1), frame(0.3, 0.1), ...steady(62)])).toEqual(
      Array.from({ length: REGIONS }, () => 0)
    );
    expect(getLevels([frame(0.51, 0.31), frame(0.51, 0.31), ...steady(62)])).toEqual(
      Array.from({ length: REGIONS }, () => 0)
    );
  });
});

describe('directionOf', () => {
  it('lets a triangle point away from its longest side', () => {
    expect(directionOf([0, 0, 10, 5, 0, 10])).toEqual([1, 0]);
    expect(directionOf([0, 0, 10, 0, 5, 10])).toEqual([0, 1]);
    // a right angle at the upper left: it points right and down
    expect(directionOf([0, 0, 10, 0, 0, 10])).toEqual([0.707, 0.707]);
    expect(directionOf([10, 10, 0, 10, 10, 0])).toEqual([-0.707, -0.707]);
  });

  it('lets a piece that is not pointed move along its longer side, away from the middle', () => {
    expect(directionOf([100, 500, 300, 500, 300, 560, 100, 560])).toEqual([-1, 0]);
    expect(directionOf([700, 500, 900, 500, 900, 560, 700, 560])).toEqual([1, 0]);
    expect(directionOf([500, 100, 560, 100, 560, 300, 500, 300])).toEqual([0, -1]);
    expect(directionOf([500, 700, 560, 700, 560, 900, 500, 900])).toEqual([0, 1]);
  });
});

describe('getMoving', () => {
  const moving = getMoving(PIECES);

  it('lets every piece listen to a region of tones and move one of eight ways', () => {
    expect(moving).toHaveLength(PIECES.length);
    moving.forEach(({ region, direction }) => {
      expect(region).toBeGreaterThanOrEqual(0);
      expect(region).toBeLessThan(REGIONS);
      expect(Math.hypot(...direction)).toBeCloseTo(1, 2);
    });
  });

  it('gives the low tones to the black pieces and the highest to the yellow ones', () => {
    const regionsOf = (color: number) => [
      ...new Set(moving.filter((_, i) => PIECES[i].color === color).map(m => m.region)),
    ];

    expect(regionsOf(BLACK).sort()).toEqual([0, 1]);
    expect(regionsOf(COLORS.indexOf('#eafc0e')).sort()).toEqual([8, 9]);
    expect(new Set(moving.map(m => m.region)).size).toBe(REGIONS);
  });

  it('has pieces that are on the cover', () => {
    PIECES.forEach(piece => {
      expect(piece.outline.length).toBeGreaterThanOrEqual(6);
      piece.outline.forEach(corner => {
        expect(corner).toBeGreaterThanOrEqual(0);
        expect(corner).toBeLessThanOrEqual(SIZE);
      });
    });
  });
});
