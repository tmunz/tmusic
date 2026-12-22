import { SIZE } from './pieces';
import { advanceShot, createShot, SHOT_SECONDS } from './shot';
import { createSpray, DROP_COUNT, getDrops, NOZZLE, SprayDrop } from './spray';

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const fromNozzle = ({ x, y }: { x: number; y: number }) => Math.hypot(x - NOZZLE[0], y - NOZZLE[1]);

describe('createSpray', () => {
  it('creates one bounded set of speckles, reusable throughout a playback session', () => {
    const spray = createSpray(seeded(1));

    expect(spray).toHaveLength(DROP_COUNT);
    expect(createSpray(seeded(1))).toEqual(spray);
    expect(createSpray(seeded(2))).not.toEqual(spray);
    spray.forEach(({ turn, far, wide, delay }) => {
      expect(Number.isFinite(turn)).toBe(true);
      expect(far).toBeGreaterThanOrEqual(0);
      expect(far).toBeLessThanOrEqual(1);
      expect(wide).toBeGreaterThanOrEqual(1.4);
      expect(wide).toBeLessThanOrEqual(7);
      expect(delay).toBeGreaterThanOrEqual(0);
      expect(delay).toBeLessThanOrEqual(0.15);
    });
  });
});

describe('getDrops', () => {
  it('shows no speckles before the shot starts or after it has fully reversed', () => {
    const spray = createSpray(seeded(3));

    expect(getDrops([], 1)).toEqual([]);
    expect(getDrops(spray, 0)).toEqual([]);
    expect(getDrops(spray, -1)).toEqual([]);
    expect(getDrops(spray, 1)).toHaveLength(DROP_COUNT);
    expect(getDrops(spray, 0)).toEqual([]);
  });

  it('introduces delayed drops during a single shot and lets them travel away from the nozzle', () => {
    const spray: SprayDrop[] = [
      { turn: 0, far: 0.5, wide: 3, delay: 0 },
      { turn: Math.PI / 2, far: 0.25, wide: 5, delay: 0.15 },
    ];
    const early = getDrops(spray, 0.05);
    const middle = getDrops(spray, 0.4);
    const settled = getDrops(spray, 1);

    expect(early).toHaveLength(1);
    expect(middle).toHaveLength(2);
    expect(settled).toHaveLength(2);
    expect(early[0].x).toBeGreaterThan(NOZZLE[0]);
    expect(early[0].y).toBe(NOZZLE[1]);
    expect(early[0].wide).toBeGreaterThan(0);
    expect(early[0].wide).toBeLessThan(settled[0].wide);
    middle.forEach((drop, i) => {
      expect(fromNozzle(drop)).toBeGreaterThan(0);
      expect(fromNozzle(drop)).toBeLessThan(fromNozzle(settled[i]));
      expect(drop.long).toBeGreaterThan(drop.wide);
      expect(settled[i].long).toBe(settled[i].wide);
    });
    expect(fromNozzle(middle[0])).toBeGreaterThan(fromNozzle(early[0]));
  });

  it('keeps every speckle settled on the canvas throughout continued playback', () => {
    const spray = createSpray(seeded(4));
    const settled = getDrops(spray, 1);

    expect(getDrops(spray, 1)).toEqual(settled);
    expect(getDrops(spray, 10)).toEqual(settled);
    settled.forEach(drop => {
      expect(fromNozzle(drop)).toBeLessThanOrEqual(0.75 * SIZE);
      expect(drop.wide).toBeGreaterThan(0);
      expect(drop.long).toBe(drop.wide);
    });
  });

  it('retraces the exact same particle positions and sizes when playback stops', () => {
    const spray = createSpray(seeded(5));
    const original = spray.map(drop => ({ ...drop }));
    const shot = createShot();
    const forward = [getDrops(spray, shot.progress)];

    for (let step = 0; step < 4; step++) {
      advanceShot(shot, [[0.5]], true, SHOT_SECONDS / 4);
      forward.push(getDrops(spray, shot.progress));
    }
    for (let step = 3; step >= 0; step--) {
      advanceShot(shot, [], false, SHOT_SECONDS / 4);
      expect(getDrops(spray, shot.progress)).toEqual(forward[step]);
    }

    expect(shot.progress).toBe(0);
    expect(spray).toEqual(original);
  });

  it('uses intensity to change travel distance while preserving each drop and its size', () => {
    const spray = createSpray(seeded(6));
    const normal = getDrops(spray, 0.6);
    const further = getDrops(spray, 0.6, 2);
    const still = getDrops(spray, 0.6, 0);

    expect(further).toHaveLength(normal.length);
    further.forEach((drop, i) => {
      expect(fromNozzle(drop)).toBeCloseTo(2 * fromNozzle(normal[i]), 8);
      expect(drop.turn).toBe(normal[i].turn);
      expect(drop.wide).toBe(normal[i].wide);
      expect(drop.long).toBe(normal[i].long);
      expect(still[i].x).toBe(NOZZLE[0]);
      expect(still[i].y).toBe(NOZZLE[1]);
    });
  });
});
