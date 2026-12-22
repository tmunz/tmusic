export interface FlightState {
  /** Newest-first spectra, retained when the provider clears its queue on stop. */
  samples: ArrayLike<number>[];
  opacity: number;
  intensity: number;
}

const clamp = (value: number, maximum = 1): number =>
  Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : 0;

const hasSignal = (frame: ArrayLike<number>): boolean => {
  for (let frequency = 0; frequency < frame.length; frequency++) {
    if (clamp(frame[frequency]) > 0.01) return true;
  }
  return false;
};

export const createFlight = (): FlightState => ({ samples: [], opacity: 0, intensity: 1 });

/** Preserve every frequency and history sample; only the appearance fades on play/stop. */
export const advanceFlight = (
  state: FlightState,
  frames: ArrayLike<ArrayLike<number>>,
  active: boolean,
  delta: number,
  intensity = 1
): void => {
  if (!Number.isFinite(delta) || delta <= 0) return;
  state.intensity = clamp(intensity, 2);
  if (state.intensity === 0) {
    state.opacity = 0;
    return;
  }

  // Copy the queue, not its immutable frames: SampleProvider empties the queue when playback stops.
  if (active) state.samples = Array.from(frames);
  const audible = active && state.samples.some(hasSignal);
  const target = audible ? 1 : 0;
  const seconds = target > state.opacity ? 0.06 : 0.3;
  state.opacity += (target - state.opacity) * -Math.expm1(-Math.min(delta, 0.1) / seconds);
  if (Math.abs(state.opacity - target) < 0.0001) state.opacity = target;
};
