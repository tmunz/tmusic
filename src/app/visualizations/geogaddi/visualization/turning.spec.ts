import { advanceTurning, createTurning, riseAt } from './turning';

const level = (value: number) => new Float32Array(16).fill(value);

/** Plays levels, oldest first, and returns the angle after each of them. */
const play = (levels: number[], atOnce = 1) => {
  const turning = createTurning();
  const samples = Array.from({ length: 64 }, () => level(0.3));
  return levels.map((value, i) => {
    samples.unshift(level(value));
    samples.pop();
    if ((i + 1) % atOnce === 0) advanceTurning(turning, samples, i + 1, 1);
    return turning.angle;
  });
};

const last = (values: number[]) => values[values.length - 1];

const beat = [...Array(20).fill(0.3), ...Array(10).fill(0.6), ...Array(90).fill(0.3)];

describe('turning', () => {
  it('rests while the music stays the same or gets quieter', () => {
    expect(riseAt([level(0.3), level(0.3), level(0.3), level(0.3), level(0.3)], 0)).toBe(0);
    expect(riseAt([level(0.1), level(0.3), level(0.3), level(0.3), level(0.3)], 0)).toBe(0);
    expect(last(play(Array(50).fill(0.3)))).toBe(0);
  });

  it('starts with the beat and comes to rest', () => {
    const angles = play(beat);
    expect(angles[19]).toBe(0);
    expect(angles[20]).toBeGreaterThan(0);
    expect(angles[60]).toBeGreaterThan(0.05);
    expect(last(angles) - angles[angles.length - 2]).toBeLessThan(1e-4);
  });

  it('is the same however many samples come at once', () => {
    expect(last(play(beat, 5))).toBeCloseTo(last(play(beat)), 10);
  });
});
