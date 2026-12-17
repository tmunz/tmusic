import { AudioAnalyzer } from '../AudioAnalyzer';
import { nearestKey, NoteResolver } from './NoteResolver';
import { SpectrumAnalyzerConfig } from './SpectrumAnalyzerConfigs';

/** In chromatic mode each channel is listened to by several analysers, from which a NoteResolver picks the notes. */
interface NoteChannel {
  resolver: NoteResolver;
  analysers: AnalyserNode[];
  spectra: Float32Array<ArrayBuffer>[];
}

/** seconds a key takes for most of its way down and up at full note smoothing */
const NOTE_ATTACK = 0.5;
const NOTE_RELEASE = 1;
/** the AnalyserNode that every analyzer gets is not used for notes: keep it small */
const UNUSED_FFT_SIZE = 512;

export class SpectrumAnalyzer extends AudioAnalyzer<SpectrumAnalyzerConfig> {
  private readonly REFERENCE_FREQUENCY = 440; // 440 hz => A4
  private referenceNoteIndex: number = -1;
  private noteChannels: (NoteChannel | undefined)[] = [];

  constructor(config: SpectrumAnalyzerConfig) {
    super(config);
    this.referenceNoteIndex = this.calculateReferenceNoteIndex();
  }

  calculateFftSize(): number {
    if (this.config.chromaticScale) {
      return UNUSED_FFT_SIZE;
    }
    const minSize = this.config.frameSize * 4;
    const targetSize = Math.max(512, minSize);
    const nextPowerOf2 = Math.pow(2, Math.ceil(Math.log2(targetSize)));
    return Math.min(16384, Math.max(512, nextPowerOf2));
  }

  getDefaultValue(): number {
    return 0;
  }

  initializeBuffers(analyser: AnalyserNode): Float32Array {
    return new Float32Array(analyser.frequencyBinCount);
  }

  protected configureSmoothness(analyser: AnalyserNode): void {
    analyser.smoothingTimeConstant = 0.8;
  }

  private calculateReferenceNoteIndex(): number {
    if (this.config.chromaticScale) {
      return -Math.round(12 * Math.log2(this.config.minFrequency / this.REFERENCE_FREQUENCY));
    }
    return -1;
  }

  protected override connectChannel(node: AudioNode, output: number, channel: number): void {
    const audioContext = this.audioContext;
    if (!this.config.chromaticScale || !audioContext) {
      return;
    }
    const smoothing = Math.max(0, Math.min(1, this.config.noteSmoothing ?? 0.5));
    const resolver = new NoteResolver(audioContext.sampleRate, {
      attack: NOTE_ATTACK * smoothing,
      release: NOTE_RELEASE * smoothing,
    });
    const analysers = resolver.resolutions.map(({ fftSize }) => {
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = fftSize;
      analyser.smoothingTimeConstant = 0; // the resolver follows the notes over time itself
      node.connect(analyser, output);
      return analyser;
    });
    this.noteChannels[channel] = {
      resolver,
      analysers,
      spectra: analysers.map(analyser => new Float32Array(analyser.frequencyBinCount)),
    };
  }

  override cleanup(): void {
    this.noteChannels = [];
    super.cleanup();
  }

  private extractNotes(channel: number): Float32Array | null {
    const noteChannel = this.noteChannels[channel];
    if (!noteChannel) {
      return null;
    }
    const { resolver, analysers, spectra } = noteChannel;
    analysers.forEach((analyser, index) => analyser.getFloatFrequencyData(spectra[index]));

    const firstKey = nearestKey(this.config.minFrequency);
    const keys = new Float32Array(this.config.frameSize);
    resolver.resolve(spectra, performance.now() / 1000, keys, firstKey);
    keys.fill(0, Math.max(0, Math.min(keys.length, nearestKey(this.config.maxFrequency) - firstKey + 1)));
    return keys;
  }

  extractData(): { left: Float32Array; right: Float32Array | null } | null {
    if (this.config.chromaticScale) {
      const left = this.extractNotes(0);
      return left ? { left, right: this.config.stereo ? this.extractNotes(1) : null } : null;
    }
    if (this.analyserLeftRef && this.audioDataLeftRef) {
      let frequencyDataLeft: Float32Array;
      this.analyserLeftRef.getFloatFrequencyData(this.audioDataLeftRef as Float32Array<ArrayBuffer>);
      frequencyDataLeft = this.audioDataLeftRef;
      const nyquist = this.analyserLeftRef.context.sampleRate / 2;
      const minIndex = Math.max(0, Math.floor((this.config.minFrequency / nyquist) * frequencyDataLeft.length));
      const maxIndex = Math.min(
        frequencyDataLeft.length - 1,
        Math.floor((this.config.maxFrequency / nyquist) * frequencyDataLeft.length)
      );

      const bandsLeft = this.processFrequencyData(frequencyDataLeft, minIndex, maxIndex);

      if (this.config.stereo && this.analyserRightRef && this.audioDataRightRef) {
        let frequencyDataRight: Float32Array;

        this.analyserRightRef.getFloatFrequencyData(this.audioDataRightRef as Float32Array<ArrayBuffer>);
        frequencyDataRight = this.audioDataRightRef;

        const bandsRight = this.processFrequencyData(frequencyDataRight, minIndex, maxIndex);
        return { left: bandsLeft, right: bandsRight };
      } else {
        return { left: bandsLeft, right: null };
      }
    }
    return null;
  }

  private processFrequencyData(
    frequencyData: Uint8Array | Float32Array,
    minIndex: number,
    maxIndex: number
  ): Float32Array {
    const bands = new Float32Array(this.config.frameSize);

    if (bands.length === 0) {
      return bands;
    }

    const normalize = (value: number, index: number): number => {
      // Float frequency data is in dB, typically -100 to 0
      // Convert to 0-1 range
      const minDb = -100;
      const maxDb = 0;
      return Math.max(0, Math.min(1, (value - minDb) / (maxDb - minDb)));
    };

    const slicedData = frequencyData.slice(minIndex, maxIndex + 1);
    const bandSize = slicedData.length / this.config.frameSize;

    for (let i = 0; i < this.config.frameSize; i++) {
      const startIdx = Math.floor(i * bandSize);
      const endIdx = Math.floor((i + 1) * bandSize);
      let sum = 0;

      for (let j = startIdx; j < endIdx && j < slicedData.length; j++) {
        sum += normalize(slicedData[j], j + minIndex);
      }

      const count = Math.max(1, endIdx - startIdx);
      bands[i] = sum / count;
    }

    if (this.config.spectralContrastBoost > 0) {
      for (let i = 0; i < bands.length; i++) {
        bands[i] = Math.pow(bands[i], 1 / (1 - this.config.spectralContrastBoost * 0.9));
      }
    }

    return bands;
  }

  override createSampleProvider(bands: number) {
    const provider = super.createSampleProvider(bands);
    provider.referenceNoteIndex = this.referenceNoteIndex;
    return provider;
  }
}
