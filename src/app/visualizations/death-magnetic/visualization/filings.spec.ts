import { Filings, VALUES, wayFromGrave } from './filings';
import { Magnet } from './magnet';

/** How well the filings lie along the field: 1 if all do, about 0.64 if they lie anyhow. */
const order = (filings: Filings, magnet: Magnet) => {
  const field = { x: 0, y: 0 };
  let sum = 0;
  for (let i = 0; i < filings.count; i++) {
    const [x, y, angle] = filings.values.slice(i * VALUES, i * VALUES + 3);
    magnet.at(x, y, field);
    sum += Math.abs(Math.cos(angle - Math.atan2(field.y, field.x)));
  }
  return sum / filings.count;
};

describe('filings', () => {
  const magnet = new Magnet();
  magnet.strength = 1;

  it('lie around the grave, more of them close to it', () => {
    const { count, values } = new Filings();
    expect(count).toBeGreaterThan(5000);
    let close = 0;
    let far = 0;
    for (let i = 0; i < count; i++) {
      const way = wayFromGrave(values[i * VALUES], values[i * VALUES + 1]);
      expect(way).toBeGreaterThanOrEqual(-14.001);
      if (way < 150) close++;
      if (way > 350 && way < 500) far++;
    }
    expect(close).toBeGreaterThan(far);
  });

  it('are strewn anyhow, fall into line with the field and come to rest', () => {
    const filings = new Filings(undefined, 1500);
    expect(order(filings, magnet)).toBeLessThan(0.7);
    const homes = filings.values.slice();
    let turned = 1;
    for (let i = 0; i < 200; i++) turned = filings.step(magnet, 1);
    expect(order(filings, magnet)).toBeGreaterThan(0.95);
    expect(turned).toBeLessThan(0.005);
    for (let i = 0; i < filings.count; i++) {
      const at = i * VALUES;
      const moved = Math.hypot(filings.values[at] - homes[at], filings.values[at + 1] - homes[at + 1]);
      expect(moved).toBeLessThan(40);
    }
  });

  it('lie as they fell without a field, and do so again when it is gone', () => {
    const filings = new Filings(undefined, 1500);
    const fallen = filings.values.slice();
    const none = new Magnet();
    expect(filings.step(none, 1)).toBeCloseTo(0);
    for (let i = 0; i < 60; i++) filings.step(magnet, 1);
    for (let i = 0; i < 260; i++) filings.step(none, 1);
    let astray = 0;
    for (let at = 0; at < fallen.length; at += VALUES)
      if (Math.abs(Math.sin(filings.values[at + 2] - fallen[at + 2])) > 0.1) astray++;
    expect(astray / filings.count).toBeLessThan(0.02);
  });
});
