import { CENTER, GRAVE, Magnet } from './magnet';

const BANDS = 64;
const SAMPLES = 144;
/** What there is to hear at a sample (the first is 0): the levels of the bass and of everything above it. */
type Sound = (sample: number) => [bass: number, rest: number];

const at = (magnet: Magnet, x: number, y: number) => {
  const field = { x: 0, y: 0 };
  magnet.at(x, y, field);
  return field;
};

/** A magnet after some samples of a sound, and where its poles have been, seen from the middle of the grave. */
const after = (count: number, sound: Sound, intensity = 1) => {
  const magnet = new Magnet();
  magnet.strength = 1;
  const samples: Float32Array[] = new Array(SAMPLES).fill(new Float32Array(BANDS));
  const [feet, heads]: number[][] = [[], []];
  for (let received = 0; received < count; received++) {
    const [bass, rest] = sound(received);
    samples.unshift(Float32Array.from({ length: BANDS }, (_, band) => (band < 3 ? bass : rest)));
    samples.pop();
    magnet.hear({ samples, received }, 0, intensity);
    feet.push(magnet.poles[0] - CENTER.y);
    heads.push(CENTER.y - magnet.poles[1]);
  }
  return { magnet, feet, heads };
};

/** How far a pole moves to and fro once the music has been playing for a while. */
const swing = (way: number[]) => Math.max(...way.slice(SAMPLES)) - Math.min(...way.slice(SAMPLES));

const SILENCE: Sound = () => [0, 0];
/** Turns something on and off, so many samples each. */
const beat = (sample: number, half = 15) => Math.floor(sample / half) % 2;

describe('magnet', () => {
  it('has no field without music', () => {
    expect(at(new Magnet(), 900, 300)).toEqual({ x: 0, y: 0 });
  });

  it('goes from the foot round to the head, alike on both sides', () => {
    const { magnet } = after(40, SILENCE, 0);
    expect(at(magnet, 900, CENTER.y).y).toBeLessThan(0);
    expect(at(magnet, CENTER.x, 1100).y).toBeGreaterThan(0);
    const [right, left] = [at(magnet, CENTER.x + 300, 300), at(magnet, CENTER.x - 300, 300)];
    expect(right.x).toBeCloseTo(-left.x);
    expect(right.y).toBeCloseTo(left.y);
  });

  it('has one pole that the bass drives out at the foot, and one that higher sounds drive out at the head', () => {
    const bass = after(300, sample => [0.5 + 0.2 * beat(sample), 0.4]);
    expect(swing(bass.feet)).toBeGreaterThan(200);
    expect(swing(bass.heads)).toBeCloseTo(0);
    const rest = after(300, sample => [0.5, 0.4 + 0.2 * beat(sample)]);
    expect(swing(rest.heads)).toBeGreaterThan(200);
    expect(swing(rest.feet)).toBeCloseTo(0);
  });

  it('makes the pole that is driven out the stronger one, and has no field in silence', () => {
    const strength = (sound: Sound, y: number) => Math.abs(at(after(300, sound).magnet, CENTER.x, y).y);
    const bass: Sound = sample => [0.5 + 0.2 * (sample > 285 ? 1 : 0), sample > 285 ? 0.4 : 0.5];
    expect(strength(bass, CENTER.y + 500)).toBeGreaterThan(5 * strength(bass, CENTER.y - 500));
    expect(strength(SILENCE, CENTER.y + 500)).toBeCloseTo(0);
  });

  it('moves its poles as far in music that is loud all the time', () => {
    const { feet, heads } = after(300, sample => [0.9 + 0.05 * beat(sample), 0.8 + 0.05 * beat(sample)]);
    expect(swing(feet)).toBeGreaterThan(200);
    expect(swing(heads)).toBeGreaterThan(200);
  });

  it('moves its poles little by little, and only as far as the intensity says', () => {
    const { feet } = after(300, sample => [0.5 + 0.2 * beat(sample), 0.4]);
    feet.slice(1).forEach((foot, i) => expect(Math.abs(foot - feet[i])).toBeLessThan(120));
    expect(swing(after(300, sample => [0.5 + 0.2 * beat(sample), 0.4], 0.5).feet)).toBeLessThan(150);
    expect(swing(after(300, sample => [0.5 + 0.2 * beat(sample), 0.4], 0).feet)).toBeCloseTo(0);
  });

  it('keeps its poles under the grave, however loud the music and in whatever rhythm', () => {
    for (let half = 1; half < 30; half++) {
      const { feet, heads } = after(300, sample => (beat(sample, half) ? [1, 1] : [0, 0]), 3);
      [...feet, ...heads].forEach(way => {
        expect(way).toBeGreaterThan(0);
        expect(way).toBeLessThan(GRAVE.y - 40);
      });
    }
  });

  it('is bent by the pointer around it', () => {
    const { magnet } = after(1, SILENCE);
    const bent = (x: number, y: number) => {
      const still = at(magnet, x, y);
      magnet.pointer.strength = 1;
      const field = at(magnet, x, y);
      magnet.pointer.strength = 0;
      return Math.hypot(field.x - still.x, field.y - still.y);
    };
    Object.assign(magnet.pointer, { x: 900, y: 300 });
    expect(bent(940, 300)).toBeGreaterThan(10 * bent(250, 700));
  });
});
