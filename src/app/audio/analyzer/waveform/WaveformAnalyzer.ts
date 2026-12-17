import { AudioAnalyzer } from '../AudioAnalyzer';
import { WaveformAnalyzerConfig } from './WaveformAnalyzerConfig';
import { findStableOffset } from './WaveformStabilizer';

export class WaveformAnalyzer extends AudioAnalyzer<WaveformAnalyzerConfig> {
  private stabilizerReference: Float32Array | null = null;
  private stabilizerMix: Float32Array | null = null;

  calculateFftSize(): number {
    // stabilizing needs more history to find a window that matches the previous frame
    const frames = this.config.stabilize ? 4 : 2;
    const targetSize = Math.max(512, this.config.frameSize * frames);
    const nextPowerOf2 = Math.pow(2, Math.ceil(Math.log2(targetSize)));
    return Math.min(32768, Math.max(512, nextPowerOf2));
  }

  getDefaultValue(): number {
    return 0.0;
  }

  initializeBuffers(analyser: AnalyserNode): Float32Array {
    return new Float32Array(analyser.fftSize);
  }

  protected configureSmoothness(analyser: AnalyserNode): void {
    analyser.smoothingTimeConstant = 0;
  }

  cleanup(): void {
    super.cleanup();
    this.stabilizerReference = null;
    this.stabilizerMix = null;
  }

  extractData(): { left: Float32Array; right: Float32Array | null } | null {
    if (this.analyserLeftRef && this.audioDataLeftRef) {
      const frameSize = this.config.frameSize;
      const left = this.audioDataLeftRef;
      this.analyserLeftRef.getFloatTimeDomainData(left as Float32Array<ArrayBuffer>);

      let right: Float32Array | null = null;
      if (this.config.stereo && this.analyserRightRef && this.audioDataRightRef instanceof Float32Array) {
        right = this.audioDataRightRef;
        this.analyserRightRef.getFloatTimeDomainData(right as Float32Array<ArrayBuffer>);
      }

      const offset = this.config.stabilize ? this.getStableOffset(left, right) : 0;
      return {
        left: left.slice(offset, offset + frameSize),
        right: right ? right.slice(offset, offset + frameSize) : null,
      };
    }
    return null;
  }

  // Both channels share one offset (based on their mix), so that they stay in sync
  private getStableOffset(left: Float32Array, right: Float32Array | null): number {
    const frameSize = this.config.frameSize;
    let source = left;
    if (right) {
      if (this.stabilizerMix?.length !== left.length) {
        this.stabilizerMix = new Float32Array(left.length);
      }
      source = this.stabilizerMix;
      for (let i = 0; i < left.length; i++) {
        source[i] = left[i] + right[i];
      }
    }

    if (this.stabilizerReference?.length !== frameSize) {
      this.stabilizerReference = new Float32Array(frameSize);
    }
    const offset = findStableOffset(source, this.stabilizerReference);
    this.stabilizerReference.set(source.subarray(offset, offset + frameSize));
    return offset;
  }
}
