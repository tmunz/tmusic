import { SampleProvider } from './SampleProvider';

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
