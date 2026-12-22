import { drawMountains } from './drawMountains';
import { advanceMountains, createMountains } from './mountains';
import { paintMountain } from './mountainGeometry';

jest.mock('./mountainGeometry', () => ({
  paintMountain: jest.fn(() => ({ image: globalThis.document.createElement('canvas') })),
}));

it('shrinks the painted ridge down to its base on stop without changing its opacity or horizontal span', () => {
  const state = createMountains();
  advanceMountains(
    state,
    Array.from({ length: 128 }, () => new Float32Array(96).fill(0.8)),
    true,
    1 / 60
  );
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('Missing canvas context');
  const draw = jest.spyOn(context, 'drawImage');
  const painting = jest.mocked(paintMountain);
  drawMountains(context, 1200, 800, state, null);
  const full = painting.mock.calls[0][0];
  const bounds = draw.mock.calls[0].slice(1);
  expect(context.globalAlpha).toBe(1);
  advanceMountains(state, [], false, 0.1);
  draw.mockClear();
  drawMountains(context, 1200, 800, state, null);
  const shrinking = painting.mock.calls[1][0];
  expect(painting.mock.calls[1][2]).toEqual(painting.mock.calls[0][2]);
  shrinking.forEach((value, i) => expect(value).toBeCloseTo(full[i] * state.height));
  expect(draw.mock.calls[0].slice(1)).toEqual(bounds);
  expect(context.globalAlpha).toBe(1);
  state.height = 0;
  draw.mockClear();
  drawMountains(context, 1200, 800, state, null);
  expect(draw).not.toHaveBeenCalled();
  draw.mockRestore();
});
