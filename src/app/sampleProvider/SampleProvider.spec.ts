import { Channel, SampleProvider } from './SampleProvider';

const frame = () => new Float32Array(2).fill(0.5);

describe('SampleProvider position', () => {
  it('counts the samples and adds the part of a period passed since the newest one', () => {
    const provider = new SampleProvider(4, 50, new Float32Array(2));
    expect(provider.position(0)).toBe(0);
    provider.push(frame(), undefined, 1000);
    provider.push(frame(), undefined, 1020);
    expect(provider.received).toBe(2);
    // sample n arrived position - n periods ago: the newest, number 1, just now, the first one period ago
    expect(provider.position(1020)).toBe(1);
    expect(provider.position(1030)).toBeCloseTo(1.5);
    // a late sample holds the position at the next one instead of running ahead
    expect(provider.position(1100)).toBe(2);
  });

  it('runs smoothly across arriving samples at the timer’s real period', () => {
    const provider = new SampleProvider(4, 60, new Float32Array(2));
    // setInterval(…, 1000 / 60) fires every 16 ms, not every 16.67 ms
    for (let sample = 0; sample < 200; sample++) provider.push(frame(), undefined, sample * 16);
    const before = provider.position(199 * 16 + 15.9);
    provider.push(frame(), undefined, 200 * 16);
    expect(provider.position(200 * 16) - before).toBeCloseTo(0, 1);
    expect(provider.position(200 * 16 + 8)).toBeCloseTo(200.5, 1);
  });

  it('holds where it was while the input is off, so a stopped picture does not jump, and runs on from there', () => {
    const provider = new SampleProvider(4, 50, new Float32Array(2));
    provider.push(frame(), undefined, 0);
    provider.push(undefined, undefined, 10);
    expect(provider.position(10)).toBeCloseTo(0.5);
    provider.push(undefined, undefined, 30);
    expect(provider.position(500)).toBeCloseTo(0.5);
    provider.push(frame(), undefined, 600);
    expect(provider.received).toBe(2);
    expect(provider.position(600)).toBe(1);
  });
});

describe('SampleProvider importance', () => {
  /** A provider that has heard these samples, the newest one last. */
  const heard = (...samples: number[][]) => {
    const provider = new SampleProvider(samples.length, 60, new Float32Array(samples[0].length));
    samples.forEach(sample => provider.push(Float32Array.from(sample)));
    return provider;
  };

  it('falls evenly while a sound gets older, over the whole sample size', () => {
    expect(heard([0], [0], [0], [0.5]).getImportance()[0]).toBeCloseTo(0.5);
    expect(heard([0], [0], [0.5], [0]).getImportance()[0]).toBeCloseTo(0.375);
    expect(heard([0.5], [0], [0], [0]).getImportance()[0]).toBeCloseTo(0.125);
  });

  it('is that of the most important sample of each band, not of the newest or the loudest', () => {
    const [low, high] = heard([1, 0], [0, 0], [0.5, 0], [0.1, 0.2]).getImportance();
    expect(low).toBeCloseTo(0.375);
    expect(high).toBeCloseTo(0.2);
  });

  it('is the newest sample alone at a sample size of 1', () => {
    const provider = new SampleProvider(1, 60, new Float32Array(1));
    provider.push(Float32Array.of(1));
    provider.push(Float32Array.of(0.25));
    expect(provider.getImportance()[0]).toBe(0.25);
  });

  it('can weigh the levels of each band differently', () => {
    const importance = heard([1, 1], [0, 0]).getImportance(Channel.MONO, (level, band) => level * (band + 1));
    expect(Array.from(importance)).toEqual([0.5, 1]);
  });
});
