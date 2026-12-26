import { typicalLevel } from '../../../sampleProvider/loudness';
import { CENTER, GRAVE, Magnet } from './magnet';

const BANDS = 64;
const SAMPLES = 144;
/** The same sound all the time: how much louder each band is than in normal music. */
const history = (louder: (band: number) => number) =>
  new Array(SAMPLES).fill(
    Float32Array.from({ length: BANDS }, (_, band) => typicalLevel((band + 0.5) / BANDS) + louder(band))
  );

const at = (magnet: Magnet, x: number, y: number) => {
  const field = { x: 0, y: 0 };
  magnet.at(x, y, field);
  return field;
};

/** A magnet after some samples of the same sound. */
const after = (passed: number, samples: Float32Array[], intensity = 1) => {
  const magnet = new Magnet();
  magnet.strength = 1;
  for (let received = 0; received <= passed; received++) magnet.hear({ samples, received }, 0, intensity);
  return magnet;
};

const SILENCE = history(() => -0.5);
const LOUDEST = history(() => 1);
const BASS = history(band => (band < 6 ? 0.2 : -0.5));
const TREBLE = history(band => (band < 6 ? -0.5 : 0.2));

describe('magnet', () => {
  it('has no field without music', () => {
    expect(at(new Magnet(), 900, 300)).toEqual({ x: 0, y: 0 });
  });

  it('goes from the foot round to the head, alike on both sides', () => {
    const magnet = after(40, SILENCE);
    expect(at(magnet, 900, CENTER.y).y).toBeLessThan(0);
    expect(at(magnet, CENTER.x, 1100).y).toBeGreaterThan(0);
    const [right, left] = [at(magnet, CENTER.x + 300, 300), at(magnet, CENTER.x - 300, 300)];
    expect(right.x).toBeCloseTo(-left.x);
    expect(right.y).toBeCloseTo(left.y);
  });

  it('has one pole that the bass drives out at the foot, and one that higher sounds drive out at the head', () => {
    const [foot, head] = after(40, SILENCE).poles;
    const bass = after(40, BASS).poles;
    expect(bass[0]).toBeGreaterThan(foot + 200);
    expect(bass[1]).toBeCloseTo(head);
    const treble = after(40, TREBLE).poles;
    expect(treble[1]).toBeLessThan(head - 200);
    expect(treble[0]).toBeCloseTo(foot);
  });

  it('moves its poles little by little, and only as far as the intensity says', () => {
    let last = after(0, BASS).poles[0];
    for (let passed = 1; passed < 30; passed++) {
      const foot = after(passed, BASS).poles[0];
      expect(Math.abs(foot - last)).toBeLessThan(120);
      last = foot;
    }
    expect(after(40, BASS, 0).poles).toEqual(after(0, BASS).poles);
  });

  it('keeps its poles under the grave, however loud the music and in whatever rhythm', () => {
    for (let half = 1; half < 30; half++) {
      const magnet = new Magnet();
      for (let received = 0; received < 300; received++) {
        const samples = Math.floor(received / half) % 2 ? LOUDEST : SILENCE;
        magnet.hear({ samples, received }, 0, 3);
        const [foot, head] = magnet.poles;
        expect(foot).toBeGreaterThan(CENTER.y);
        expect(foot).toBeLessThan(CENTER.y + GRAVE.y - 40);
        expect(head).toBeLessThan(CENTER.y);
        expect(head).toBeGreaterThan(CENTER.y - GRAVE.y + 40);
      }
    }
  });

  it('is bent by the pointer around it', () => {
    const magnet = after(0, SILENCE);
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
