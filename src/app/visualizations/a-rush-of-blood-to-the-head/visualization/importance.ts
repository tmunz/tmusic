import { typicalLevel } from '../../../sampleProvider/loudness';
import { Channel, SampleProvider } from '../../../sampleProvider/SampleProvider';

/** How much louder than in normal music a sound has to be to throw a point off, and to throw it as far as it goes. */
const THROW = { from: -0.03, to: 0.11 };

/** The importance of what each band has heard, moving evenly from one sample to the next. */
export class Importance {
  shown: Float32Array = new Float32Array(1);
  private now: Float32Array = new Float32Array(1);
  private before: Float32Array = new Float32Array(1);
  private received: number | undefined = undefined;

  hear(sampleProvider: SampleProvider, lag: number) {
    const { frameSize, received } = sampleProvider;
    if (received !== this.received || frameSize !== this.now.length) {
      this.before = frameSize === this.now.length ? this.now : new Float32Array(frameSize);
      this.now = sampleProvider.getImportance(Channel.MONO, (level, band) => {
        const louder = level - typicalLevel((band + 0.5) / frameSize);
        const thrown = Math.min(Math.max((louder - THROW.from) / (THROW.to - THROW.from), 0), 1);
        return thrown * thrown * (3 - 2 * thrown);
      });
      this.received = received;
    }
    this.shown = this.now.map((now, band) => now + (this.before[band] - now) * lag);
  }
}
