import { MAX_LAG, SampleClock, followSamples, hearFrames } from './sampleClock';

const frame = () => new Float32Array(4);

it('counts the frames that arrived since the last call', () => {
  const clock: SampleClock = { position: 0 };
  const frames = [frame(), frame(), frame()];
  expect(hearFrames(clock, frames)).toBe(3);
  expect(hearFrames(clock, frames)).toBe(0);
  frames.unshift(frame(), frame());
  frames.length = 3;
  expect(hearFrames(clock, frames)).toBe(2);
  expect(clock.position).toBe(5);
  // A history without the remembered frame counts as a whole new window.
  expect(hearFrames(clock, [frame(), frame()])).toBe(2);
  expect(hearFrames(clock, [])).toBe(0);
});

it('runs smoothly behind jittery samples without passing the newest one', () => {
  const clock: SampleClock = { position: 0 };
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let nextSample = 0;
  const steps: number[] = [];
  let shown = 0;
  for (let render = 0; render < 1200; render++) {
    const now = render * (1000 / 144);
    while (nextSample <= now) {
      clock.position++;
      nextSample += 1000 / 60 + (random() - 0.5) * 8;
    }
    followSamples(clock, 1 / 144, 60);
    expect(clock.shown).toBeLessThanOrEqual(clock.position);
    if (render > 100) steps.push((clock.shown ?? 0) - shown);
    shown = clock.shown ?? 0;
  }
  // Whole samples would move on fewer than half of these renders; the shown position moves on every one.
  expect(Math.min(...steps)).toBeGreaterThan(0.25);
  expect(Math.max(...steps)).toBeLessThan(0.6);
});

it('stops with the samples and skips long gaps instead of replaying them', () => {
  const clock: SampleClock = { position: 10 };
  followSamples(clock, 1 / 60, 60);
  expect(clock.shown).toBe(10);
  clock.position = 11;
  for (let render = 0; render < 10; render++) followSamples(clock, 1 / 60, 60);
  expect(clock.shown).toBe(11);
  clock.position = 11 + MAX_LAG + 5;
  followSamples(clock, 1 / 60, 60);
  expect(clock.shown).toBe(clock.position);
});
