import { removeMountainSkySpill, panoramaRidge } from './mountainMaterial';

const texture = (width = 3, height = 100): ImageData => ({
  width,
  height,
  colorSpace: 'srgb',
  data: new Uint8ClampedArray(Array.from({ length: width * height }, () => [232, 233, 223, 255]).flat()),
});
const paint = (image: ImageData, x: number, y: number, color: number[]) => {
  image.data.set(color, (y * image.width + x) * 4);
};
const pixel = (image: ImageData, x: number, y: number) => {
  const at = (y * image.width + x) * 4;
  return Array.from(image.data.slice(at, at + 4));
};

it('moves the texture skyline below red sky left inside the hand-traced outline', () => {
  const image = texture();
  const ridge = [10, 10, 10];
  for (let y = 10; y <= 34; y++) {
    if (y <= 20) paint(image, 0, y, [150, 55, 30, 255]);
    paint(image, 1, y, [100, 40, 25, 255]);
  }
  removeMountainSkySpill(image, ridge);
  expect(ridge).toEqual([22, 36, 10]);
});

it.each([
  [150, 55, 30, 255],
  [52, 38, 34, 255],
  [52, 46, 43, 255],
  [40, 35, 34, 255],
  [152, 118, 70, 255],
])('fills red spill %j with adjacent mountain pixels without introducing holes', (...red) => {
  const image = texture(1);
  paint(image, 0, 80, red);
  paint(image, 0, 81, [25, 46, 74, 255]);
  const ridge = [10];
  removeMountainSkySpill(image, ridge);
  expect(ridge).toEqual([10]);
  expect(pixel(image, 0, 80)).toEqual([25, 46, 74, 255]);
});

it('preserves warm snow, neutral grain and dark blue rock colours', () => {
  const image = texture();
  paint(image, 0, 15, [235, 229, 211, 255]);
  paint(image, 0, 16, [218, 207, 185, 255]);
  paint(image, 1, 15, [70, 67, 65, 255]);
  paint(image, 2, 15, [12, 21, 40, 255]);
  const original = image.data.slice();
  const ridge = [10, 10, 10];
  removeMountainSkySpill(image, ridge);
  expect(image.data).toEqual(original);
  expect(ridge).toEqual([10, 10, 10]);
});

it('cleans muted red summit grain without cutting away the summit', () => {
  const image = texture(1);
  paint(image, 0, 15, [40, 35, 34, 255]);
  const ridge = [10];
  removeMountainSkySpill(image, ridge);
  expect(pixel(image, 0, 15)).toEqual([232, 233, 223, 255]);
  expect(ridge).toEqual([10]);
});

it('takes the panorama skyline from real alpha rather than stretching the square cover trace', () => {
  const image = texture(3, 10);
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3 + x; y++) paint(image, x, y, [20, 40, 60, 0]);
  paint(image, 2, 1, [0, 255, 255, 40]);
  expect(panoramaRidge(image)).toEqual([3, 4, 5]);
});
