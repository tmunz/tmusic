import {
  advanceMountains,
  createMountains,
  createRidgeProfile,
  createRidgeData,
  mountainVolume,
  mountainSharpness,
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
  // The full window of 128 frames, plus at most the frames the smoothly shown terrain trails behind.
  expect(state.peaks.length).toBeGreaterThanOrEqual(2048);
  expect(state.peaks.length).toBeLessThanOrEqual(2048 + 2 * 16);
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
    // Past the window plus the couple of frames the smoothly shown terrain trails behind.
    feed(state, frames, 88 + 2, renders);
    expect(state.peaks).not.toContain(point);
    return depth;
  });
  // Less than one sample step (30.2 / 128): the render rate only changes how closely the terrain trails.
  expect(Math.max(...depths) - Math.min(...depths)).toBeLessThan(30.2 / 128);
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
  // Both voices start on the same painted point, avoiding a texture seam at the vanishing point.
  // Align the horizon to a profile column to compare equal distances on either side under perspective.
  const aligned = createRidgeData(state, 1720, 800);
  expect(aligned.texture[136]).toBe(1);
  expect(aligned.texture[135]).toBeCloseTo(aligned.texture[137], 10);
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

it('offsets the incoming upper border by each channel volume and grows outward with sample history', () => {
  const state = createMountains(),
    frames = history(0.25),
    right = history(0.3);
  advanceMountains(state, frames, true, 1 / 60, right);
  const origin = coverVanishingPoint(1200, 800);
  const fresh = state.peaks.filter(point => point.depth === 32);
  expect(fresh).toHaveLength(2);
  fresh.forEach(point => {
    const projected = projectMountain(point, 1200, 800);
    expect(projected.x).toBe(origin.x * 1200);
    expect(projected.y).toBeCloseTo(origin.y * 800 - point.size * 800 * 0.65);
    expect(projectMountain({ ...point, size: 0 }, 1200, 800)).toEqual({
      x: origin.x * 1200,
      y: origin.y * 800,
      scale: 0,
    });
  });
  const incoming = fresh.map(point => projectMountain(point, 1200, 800));
  expect(incoming[1].scale).toBeGreaterThan(incoming[0].scale);
  const ridge = createRidgeData(state, 1200, 800);
  const centre = Math.round(origin.x * 256);
  expect(ridge.base[centre] - ridge.profile[centre]).toBeLessThan(origin.y);
  frames.unshift(frame(0.25));
  frames.pop();
  right.unshift(frame(0.3));
  right.pop();
  advanceMountains(state, frames, true, 1 / 60, right);
  fresh.forEach((point, index) => {
    const projected = projectMountain(point, 1200, 800);
    expect((projected.x - origin.x * 1200) * point.side).toBeGreaterThan(0);
    expect(projected.y).toBeLessThan(incoming[index].y);
    expect(projected.scale).toBeGreaterThan(incoming[index].scale);
  });
});

it('keeps quiet samples above the horizon throughout their history and zero samples on it', () => {
  const state = createMountains();
  advanceMountains(state, history(0.01), true, 1 / 60);
  for (const [width, height] of [
    [1200, 800],
    [390, 844],
  ]) {
    const origin = coverVanishingPoint(width, height);
    state.peaks.forEach(point => {
      expect(projectMountain(point, width, height).y).toBeLessThan(origin.y * height);
      expect(projectMountain({ ...point, size: 0 }, width, height).y).toBe(origin.y * height);
    });
    const ridge = createRidgeData(state, width, height);
    ridge.profile.forEach((value, index) => expect(ridge.base[index] - value).toBeLessThan(origin.y));
  }
});

it('projects approaching terrain with accelerating outward movement and matching height magnification', () => {
  const state = createMountains();
  advanceMountains(state, history(0.1), true, 1 / 60);
  const origin = coverVanishingPoint(1200, 800);
  for (const side of [-1, 1] as const) {
    const views = [0, 0.25, 0.5, 0.75].map(progress =>
      projectMountain({ ...state.peaks[0], side, depth: 32 - (32 - 1.8) * progress }, 1200, 800)
    );
    const steps = views.slice(1).map((view, index) => Math.abs(view.x - views[index].x));
    expect(steps[1]).toBeGreaterThan(steps[0]);
    expect(steps[2]).toBeGreaterThan(steps[1]);
    views.forEach(view => {
      const outward = ((view.x - origin.x * 1200) * side) / (1200 / 2 + 800 * 0.85);
      expect(view.scale / views[0].scale).toBeCloseTo(1 + (1 / 0.45 - 1) * outward);
      expect(view.y + view.scale).toBeCloseTo(origin.y * 800);
    });
  }
});

it('rounds rapid volume flutter into continuous slopes while still following sustained changes', () => {
  const state = createMountains(),
    frames = history(0.1);
  advanceMountains(state, frames, true, 1 / 60);
  const levels: number[] = [];
  for (let index = 0; index < 120; index++) {
    frames.unshift(frame(index % 2 ? 0.1 : 0.3));
    frames.pop();
    advanceMountains(state, frames, true, 1 / 60);
    levels.push(state.peaks[state.peaks.length - 1].size);
  }
  const steady = levels.slice(-40);
  expect(Math.max(...steady) - Math.min(...steady)).toBeLessThan(0.1);
  expect(Math.min(...steady)).toBeGreaterThan(0.2);
  feed(state, frames, 30);
  expect(state.peaks[state.peaks.length - 1].size).toBeGreaterThan(0.75);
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
  expect(at(62)).toBeCloseTo(0.5425);
  expect(at(66)).toBeCloseTo(0.555);
  expect(at(36)).toBeCloseTo(0);
  expect(at(64, 1)).toBe(0);
});

it('uses waveform brightness for peak shape independently of volume and phase', () => {
  const tone = (cycles: number, gain = 0.4) =>
    Float32Array.from({ length: 1024 }, (_, index) => gain * Math.sin((index / 1024) * Math.PI * cycles * 2));
  const bass = tone(3),
    treble = tone(70);
  expect(mountainVolume(bass)).toBeCloseTo(mountainVolume(treble));
  expect(mountainSharpness(treble)).toBeGreaterThan(mountainSharpness(bass) * 3);
  expect(mountainSharpness(treble.map(value => -value))).toBeCloseTo(mountainSharpness(treble));
  expect(mountainSharpness(tone(3, 0.1))).toBeCloseTo(mountainSharpness(bass));
  expect(mountainSharpness(frame(0))).toBe(0);
  expect(mountainSharpness([])).toBe(0);
  const slopes = [bass, treble].map(sound => {
    const state = createMountains();
    advanceMountains(state, history(0), true, 1 / 60);
    const peak = state.peaks.find(point => point.side === -1 && point.sample === 64);
    if (!peak) throw new Error('Missing ridge sample');
    peak.size = 0.6;
    peak.sharpness = mountainSharpness(sound);
    const levels = mountainLevels(state.peaks);
    return levels[state.peaks.findIndex(point => point.side === -1 && point.sample === 60)];
  });
  expect(slopes[0]).toBeGreaterThan(slopes[1]);
});
