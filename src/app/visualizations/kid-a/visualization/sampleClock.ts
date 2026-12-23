/** Frames the shown history trails the newest sample, so a late or doubled sample does not jerk the picture. */
export const LAG = 1.5;
/** Larger gaps (a new start, a hidden tab) are not replayed. */
export const MAX_LAG = 6;

export interface SampleClock {
  /** The newest frame seen, to count the frames that arrived since. */
  frame?: ArrayLike<number>;
  /** Frames received so far. */
  position: number;
  /** Smoothly running position that places the history on screen. */
  shown?: number;
}

/** Count the frames that arrived since the last call; frames[0] is the newest. */
export const hearFrames = (clock: SampleClock, frames: ArrayLike<ArrayLike<number>>): number => {
  if (!frames.length || clock.frame === frames[0]) return 0;
  const known = clock.frame ? Array.prototype.indexOf.call(frames, clock.frame) : -1;
  const count = known >= 0 ? known : frames.length;
  clock.frame = frames[0];
  clock.position += count;
  return count;
};

/**
 * Samples arrive on a timer that is not in step with the screen: some frames get none, some two. Moving by
 * whole samples makes sharp detail stutter. The shown position runs at the sample rate instead, slowly
 * corrected towards a small lag, and never passes the newest sample.
 */
export const followSamples = (clock: SampleClock, delta: number, rate: number): void => {
  const perSecond = Number.isFinite(rate) ? Math.max(1, rate) : 60;
  const lag = clock.position - (clock.shown ?? clock.position);
  clock.shown =
    clock.shown === undefined || lag > MAX_LAG || !Number.isFinite(delta)
      ? clock.position
      : Math.min(clock.position, clock.shown + Math.max(0, delta) * perSecond * Math.max(0, 1 + (lag - LAG) * 0.2));
};
