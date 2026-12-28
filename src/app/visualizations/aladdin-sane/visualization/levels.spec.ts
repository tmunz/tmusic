import { Levels } from './levels';

const sample = (...levels: number[]) => Float32Array.from(levels);

describe('Levels', () => {
  it('should have nothing for silence and noise', () => {
    const levels = new Levels(2, 4);
    [0, 0.1, 0, 0.15].forEach(level => levels.hear(sample(level, level)));
    expect(Array.from(levels.data)).toEqual(new Array(8).fill(0));
  });

  it('should make a beat stand out from music that is loud all the time', () => {
    const levels = new Levels(1, 3);
    for (let i = 0; i < 60; i++) levels.hear(sample(i % 10 === 0 ? 0.95 : 0.8));
    levels.hear(sample(0.95));
    const [beat, before] = levels.data;
    expect(beat).toBeGreaterThan(0.8);
    expect(before).toBeLessThan(0.1);
  });

  it('should pass the samples on unchanged and forget the oldest', () => {
    const levels = new Levels(1, 3);
    [0.3, 0.9, 0.5].forEach(level => levels.hear(sample(level)));
    const [newest, middle] = levels.data;
    levels.hear(sample(0.3));
    expect(Array.from(levels.data.slice(1))).toEqual([newest, middle]);
  });
});
