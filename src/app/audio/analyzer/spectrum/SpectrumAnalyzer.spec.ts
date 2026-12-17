import { SpectrumAnalyzer } from './SpectrumAnalyzer';
import { SpectrumAnalyzerConfig, SpectrumAnalyzerSettingTypes } from './SpectrumAnalyzerConfigs';

const SAMPLE_RATE = 44100;
const C2 = 65.41;
const C4 = 261.63;
const E5 = 659.26;
const C6 = 1046.5;
const D6 = 1174.66;
// bands of a keyboard that starts at C2
const BAND_C4 = 24;
const BAND_E5 = 40;
const BAND_C6 = 48;

interface Tone {
  frequency: number;
  amplitude: number;
}

/** the sine waves that sound on each channel */
let sound: Tone[][] = [];

const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const lobe = (d: number) =>
  Math.abs(0.42 * sinc(d) + 0.25 * (sinc(d - 1) + sinc(d + 1)) + 0.04 * (sinc(d - 2) + sinc(d + 2)));

class FakeNode {
  connect(target: { channel?: number }, output: number = 0) {
    target.channel = output;
  }
}

class FakeAnalyser {
  fftSize = 2048;
  smoothingTimeConstant = 0.8;
  channel = 0;
  context = { sampleRate: SAMPLE_RATE };

  get frequencyBinCount() {
    return this.fftSize / 2;
  }

  /** the spectrum of the Blackman window of an AnalyserNode for the tones of its channel */
  getFloatFrequencyData(data: Float32Array) {
    const magnitudes = new Float64Array(data.length);
    for (const { frequency, amplitude } of sound[this.channel] ?? []) {
      const centre = (frequency / SAMPLE_RATE) * this.fftSize;
      for (
        let bin = Math.max(0, Math.floor(centre) - 6);
        bin <= Math.min(data.length - 1, Math.ceil(centre) + 6);
        bin++
      ) {
        magnitudes[bin] += (amplitude / 2) * lobe(bin - centre);
      }
    }
    magnitudes.forEach((magnitude, bin) => (data[bin] = 20 * Math.log10(magnitude)));
  }
}

class FakeAudioContext {
  static analysers: FakeAnalyser[] = [];
  sampleRate = SAMPLE_RATE;
  createMediaStreamSource = () => new FakeNode();
  createChannelSplitter = () => new FakeNode();
  createAnalyser = () => {
    const analyser = new FakeAnalyser();
    FakeAudioContext.analysers.push(analyser);
    return analyser;
  };
  close = jest.fn();
}

const keyboard: Partial<SpectrumAnalyzerSettingTypes> = {
  frequencyBands: 49,
  minFrequency: C2,
  maxFrequency: C6,
  chromaticScale: true,
};

/** Lets an analyzer listen for half a second (or some frames of a sixtieth) and returns its last frame. */
const listen = async (settings: Partial<SpectrumAnalyzerSettingTypes>, frames: number = 30) => {
  const analyzer = new SpectrumAnalyzer(new SpectrumAnalyzerConfig(settings));
  await analyzer.initialize({} as MediaStream);
  let data = analyzer.extractData();
  for (let frame = 0; frame < frames; frame++) {
    data = analyzer.extractData();
  }
  if (!data) {
    throw new Error('the analyzer gave no data');
  }
  return { analyzer, data };
};

const down = (bands: Float32Array) => Array.from(bands.keys()).filter(band => bands[band] > 0.25);

describe('SpectrumAnalyzer', () => {
  let now = 0;

  beforeEach(() => {
    now = 0;
    sound = [];
    FakeAudioContext.analysers = [];
    (global as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
    jest.spyOn(performance, 'now').mockImplementation(() => (now += 1000 / 60));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('with chromatic scale', () => {
    it('gives one band per key from the key of the lowest frequency', async () => {
      sound = [[{ frequency: C4, amplitude: 0.1 }]];

      const { data } = await listen(keyboard);

      expect(data.left).toHaveLength(49);
      expect(down(data.left)).toEqual([BAND_C4]);
      expect(data.left[BAND_C4]).toBeGreaterThan(0.5);
      expect(data.right).toBeNull();
    });

    it('listens to each channel with analysers of several lengths, without smoothing', async () => {
      await listen({ ...keyboard, stereo: true });

      [0, 1].forEach(channel => {
        const analysers = FakeAudioContext.analysers.filter(
          a => a.channel === channel && a.smoothingTimeConstant === 0
        );
        expect(analysers.map(a => a.fftSize)).toEqual([32768, 16384, 8192, 4096, 2048]);
      });
    });

    it('tells the notes of the two channels apart', async () => {
      sound = [[{ frequency: C4, amplitude: 0.1 }], [{ frequency: E5, amplitude: 0.1 }]];

      const { data } = await listen({ ...keyboard, stereo: true });

      expect(down(data.left)).toEqual([BAND_C4]);
      expect(down(data.right ?? new Float32Array())).toEqual([BAND_E5]);
    });

    it('shows nothing above the highest frequency', async () => {
      sound = [
        [
          { frequency: C6, amplitude: 0.1 },
          { frequency: D6, amplitude: 0.1 },
        ],
      ];

      const { data } = await listen({ ...keyboard, frequencyBands: 61 });

      expect(down(data.left)).toEqual([BAND_C6]);
    });

    it('moves the keys the more gently the higher the note smoothing', async () => {
      sound = [[{ frequency: C4, amplitude: 0.1 }]];
      const afterATenthOfASecond = async (noteSmoothing: number) =>
        (await listen({ ...keyboard, noteSmoothing }, 6)).data.left[BAND_C4];

      const atOnce = await afterATenthOfASecond(0);
      const normal = await afterATenthOfASecond(0.5);
      const gentle = await afterATenthOfASecond(1);

      expect(atOnce).toBeGreaterThan(0.5);
      expect(normal).toBeGreaterThan(0.05);
      expect(normal).toBeLessThan(0.5);
      expect(gentle).toBeGreaterThan(0);
      expect(gentle).toBeLessThan(normal / 2);
    });

    it('does not use the spectral contrast boost', async () => {
      sound = [
        [
          { frequency: C4, amplitude: 0.3 },
          { frequency: E5, amplitude: 0.03 },
        ],
      ];

      const plain = await listen(keyboard);
      const boosted = await listen({ ...keyboard, spectralContrastBoost: 0.9 });

      expect(Array.from(boosted.data.left)).toEqual(Array.from(plain.data.left));
      expect(down(plain.data.left)).toEqual([BAND_C4, BAND_E5]);
    });

    it('has nothing to give once it is cleaned up', async () => {
      const { analyzer } = await listen(keyboard);

      analyzer.cleanup();

      expect(analyzer.extractData()).toBeNull();
    });
  });

  it('averages the spectrum into bands without chromatic scale', async () => {
    sound = [[{ frequency: 1000, amplitude: 0.1 }]];

    const { data } = await listen({ frequencyBands: 8, minFrequency: 20, maxFrequency: 8000 });

    expect(data.left).toHaveLength(8);
    // 1000 Hz is in the second of eight bands up to 8000 Hz
    expect(data.left.indexOf(Math.max(...data.left))).toBe(1);
    expect(FakeAudioContext.analysers).toHaveLength(1);
  });
});
