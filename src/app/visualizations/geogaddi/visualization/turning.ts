/** How far back the level is compared with to find a beat, in samples. */
const BACK = 4;
/** Rises below this are not a beat. */
const QUIET = 0.012;
/** What a rise adds to the speed (radians per sample), and how much of its speed the tube keeps from one sample to the next. */
const KICK = 0.07;
const KEEP = 0.9;
/** The fastest it turns, in radians per sample. */
const FASTEST = 0.02;

/** The turning tube of the kaleidoscope: every beat gives it a push, then it comes to rest. */
export interface Turning {
  angle: number;
  previous: number;
  speed: number;
  /** Samples that have been heard. */
  heard: number;
}

export const createTurning = (): Turning => ({ angle: 0, previous: 0, speed: 0, heard: 0 });

/** The beat at a sample (0 the newest): by how much the bands have become louder on average. */
export const riseAt = (samples: Float32Array[], age: number) => {
  const now = samples[age];
  const before = samples[age + BACK];
  if (!now || !before) return 0;
  let rise = 0;
  for (let band = 0; band < now.length; band++) rise += Math.max(now[band] - before[band], 0);
  return Math.max(rise / now.length - QUIET, 0);
};

/** Hears the samples that have arrived since the last call. */
export const advanceTurning = (turning: Turning, samples: Float32Array[], received: number, intensity: number) => {
  const fresh = Math.min(received - turning.heard, samples.length);
  for (let age = fresh - 1; age >= 0; age--) {
    turning.speed = Math.min(turning.speed * KEEP + riseAt(samples, age) * KICK * intensity, FASTEST);
    turning.previous = turning.angle;
    turning.angle += turning.speed;
  }
  turning.heard = received;
};
