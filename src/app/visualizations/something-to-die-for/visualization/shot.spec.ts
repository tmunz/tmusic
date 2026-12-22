import { SIZE } from './pieces';
import { advanceShot, createShot, getHole, HOLE, SHOT_SECONDS, SILENCE_SECONDS } from './shot';

const sound = [Float32Array.of(0, 0.4, 0)];
const silence = [new Float32Array(3)];

describe('advanceShot', () => {
  it('waits for actual sound even when a silent capture source is connected', () => {
    const shot = createShot();

    advanceShot(shot, silence, true, 5);
    expect(shot.progress).toBe(0);
    expect(shot.playing).toBe(false);
    advanceShot(shot, [], true, 1);
    advanceShot(shot, [[0.01, 0.02, 0.03]], true, 1);
    expect(shot.progress).toBe(0);
    expect(shot.playing).toBe(false);

    advanceShot(shot, sound, true, SHOT_SECONDS / 4);
    expect(shot.progress).toBeCloseTo(0.25, 10);
    expect(shot.playing).toBe(true);
    expect(shot.silentFor).toBe(0);
  });

  it('listens to the newest frame instead of sound left in the sample history', () => {
    const shot = createShot();

    advanceShot(shot, [silence[0], ...sound], true, 1);

    expect(shot.progress).toBe(0);
    expect(shot.playing).toBe(false);
  });

  it('finishes one shot and holds it through continued sound and repeated beats', () => {
    const shot = createShot();

    advanceShot(shot, sound, true, SHOT_SECONDS);
    expect(shot.progress).toBe(1);
    for (const level of [0.1, 0.9, 0.2, 0.8]) {
      advanceShot(shot, [[level]], true, 0.2);
      expect(shot.progress).toBe(1);
      expect(shot.playing).toBe(true);
    }
  });

  it('continues through short gaps and resets the silence grace when sound returns', () => {
    const shot = createShot();
    advanceShot(shot, sound, true, SHOT_SECONDS / 4);
    advanceShot(shot, silence, true, SILENCE_SECONDS * 0.75);

    expect(shot.playing).toBe(true);
    expect(shot.progress).toBeGreaterThan(0.25);
    advanceShot(shot, sound, true, 0.01);
    expect(shot.silentFor).toBe(0);
    advanceShot(shot, silence, true, SILENCE_SECONDS * 0.75);
    expect(shot.playing).toBe(true);
    expect(shot.progress).toBe(1);
  });

  it('reverses sustained silence even while the capture source remains connected', () => {
    const shot = createShot();
    advanceShot(shot, sound, true, SHOT_SECONDS);
    advanceShot(shot, silence, true, SILENCE_SECONDS + SHOT_SECONDS / 4);

    expect(shot.playing).toBe(false);
    expect(shot.progress).toBeCloseTo(0.75, 10);
    advanceShot(shot, silence, true, SHOT_SECONDS);
    expect(shot.progress).toBe(0);
  });

  it('reverses immediately on an explicit stop, ignoring sound left in the provider', () => {
    const shot = createShot();
    advanceShot(shot, sound, true, SHOT_SECONDS);
    advanceShot(shot, sound, false, SHOT_SECONDS / 4);

    expect(shot.playing).toBe(false);
    expect(shot.silentFor).toBe(0);
    expect(shot.progress).toBeCloseTo(0.75, 10);
  });

  it('changes direction continuously when stopped or resumed during the shot', () => {
    const shot = createShot();
    advanceShot(shot, sound, true, SHOT_SECONDS / 2);
    advanceShot(shot, [], false, SHOT_SECONDS / 4);
    expect(shot.progress).toBeCloseTo(0.25, 10);
    advanceShot(shot, sound, true, SHOT_SECONDS / 4);
    expect(shot.progress).toBeCloseTo(0.5, 10);
    advanceShot(shot, [], false, SHOT_SECONDS);
    expect(shot.progress).toBe(0);
    advanceShot(shot, sound, true, SHOT_SECONDS / 4);
    expect(shot.progress).toBeCloseTo(0.25, 10);
  });

  it('advances by elapsed time at different rendering frame rates', () => {
    for (const fps of [24, 60, 144]) {
      const shot = createShot();
      const advanceFor = (playing: boolean, duration: number) => {
        for (let elapsed = 0; elapsed < duration; elapsed += 1 / fps) {
          const delta = Math.min(1 / fps, duration - elapsed);
          advanceShot(shot, playing ? sound : [], playing, delta);
        }
      };

      advanceFor(true, SHOT_SECONDS * 0.6);
      expect(shot.progress).toBeCloseTo(0.6, 10);
      advanceFor(false, SHOT_SECONDS * 0.25);
      expect(shot.progress).toBeCloseTo(0.35, 10);
    }
  });

  it('splits time at the silence grace boundary independently of frame duration', () => {
    for (const steps of [1, 30, 120]) {
      const shot = createShot();
      advanceShot(shot, sound, true, SHOT_SECONDS);
      const duration = SILENCE_SECONDS + SHOT_SECONDS * 0.4;
      for (let frame = 0; frame < steps; frame++) {
        advanceShot(shot, silence, true, duration / steps);
      }
      expect(shot.playing).toBe(false);
      expect(shot.progress).toBeCloseTo(0.6, 10);
    }
  });

  it('does not move the shot backwards in time for a negative frame duration', () => {
    const shot = createShot();
    advanceShot(shot, sound, true, SHOT_SECONDS / 2);
    advanceShot(shot, sound, true, -1);
    expect(shot.progress).toBeCloseTo(0.5, 10);
  });
});

describe('getHole', () => {
  it('keeps the impact fixed at the O on the album cover throughout its animation', () => {
    for (const progress of [-1, 0, 0.03, 0.14, 0.28, 0.5, 1, 2]) {
      const hole = getHole(progress);
      expect(hole.x).toBe(0.502 * SIZE);
      expect(hole.y).toBe(0.154 * SIZE);
    }
    expect(HOLE.radius).toBe(0.042 * SIZE);
  });

  it('opens rapidly from nothing, reaching full size within the first 100 ms', () => {
    const afterSeconds = (seconds: number) => getHole(seconds / SHOT_SECONDS).scale;

    expect(SHOT_SECONDS).toBeLessThan(0.5);
    expect(afterSeconds(0)).toBe(0);
    expect(afterSeconds(0.025)).toBeGreaterThan(0.5);
    expect(afterSeconds(0.05)).toBeGreaterThan(0.8);
    expect(afterSeconds(0.1)).toBe(1);
    expect(getHole(1).scale).toBe(1);
    expect(getHole(-1).scale).toBe(0);
    expect(getHole(2).scale).toBe(1);
  });

  it('shrinks along the same growth curve when stopped during the impact', () => {
    const shot = createShot();
    const delta = SHOT_SECONDS * 0.07;

    advanceShot(shot, sound, true, delta);
    const opening = getHole(shot.progress).scale;
    advanceShot(shot, sound, true, delta);
    expect(getHole(shot.progress).scale).toBeGreaterThan(opening);
    advanceShot(shot, [], false, delta);
    expect(getHole(shot.progress).scale).toBeCloseTo(opening, 10);
    advanceShot(shot, [], false, delta);
    expect(getHole(shot.progress).scale).toBe(0);
  });
});
