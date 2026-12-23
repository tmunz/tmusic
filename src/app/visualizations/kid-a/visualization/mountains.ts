import { clampLevel } from './terrain';
import { coverVanishingPoint } from './perspective';

type Frames = ArrayLike<ArrayLike<number>>;
interface Voice {
  frame?: ArrayLike<number>;
  position: number;
  /** Smoothly running position that places the terrain; it trails the newest sample by about LAG frames. */
  shown?: number;
  level?: number;
}
export interface Mountain {
  id: number;
  side: -1 | 1;
  sample: number;
  depth: number;
  size: number;
  /** Waveform brightness controls the width of the ridge surrounding this sample. */
  sharpness: number;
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
/** Frames the shown terrain trails the newest sample, so a late or doubled sample does not jerk the painting. */
const LAG = 1.5;
/** Larger gaps (a new start, a hidden tab) are not replayed. */
const MAX_LAG = 6;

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

/** Relative waveform motion distinguishes bass-heavy slopes from sharper, higher-frequency crags. */
export const mountainSharpness = (frame: ArrayLike<number>): number => {
  if (frame.length < 2) return 0;
  let motion = 0;
  const signed = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0);
  for (let index = 1; index < frame.length; index++)
    motion += Math.abs(signed(frame[index]) - signed(frame[index - 1]));
  const relative = motion / (frame.length - 1) / Math.max(0.0001, mountainVolume(frame) * 2.8);
  return clampLevel(Math.sqrt(relative) * 2);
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
  sampleRate = 60,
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
        voice.level = undefined;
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
      const sharpness = mountainSharpness(frames[ago] ?? []);
      const step = 1 / ((Number.isFinite(sampleRate) ? Math.max(1, sampleRate) : 60) * envelope.length);
      envelope.forEach((size, index) => {
        // Capture a continuous envelope once per sample, so render timing cannot make the mountains flutter.
        // Keep true silence exact, while rounding the attack and longer falling slope of audible peaks.
        const previous = voice.level ?? size;
        const response = 1 - Math.exp(-step / (size > previous ? 0.045 : 0.16));
        voice.level =
          Math.abs(size - previous) < 0.000001 || size === 0 ? size : previous + (size - previous) * response;
        const sample = voice.position - ago - 1 + (index + 1) / envelope.length;
        const add = (side: -1 | 1) =>
          state.peaks.push({
            id: state.nextId++,
            side,
            sample,
            depth: FAR,
            size: voice.level ?? size,
            sharpness,
            texture: sample / Math.max(1, frames.length),
          });
        add(channel === 0 ? -1 : 1);
        if (!right) add(1);
      });
    }
  };
  hear(left, 0);
  if (right) hear(right, 1);
  // Samples arrive on a timer that is not in step with the screen: some frames get none, some two. Moving
  // the terrain by whole samples made the sharp brush strokes stutter. The shown position runs at the
  // sample rate instead, slowly corrected towards a small lag, and never passes the newest sample.
  const rate = Number.isFinite(sampleRate) ? Math.max(1, sampleRate) : 60;
  state.voices.forEach(voice => {
    const lag = voice.position - (voice.shown ?? voice.position);
    voice.shown =
      voice.shown === undefined || lag > MAX_LAG
        ? voice.position
        : Math.min(voice.position, voice.shown + delta * rate * Math.max(0, 1 + (lag - LAG) * 0.2));
  });
  state.peaks = state.peaks.filter(point => {
    const channel = point.side === -1 || !right ? 0 : 1;
    const window = channel === 0 ? left.length : (right?.length ?? left.length);
    const voice = state.voices[channel];
    const progress = ((voice.shown ?? voice.position) - point.sample) / Math.max(1, window);
    point.depth = FAR - (FAR - NEAR) * progress;
    return progress < 1;
  });
};

export const projectMountain = (point: Mountain, width: number, height: number) => {
  const progress = clampLevel((FAR - point.depth) / (FAR - NEAR));
  // A camera approaching the terrain: equal steps through history cover more screen space as depth decreases.
  const magnification = 1 / (1 - 0.55 * progress);
  const outward = (magnification - 1) / (1 / 0.45 - 1);
  const origin = coverVanishingPoint(width, height);
  // The skyline is offset directly from the horizon by the sample, including at the newest history position.
  // Perspective enlarges that offset; it must never pull a nonzero sample back down to the vanishing point.
  const scale = height * clampLevel(point.size) * 0.65 * magnification;
  return {
    x: width * origin.x + point.side * (width / 2 + height * 0.85) * outward,
    y: height * origin.y - scale,
    scale,
  };
};

/** Give short transients angular shoulders, so a beat forms a mountain rather than a needle. */
export const mountainLevels = (points: Mountain[]): number[] => {
  const levels = points.map(point => point.size);
  for (const side of [-1, 1]) {
    for (const direction of [1, -1]) {
      let held = 0,
        sharpness = 0,
        previous: number | undefined;
      for (let at = 0; at < points.length; at++) {
        const index = direction === 1 ? at : points.length - 1 - at;
        const point = points[index];
        if (point.side !== side) continue;
        const slope = (0.025 + sharpness * 0.055) * (direction === 1 ? 0.9 : 1.15);
        held = Math.max(0, held - Math.abs(point.sample - (previous ?? point.sample)) * slope);
        if (point.size >= held) {
          held = point.size;
          sharpness = point.sharpness;
        }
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
        level: 1.04 - projected.y / height,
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
