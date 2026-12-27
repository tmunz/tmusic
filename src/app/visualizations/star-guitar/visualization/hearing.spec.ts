import { Drum, HEARD, Hearing, Hit, Tone } from './hearing';

const BANDS = 512;
const band = (frequency: number) => Math.round((frequency / HEARD.to) * BANDS);

/** Quiet music without anything in it, with some bands (Hz, level) louder. */
const sample = (loud: { from: number; to: number; level: number }[] = [], quiet = 0.3) => {
  const levels = new Float32Array(BANDS).fill(quiet);
  loud.forEach(({ from, to, level }) => levels.fill(level, band(from), Math.max(band(to), band(from) + 1)));
  return levels;
};

const KICK = { from: 40, to: 260, level: 0.75 };
const CLICKING_KICK = [KICK, { from: 1500, to: 11000, level: 0.6 }];
const HAT = { from: 7000, to: 12000, level: 0.5 };

const listen = (length: number, at: (i: number) => Float32Array) => {
  const hearing = new Hearing();
  const hits: (Hit & { at: number })[] = [];
  const tones: (readonly Tone[])[] = [];
  for (let i = 0; i < length; i++) {
    hearing.hear(at(i)).forEach(hit => hits.push({ ...hit, at: i }));
    tones.push(hearing.tones);
  }
  return { hits, tones };
};

describe('Hearing', () => {
  it('should hear every beat of a drum once and as the same sound', () => {
    const { hits } = listen(300, i => sample(i % 30 >= 10 && i % 30 < 15 ? [KICK] : []));

    expect(hits.map(({ drum }) => drum)).toEqual(Array(10).fill(Drum.BOOM));
    expect(hits.map(({ at }) => at)).toEqual(Array.from({ length: 10 }, (_, i) => 10 + i * 30));
    expect(new Set(hits.map(({ sound }) => sound)).size).toBe(1);
  });

  it('should tell two sounds of a drum apart', () => {
    const { hits } = listen(240, i => {
      const struck = i % 30 >= 10 && i % 30 < 15;
      return sample(!struck ? [] : i % 60 < 30 ? [KICK] : CLICKING_KICK);
    });

    expect(hits.filter(({ drum }) => drum === Drum.BOOM).map(({ sound }) => sound)).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
  });

  it('should keep the drums apart by their frequencies', () => {
    const { hits } = listen(120, i => sample(i % 40 >= 10 && i % 40 < 14 ? [HAT] : []));

    expect(hits.map(({ drum }) => drum)).toEqual([Drum.TICK, Drum.TICK, Drum.TICK]);
  });

  it('should hear nothing in silence and in faint noise', () => {
    const noise = listen(300, i =>
      new Float32Array(BANDS).map((_, k) => 0.05 + (0.11 * ((i * 7919 + k * 104729) % 1000)) / 1000)
    );

    expect(listen(300, () => sample([], 0)).hits).toEqual([]);
    expect(noise.hits).toEqual([]);
    expect(noise.tones.flat()).toEqual([]);
  });

  it('should follow a tone from its beginning to its end as one', () => {
    const { tones } = listen(200, i => sample(i >= 50 && i < 120 ? [{ from: 440, to: 440, level: 0.6 }] : []));

    expect(tones[45]).toHaveLength(0);
    expect(tones[60]).toHaveLength(1);
    expect(tones[110][0]).toBe(tones[60][0]);
    expect(Math.abs(tones[60][0].frequency - 440)).toBeLessThan(25);
    expect(tones[130]).toHaveLength(0);
  });

  it('should bridge a short gap in a tone', () => {
    const { tones } = listen(100, i => sample(i < 40 || i > 43 ? [{ from: 1000, to: 1000, level: 0.6 }] : []));

    expect(tones[90][0]).toBe(tones[20][0]);
  });

  it('should hear fainter hits the higher the sensitivity is', () => {
    const count = (sensitivity: number) => {
      const hearing = new Hearing();
      return Array.from({ length: 200 }, (_, i) => {
        const level = i % 20 < 4 ? (i % 40 < 20 ? 0.72 : 0.5) : 0.4;
        return hearing.hear(sample([{ ...KICK, level }]), sensitivity).length;
      }).reduce((sum, hits) => sum + hits, 0);
    };

    expect(count(2)).toBeGreaterThan(count(0.7));
  });
});
