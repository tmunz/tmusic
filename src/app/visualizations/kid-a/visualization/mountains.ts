import { clampLevel } from './terrain';
import { coverVanishingPoint } from './perspective';

type Frames = ArrayLike<ArrayLike<number>>;
interface Voice {
  frame?: ArrayLike<number>;
  position: number;
}
export interface Mountain {
  id: number;
  side: -1 | 1;
  sample: number;
  depth: number;
  size: number;
  /** Material coordinate captured with the sample, so painted detail travels with the terrain. */
  texture: number;
}
export interface Mountains {
  nextId: number;
  /** Vertical release to the bottom; the painting always remains opaque. */
  height: number;
  reducedMotion: boolean;
  stereo: boolean;
  voices: [Voice, Voice];
  peaks: Mountain[];
}
const FAR = 32;
const NEAR = 1.8;

export const createMountains = (): Mountains => ({
  nextId: 0,
  height: 0,
  reducedMotion: false,
  stereo: false,
  voices: [{ position: 0 }, { position: 0 }],
  peaks: [],
});

/** Waveform RMS includes both polarities; a phase inversion must not change the terrain. */
export const mountainVolume = (frame: ArrayLike<number>): number => {
  let squares = 0;
  for (let index = 0; index < frame.length; index++) {
    const value = clampLevel(Math.abs(frame[index]));
    squares += value * value;
  }
  return frame.length ? Math.sqrt(squares / frame.length) : 0;
};

/** A short RMS envelope keeps the waveform's changing contour without drawing individual audio oscillations. */
export const mountainEnvelope = (frame: ArrayLike<number>): number[] => {
  const count = Math.min(8, frame.length);
  const volume = mountainVolume(frame);
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor((index * frame.length) / count);
    const end = Math.floor(((index + 1) * frame.length) / count);
    const section = Array.from({ length: end - start }, (_, offset) => frame[start + offset]);
    // Frame loudness defines broad slopes; local energy adds subdued detail.
    // Time-domain RMS needs more height than a spectrum magnitude to retain the cover's snowy silhouette.
    return clampLevel((volume * 0.85 + mountainVolume(section) * 0.15) * 2);
  });
};

/** Every frame adds a connected waveform envelope; only sample history controls its outward movement. */
export const advanceMountains = (
  state: Mountains,
  left: Frames,
  active: boolean,
  delta: number,
  right?: Frames,
  _sampleRate = 60,
  reducedMotion = false
): void => {
  if (!Number.isFinite(delta) || delta <= 0) return;
  state.reducedMotion = reducedMotion;
  if (!active) {
    state.height *= Math.exp(-Math.min(delta, 0.1) / 0.22);
    if (state.height < 0.0001) {
      state.height = 0;
      state.peaks = [];
      state.voices.forEach(voice => {
        voice.frame = undefined;
      });
    }
    return;
  }
  state.height = 1;
  if (state.stereo !== !!right) {
    state.stereo = !!right;
    state.voices = [{ position: 0 }, { position: 0 }];
    state.peaks = [];
  }
  const hear = (frames: Frames, channel: 0 | 1) => {
    if (!frames.length) return;
    const voice = state.voices[channel];
    if (voice.frame === frames[0]) return;
    const known = voice.frame ? Array.prototype.indexOf.call(frames, voice.frame) : -1;
    const count = known >= 0 ? known : frames.length;
    voice.frame = frames[0];
    voice.position += count;
    for (let ago = count - 1; ago >= 0; ago--) {
      const envelope = mountainEnvelope(frames[ago] ?? []);
      envelope.forEach((size, index) => {
        const sample = voice.position - ago - 1 + (index + 1) / envelope.length;
        const add = (side: -1 | 1) =>
          state.peaks.push({
            id: state.nextId++,
            side,
            sample,
            depth: FAR,
            size,
            texture: sample / Math.max(1, frames.length) + (side === 1 ? 0.5 : 0),
          });
        add(channel === 0 ? -1 : 1);
        if (!right) add(1);
      });
    }
  };
  hear(left, 0);
  if (right) hear(right, 1);
  state.peaks = state.peaks.filter(point => {
    const channel = point.side === -1 || !right ? 0 : 1;
    const window = channel === 0 ? left.length : (right?.length ?? left.length);
    const progress = (state.voices[channel].position - point.sample) / Math.max(1, window);
    point.depth = FAR - (FAR - NEAR) * progress;
    return progress < 1;
  });
};

export const projectMountain = (point: Mountain, width: number, height: number) => {
  const progress = clampLevel((FAR - point.depth) / (FAR - NEAR));
  const outward = progress ** 0.9;
  const origin = coverVanishingPoint(width, height);
  return {
    x: width * origin.x + point.side * (width / 2 + height * 0.85) * outward,
    y: height * (origin.y + (1.04 - origin.y) * outward),
    scale: height * (1 - Math.exp(-2.3 * point.size)) * outward ** 0.65,
  };
};

/** Give short transients angular shoulders, so a beat forms a mountain rather than a needle. */
export const mountainLevels = (points: Mountain[]): number[] => {
  const levels = points.map(point => point.size);
  for (const side of [-1, 1]) {
    for (const direction of [1, -1]) {
      let held = 0,
        previous: number | undefined;
      for (let at = 0; at < points.length; at++) {
        const index = direction === 1 ? at : points.length - 1 - at;
        const point = points[index];
        if (point.side !== side) continue;
        held = Math.max(point.size, held - Math.abs(point.sample - (previous ?? point.sample)) * 0.06);
        levels[index] = Math.max(levels[index], held);
        previous = point.sample;
      }
    }
  }
  return levels;
};

/** Interpolate adjacent samples into one unbroken, painted skyline, including the stereo centre. */
export const createRidgeData = (state: Mountains, width: number, height: number) => {
  const current = [0, 0];
  const levels = mountainLevels(state.peaks);
  const points = state.peaks
    .map((point, index) => {
      current[point.side === -1 ? 0 : 1] = point.size;
      const projected = projectMountain({ ...point, size: levels[index] }, width, height);
      return {
        x: projected.x,
        level: 1.04 - projected.y / height + projected.scale / height,
        texture: point.texture,
      };
    })
    .sort((a, b) => a.x - b.x);
  const texture: number[] = [];
  const base: number[] = new Array(257).fill(1.04);
  const centre = width * coverVanishingPoint(width, height).x;
  if (!points.length || !state.peaks.some(point => point.size > 0))
    return { profile: new Array(257).fill(0), texture: new Array(257).fill(0), base: new Array(257).fill(1.04) };
  let segment = 0;
  const profile = Array.from({ length: 257 }, (_, index) => {
    const x = (width * index) / 256;
    if (state.reducedMotion) {
      texture.push(index / 256);
      return clampLevel(current[x < centre ? 0 : 1] * 1.35) * 0.65 * state.height;
    }
    while (segment < points.length - 1 && points[segment + 1].x < x) segment++;
    const a = points[segment],
      b = points[Math.min(segment + 1, points.length - 1)];
    const blend = clampLevel((x - a.x) / Math.max(0.001, b.x - a.x));
    texture.push(a.texture * (1 - blend) + b.texture * blend);
    return (a.level * (1 - blend) + b.level * blend) * state.height;
  });
  return { profile, texture, base };
};

export const createRidgeProfile = (state: Mountains, width: number, height: number): number[] =>
  createRidgeData(state, width, height).profile;
