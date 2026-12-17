import { findStableOffset } from './WaveformStabilizer';

const FRAME_SIZE = 735;
const BUFFER_SIZE = 4096;
const PERIOD = 300;

// sustained sound that repeats every PERIOD samples
const sound = (start: number, length: number) =>
  Float32Array.from({ length }, (_, i) => {
    const t = (2 * Math.PI * (start + i)) / PERIOD;
    return Math.sin(2 * t) + 0.4 * Math.sin(5 * t + 1);
  });

const difference = (a: Float32Array, b: Float32Array) =>
  a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;

it('picks the window that continues the previous frame, wherever the buffer starts', () => {
  const reference = sound(0, FRAME_SIZE);

  [40, 110, 215, 1234].forEach(start => {
    const buffer = sound(start, BUFFER_SIZE);
    const offset = findStableOffset(buffer, reference);
    const unaligned = buffer.subarray(0, FRAME_SIZE);
    const aligned = buffer.subarray(offset, offset + FRAME_SIZE);

    expect(difference(unaligned, reference)).toBeGreaterThan(0.2);
    expect((start + offset) % PERIOD).toBe(0);
    expect(difference(aligned, reference)).toBeLessThan(1e-4);
  });
});

it('stays within the buffer and falls back to the newest window when nothing correlates', () => {
  const newest = BUFFER_SIZE - FRAME_SIZE;

  expect(findStableOffset(new Float32Array(BUFFER_SIZE), sound(0, FRAME_SIZE))).toBe(newest);
  expect(findStableOffset(sound(40, BUFFER_SIZE), new Float32Array(FRAME_SIZE))).toBe(newest);
  expect(findStableOffset(sound(40, FRAME_SIZE), sound(0, FRAME_SIZE))).toBe(0);
});
