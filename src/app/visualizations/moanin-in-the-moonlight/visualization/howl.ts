/** Where the wolf bends on the cover (px of the 1000 px cover, x to the right, y down): where its neck leaves the
 * body, and where the head sits on the neck. */
export const NECK = { x: 285, y: 575 };
export const SKULL = { x: 312, y: 494 };
/** Its chest, which the bass fills, and how far around it (px). */
export const CHEST = { x: 262, y: 640, r: 95 };
/** Where its tail leaves the body and where the tail's tip lies. */
export const TAIL = { x: 205, y: 738 };
export const TAIL_TIP = { x: 35, y: 795 };

/** The angles of head and neck (radians, positive bows them forward) at rest, where the wolf sits upright and looks
 * straight ahead, and in a full howl, a little higher than on the cover (where both are 0). */
export const REST = { head: 0.95, neck: -0.08 };
export const HOWL = { head: -0.1, neck: 0 };
/** How far a beat swings the tail up (radians). */
export const TAIL_SWING = 0.6;

/** Band levels of normal music between which the chest fills (bass) and the fur ruffles (highs). */
export const BASS_RANGE = [0.35, 0.6] as const;
export const HIGHS_RANGE = [0.12, 0.4] as const;

/** The parts of the spectrum (shares of the bands, which run evenly up to 10 kHz) that hold the bass, the drum and
 * bass notes of the beat, the tones the wolf howls along with (from about 440 Hz to 4 kHz), and the highs. */
export const BASS = [0, 0.2] as const;
export const BEAT = [0, 0.03] as const;
export const TONES = [0.044, 0.41] as const;
export const HIGHS = [0.55, 1] as const;

type Frame = ArrayLike<number>;

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The mean of a frame's bands between two shares of its length. */
export const bandMean = (frame: Frame | undefined, [from, to]: readonly [number, number]) => {
  if (!frame || frame.length === 0) return 0;
  const first = Math.min(Math.floor(from * frame.length), frame.length - 1);
  const last = Math.max(first + 1, Math.ceil(to * frame.length));
  let sum = 0;
  for (let i = first; i < last; i++) sum += frame[i];
  return sum / (last - first);
};

/** How much a frame counts that arrived `age` samples ago: it fades in after arriving and out before leaving. */
const presence = (age: number, samples: number, fade: number) =>
  Math.max(0, Math.min(age / fade, 1, (samples - age) / fade));

/**
 * The mean of `of` over the newest `samples` frames, each weighted by its presence. `shown` is how far the shown time
 * has moved on from the newest sample (0 to 1), so the mean changes smoothly, also when a sample arrives.
 */
export const faded = (frames: Frame[], shown: number, samples: number, fade: number, of: (frame: Frame) => number) => {
  let sum = 0;
  let weights = 0;
  for (let k = 0; k < Math.min(samples, frames.length); k++) {
    const weight = presence(k + shown, samples, fade);
    sum += weight * of(frames[k]);
    weights += weight;
  }
  return weights > 0 ? sum / weights : 0;
};

/** Where a level lies between the two ends of a range (0 to 1, eased). */
export const within = (level: number, [low, high]: readonly [number, number]) => smoothstep(low, high, level);

/** Frames before a frame that it has to be louder than to count as an onset, and by how much. */
const ONSET_FRAMES = 3;
const ONSET_MARGIN = 0.015;
/** How much an onset across the whole spectrum (a snare, a chord) counts beside one in the bass. */
const WIDE = 1.5;

const rise = (frames: Frame[], k: number, band: number) => {
  let before = 0;
  for (let i = k + 1; i <= k + ONSET_FRAMES; i++) before = Math.max(before, frames[i][band]);
  return Math.max(0, frames[k][band] - before - ONSET_MARGIN);
};

/** How strongly the music sets in with the frame that arrived `k` samples ago. */
export const onset = (frames: Frame[], k: number) => {
  if (k + ONSET_FRAMES >= frames.length) return 0;
  const bands = frames[k].length;
  const low = Math.max(1, Math.round(BEAT[1] * bands));
  let bass = 0;
  let wide = 0;
  for (let b = 0; b < bands; b++) {
    const up = rise(frames, k, b);
    wide += up;
    if (b < low) bass += up;
  }
  return bass / low + (WIDE * wide) / bands;
};

/** Samples after a beat at which the tail is highest, and after which it lies still again. */
const SWING_TOP = 4;
const SWING_SAMPLES = 40;
/** The onset that swings the tail well up, and how much the strong ones stand out from the weak ones. */
const STRONG = 0.13;
const ACCENT = 1.6;

/** How far the beats of the last moments have swung the tail up (0 to 1): fast up, slower down. */
export const swing = (frames: Frame[], shown: number) => {
  let sum = 0;
  for (let k = 0; k < Math.min(SWING_SAMPLES, frames.length); k++) {
    const t = (k + shown) / SWING_TOP;
    sum += onset(frames, k) * t * Math.exp(1 - t);
  }
  return 1 - Math.exp(-Math.pow(sum / STRONG, ACCENT));
};

/** Where beside a tone it has to be quieter (shares of the bands, about 190 to 310 Hz away): there lie the overtones of
 * a low note, so only a high tone stands alone. */
const BESIDE = [0.019, 0.031] as const;
/** How far a tone stands out (in level) when it is as clear as can be. */
const CLEAR = 0.24;

/** How clearly a high tone stands out of a frame in a band: hiss, drums and the overtones of low notes do not. */
const tone = (frame: Frame, band: number) => {
  let beside = 0;
  for (let d = Math.max(1, Math.round(BESIDE[0] * frame.length)); d <= Math.max(1, BESIDE[1] * frame.length); d++) {
    beside = Math.max(beside, frame[band - d] ?? 0, frame[band + d] ?? 0);
  }
  return Math.min(Math.max(frame[band] - beside, 0), CLEAR);
};

/** Newest samples over which a tone has to last to lift the head fully, and over how many each fades in and out. */
const HELD_SAMPLES = 54;
const HELD_FADE = 6;
/** How clear tones are over that time in music without long high ones, and with them. */
export const HELD_RANGE = [0.07, 0.18] as const;

/** The clearest high tone held over the last moments: the longer it lasts and the higher it is, the more it counts. */
export const held = (frames: Frame[], shown: number) => {
  const bands = frames[0]?.length ?? 0;
  const first = Math.floor(TONES[0] * bands);
  const last = Math.min(Math.ceil(TONES[1] * bands), bands);
  const samples = Math.min(HELD_SAMPLES, frames.length);
  const sums = new Float32Array(bands);
  let weights = 0;
  for (let k = 0; k < samples; k++) {
    const weight = presence(k + shown, samples, HELD_FADE);
    weights += weight;
    let [below, here] = [0, tone(frames[k], first)];
    for (let b = first; b < last; b++) {
      const above = b + 1 < last ? tone(frames[k], b + 1) : 0;
      // with its neighbours: the vibrato of a voice wanders between bands
      sums[b] += weight * Math.max(below, here, above);
      [below, here] = [here, above];
    }
  }
  let clearest = 0;
  for (let b = first; b < last; b++) {
    const height = 0.7 + 0.3 * smoothstep(TONES[0], 2.5 * TONES[0], b / bands);
    clearest = Math.max(clearest, height * sums[b]);
  }
  return weights > 0 ? clearest / weights : 0;
};

/** How far the wolf lifts its head (0 looking ahead, 1 howling, a little more with more intensity). */
export const lift = (frames: Frame[], shown: number, intensity = 1) =>
  Math.min(within(held(frames, shown), HELD_RANGE) * intensity, 1.2);

/** The angles of head and neck at a lift. */
export const pose = (lifted: number) => ({
  head: REST.head + (HOWL.head - REST.head) * lifted,
  neck: REST.neck + (HOWL.neck - REST.neck) * lifted,
});
