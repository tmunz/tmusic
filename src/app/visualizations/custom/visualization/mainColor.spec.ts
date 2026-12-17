import { getMainColor, isLightColor, toCssColor, Rgb } from './mainColor';

// an image of pixels in the given colors, as many of each as said
const image = (...areas: [Rgb | [number, number, number, number], number][]) =>
  areas
    .flatMap(([color, count]) => Array.from({ length: count }, () => (color.length === 4 ? color : [...color, 255])))
    .flat();

describe('getMainColor', () => {
  it('is the color most of the image has', () => {
    expect(getMainColor(image([[200, 30, 40], 60], [[20, 20, 20], 30], [[250, 250, 250], 10]))).toEqual([200, 30, 40]);
  });

  it('takes an area of one color as a whole, though its pixels differ a little', () => {
    // around a border between bins (128): split up, each half would be smaller than the black area
    const noisy: [Rgb, number][] = [
      [[126, 62, 30], 20],
      [[130, 66, 34], 20],
    ];

    expect(getMainColor(image(...noisy, [[0, 0, 0], 30]))).toEqual([128, 64, 32]);
  });

  it('keeps colors apart that are not alike', () => {
    // 40 red and 40 blue pixels are not 80 purple ones
    expect(getMainColor(image([[220, 0, 0], 40], [[0, 0, 220], 40], [[0, 150, 0], 50]))).toEqual([0, 150, 0]);
  });

  it('leaves out what is transparent', () => {
    expect(getMainColor(image([[0, 0, 0, 0], 90], [[10, 200, 100], 10]))).toEqual([10, 200, 100]);
    expect(getMainColor(image([[0, 0, 0, 0], 10]))).toBeNull();
    expect(getMainColor([])).toBeNull();
  });
});

describe('isLightColor', () => {
  it('tells what needs dark things on it', () => {
    expect(isLightColor([255, 255, 255])).toBe(true);
    expect(isLightColor([128, 128, 128])).toBe(true);
    expect(isLightColor([255, 230, 0])).toBe(true);
    expect(isLightColor([0, 0, 0])).toBe(false);
    expect(isLightColor([150, 20, 30])).toBe(false);
    expect(isLightColor([20, 40, 160])).toBe(false);
  });
});

describe('toCssColor', () => {
  it('writes a color for a style', () => {
    expect(toCssColor([1, 20, 255])).toBe('rgb(1, 20, 255)');
  });
});
