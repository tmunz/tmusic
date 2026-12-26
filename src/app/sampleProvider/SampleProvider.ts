export type ActiveListener = (active: boolean) => void;

export enum Channel {
  MONO = 0,
  // mono is read from the left channel
  // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
  LEFT = 0,
  RIGHT = 1,
}

export class SampleProvider {
  private _active = false;
  private _frameSize = 1;
  private _defaultValue = 0;
  private _activeListeners: ActiveListener[] = [];
  private _stereo = false;
  private _referenceNoteIndex = -1; // only used for chromatic scale to determine which note is the closest to reference A4 (440Hz)
  private _queues: Float32Array[][] = [[], []]; // [Left/Mono channel, Right channel]
  private _sampleRate: number;
  private _size: number;
  private _received = 0;
  private _newestAt?: number;
  private _period: number;
  private _held = 0;

  constructor(size: number, sampleRate: number, defaultValue: Float32Array = new Float32Array(1)) {
    if (size <= 0) {
      throw new Error('Queue size must be greater than 0.');
    }
    this._size = size;
    this._sampleRate = sampleRate;
    this._period = 1000 / sampleRate;
    this._frameSize = defaultValue.length;
    this._defaultValue = defaultValue[0] ?? 0;
    this._queues[Channel.LEFT] = new Array(size).fill(defaultValue);
    this._queues[Channel.RIGHT] = new Array(size).fill(defaultValue);
  }

  get active() {
    return this._active;
  }

  onActiveChange(listener: ActiveListener) {
    this._activeListeners.push(listener);
    return () => {
      this._activeListeners = this._activeListeners.filter(l => l !== listener);
    };
  }

  private _emitActiveChange() {
    for (const listener of this._activeListeners) {
      listener(this._active);
    }
  }

  get stereo() {
    return this._stereo;
  }

  set stereo(value: boolean) {
    this._stereo = value;
  }

  get frameSize() {
    return this._frameSize;
  }

  get rps() {
    return this._active ? this._sampleRate / this._size : 0;
  }

  get referenceNoteIndex() {
    return this._referenceNoteIndex;
  }

  set referenceNoteIndex(value: number) {
    this._referenceNoteIndex = value;
  }

  get sampleSize() {
    return this._size;
  }

  get samples() {
    return this._queues[Channel.MONO];
  }

  get samplesLeft() {
    return this._queues[Channel.LEFT];
  }

  get samplesRight() {
    return this._queues[Channel.RIGHT];
  }

  /** Samples received while active, so the newest one is number received - 1. */
  get received() {
    return this._received;
  }

  /**
   * The samples' own clock, in sample periods: the newest sample's number plus the part of a period that has passed
   * since it arrived, so sample n arrived position - n periods ago. Samples arrive on a timer that is not in step
   * with the screen; placing the history by this position moves it smoothly instead of a whole sample at a time.
   * It waits at the next sample when one is late, and holds where it was while the input is off.
   */
  position = (now: number = performance.now()): number => {
    if (!this._active || this._newestAt === undefined) return this._held;
    return this._received - 1 + Math.min(1, Math.max(0, (now - this._newestAt) / this._period));
  };

  push = (left?: Float32Array, right?: Float32Array, at: number = performance.now()) => {
    const prevActive = this._active;
    if (left === undefined) {
      if (prevActive) this._held = this.position(at);
      this._active = false;
      for (let i = 0; i < this._size; i++) {
        this._queues[Channel.LEFT].unshift(new Float32Array(this._frameSize).fill(this._defaultValue));
        if (this._queues[Channel.LEFT].length > this._size) {
          this._queues[Channel.LEFT].pop();
        }
        this._queues[Channel.RIGHT].unshift(new Float32Array(this._frameSize).fill(this._defaultValue));
        if (this._queues[Channel.RIGHT].length > this._size) {
          this._queues[Channel.RIGHT].pop();
        }
      }
    } else if (left.length !== this._frameSize) {
      console.warn(`Pushed sample frame size (${left.length}) does not match expected frame size (${this._frameSize}). Ignoring this sample.`);
    } else {
      // the timer's real period (it differs from the nominal one: setInterval takes whole milliseconds)
      const gap = prevActive && this._newestAt !== undefined ? at - this._newestAt : 0;
      if (gap > 0 && gap < 4000 / this._sampleRate) this._period += (gap - this._period) * 0.05;
      this._received++;
      this._newestAt = at;
      this._active = true;
      this._queues[Channel.LEFT].unshift(left);
      if (this._queues[Channel.LEFT].length > this._size) {
        this._queues[Channel.LEFT].pop();
      }
      if (this._stereo && right) {
        this._queues[Channel.RIGHT].unshift(right);
        if (this._queues[Channel.RIGHT].length > this._size) {
          this._queues[Channel.RIGHT].pop();
        }
      } else {
        // Mono: right channel is zeros
        this._queues[Channel.RIGHT].unshift(new Float32Array(this._frameSize).fill(this._defaultValue));
        if (this._queues[Channel.RIGHT].length > this._size) {
          this._queues[Channel.RIGHT].pop();
        }
      }
    }
    if (this._active !== prevActive) {
      this._emitActiveChange();
    }
  };

  get = (i: number, channel: Channel = Channel.MONO): Float32Array => {
    return this._queues[channel][i] || new Float32Array(this._frameSize).fill(this._defaultValue);
  };

  flat = (channel: Channel = Channel.MONO) => {
    return this._queues[channel].reduce((acc: Float32Array, value: Float32Array, i: number) => {
      // If the incoming value has more frames than expected, we take only the first ones to prevent overflow.
      const offset = i * this._frameSize;
      const safeValue = value.length > this._frameSize ? value.subarray(0, this._frameSize) : value;
      if (offset + safeValue.length <= acc.length) {
        acc.set(safeValue, offset);
      }
      return acc;
    }, new Float32Array(this.sampleSize * this.frameSize));
  };

  getAvg = (channel: Channel = Channel.MONO): number[] => {
    return this._queues[channel].map(sample => {
      return sample.reduce((acc, val) => acc + Math.abs(val), 0) / sample.length;
    });
  };

  // Returns the max value and the index of the sample that contains it for each frequency band (sorted by frequencies from low to high)
  getMax = (channel: Channel = Channel.MONO): { max: number; sampleIndex: number }[] => {
    if (this._queues[channel].length === 0 || this._queues[channel][0].length === 0) return [];

    return new Array(this.frameSize).fill(0).map((_, index: number) => {
      let max = 0;
      let sampleIndex = 0;

      this._queues[channel].forEach((sample, i) => {
        if (Math.abs(sample[index]) > max) {
          max = Math.abs(sample[index]);
          sampleIndex = i;
        }
      });

      return { max, sampleIndex };
    });
  };

  /** For each frequency band the importance of its most important sample: the largest (1 - age) * value, where the age
   * goes from 0 (the newest sample) to 1 (the sample size). So it rises at once and falls the slower, the larger the
   * sample size is. */
  getImportance = (
    channel: Channel = Channel.MONO,
    valueOf: (level: number, band: number) => number = Math.abs
  ): Float32Array => {
    const importance = new Float32Array(this._frameSize);
    this._queues[channel].forEach((sample, i) => {
      const weight = 1 - i / this._size;
      for (let band = 0; band < importance.length; band++) {
        importance[band] = Math.max(importance[band], weight * valueOf(sample[band], band));
      }
    });
    return importance;
  };
}

export function createDummySampleProvider(
  size: number,
  sampleRate: number = 60,
  frameSize: number = 1,
  max: number = 1.0
): SampleProvider {
  const provider = new SampleProvider(size, sampleRate, new Float32Array(frameSize));
  for (let i = 0; i < size; i++) {
    const sample = new Float32Array(frameSize);
    for (let j = 0; j < frameSize; j++) {
      const linearIndex = i * frameSize + j;
      const totalValues = size * frameSize;
      const value = (linearIndex / (totalValues - 1)) * max;
      sample[j] = value;
    }
    provider.push(sample);
  }
  return provider;
}

export function createMaxSampleProvider(
  size: number,
  sampleRate: number = 60,
  frameSize: number = 1,
  max: number = 1.0
): SampleProvider {
  const provider = new SampleProvider(size, sampleRate, new Float32Array(frameSize));
  for (let i = 0; i < size; i++) {
    const sample = new Float32Array(frameSize);
    for (let j = 0; j < frameSize; j++) {
      sample[j] = max;
    }
    provider.push(sample);
  }
  return provider;
}
