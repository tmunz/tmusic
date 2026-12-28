import { HEARD, Hits, Part } from './hits';

const BANDS = 512;
const band = (frequency: number) => Math.round((frequency / HEARD.to) * BANDS);

/** Music at an even level in which some places in the spectrum are louder. */
const sample = (level: number, ...struck: [from: number, to: number][]) => {
  const levels = new Float32Array(BANDS).fill(level);
  struck.forEach(([from, to]) => levels.fill(level + 0.2, Math.max(1, band(from)), band(to)));
  return levels;
};

/** The samples in which each part is heard, when `at` tells what sounds in a sample. */
const hear = (length: number, at: (i: number) => Float32Array) => {
  const hits = new Hits();
  const heard: Record<Part, number[]> = { kick: [], snare: [], cymbal: [], guitar: [] };
  for (let i = 0; i < length; i++) {
    (Object.keys(hits.hear(at(i))) as Part[]).forEach(part => heard[part].push(i));
  }
  return heard;
};

describe('Hits', () => {
  it('hears a part in the very sample in which it is struck', () => {
    const heard = hear(300, i => sample(0.4, ...(i % 40 >= 20 && i % 40 < 26 ? [[25, 110] as [number, number]] : [])));
    expect(heard[Part.KICK]).toEqual([20, 60, 100, 140, 180, 220, 260]);
    expect(heard[Part.SNARE]).toEqual([]);
    expect(heard[Part.CYMBAL]).toEqual([]);
  });

  it('hears a snare drum by its body alone when loud guitars cover its rattle', () => {
    const heard = hear(200, i => sample(0.6, ...(i % 40 >= 30 && i % 40 < 36 ? [[185, 330] as [number, number]] : [])));
    expect(heard[Part.SNARE]).toEqual([30, 70, 110, 150, 190]);
  });

  it('hears nothing in an even sound, in noise and in silence', () => {
    let seed = 1;
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sounds = [
      () => sample(0.6),
      () => new Float32Array(BANDS),
      () => new Float32Array(BANDS).map(() => 0.04 + 0.14 * noise()),
    ];
    sounds.forEach(sound => {
      expect(hear(400, sound)).toEqual({ kick: [], snare: [], cymbal: [], guitar: [] });
    });
  });

  it('hears fainter hits the higher the sensitivity is', () => {
    const count = (sensitivity: number) => {
      const hits = new Hits();
      return Array.from({ length: 200 }, (_, i) => {
        const levels = sample(0.4);
        if (i % 20 < 4) levels.fill(i % 40 < 20 ? 0.45 : 0.6, 1, band(110));
        return Part.KICK in hits.hear(levels, sensitivity);
      }).filter(Boolean).length;
    };
    expect(count(0.7)).toBe(5);
    expect(count(2)).toBe(9);
  });
});
