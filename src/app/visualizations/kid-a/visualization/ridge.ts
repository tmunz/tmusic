import { clampLevel } from './terrain';
import { SampleClock, followSamples, hearFrames } from './sampleClock';

type Frame = ArrayLike<number>;
type Frames = ArrayLike<Frame>;

/** Skyline points per waveform frame. */
export const POINTS_PER_FRAME = 8;
/** Seconds the skyline takes to rise to a louder sound and to fall after it. */
const ATTACK = 0.045;
const RELEASE = 0.16;
/** Levels per frame of history by which a summit's slopes fall towards newer and older sound. */
const SLOPE_NEWER = 0.045;
const SLOPE_OLDER = 0.06;
/** Seconds the ridge takes to sink below the view after the input stops. */
const SINK = 0.22;

/**
 * The ridge is the recent waveform history: the left channel forms the left half and the right channel the
 * right half (mono forms both), the newest sound at the vanishing point and older sound further out.
 */
export interface Ridge {
  /** Smoothly running sample position: the history glides outward instead of stepping per arriving frame. */
  clock: SampleClock;
  /** 1 while sound plays; sinks to 0 after it stops. */
  fade: number;
  /** Skyline levels of the left and the right half, newest first, POINTS_PER_FRAME per history frame. */
  levels: [Float32Array, Float32Array];
  reducedMotion: boolean;
}

export const createRidge = (): Ridge => ({
  clock: { position: 0 },
  fade: 0,
  levels: [new Float32Array(0), new Float32Array(0)],
  reducedMotion: false,
});

/** Waveform RMS includes both polarities; a phase inversion must not change the terrain. */
export const mountainVolume = (frame: Frame, start = 0, end = frame.length): number => {
  let squares = 0;
  for (let index = start; index < end; index++) {
    const value = clampLevel(Math.abs(frame[index]));
    squares += value * value;
  }
  return end > start ? Math.sqrt(squares / (end - start)) : 0;
};

/** A short RMS envelope keeps the waveform's changing contour without drawing individual audio oscillations. */
export const mountainEnvelope = (frame: Frame): number[] => {
  const count = Math.min(POINTS_PER_FRAME, frame.length);
  const volume = mountainVolume(frame);
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor((index * frame.length) / count);
    const end = Math.floor(((index + 1) * frame.length) / count);
    // Frame loudness defines broad slopes; local energy adds subdued detail.
    return clampLevel((volume * 0.85 + mountainVolume(frame, start, end) * 0.15) * 2);
  });
};

// A frame never changes once it has arrived, so its envelope is computed once.
const envelopes = new WeakMap<object, number[]>();
const envelopeOf = (frame: Frame): number[] => {
  const known = envelopes.get(frame);
  if (known) return known;
  const envelope = mountainEnvelope(frame);
  envelopes.set(frame, envelope);
  return envelope;
};

/** One half of the skyline, newest first, from the waveform frames (newest first). */
export const ridgeLevels = (frames: Frames, rate: number, reducedMotion = false): Float32Array => {
  const levels = new Float32Array(frames.length * POINTS_PER_FRAME);
  const step = 1 / (Math.max(1, rate) * POINTS_PER_FRAME);
  const rise = 1 - Math.exp(-step / ATTACK),
    fall = 1 - Math.exp(-step / RELEASE);
  // Smooth forward in time, from the oldest frame; true silence stays exactly zero.
  let level = 0;
  for (let age = frames.length - 1; age >= 0; age--) {
    const envelope = envelopeOf(frames[age]);
    for (let point = 0; point < POINTS_PER_FRAME; point++) {
      const value = envelope[Math.min(point, envelope.length - 1)] ?? 0;
      level =
        age === frames.length - 1 && point === 0 ? value : level + (value - level) * (value > level ? rise : fall);
      if (value === 0) level = 0;
      levels[age * POINTS_PER_FRAME + POINTS_PER_FRAME - 1 - point] = level;
    }
  }
  // Without movement, the whole half stands at the current level.
  if (reducedMotion) return levels.fill(levels[0] ?? 0);
  // Loud moments become mountains with sloping shoulders rather than needles.
  for (const [from, direction, slope] of [
    [levels.length - 1, -1, SLOPE_NEWER],
    [0, 1, SLOPE_OLDER],
  ]) {
    let held = 0;
    for (let index = from; index >= 0 && index < levels.length; index += direction) {
      held = Math.max(levels[index], held - slope / POINTS_PER_FRAME);
      levels[index] = held;
    }
  }
  return levels;
};

export const advanceRidge = (
  ridge: Ridge,
  left: Frames,
  active: boolean,
  delta: number,
  right?: Frames,
  rate = 60,
  reducedMotion = false
): void => {
  if (!Number.isFinite(delta) || delta < 0) return;
  if (!active) {
    // The ridge freezes and sinks; its history is kept until it is gone.
    ridge.fade *= Math.exp(-Math.min(delta, 0.1) / SINK);
    if (ridge.fade < 0.0001) ridge.fade = 0;
    return;
  }
  const perSecond = Number.isFinite(rate) ? Math.max(1, rate) : 60;
  ridge.fade = 1;
  ridge.reducedMotion = reducedMotion;
  hearFrames(ridge.clock, left);
  followSamples(ridge.clock, delta, perSecond);
  if (reducedMotion) ridge.clock.shown = ridge.clock.position;
  ridge.levels = [ridgeLevels(left, perSecond, reducedMotion), ridgeLevels(right ?? left, perSecond, reducedMotion)];
};

/** Frames the shown history trails the newest frame (fractional, so the ridge glides). */
export const ridgeLag = (ridge: Ridge): number =>
  ridge.reducedMotion ? 0 : ridge.clock.position - (ridge.clock.shown ?? ridge.clock.position);
