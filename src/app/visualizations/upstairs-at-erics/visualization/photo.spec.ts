import { frame, PHOTO } from './photo';

/** the rows and columns of the photo at the edges of a picture of that shape */
const edges = (aspect: number) => {
  const { left, right, top, bottom } = frame(aspect * 100, 100);
  const { focal, horizon, size } = PHOTO;
  return {
    left: size / 2 + left * focal,
    right: size / 2 + right * focal,
    top: horizon - top * focal,
    bottom: horizon - bottom * focal,
  };
};

describe('what the picture shows of the photo', () => {
  it('shows the cover in a square', () => {
    const { left, right, top, bottom } = edges(1);
    expect(left).toBeCloseTo(0);
    expect(right).toBeCloseTo(PHOTO.size);
    expect(top).toBeCloseTo(0);
    expect(bottom).toBeCloseTo(PHOTO.size);
  });

  it('keeps the height up to 3:1, where the plate ends', () => {
    [1.5, 16 / 9, 2.4, 3].forEach(aspect => {
      expect(edges(aspect).top).toBeCloseTo(0);
      expect(edges(aspect).bottom).toBeCloseTo(PHOTO.size);
    });
    expect(edges(3).right - edges(3).left).toBeCloseTo(PHOTO.plate);
  });

  it('fills a wider picture by showing less of the height, and keeps the width of the cover in a tall one', () => {
    const wide = edges(3.5);
    expect(wide.right - wide.left).toBeCloseTo(PHOTO.plate);
    expect(wide.top).toBeGreaterThan(0);
    expect(wide.bottom).toBeLessThan(PHOTO.size);
    expect(edges(0.5).left).toBeCloseTo(0);
    expect(edges(0.5).right).toBeCloseTo(PHOTO.size);
  });

  it('does not distort', () => {
    [0.5, 1, 2, 3, 3.5, 5].forEach(aspect => {
      const { left, right, top, bottom } = edges(aspect);
      expect((right - left) / (bottom - top)).toBeCloseTo(aspect);
    });
  });
});
