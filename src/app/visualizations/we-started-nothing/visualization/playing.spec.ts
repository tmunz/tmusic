import { HEARD } from '../../../sampleProvider/hits';
import { Arm, jumped, LETTERS, Playing, raised, thrown } from './playing';

const BANDS = 512;
const SIZE = 128;
const band = (frequency: number) => Math.round((frequency / HEARD.to) * BANDS);

const sample = (level: number, ...struck: [from: number, to: number][]) => {
  const levels = new Float32Array(BANDS).fill(level);
  struck.forEach(([from, to]) => levels.fill(level + 0.25, Math.max(1, band(from)), band(to)));
  return levels;
};

const KICK: [number, number] = [25, 110];
const SNARE: [number, number] = [185, 330];

const play = (length: number, at: (i: number) => Float32Array) => {
  const playing = new Playing();
  for (let i = 0; i < length; i++) playing.hear(at(i), i, SIZE);
  return playing;
};

describe('Playing', () => {
  it('throws up the beater with the bass drum and the stick with the snare', () => {
    const playing = play(56, i => sample(0.4, ...(i >= 20 && i < 26 ? [KICK] : []), ...(i >= 50 ? [SNARE] : [])));
    expect(playing.beats.map(({ arm, at }) => [arm, at])).toEqual([
      [Arm.BEATER, 20],
      [Arm.STICK, 50],
    ]);
    expect(playing.arm(Arm.STICK, 54.5).up).toBeCloseTo(playing.beats[1].strength, 2);
    expect(Math.abs(playing.arm(Arm.BEATER, 54.5).up)).toBeLessThan(0.05);
  });

  it('leans an arm to the other side with every beat', () => {
    const { beats } = play(140, i => sample(0.4, ...(i % 30 >= 20 && i % 30 < 26 ? [KICK] : [])));
    expect(beats.map(({ side }) => side)).toEqual([1, -1, 1, -1]);
  });

  it('forgets a beat when the sample size has passed', () => {
    const kick = (i: number) => sample(0.4, ...(i >= 20 && i < 26 ? [KICK] : []));
    expect(play(20 + SIZE, kick).beats).toHaveLength(1);
    expect(play(21 + SIZE, kick).beats).toHaveLength(0);
  });

  it('moves only the letters whose tones get louder, the low ones on the left', () => {
    const playing = play(80, i => sample(0.4, ...(i >= 60 && i < 64 ? [[100, 130] as [number, number]] : [])));
    const letters = Array.from({ length: LETTERS }, (_, letter) => playing.letter(letter, 64, 32));
    expect(letters[0]).toBeGreaterThan(0.9);
    letters.slice(2).forEach(letter => expect(letter).toBe(0));
    expect(playing.letter(0, 97, 32)).toBe(0);
  });

  it('rests in silence and in the noise of a microphone', () => {
    let seed = 1;
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sounds = [() => sample(0), () => sample(0.25).map(level => level + 0.08 * noise())];
    sounds.forEach(sound => expect(play(600, sound).beats).toEqual([]));
  });
});

describe('the movements', () => {
  it('go up at once and end at rest', () => {
    expect(thrown(0)).toBe(0);
    expect(thrown(4.5)).toBeCloseTo(1, 2);
    expect(thrown(60)).toBeCloseTo(0, 2);
    expect(raised(4.5)).toBeCloseTo(1, 2);
    expect(raised(100)).toBe(1);
    expect(jumped(3, 32)).toBe(1);
    expect(jumped(32, 32)).toBe(0);
  });

  it('have no jumps', () => {
    [thrown, raised, (age: number) => jumped(age, 32)].forEach(movement => {
      for (let age = 0; age < 60; age += 0.05) {
        expect(Math.abs(movement(age + 0.05) - movement(age))).toBeLessThan(0.06);
      }
    });
  });
});
