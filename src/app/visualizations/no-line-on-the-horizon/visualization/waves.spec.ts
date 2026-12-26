import { createWaves } from './waves';

describe('waves', () => {
  it('are long and fast in the bass, short and slow in the treble', () => {
    const waves = createWaves(20);
    for (let i = 1; i < waves.length; i++) {
      expect(waves[i].number).toBeGreaterThan(waves[i - 1].number);
      expect(waves[i].place).toBeGreaterThan(waves[i - 1].place);
      // the speed of a crest
      expect(waves[i].speed / waves[i].number).toBeLessThan(waves[i - 1].speed / waves[i - 1].number);
    }
  });

  it('all come from about the same direction', () =>
    createWaves(20).forEach(({ course }) => expect(Math.abs(course)).toBeLessThan(0.8)));
});
