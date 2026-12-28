import { typicalLevel } from '../../../sampleProvider/loudness';

/** Levels below this are noise. */
const SILENT = 0.2;
/** How much of the way between the quietest and the loudest is forgotten per sample, and the least there is. */
const ADAPTS = 0.0004;
const LEAST_RANGE = 0.1;

/** How much every band stands out in every sample, 0 to 1. A sample keeps its values for as long as it is remembered. */
export class Levels {
  /** row by row, the newest sample first */
  data: Float32Array;
  private quietest?: Float32Array;
  private loudest?: Float32Array;

  constructor(
    readonly bands: number,
    readonly size: number
  ) {
    this.data = new Float32Array(bands * size);
  }

  hear(sample: Float32Array) {
    const { bands, data } = this;
    this.quietest ??= sample.slice();
    this.loudest ??= sample.slice();
    data.copyWithin(bands, 0, data.length - bands);
    for (let band = 0; band < bands; band++) {
      const level = sample[band];
      const quietest = (this.quietest[band] = Math.min(level, this.quietest[band] + ADAPTS));
      const loudest = (this.loudest[band] = Math.max(level, this.loudest[band] - ADAPTS));
      // music that is always loud has its beats too
      const within = (level - quietest) / Math.max(LEAST_RANGE, loudest - quietest);
      const louder = level - typicalLevel((band + 0.5) / bands);
      const share = Math.min(1, Math.max(0.25, 0.8 + louder * 2.5));
      data[band] = level < SILENT ? 0 : Math.min(1, Math.max(0, within)) ** 2.4 * share;
    }
  }
}
