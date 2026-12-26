/** Where the wolf bends on the cover (px of the 1000 px cover, x to the right, y down). */
export const NECK = { x: 285, y: 575 };
/** The tip of its muzzle: the neck bends more the closer a point lies to it. */
export const MUZZLE = { x: 352, y: 392 };
/** Its chest, which the bass fills, and how far around it (px). */
export const CHEST = { x: 262, y: 640, r: 95 };
/** Where its tail leaves the body and where the tail's tip lies. */
export const TAIL = { x: 205, y: 728 };
export const TAIL_TIP = { x: 35, y: 795 };

/** The head's angle (radians, positive bows it forward) in silence, where the wolf rests, and at loud music, where it
 * stretches its muzzle even higher than on the cover. */
export const REST_ANGLE = 0.3;
export const HOWL_ANGLE = -0.08;
/** Loudness (mean band level) from which the wolf starts to lift its head, and at which it howls fully: normal music
 * runs from about .25 to .45. */
export const QUIET = 0.18;
export const LOUD = 0.46;
/** How much a moment's loudness above the music's recent loudness lifts the head on top (per unit of loudness), and
 * how much of the lift such an accent may add at most: the wolf howls up on the accents. */
export const ACCENT = 4;
export const ACCENT_LIFT = 0.35;

/** Band levels of normal music between which the chest fills (bass), the tail rises (mids) and the fur ruffles
 * (highs). */
export const BASS_RANGE = [0.35, 0.6] as const;
export const MIDS_RANGE = [0.25, 0.48] as const;
export const HIGHS_RANGE = [0.12, 0.4] as const;

/** The parts of the spectrum (shares of the bands) the chest, the tail and the fur follow. */
export const BASS = [0, 0.2] as const;
export const MIDS = [0.2, 0.55] as const;
export const HIGHS = [0.55, 1] as const;

/** The mean of a frame's bands between two shares of its length. */
export const bandMean = (frame: ArrayLike<number> | undefined, [from, to]: readonly [number, number]) => {
  if (!frame || frame.length === 0) return 0;
  const first = Math.min(Math.floor(from * frame.length), frame.length - 1);
  const last = Math.max(first + 1, Math.ceil(to * frame.length));
  let sum = 0;
  for (let i = first; i < last; i++) sum += frame[i];
  return sum / (last - first);
};

/**
 * The mean of `of` over the newest `samples` frames, each weighted by how far it has faded in after arriving and out
 * before leaving (over `fade` samples). `shown` is how far the shown time has moved on from the newest sample (0 to 1),
 * so the mean changes smoothly, also when a sample arrives.
 */
export const faded = (
  frames: ArrayLike<number>[],
  shown: number,
  samples: number,
  fade: number,
  of: (frame: ArrayLike<number>) => number
) => {
  let sum = 0;
  let weights = 0;
  for (let k = 0; k < Math.min(samples, frames.length); k++) {
    const age = k + shown;
    const weight = Math.max(0, Math.min(age / fade, 1, (samples - age) / fade));
    sum += weight * of(frames[k]);
    weights += weight;
  }
  return weights > 0 ? sum / weights : 0;
};

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Where a level lies between the two ends of a range (0 to 1, eased). */
export const within = (level: number, [low, high]: readonly [number, number]) => smoothstep(low, high, level);

/**
 * How far the wolf lifts its head (0 resting, 1 howling, more with more intensity) at the music's recent loudness and
 * the loudness of its newest moment: the louder the music the higher the head, and an accent lifts it further.
 */
export const lift = (recent: number, moment: number, intensity = 1) =>
  (smoothstep(QUIET, LOUD, recent) * (1 - ACCENT_LIFT) + ACCENT_LIFT * clamp01((moment - recent) * ACCENT)) * intensity;

/** The head's angle at a lift. */
export const headAngle = (lifted: number) => REST_ANGLE + (HOWL_ANGLE - REST_ANGLE) * lifted;
