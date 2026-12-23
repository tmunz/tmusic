import { WINDOW_SPAN, paintingStrip } from './painting';

it('makes one seamless repeat of the painting: itself and its mirror image, and whole stacked ranges', () => {
  const image = document.createElement('canvas');
  image.width = 2172;
  image.height = 724;
  const ridge = Array.from({ length: 2172 }, (_, x) => 117 + (x % 205));
  const strip = paintingStrip({ image, ridge });
  // Wider paintings are scaled to 2048 px; the mirror image beside it lets it repeat sideways.
  expect(strip.width).toBe(4096);
  // Each range rises from the deepest valley (321 + 8 px) of the one behind it: 724 - 329, scaled.
  const step = Math.round(Math.round(724 * (2048 / 2172)) - 329 * (2048 / 2172));
  expect(strip.height).toBe(step * 4);
  // One history window spans half a painting.
  expect(WINDOW_SPAN * strip.width).toBe(1024);
});
