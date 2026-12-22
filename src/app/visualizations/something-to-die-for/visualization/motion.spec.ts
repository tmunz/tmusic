import {
  advanceMotion,
  createMotion,
  directionOf,
  edgesOf,
  getLevels,
  getMoving,
  MotionState,
  Moving,
  REACH,
  REGIONS,
} from './motion';
import { BLACK, COLORS, PIECES, SIZE } from './pieces';

// a moment of music with 128 frequency bands, the lower tones are the first two of them
const frame = (lows: number, highs: number, levels: Record<number, number> = {}) =>
  Float32Array.from({ length: 128 }, (_, band) => levels[band] ?? (band < 2 ? lows : highs));
const steady = (count: number) => Array.from({ length: count }, () => frame(0.5, 0.3));

describe('edgesOf', () => {
  it('gives the lower tones a region, and the tones above them regions of as many octaves each', () => {
    expect(edgesOf(128, 10)).toEqual([0, 2, 3, 5, 8, 13, 20, 32, 51, 81, 128]);
  });
});

describe('getLevels', () => {
  it('is still without music, and with music that goes on as it was', () => {
    expect(getLevels([])).toEqual(Array.from({ length: REGIONS }, () => 0));
    expect(getLevels(Array.from({ length: 64 }, () => frame(0, 0)))).toEqual(Array.from({ length: REGIONS }, () => 0));
    expect(getLevels(steady(64))).toEqual(Array.from({ length: REGIONS }, () => 0));
  });

  it('tells the region that gets louder than usual, the more the louder', () => {
    const [lows, ...above] = getLevels([frame(0.56, 0.3), frame(0.56, 0.3), ...steady(62)]);
    expect(lows).toBeGreaterThan(0.3);
    expect(lows).toBeLessThan(0.6);
    expect(above.every(level => level === 0)).toBe(true);

    expect(getLevels([frame(0.8, 0.3), frame(0.8, 0.3), ...steady(62)])[0]).toBe(1);
    // the region that begins at band 13
    const tone = getLevels([
      frame(0.5, 0.3, { 13: 0.9, 14: 0.9 }),
      frame(0.5, 0.3, { 13: 0.9, 14: 0.9 }),
      ...steady(62),
    ]);
    expect(tone.map(level => level > 0)).toEqual([false, false, false, false, false, true, false, false, false, false]);
  });

  it('takes no notice of what gets quieter, and of a tremble', () => {
    expect(getLevels([frame(0.3, 0.1), frame(0.3, 0.1), ...steady(62)])).toEqual(
      Array.from({ length: REGIONS }, () => 0)
    );
    expect(getLevels([frame(0.51, 0.31), frame(0.51, 0.31), ...steady(62)])).toEqual(
      Array.from({ length: REGIONS }, () => 0)
    );
  });
});

describe('directionOf', () => {
  it('lets a triangle point away from its longest side', () => {
    expect(directionOf([0, 0, 10, 5, 0, 10])).toEqual([1, 0]);
    expect(directionOf([0, 0, 10, 0, 5, 10])).toEqual([0, 1]);
    // a right angle at the upper left: it points right and down
    expect(directionOf([0, 0, 10, 0, 0, 10])).toEqual([0.707, 0.707]);
    expect(directionOf([10, 10, 0, 10, 10, 0])).toEqual([-0.707, -0.707]);
  });

  it('lets a piece that is not pointed move along its longer side, away from the middle', () => {
    expect(directionOf([100, 500, 300, 500, 300, 560, 100, 560])).toEqual([-1, 0]);
    expect(directionOf([700, 500, 900, 500, 900, 560, 700, 560])).toEqual([1, 0]);
    expect(directionOf([500, 100, 560, 100, 560, 300, 500, 300])).toEqual([0, -1]);
    expect(directionOf([500, 700, 560, 700, 560, 900, 500, 900])).toEqual([0, 1]);
  });
});

describe('getMoving', () => {
  const moving = getMoving(PIECES);

  it('lets every piece listen to a region of tones and move one of eight ways', () => {
    expect(moving).toHaveLength(PIECES.length);
    moving.forEach(({ region, direction }) => {
      expect(region).toBeGreaterThanOrEqual(0);
      expect(region).toBeLessThan(REGIONS);
      expect(Math.hypot(...direction)).toBeCloseTo(1, 2);
    });
  });

  it('gives the low tones to the black pieces and the highest to the yellow ones', () => {
    const regionsOf = (color: number) => [
      ...new Set(moving.filter((_, i) => PIECES[i].color === color).map(m => m.region)),
    ];

    expect(regionsOf(BLACK).sort()).toEqual([0, 1]);
    expect(regionsOf(COLORS.indexOf('#eafc0e')).sort()).toEqual([8, 9]);
    expect(new Set(moving.map(m => m.region)).size).toBe(REGIONS);
  });

  it('has pieces that are on the cover', () => {
    PIECES.forEach(piece => {
      expect(piece.outline.length).toBeGreaterThanOrEqual(6);
      piece.outline.forEach(corner => {
        expect(corner).toBeGreaterThanOrEqual(0);
        expect(corner).toBeLessThanOrEqual(SIZE);
      });
    });
  });

  it('gives pieces individual tone preferences and response times within their color regions', () => {
    moving.forEach(({ tone, gain, attack, release, handedness }) => {
      expect(tone).toBeGreaterThanOrEqual(0);
      expect(tone).toBeLessThanOrEqual(1);
      expect(gain).toBeGreaterThanOrEqual(0.6);
      expect(gain).toBeLessThanOrEqual(1);
      expect(attack).toBeGreaterThan(0);
      expect(release).toBeGreaterThan(attack);
      expect([-1, 1]).toContain(handedness);
    });
    const shared = moving.filter(piece => piece.region === moving[0].region);
    expect(shared.length).toBeGreaterThan(1);
    expect(new Set(shared.map(piece => piece.tone)).size).toBeGreaterThan(1);
    expect(new Set(shared.map(piece => piece.attack)).size).toBeGreaterThan(1);
    expect(getMoving(PIECES)).toEqual(moving);
  });
});

const silentFrames = Array.from({ length: 64 }, () => frame(0, 0));
const broadband = [frame(1, 1), frame(1, 1), ...silentFrames.slice(2)];
const pulseAt = (band: number) => [frame(0, 0, { [band]: 1 }), frame(0, 0, { [band]: 1 }), ...silentFrames.slice(2)];
const listener = (overrides: Partial<Moving> = {}): Moving => ({
  region: 8,
  direction: [1, 0],
  tone: 0.5,
  gain: 1,
  attack: 0.06,
  release: 0.3,
  handedness: 1,
  ...overrides,
});
const distance = ({ x, y }: MotionState) => Math.hypot(x, y);
const runMotion = (
  state: MotionState[],
  moving: Moving[],
  frames: ArrayLike<ArrayLike<number>>,
  active: boolean,
  seconds: number,
  fps = 60,
  intensity = 1
) => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / fps) {
    advanceMotion(state, moving, frames, active, Math.min(1 / fps, seconds - elapsed), intensity);
  }
};

describe('advanceMotion', () => {
  it('starts at rest and has no idle drift without sound', () => {
    const moving = [listener()];
    const state = createMotion(moving);

    expect(state).toHaveLength(1);
    expect(distance(state[0])).toBe(0);
    runMotion(state, moving, silentFrames, true, 4);
    expect(distance(state[0])).toBe(0);
    runMotion(state, moving, broadband, false, 4);
    expect(distance(state[0])).toBe(0);
  });

  it('eases into an onset instead of jumping to its full displacement', () => {
    const moving = [listener()];
    const state = createMotion(moving);

    advanceMotion(state, moving, broadband, true, 1 / 120);
    const first = distance(state[0]);
    expect(first).toBeGreaterThan(0);
    runMotion(state, moving, broadband, true, 0.25, 120);
    expect(distance(state[0])).toBeGreaterThan(first * 2);
    expect(distance(state[0])).toBeLessThanOrEqual(REACH * SIZE);
  });

  it('keeps every piece within its configured displacement limit at each intensity', () => {
    const moving = getMoving(PIECES);

    for (const intensity of [0, 0.5, 1, 2]) {
      const state = createMotion(moving);
      for (let step = 0; step < 24; step++) {
        advanceMotion(state, moving, step < 12 ? broadband : silentFrames, true, 1 / 30, intensity);
        state.forEach((offset, i) => {
          expect(Number.isFinite(offset.x)).toBe(true);
          expect(Number.isFinite(offset.y)).toBe(true);
          expect(distance(offset)).toBeLessThanOrEqual(REACH * SIZE * intensity * moving[i].gain + 1e-8);
        });
      }
    }
  });

  it('responds to its own frequency region and ignores an unrelated one', () => {
    const moving = [listener({ region: 0 }), listener({ region: 8 })];
    const state = createMotion(moving);
    const band = edgesOf(128, REGIONS)[8];

    runMotion(state, moving, pulseAt(band), true, 0.2);

    expect(distance(state[0])).toBe(0);
    expect(distance(state[1])).toBeGreaterThan(0);
  });

  it('lets pieces in the same region prefer different individual tones', () => {
    const moving = [listener({ tone: 0 }), listener({ tone: 1 })];
    const edges = edgesOf(128, REGIONS);
    const low = createMotion(moving);
    const high = createMotion(moving);

    runMotion(low, moving, pulseAt(edges[8]), true, 0.2);
    runMotion(high, moving, pulseAt(edges[9] - 1), true, 0.2);

    expect(distance(low[0])).toBeGreaterThan(distance(low[1]));
    expect(distance(high[1])).toBeGreaterThan(distance(high[0]));
  });

  it('holds a small spread for sustained tones without an onset, then settles on silence', () => {
    const moving = [listener()];
    const heldFrames = steady(64);
    const held = createMotion(moving);
    const accented = createMotion(moving);

    expect(getLevels(heldFrames).every(level => level === 0)).toBe(true);
    runMotion(held, moving, heldFrames, true, 5, 30);
    runMotion(accented, moving, broadband, true, 0.5, 30);
    const spread = distance(held[0]);

    expect(spread).toBeGreaterThan(0);
    expect(spread).toBeLessThan(distance(accented[0]) * 0.2);
    runMotion(held, moving, heldFrames, true, 1, 30);
    expect(distance(held[0])).toBeCloseTo(spread, 10);
    runMotion(held, moving, silentFrames, true, 12, 30);
    expect(distance(held[0])).toBe(0);
  });

  it('adds only a small transverse response while keeping the main movement along the piece direction', () => {
    const moving = [listener(), listener({ handedness: -1 })];
    const state = createMotion(moving);
    runMotion(state, moving, broadband, true, 0.15);

    expect(state[0].x).toBeGreaterThan(0);
    expect(Math.abs(state[0].y)).toBeGreaterThan(0);
    expect(Math.abs(state[0].y)).toBeLessThan(state[0].x * 0.25);
    expect(state[1].x).toBeCloseTo(state[0].x, 10);
    expect(state[1].y).toBeCloseTo(-state[0].y, 10);
  });

  it('scales offsets with intensity and leaves zero intensity at rest', () => {
    const moving = [listener()];
    const normal = createMotion(moving);
    const stronger = createMotion(moving);
    const disabled = createMotion(moving);

    runMotion(normal, moving, broadband, true, 0.2);
    runMotion(stronger, moving, broadband, true, 0.2, 60, 2);
    runMotion(disabled, moving, broadband, true, 0.2, 60, 0);

    expect(stronger[0].x).toBeCloseTo(normal[0].x * 2, 10);
    expect(stronger[0].y).toBeCloseTo(normal[0].y * 2, 10);
    expect(distance(disabled[0])).toBe(0);
  });

  it('releases smoothly on stop, ignores stale audio, and settles to exact rest', () => {
    const moving = [listener()];
    const stale = createMotion(moving);
    const quiet = createMotion(moving);
    runMotion(stale, moving, broadband, true, 0.5);
    runMotion(quiet, moving, broadband, true, 0.5);
    const before = distance(stale[0]);

    advanceMotion(stale, moving, broadband, false, 1 / 60);
    advanceMotion(quiet, moving, silentFrames, false, 1 / 60);
    expect(stale).toEqual(quiet);
    expect(distance(stale[0])).toBeGreaterThan(0);
    expect(distance(stale[0])).toBeLessThan(before);

    runMotion(stale, moving, broadband, false, 12);
    expect(stale[0].x).toBe(0);
    expect(stale[0].y).toBe(0);
    runMotion(stale, moving, silentFrames, true, 1);
    expect(stale[0].x).toBe(0);
    expect(stale[0].y).toBe(0);
  });

  it('settles when a connected source becomes silent and stays still afterwards', () => {
    const moving = [listener()];
    const state = createMotion(moving);
    runMotion(state, moving, broadband, true, 0.2);
    advanceMotion(state, moving, silentFrames, true, 1 / 60);
    expect(distance(state[0])).toBeGreaterThan(0);

    runMotion(state, moving, silentFrames, true, 12);
    expect(distance(state[0])).toBe(0);
    runMotion(state, moving, silentFrames, true, 1);
    expect(distance(state[0])).toBe(0);
  });

  it('ignores invalid frame durations and caps large delays after an inactive tab', () => {
    const moving = [listener()];
    const state = createMotion(moving);
    advanceMotion(state, moving, broadband, true, 1 / 60);
    const before = state.map(offset => ({ ...offset }));
    for (const delta of [0, -1, NaN, Infinity, -Infinity]) {
      advanceMotion(state, moving, broadband, true, delta);
      expect(state).toEqual(before);
    }

    const capped = createMotion(moving);
    const delayed = createMotion(moving);
    advanceMotion(capped, moving, broadband, true, 0.1);
    advanceMotion(delayed, moving, broadband, true, 10);
    expect(delayed).toEqual(capped);
  });

  it('gives equivalent movement at 30, 60 and 120 fps for the same timed audio', () => {
    const moving = [listener(), listener({ tone: 0.1, attack: 0.12, release: 0.45, handedness: -1 })];
    const snapshots = [30, 60, 120].map(fps => {
      const state = createMotion(moving);
      runMotion(state, moving, broadband, true, 0.2, fps);
      const attack = state.map(offset => ({ ...offset }));
      runMotion(state, moving, pulseAt(52), true, 0.1, fps);
      runMotion(state, moving, silentFrames, true, 0.4, fps);
      const release = state.map(offset => ({ ...offset }));
      runMotion(state, moving, broadband, false, 0.6, fps);
      return [attack, release, state];
    });

    snapshots.slice(1).forEach(phases => {
      phases.forEach((phase, time) => {
        phase.forEach((offset, piece) => {
          const expected = snapshots[0][time][piece];
          expect(offset.x).toBeCloseTo(expected.x, 1);
          expect(offset.y).toBeCloseTo(expected.y, 1);
        });
      });
    });
  });
});
