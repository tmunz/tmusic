import { COUNTED, createRipples } from './ripples';

describe('ripples', () => {
  const ripples = createRipples(14);

  it('cross each other', () => {
    expect(ripples.filter(({ across }) => across > 1).length).toBeGreaterThan(4);
    expect(ripples.filter(({ across }) => across < -1).length).toBeGreaterThan(4);
  });

  it('go on where the lines are counted from 0 again', () => {
    ripples.forEach(({ along }) => {
      const turns = (along * COUNTED) / (2 * Math.PI);
      expect(turns).toBeCloseTo(Math.round(turns), 6);
      expect(turns).toBeGreaterThan(0);
    });
  });

  it('are slower the longer they are', () => {
    ripples.slice(1).forEach(({ length, speed }, i) => {
      expect(length).toBeLessThan(ripples[i].length);
      expect(speed).toBeGreaterThan(ripples[i].speed);
    });
  });
});
