import {
  POINTS_PER_FRAME,
  advanceRidge,
  createRidge,
  mountainEnvelope,
  mountainVolume,
  ridgeLag,
  ridgeLevels,
} from './ridge';

const frame = (level: number) => new Float32Array(96).fill(level);
const history = (level: number, size = 128) => Array.from({ length: size }, () => frame(level));
const push = (frames: Float32Array[], next: Float32Array) => {
  frames.unshift(next);
  frames.pop();
};

it('raises the ridge with waveform loudness, including quiet sustained notes, and keeps silence at zero', () => {
  const [quiet, middle, loud] = [0.05, 0.15, 0.3].map(level => ridgeLevels(history(level), 60));
  expect(quiet).toHaveLength(128 * POINTS_PER_FRAME);
  quiet.forEach((value, index) => {
    expect(value).toBeGreaterThan(0);
    expect(middle[index]).toBeGreaterThan(value);
    expect(loud[index]).toBeGreaterThan(middle[index]);
  });
  expect(ridgeLevels(history(0), 60).every(value => value === 0)).toBe(true);
});

it('puts the newest sound first, at the vanishing point, and older sound further out', () => {
  const frames = history(0);
  frames[0] = frame(0.3);
  const levels = ridgeLevels(frames, 60);
  // One frame of a 45 ms attack lifts the skyline about a third of the way.
  expect(levels[0]).toBeGreaterThan(0.15);
  // Further out the loud frame only reaches as a sloping shoulder, and far out there is silence again.
  expect(levels[POINTS_PER_FRAME * 2]).toBeLessThan(levels[0]);
  expect(levels[POINTS_PER_FRAME * 2]).toBeGreaterThan(0);
  expect(levels[POINTS_PER_FRAME * 60]).toBe(0);
});

it('rounds rapid volume flutter into continuous slopes while still following sustained changes', () => {
  const flutter = Array.from({ length: 128 }, (_, index) => frame(index % 2 ? 0.3 : 0.1));
  const levels = ridgeLevels(flutter, 60);
  const window = levels.slice(0, POINTS_PER_FRAME * 40);
  // The input jumps between 0.2 and 0.6 every frame; the skyline varies far less.
  expect(Math.max(...window) - Math.min(...window)).toBeLessThan(0.2);
  const sustained = ridgeLevels([...history(0.3, 30), ...history(0.1, 98)], 60);
  expect(sustained[0]).toBeGreaterThan(0.55);
  expect(sustained[POINTS_PER_FRAME * 100]).toBeLessThan(0.25);
});

it('measures both waveform polarities and keeps a changing contour inside each frame', () => {
  const waveform = Float32Array.from({ length: 736 }, (_, index) => {
    const envelope = 0.05 + 0.35 * (index / 735);
    return Math.sin((index / 736) * Math.PI * 12) * envelope;
  });
  expect(mountainVolume(waveform)).toBeCloseTo(mountainVolume(waveform.map(value => -value)));
  const contour = mountainEnvelope(waveform);
  expect(contour).toHaveLength(POINTS_PER_FRAME);
  expect(contour[POINTS_PER_FRAME - 1]).toBeGreaterThan(contour[0]);
  expect(mountainVolume(frame(NaN))).toBe(0);
  expect(mountainVolume([])).toBe(0);
});

it('builds each half from its own channel and both halves from a mono input', () => {
  const ridge = createRidge();
  advanceRidge(ridge, history(0.05), true, 1 / 60, history(0.3));
  const [left, right] = ridge.levels;
  expect(Math.max(...left)).toBeLessThan(0.15);
  expect(Math.min(...right)).toBeGreaterThan(0.5);
  advanceRidge(ridge, history(0.05), true, 1 / 60);
  expect(ridge.levels[1]).toEqual(ridge.levels[0]);
});

it('gives the same ridge for the same sound however often it is drawn', () => {
  const once = createRidge(),
    often = createRidge();
  const frames = history(0.1);
  advanceRidge(once, frames, true, 1 / 60);
  advanceRidge(often, frames, true, 1 / 60);
  for (let index = 0; index < 20; index++) {
    push(frames, frame(index % 3 ? 0.3 : 0.05));
    advanceRidge(once, frames, true, 1 / 60);
    for (let draw = 0; draw < 3; draw++) advanceRidge(often, frames, true, 1 / 180);
  }
  expect(often.levels).toEqual(once.levels);
  expect(often.clock.position).toBe(once.clock.position);
});

it('glides: the shown history trails the newest frame by a small, smoothly changing lag', () => {
  const ridge = createRidge();
  const frames = history(0.1);
  advanceRidge(ridge, frames, true, 1 / 60);
  const shown: number[] = [];
  let next = 0;
  for (let draw = 0; draw < 288; draw++) {
    const time = draw / 144;
    // Frames arrive at 60 Hz with jitter, out of step with a 144 Hz screen.
    while (next <= time) {
      push(frames, frame(0.2));
      next += 1 / 60 + (((draw * 7919) % 13) - 6) / 3000;
    }
    advanceRidge(ridge, frames, true, 1 / 144);
    expect(ridgeLag(ridge)).toBeGreaterThanOrEqual(0);
    expect(ridgeLag(ridge)).toBeLessThan(6);
    shown.push(ridge.clock.position - ridgeLag(ridge));
  }
  const steps = shown.slice(144).map((value, index) => value - shown[143 + index]);
  expect(Math.min(...steps)).toBeGreaterThan(0.15);
  expect(Math.max(...steps)).toBeLessThan(0.75);
});

it('freezes and sinks the ridge after a stop, then shows the new sound at once on restart', () => {
  const ridge = createRidge();
  const frames = history(0.2);
  advanceRidge(ridge, frames, true, 1 / 60);
  expect(ridge.fade).toBe(1);
  const levels = ridge.levels,
    position = ridge.clock.position,
    lag = ridgeLag(ridge);
  advanceRidge(ridge, history(0), false, 0.1);
  expect(ridge.fade).toBeGreaterThan(0.5);
  expect(ridge.fade).toBeLessThan(1);
  expect(ridge.levels).toBe(levels);
  expect(ridge.clock.position).toBe(position);
  expect(ridgeLag(ridge)).toBe(lag);
  for (let draw = 0; draw < 150; draw++) advanceRidge(ridge, history(0), false, 1 / 60);
  expect(ridge.fade).toBe(0);
  advanceRidge(ridge, history(0.3), true, 1 / 60);
  expect(ridge.fade).toBe(1);
  expect(ridge.levels[0][0]).toBeGreaterThan(0.5);
});

it('stands still at the current level for reduced motion and ignores invalid frame times', () => {
  const ridge = createRidge();
  const frames = [frame(0.3), ...history(0.05, 127)];
  advanceRidge(ridge, frames, true, 1 / 60, undefined, 60, true);
  expect(ridgeLag(ridge)).toBe(0);
  expect(ridge.levels[0].every(value => value === ridge.levels[0][0])).toBe(true);
  const levels = ridge.levels;
  advanceRidge(ridge, history(0.3), true, NaN);
  advanceRidge(ridge, history(0.3), true, -1);
  expect(ridge.levels).toBe(levels);
});
