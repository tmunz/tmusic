import {
  advanceMountains,
  createMountains,
  createRidgeProfile,
  createRidgeData,
  mountainVolume,
  mountainEnvelope,
  mountainLevels,
  Mountains,
  projectMountain,
} from './mountains';
import { coverVanishingPoint } from './perspective';

const frame = (level: number) => new Float32Array(96).fill(level);
const history = (level: number, size = 128) => Array.from({ length: size }, () => frame(level));
const feed = (state: Mountains, frames: Float32Array[], count: number, renders = 1) => {
  for (let index = 0; index < count; index++) {
    frames.unshift(frame(0.4));
    frames.pop();
    for (let draw = 0; draw < renders; draw++) advanceMountains(state, frames, true, 1 / (60 * renders));
  }
};

it('creates a connected ridge from steady sound and captures every sample without a beat gate', () => {
  const state = createMountains(),
    frames = history(0.4);
  advanceMountains(state, frames, true, 1 / 60);
  expect(state.peaks).toHaveLength(2048);
  const id = state.nextId;
  for (let render = 0; render < 60; render++) advanceMountains(state, frames, true, 1 / 60);
  expect(state.nextId).toBe(id);
  feed(state, frames, 10);
  expect(state.nextId).toBe(id + 160);
  for (const [width, height] of [
    [1200, 800],
    [390, 844],
  ]) {
    expect(createRidgeProfile(state, width, height).every(point => point > 0.3)).toBe(true);
  }
});

it('uses waveform loudness for ridge height, including quiet sustained notes', () => {
  const profiles = [0.1, 0.2, 0.3].map(level => {
    const state = createMountains();
    advanceMountains(state, history(level), true, 1 / 60);
    expect(state.peaks.every(point => Math.abs(point.size - level * 2) < 0.00001)).toBe(true);
    return createRidgeProfile(state, 1200, 800);
  });
  profiles[0].forEach((value, i) => {
    expect(profiles[1][i]).toBeGreaterThan(value);
    expect(profiles[2][i]).toBeGreaterThan(profiles[1][i]);
  });
  expect(mountainVolume(frame(NaN))).toBe(0);
  expect(mountainVolume([])).toBe(0);
  const narrow = frame(0);
  narrow[0] = 1;
  expect(mountainVolume(narrow)).toBeCloseTo(1 / Math.sqrt(96));
});

it('keeps stereo volumes separate and joins both sides across the centre', () => {
  const state = createMountains();
  advanceMountains(state, history(0.1), true, 1 / 60, history(0.3));
  expect(state.peaks.filter(point => point.side === -1).every(point => point.size < 0.21)).toBe(true);
  expect(state.peaks.filter(point => point.side === 1).every(point => point.size > 0.59)).toBe(true);
  const profile = createRidgeProfile(state, 1200, 800);
  expect(profile[40]).toBeLessThan(profile[210]);
  expect(profile.every(point => point > 0)).toBe(true);
});

it('retains silence as low terrain rather than skipping points and leaving gaps', () => {
  const state = createMountains(),
    frames = history(0.5);
  advanceMountains(state, frames, true, 1 / 60);
  frames.unshift(frame(0));
  frames.pop();
  advanceMountains(state, frames, true, 1 / 60);
  expect(state.peaks.slice(-2).every(point => point.size === 0)).toBe(true);
  expect(state.peaks).toHaveLength(2048);
  const silent = createMountains();
  advanceMountains(silent, history(0), true, 1 / 60);
  expect(createRidgeProfile(silent, 1200, 800)).toEqual(new Array(257).fill(0));
});

it('rebuilds both sides at the correct sample positions when switching from mono to stereo', () => {
  const state = createMountains(),
    frames = history(0.4);
  advanceMountains(state, frames, true, 1 / 60);
  feed(state, frames, 40);
  advanceMountains(state, frames, true, 1 / 60, history(0.7));
  expect(state.peaks).toHaveLength(2048);
  expect(state.peaks.every(point => point.depth >= 1.8 - 0.0001 && point.depth <= 32)).toBe(true);
});

it('captures samples between renders and advances outward only when new samples arrive', () => {
  const state = createMountains(),
    frames = history(0.4);
  advanceMountains(state, frames, true, 1 / 60);
  const point = state.peaks[state.peaks.length - 2];
  const initial = projectMountain(point, 1200, 800);
  const id = state.nextId;
  frames.unshift(frame(0.2), frame(0.3), frame(0.6));
  frames.length = 128;
  advanceMountains(state, frames, true, 3 / 60);
  expect(state.nextId).toBe(id + 48);
  expect(projectMountain(point, 1200, 800).x).toBeLessThan(initial.x);
  const profile = createRidgeProfile(state, 1200, 800);
  for (let index = 0; index < 60; index++) advanceMountains(state, frames, true, 1 / 60);
  expect(createRidgeProfile(state, 1200, 800)).toEqual(profile);
});

it('uses the sample window for traversal and keeps positions independent of render rate', () => {
  const depths = [1, 2, 4].map(renders => {
    const state = createMountains(),
      frames = history(0.4);
    advanceMountains(state, frames, true, 1 / 60);
    const point = state.peaks[state.peaks.length - 2];
    feed(state, frames, 40, renders);
    const depth = point.depth;
    feed(state, frames, 88, renders);
    expect(state.peaks).not.toContain(point);
    return depth;
  });
  expect(new Set(depths).size).toBe(1);
  const depthsByWindow = [72, 144].map(size => {
    const state = createMountains(),
      frames = history(0.4, size);
    advanceMountains(state, frames, true, 1 / 60);
    const point = state.peaks[state.peaks.length - 2];
    feed(state, frames, 24);
    return point.depth;
  });
  expect(depthsByWindow[0]).toBeLessThan(depthsByWindow[1]);
});

it('shrinks vertically to the bottom on stop while keeping horizontal positions fixed', () => {
  const state = createMountains();
  advanceMountains(state, history(0.6), true, 1 / 60);
  const profile = createRidgeProfile(state, 1200, 800);
  const positions = state.peaks.map(point => point.depth);
  advanceMountains(state, [], false, 0.1);
  expect(state.height).toBeGreaterThan(0);
  expect(state.height).toBeLessThan(1);
  expect(state.peaks.map(point => point.depth)).toEqual(positions);
  createRidgeProfile(state, 1200, 800).forEach((value, i) => expect(value).toBeCloseTo(profile[i] * state.height));
  for (let index = 0; index < 180; index++) advanceMountains(state, [], false, 1 / 60);
  expect(state.height).toBe(0);
  expect(state.peaks).toEqual([]);
});

it('uses current channel levels without spatial travel for reduced motion and ignores invalid deltas', () => {
  const state = createMountains(),
    frames = history(0.4);
  advanceMountains(state, frames, true, 1 / 60, undefined, 60, true);
  const profile = createRidgeProfile(state, 1200, 800);
  expect(new Set(profile).size).toBe(1);
  const id = state.nextId;
  for (const delta of [0, -1, NaN, Infinity]) advanceMountains(state, frames, true, delta);
  expect(state.nextId).toBe(id);
});

it('carries the same painted detail outward with each ridge point and freezes it during the stop release', () => {
  const state = createMountains(),
    frames = history(0.4);
  advanceMountains(state, frames, true, 1 / 60);
  const point = state.peaks[state.peaks.length - 2];
  const material = point.texture;
  const original = createRidgeData(state, 1200, 800);
  // The stereo join needs its own painted span rather than stretching one source column across the centre.
  const centre = Math.round(coverVanishingPoint(1200, 800).x * 256);
  expect(Math.abs(original.texture[centre + 1] - original.texture[centre - 1])).toBeGreaterThan(0.04);
  feed(state, frames, 24);
  const moved = createRidgeData(state, 1200, 800);
  const x = projectMountain(point, 1200, 800).x;
  expect(moved.texture[Math.round((x / 1200) * 256)]).toBeCloseTo(material, 2);
  expect(moved.texture[128]).not.toBe(original.texture[128]);
  expect(point.texture).toBe(material);
  advanceMountains(state, frames, false, 0.1);
  expect(createRidgeData(state, 1200, 800).texture).toEqual(moved.texture);
});

it('uses both waveform polarities and keeps a changing contour inside each frame', () => {
  const waveform = Float32Array.from({ length: 736 }, (_, index) => {
    const envelope = 0.05 + 0.35 * (index / 735);
    return Math.sin((index / 736) * Math.PI * 12) * envelope;
  });
  const inverse = waveform.map(value => -value);
  expect(mountainVolume(waveform)).toBeCloseTo(mountainVolume(inverse));
  const contour = mountainEnvelope(waveform);
  expect(contour).toHaveLength(8);
  expect(contour[7]).toBeGreaterThan(contour[0] * 1.1);
  expect(mountainEnvelope(inverse)).toEqual(contour);
  const makeRidge = (sample: Float32Array) => {
    const state = createMountains();
    advanceMountains(
      state,
      Array.from({ length: 128 }, () => sample),
      true,
      1 / 60
    );
    return createRidgeProfile(state, 1200, 800);
  };
  const profile = makeRidge(waveform);
  expect(makeRidge(inverse)).toEqual(profile);
  expect(Math.max(...profile) - Math.min(...profile)).toBeGreaterThan(0.05);
  expect(mountainEnvelope(new Float32Array(736))).toEqual(new Array(8).fill(0));
  expect(mountainEnvelope([])).toEqual([]);
});

it('spawns both channels at the cover vanishing point and grows outward with sample history', () => {
  const state = createMountains(),
    frames = history(0.25),
    right = history(0.3);
  advanceMountains(state, frames, true, 1 / 60, right);
  const origin = coverVanishingPoint(1200, 800);
  const fresh = state.peaks.filter(point => point.depth === 32);
  expect(fresh).toHaveLength(2);
  fresh.forEach(point => {
    expect(projectMountain(point, 1200, 800)).toEqual({ x: origin.x * 1200, y: origin.y * 800, scale: 0 });
  });
  frames.unshift(frame(0.25));
  frames.pop();
  right.unshift(frame(0.3));
  right.pop();
  advanceMountains(state, frames, true, 1 / 60, right);
  fresh.forEach(point => {
    const projected = projectMountain(point, 1200, 800);
    expect((projected.x - origin.x * 1200) * point.side).toBeGreaterThan(0);
    expect(projected.y).toBeGreaterThan(origin.y * 800);
    expect(projected.scale).toBeGreaterThan(0);
  });
});

it('gives transients broad angular shoulders without leaking between channels', () => {
  const state = createMountains();
  advanceMountains(state, history(0), true, 1 / 60, history(0));
  const peak = state.peaks.find(point => point.side === -1 && point.sample === 64);
  if (!peak) throw new Error('Missing ridge sample');
  peak.size = 0.6;
  const levels = mountainLevels(state.peaks);
  const at = (sample: number, side = -1) =>
    levels[state.peaks.findIndex(point => point.side === side && point.sample === sample)];
  expect(at(64)).toBeCloseTo(0.6);
  expect(at(62)).toBeCloseTo(0.48);
  expect(at(66)).toBeCloseTo(0.48);
  expect(at(54)).toBeCloseTo(0);
  expect(at(64, 1)).toBe(0);
});
